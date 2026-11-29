"""Persistent, secret-keyed hash-chained audit ledger.

Every claim, enrollment and settlement event is appended as a block. A canonical
JSON representation covers **all** stored block fields (event, reference, channel,
endorsers, status, tx hash, timestamp and payload) plus the previous hash. The
SHA-256 ``data_hash`` and ``block_hash`` detect any modification of those fields,
while a keyed HMAC-SHA256 ``chain_mac`` (keyed by ``settings.SECRET_KEY``) stops an
attacker with database write access from simply recomputing the public hashes
after a forgery. Deleting or reordering blocks also breaks the chain and is
reported by :func:`verify_ledger_chain`.

The HMAC and metadata coverage make the database ledger deliberately stronger than
the in-memory ``blockchain/client/gateway.py`` mirror, which only hashes payload
and header fields. Rotating SECRET_KEY invalidates existing MACs: re-anchor or
migrate the ledger when the key changes.
"""
import hashlib
import hmac
import json
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy import and_, func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.audit import BlockchainBlockRecord
from blockchain.client.gateway import compute_sha256

GENESIS_PREVIOUS_HASH = "0x" + "0" * 64
DEFAULT_ENDORSERS = "Org1MSP, Org2MSP"
LEDGER_FORMAT_VERSION = 2
CHAIN_MAC_DOMAIN = b"agrishield-ledger-chain-mac-v2"


def _serialize_payload(payload: Dict[str, Any]) -> str:
    """Deterministic serialisation shared by hashing, MAC generation and verification."""
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)


def _canonical_block_values(
    *,
    block_number: int,
    previous_hash: str,
    event_name: str,
    claim_number: str,
    channel_name: str,
    endorser_msp: str,
    status: str,
    tx_hash: str,
    timestamp: str,
    payload_json: str,
    data_hash: Optional[str] = None,
    block_hash: Optional[str] = None,
) -> str:
    """Canonical byte-for-byte representation of every meaningful block column."""
    values: Dict[str, Any] = {
        "version": LEDGER_FORMAT_VERSION,
        "block_number": int(block_number),
        "previous_hash": previous_hash or "",
        "event_name": event_name or "",
        "claim_number": claim_number or "",
        "channel_name": channel_name or "",
        "endorser_msp": endorser_msp or "",
        "status": status or "",
        "tx_hash": tx_hash or "",
        "timestamp": timestamp or "",
        "payload_json": payload_json or "",
    }
    if data_hash is not None:
        values["data_hash"] = data_hash
    if block_hash is not None:
        values["block_hash"] = block_hash
    return _serialize_payload(values)


def _fields_from_block(block: BlockchainBlockRecord) -> Dict[str, Any]:
    return {
        "block_number": block.block_number,
        "previous_hash": block.previous_hash or "",
        "event_name": block.event_name or "",
        "claim_number": block.claim_number or "",
        "channel_name": block.channel_name or "",
        "endorser_msp": block.endorser_msp or "",
        "status": block.status or "",
        "tx_hash": block.tx_hash or "",
        "timestamp": block.timestamp or "",
        "payload_json": block.payload_json or "",
    }


def _data_hash_from_fields(fields: Dict[str, Any]) -> str:
    return compute_sha256(_canonical_block_values(**fields))


def _block_hash_from_fields(fields: Dict[str, Any], data_hash: str) -> str:
    return "0x" + compute_sha256(_canonical_block_values(**fields, data_hash=data_hash))


def _chain_mac_from_fields(
    fields: Dict[str, Any],
    data_hash: str,
    block_hash: str,
    secret: Optional[str] = None,
) -> str:
    """HMAC-SHA256 over the full canonical block; needs the application secret to forge."""
    key = (settings.SECRET_KEY if secret is None else secret).encode("utf-8")
    message = CHAIN_MAC_DOMAIN + b":" + _canonical_block_values(
        **fields, data_hash=data_hash, block_hash=block_hash
    ).encode("utf-8")
    return hmac.new(key, message, hashlib.sha256).hexdigest()


def _chain_tip(db: Session) -> Optional[BlockchainBlockRecord]:
    return (
        db.query(BlockchainBlockRecord)
        .filter(BlockchainBlockRecord.block_hash.isnot(None))
        .order_by(BlockchainBlockRecord.block_number.desc())
        .first()
    )


