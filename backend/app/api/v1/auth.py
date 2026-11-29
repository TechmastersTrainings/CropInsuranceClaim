from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from backend.app.core.config import settings
from backend.app.core.security import verify_password, get_password_hash, create_access_token
from backend.app.db.session import get_db
from backend.app.models.user import User, UserRole
from backend.app.schemas.user import (
    UserRegister,
    UserLogin,
    UserResponse,
    TokenResponse,
    normalize_phone_digits,
)
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _find_user_by_phone(db: Session, phone_digits: str) -> Optional[User]:
    """Looks up a user matching a normalized 10-digit mobile number."""
    if len(phone_digits) < 10:
        return None
    for candidate in db.query(User).filter(User.phone.isnot(None)).all():
        if normalize_phone_digits(candidate.phone) == phone_digits:
            return candidate
    return None


def _find_user_by_identifier(db: Session, identifier: str) -> Optional[User]:
    """Finds a user by email address or normalized mobile phone number."""
    cleaned = identifier.strip()
    user = db.query(User).filter(User.email == cleaned).first()
    if user:
        return user

    phone_digits = normalize_phone_digits(cleaned)
    if len(phone_digits) >= 10:
        synthetic_email = f"farmer.{phone_digits}@voice.agrishield.local"
        user = db.query(User).filter(User.email == synthetic_email).first()
        if user:
            return user
        return _find_user_by_phone(db, phone_digits)
    return None


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(user_in: UserRegister, db: Session = Depends(get_db)):
    """Registers a new platform user by email or mobile phone (including voice registration).

    Public self-registration creates FARMER accounts only; insurer, admin and auditor accounts
    are provisioned by an administrator via POST /admin/users.
    """
    if user_in.role != UserRole.FARMER and not settings.ALLOW_PRIVILEGED_SELF_REGISTRATION:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Self-registration as {user_in.role.value} is not permitted. "
                "Institutional accounts are provisioned by a system administrator."
            ),
        )
    if len(user_in.password) < 6:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Password must be at least 6 characters.")
    phone_digits = normalize_phone_digits(user_in.phone)
    resolved_email = (
        str(user_in.email)
        if user_in.email
        else f"farmer.{phone_digits}@voice.agrishield.local"
    )

    if len(phone_digits) >= 10 and _find_user_by_phone(db, phone_digits):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this mobile number already exists."
        )

    existing_user = db.query(User).filter(User.email == resolved_email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists."
        )

    formatted_phone = phone_digits if (not user_in.email and len(phone_digits) >= 10) else user_in.phone

    new_user = User(
        email=resolved_email,
        full_name=user_in.full_name,
        hashed_password=get_password_hash(user_in.password),
        role=user_in.role,
        phone=formatted_phone,
        aadhaar_masked=user_in.aadhaar_masked,
        district=user_in.district,
        state=user_in.state,
        is_active=True
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user


@router.post("/login", response_model=TokenResponse)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """Authenticates user via standard OAuth2 password credentials; returns signed JWT token."""
    user = _find_user_by_identifier(db, form_data.username)
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User account is inactive")
        
    access_token = create_access_token(subject=user.id, role=user.role.value)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@router.post("/login-json", response_model=TokenResponse)
def login_json(credentials: UserLogin, db: Session = Depends(get_db)):
    """Alternative JSON-payload authentication endpoint accepting email or mobile number."""
    user = _find_user_by_identifier(db, credentials.login_identifier)
    if not user or not verify_password(credentials.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User account is inactive")

    access_token = create_access_token(subject=user.id, role=user.role.value)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    """Retrieves profile of the currently authenticated user."""
    return current_user
