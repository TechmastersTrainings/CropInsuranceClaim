"""Regression tests for the secret-keyed, metadata-covering database audit ledger."""
from backend.app.core.ledger import (
    _block_hash_from_fields,
    _chain_mac_from_fields,
    _data_hash_from_fields,
    _fields_from_block,
    _serialize_payload,
    append_ledger_block,
    verify_ledger_chain,
)
from backend.app.core.config import settings

SNAPSHOT_FIELDS = (
    "previous_hash", "data_hash", "block_hash", "chain_mac", "event_name",
    "claim_number", "channel_name", "endorser_msp", "status", "tx_hash",
    "timestamp", "payload_json",
)


def _append(db, event_name, reference, **payload):
    block = append_ledger_block(db, event_name, reference, payload)
    db.commit()
    return block


def _snapshot(block):
    return {name: getattr(block, name) for name in SNAPSHOT_FIELDS}


def _restore(block, snapshot):
    for name, value in snapshot.items():
        setattr(block, name, value)


def _rewire(db, block, *, payload=None, claim_number=None, secret=settings.SECRET_KEY):
    """Simulate a DB writer recomputing every public hash (and possibly the MAC)."""
    if payload is not None:
        block.payload_json = _serialize_payload(payload)
    if claim_number is not None:
        block.claim_number = claim_number
    fields = _fields_from_block(block)
    block.data_hash = _data_hash_from_fields(fields)
    block.block_hash = _block_hash_from_fields(fields, block.data_hash)
    block.chain_mac = _chain_mac_from_fields(
        fields, block.data_hash, block.block_hash, secret=secret
    )
    db.commit()


def test_normal_verification_passes_with_authenticated_chained_blocks(db_session):
    first = _append(db_session, "HMAC_OK_FIRST", "HMAC-OK-1", amount=100.0)
    second = _append(db_session, "HMAC_OK_SECOND", "HMAC-OK-2", amount=200.0)

    assert len(first.chain_mac or "") == 64
    assert len(second.chain_mac or "") == 64
    assert second.previous_hash == first.block_hash

    result = verify_ledger_chain(db_session)
    assert result["valid"] is True
    assert result["first_invalid_block"] is None
    assert result["blocks_checked"] >= 2
    assert result["tip_block_number"] == second.block_number
    # The two seed blocks from conftest.py predate chaining and are counted, not rejected.
    assert result["legacy_unchained_blocks"] >= 2


def test_metadata_tampering_is_detected_even_when_payload_is_unchanged(db_session):
    block = _append(db_session, "HMAC_META", "HMAC-META-1", amount=500.0)
    snapshot = _snapshot(block)
    try:
        block.event_name = "HMAC_META_FORGED"
        block.claim_number = "HMAC-META-FORGERY"
        block.channel_name = "forgedchannel"
        block.endorser_msp = "AttackerMSP"
        block.status = "FORGED"
        block.tx_hash = "0x" + "f" * 64
        db_session.commit()

        result = verify_ledger_chain(db_session)
        assert result["valid"] is False
        assert result["first_invalid_block"] == block.block_number
        assert "canonical data hash mismatch" in result["message"]
    finally:
        _restore(block, snapshot)
        db_session.commit()

    assert verify_ledger_chain(db_session)["valid"] is True


def test_chain_mac_tampering_is_detected(db_session):
    block = _append(db_session, "HMAC_MAC", "HMAC-MAC-1", amount=750.0)
    snapshot = _snapshot(block)
    try:
        original = block.chain_mac
        block.chain_mac = ("0" if original[0] != "0" else "1") + original[1:]
        db_session.commit()

        result = verify_ledger_chain(db_session)
        assert result["valid"] is False
        assert result["first_invalid_block"] == block.block_number
        assert "chain MAC mismatch" in result["message"]
    finally:
        _restore(block, snapshot)
        db_session.commit()

    assert verify_ledger_chain(db_session)["valid"] is True


def test_recomputing_full_chain_without_secret_is_detected(db_session):
    blocks = [
        _append(db_session, "HMAC_RECOMPUTE", f"HMAC-REC-{i}", amount=1000.0 + i, marker="original")
        for i in range(2)
    ]
    snapshots = [_snapshot(block) for block in blocks]
    try:
        for block in blocks:
            # A DB writer can recompute SHA-256 hashes after editing any column, but
            # cannot produce a valid chain_mac without settings.SECRET_KEY.
            _rewire(
                db_session,
                block,
                payload={"amount": 999999.0, "marker": "forged"},
                claim_number="HMAC-FORGED",
                secret="an-attacker-guessed-secret-not-the-app-key",
            )

        result = verify_ledger_chain(db_session)
        assert result["valid"] is False
        assert result["first_invalid_block"] == blocks[0].block_number
        assert "chain MAC" in result["message"]
    finally:
        for block, snapshot in zip(blocks, snapshots):
            _restore(block, snapshot)
        db_session.commit()

    assert verify_ledger_chain(db_session)["valid"] is True


def test_chained_block_without_mac_is_reported_as_legacy_and_invalid(db_session):
    block = _append(db_session, "HMAC_LEGACY", "HMAC-LEGACY-1", amount=25.0)
    snapshot = _snapshot(block)
    try:
        block.chain_mac = None
        db_session.commit()

        result = verify_ledger_chain(db_session)
        assert result["valid"] is False
        assert result["first_invalid_block"] == block.block_number
        assert "no keyed chain MAC" in result["message"]
        assert result["legacy_unchained_blocks"] >= 3
    finally:
        _restore(block, snapshot)
        db_session.commit()

    assert verify_ledger_chain(db_session)["valid"] is True