def append_ledger_block(
    db: Session,
    event_name: str,
    reference: str,
    payload: Dict[str, Any],
    endorser_msp: str = DEFAULT_ENDORSERS,
    max_attempts: int = 5,
) -> BlockchainBlockRecord:
    """Appends an authenticated block inside the caller's transaction (flushed, not committed).

    Block numbers are allocated as max(existing)+1. Concurrent writers that race for the same
    number hit the unique constraint; the losing writer retries inside a SAVEPOINT.
    """
    payload_json = _serialize_payload(payload)

    last_error: Optional[Exception] = None
    for _ in range(max_attempts):
        max_number = db.query(func.max(BlockchainBlockRecord.block_number)).scalar()
        block_number = (max_number or 0) + 1
        tip = _chain_tip(db)
        previous_hash = tip.block_hash if tip is not None else GENESIS_PREVIOUS_HASH
        timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f UTC")
        # Derived before data_hash so that tx_hash itself is covered by the hash chain.
        tx_hash = "0x" + compute_sha256(
            f"{event_name}:{reference}:{timestamp}:{secrets.token_hex(8)}"
        )
        fields = {
            "block_number": block_number,
            "previous_hash": previous_hash,
            "event_name": event_name,
            "claim_number": reference,
            "channel_name": settings.FABRIC_CHANNEL_NAME,
            "endorser_msp": endorser_msp,
            "status": "VALID",
            "tx_hash": tx_hash,
            "timestamp": timestamp,
            "payload_json": payload_json,
        }
        data_hash = _data_hash_from_fields(fields)
        block_hash = _block_hash_from_fields(fields, data_hash)
        chain_mac = _chain_mac_from_fields(fields, data_hash, block_hash)

        block = BlockchainBlockRecord(
            block_number=block_number,
            tx_hash=tx_hash,
            channel_name=settings.FABRIC_CHANNEL_NAME,
            event_name=event_name,
            claim_number=reference,
            endorser_msp=endorser_msp,
            status="VALID",
            timestamp=timestamp,
            previous_hash=previous_hash,
            data_hash=data_hash,
            block_hash=block_hash,
            chain_mac=chain_mac,
            payload_json=payload_json,
        )
        savepoint = db.begin_nested()
        try:
            db.add(block)
            db.flush()
            savepoint.commit()
            return block
        except IntegrityError as exc:
            savepoint.rollback()
            last_error = exc
    raise RuntimeError(f"Could not allocate a ledger block after {max_attempts} attempts") from last_error


def verify_ledger_chain(db: Session) -> Dict[str, Any]:
    """Walks the chain from its first hashed block to the tip and re-derives every hash and MAC."""
    blocks = (
        db.query(BlockchainBlockRecord)
        .filter(BlockchainBlockRecord.block_hash.isnot(None))
        .order_by(BlockchainBlockRecord.block_number.asc())
        .all()
    )
    # Rows written before hashing existed have no block_hash. Rows written by the old
    # hash-only code do have a block_hash but no MAC: neither can be trusted today.
    unchained_count = (
        db.query(func.count(BlockchainBlockRecord.id))
        .filter(BlockchainBlockRecord.block_hash.is_(None))
        .scalar()
    ) or 0
    chained_without_mac_count = (
        db.query(func.count(BlockchainBlockRecord.id))
        .filter(
            and_(
                BlockchainBlockRecord.block_hash.isnot(None),
                or_(BlockchainBlockRecord.chain_mac.is_(None), BlockchainBlockRecord.chain_mac == ""),
            )
        )
        .scalar()
    ) or 0
    legacy_count = int(unchained_count) + int(chained_without_mac_count)

    result: Dict[str, Any] = {
        "valid": True,
        "blocks_checked": len(blocks),
        "legacy_unchained_blocks": legacy_count,
        "tip_block_number": blocks[-1].block_number if blocks else None,
        "tip_block_hash": blocks[-1].block_hash if blocks else None,
        "first_invalid_block": None,
        "message": "",
    }

    expected_previous = GENESIS_PREVIOUS_HASH
    for block in blocks:
        fields = _fields_from_block(block)
        problem = None
        if not block.chain_mac:
            problem = "block has no keyed chain MAC (legacy hash-only block)"
        elif block.previous_hash != expected_previous:
            problem = "previous-hash pointer does not match the preceding block"
        elif _data_hash_from_fields(fields) != block.data_hash:
            problem = "block metadata or payload was modified (canonical data hash mismatch)"
        elif _block_hash_from_fields(fields, block.data_hash) != block.block_hash:
            problem = "block header hash mismatch"
        elif not hmac.compare_digest(
            _chain_mac_from_fields(fields, block.data_hash, block.block_hash), block.chain_mac
        ):
            problem = "chain MAC mismatch (secret-keyed authentication failed)"
        if problem:
            result.update(
                valid=False,
                first_invalid_block=block.block_number,
                message=f"Tampering detected at block #{block.block_number}: {problem}.",
            )
            return result
        expected_previous = block.block_hash

    result["message"] = (
        f"Ledger integrity verified: {len(blocks)} authenticated hash-chained block(s) "
        "re-derived from genesis to tip."
        if blocks
        else "Ledger is empty: no hash-chained blocks recorded yet."
    )
    return result
