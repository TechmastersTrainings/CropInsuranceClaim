from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from backend.app.core.ledger import verify_ledger_chain
from backend.app.db.session import get_db
from backend.app.models.audit import BlockchainBlockRecord
from backend.app.models.user import User
from backend.app.schemas.audit import BlockResponse, LedgerVerificationResponse
from backend.app.api.deps import get_current_user

router = APIRouter(tags=["Blockchain Audit Ledger"])


@router.get("/blockchain/blocks", response_model=List[BlockResponse])
def get_blocks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieves hash-chained ledger blocks (newest first)."""
    return db.query(BlockchainBlockRecord).order_by(BlockchainBlockRecord.block_number.desc()).limit(500).all()


@router.get("/blockchain/verify", response_model=LedgerVerificationResponse)
def verify_ledger(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Re-derives every block hash from genesis to tip and reports the first tampered block, if any."""
    return verify_ledger_chain(db)


@router.get("/blockchain/tx/{tx_hash}", response_model=BlockResponse)
def get_tx(
    tx_hash: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Looks up the block that recorded a specific transaction hash."""
    block = db.query(BlockchainBlockRecord).filter(BlockchainBlockRecord.tx_hash == tx_hash).first()
    if not block:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found in ledger")
    return block
