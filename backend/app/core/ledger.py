"""Persistent SHA-256 hash-chained audit ledger.

Every claim, enrollment and settlement event is appended as a block whose header hash covers
(block_number, previous_hash, data_hash, timestamp). Altering any stored payload, or deleting
or reordering blocks, breaks the chain and is reported by verify_ledger_chain().

This is the platform's off-chain mirror of the Hyperledger Fabric channel: the hashing scheme
is the same one used by blockchain/client/gateway.py, so block hashes can be cross-checked
against the Fabric gateway once a live network is connected.
"""
import json
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.models.audit import BlockchainBlockRecord
from blockchain.client.gateway import compute_sha256

GENESIS_PREVIOUS_HASH = "0x" + "0" * 64
DEFAULT_ENDORSERS = "Org1MSP, Org2MSP"


def _serialize_payload(payload: Dict[str, Any]) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)


def _header_hash(block_number: int, previous_hash: str, data_hash: str, timestamp: str) -> str:
    return "0x" + compute_sha256(f"{block_number}:{previous_hash}:{data_hash}:{timestamp}")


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
    """Appends a hash-chained block inside the caller's transaction and returns it (flushed, not committed).

    Block numbers are allocated as max(existing)+1. Concurrent writers that race for the same
    number hit the unique constraint; the losing writer retries inside a SAVEPOINT.
    """
    payload_json = _serialize_payload(payload)
    data_hash = compute_sha256(payload_json)

    last_error: Optional[Exception] = None
    for _ in range(max_attempts):
        max_number = db.query(func.max(BlockchainBlockRecord.block_number)).scalar()
        block_number = (max_number or 0) + 1
        tip = _chain_tip(db)
        previous_hash = tip.block_hash if tip is not None else GENESIS_PREVIOUS_HASH
        timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S.%f UTC")
        block_hash = _header_hash(block_number, previous_hash, data_hash, timestamp)
        tx_hash = "0x" + compute_sha256(f"{event_name}:{reference}:{block_hash}:{secrets.token_hex(8)}")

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
    """Walks the chain from its first hashed block to the tip and re-derives every hash."""
    blocks = (
        db.query(BlockchainBlockRecord)
        .filter(BlockchainBlockRecord.block_hash.isnot(None))
        .order_by(BlockchainBlockRecord.block_number.asc())
        .all()
    )
    legacy_count = (
        db.query(func.count(BlockchainBlockRecord.id))
        .filter(BlockchainBlockRecord.block_hash.is_(None))
        .scalar()
    ) or 0

    result: Dict[str, Any] = {
        "valid": True,
        "blocks_checked": len(blocks),
        "legacy_unchained_blocks": int(legacy_count),
        "tip_block_number": blocks[-1].block_number if blocks else None,
        "tip_block_hash": blocks[-1].block_hash if blocks else None,
        "first_invalid_block": None,
        "message": "",
    }

    expected_previous = GENESIS_PREVIOUS_HASH
    for block in blocks:
        problem = None
        if block.previous_hash != expected_previous:
            problem = "previous-hash pointer does not match the preceding block"
        elif compute_sha256(block.payload_json or "") != block.data_hash:
            problem = "payload was modified after it was anchored (data hash mismatch)"
        elif _header_hash(block.block_number, block.previous_hash, block.data_hash, block.timestamp) != block.block_hash:
            problem = "block header hash mismatch"
        if problem:
            result.update(
                valid=False,
                first_invalid_block=block.block_number,
                message=f"Tampering detected at block #{block.block_number}: {problem}.",
            )
            return result
        expected_previous = block.block_hash

    result["message"] = (
        f"Ledger integrity verified: {len(blocks)} hash-chained block(s) re-derived from genesis to tip."
        if blocks
        else "Ledger is empty: no hash-chained blocks recorded yet."
    )
    return result
