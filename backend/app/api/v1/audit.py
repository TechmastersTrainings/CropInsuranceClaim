from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session
from backend.app.db.session import get_db
from backend.app.models.user import User
from backend.app.models.audit import AuditLog, Notification
from backend.app.schemas.audit import AuditLogResponse, NotificationResponse
from backend.app.api.deps import get_current_user, require_auditor

router = APIRouter(tags=["Audit & Notifications"])


@router.get("/audit/logs", response_model=List[AuditLogResponse])
def get_audit_logs(
    limit: int = Query(default=100, ge=1, le=1000),
    actor_email: Optional[str] = None,
    current_user: User = Depends(require_auditor),
    db: Session = Depends(get_db)
):
    """Retrieves system audit records (auditors and administrators only)."""
    query = db.query(AuditLog)
    if actor_email:
        query = query.filter(AuditLog.actor_email.ilike(f"%{actor_email}%"))
    return query.order_by(AuditLog.id.desc()).limit(limit).all()


def _visible_notifications(db: Session, user: User):
    return db.query(Notification).filter(
        or_(Notification.recipient_role == "ALL", Notification.recipient_role == user.role.value)
    )


@router.get("/notifications", response_model=List[NotificationResponse])
def get_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieves notices addressed to the caller's role (or to everyone)."""
    return _visible_notifications(db, current_user).order_by(Notification.id.desc()).limit(30).all()


@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Marks a notification alert as read."""
    notif = _visible_notifications(db, current_user).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    notif.is_read = True
    db.commit()
    return {"status": "success"}
