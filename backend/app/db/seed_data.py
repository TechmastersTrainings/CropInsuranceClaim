import logging

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.core.security import get_password_hash
from backend.app.models.user import User, UserRole

logger = logging.getLogger("uvicorn.error")

# The only account that is ever bootstrapped automatically. No demo users, crops, policies,
# plots, devices, claims, telemetry or ledger rows are created: all of that data must be
# added by real users through the application.
BOOTSTRAP_ADMIN_EMAIL = "techmastersinnovations@gmail.com"
BOOTSTRAP_ADMIN_PASSWORD = "Fri10Feb@2023"
BOOTSTRAP_ADMIN_NAME = "System Administrator"


def seed_admin_user(db: Session) -> int:
    """Create the single bootstrap administrator if it does not exist yet.

    Idempotent and concurrency-safe: several uvicorn workers may call it at startup.
    Returns the number of users created.
    """
    existing = db.query(User).filter(User.email == BOOTSTRAP_ADMIN_EMAIL).first()
    if existing:
        changed = False
        if existing.role != UserRole.ADMIN:
            existing.role = UserRole.ADMIN
            changed = True
        if not existing.is_active:
            existing.is_active = True
            changed = True
        if changed:
            try:
                db.commit()
            except IntegrityError:
                db.rollback()
        return 0

    db.add(User(
        email=BOOTSTRAP_ADMIN_EMAIL,
        full_name=BOOTSTRAP_ADMIN_NAME,
        hashed_password=get_password_hash(BOOTSTRAP_ADMIN_PASSWORD),
        role=UserRole.ADMIN,
        is_active=True,
    ))
    try:
        db.commit()
    except IntegrityError:
        # Another worker bootstrapped the same account concurrently.
        db.rollback()
        return 0

    logger.warning(
        "Bootstrap administrator %s created with the default password. "
        "Change it immediately after first login.",
        BOOTSTRAP_ADMIN_EMAIL,
    )
    return 1
