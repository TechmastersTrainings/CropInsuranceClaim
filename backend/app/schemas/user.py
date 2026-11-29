import re
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, model_validator
from backend.app.models.user import UserRole


def normalize_phone_digits(phone: Optional[str]) -> str:
    """Extracts the normalized 10-digit Indian mobile number from user input when possible."""
    if not phone:
        return ""
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits


class UserLogin(BaseModel):
    email: Optional[str] = None
    identifier: Optional[str] = None
    password: str

    @model_validator(mode="after")
    def validate_identifier_present(self):
        if not (self.identifier or self.email):
            raise ValueError("Either email or mobile number identifier is required.")
        return self

    @property
    def login_identifier(self) -> str:
        return (self.identifier or self.email or "").strip()


class UserRegister(BaseModel):
    email: Optional[EmailStr] = None
    full_name: str
    password: str
    role: UserRole = UserRole.FARMER
    phone: Optional[str] = None
    aadhaar_masked: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None

    @model_validator(mode="after")
    def validate_contact_identity(self):
        phone_digits = normalize_phone_digits(self.phone)
        if not self.email and len(phone_digits) < 10:
            raise ValueError("Provide a valid email address or a 10-digit mobile number.")
        return self


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: UserRole
    phone: Optional[str] = None
    aadhaar_masked: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class AdminUserCreate(BaseModel):
    """Administrator-provisioned account (any role, including INSURER / ADMIN / AUDITOR)."""
    email: EmailStr
    full_name: str
    password: str
    role: UserRole
    phone: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
