from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from backend.app.db.session import get_db
from backend.app.models.user import User
from backend.app.models.crop import CropRegistry
from backend.app.models.policy import InsurancePolicy
from backend.app.core.security import get_password_hash
from backend.app.models.audit import AuditLog
from backend.app.schemas.user import UserResponse, AdminUserCreate
from backend.app.schemas.crop import CropCreate, CropResponse
from backend.app.schemas.policy import PolicyCreate, PolicyResponse
from backend.app.api.deps import require_admin

router = APIRouter(prefix="/admin", tags=["System Administration"])


@router.post("/crops", response_model=CropResponse, status_code=status.HTTP_201_CREATED)
def add_crop_config(
    crop_in: CropCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """Section 5: Provisions new crop varieties and agronomic parameters into the registry."""
    existing = db.query(CropRegistry).filter(CropRegistry.crop_code == crop_in.crop_code).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Crop code already exists")
        
    crop = CropRegistry(
        crop_code=crop_in.crop_code,
        name=crop_in.name,
        season=crop_in.season,
        cycle_days=crop_in.cycle_days,
        min_temp=crop_in.min_temp,
        max_temp=crop_in.max_temp,
        min_rain=crop_in.min_rain,
        soil_type=crop_in.soil_type,
        moisture_threshold=crop_in.moisture_threshold,
        is_active=True
    )
    db.add(crop)
    db.commit()
    db.refresh(crop)
    return crop


@router.post("/policies", response_model=PolicyResponse, status_code=status.HTTP_201_CREATED)
def publish_policy_template(
    pol_in: PolicyCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """Publishes a new underwritten parametric insurance policy."""
    if db.query(InsurancePolicy).filter(InsurancePolicy.policy_code == pol_in.policy_code).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Policy code already exists")
    if not (0 <= pol_in.deductible_percent < 100):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="deductible_percent must be in [0, 100)")
    policy = InsurancePolicy(
        policy_code=pol_in.policy_code,
        title=pol_in.title,
        underwriter_name=pol_in.underwriter_name,
        license_number=pol_in.license_number,
        crop_name=pol_in.crop_name,
        season=pol_in.season,
        premium_per_acre=pol_in.premium_per_acre,
        coverage_per_acre=pol_in.coverage_per_acre,
        trigger_parameter=pol_in.trigger_parameter,
        deductible_percent=pol_in.deductible_percent,
        valid_until=pol_in.valid_until,
        is_active=True
    )
    db.add(policy)
    db.commit()
    db.refresh(policy)
    return policy


@router.get("/users", response_model=List[UserResponse])
def get_all_users(
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """Lists all registered platform users for access auditing."""
    return db.query(User).order_by(User.id.asc()).all()


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def provision_user(
    user_in: AdminUserCreate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """Provisions an account of any role (the only way to create INSURER / ADMIN / AUDITOR users)."""
    if db.query(User).filter(User.email == str(user_in.email)).first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A user with this email address already exists.")
    if len(user_in.password) < 8:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Password must be at least 8 characters.")
    user = User(
        email=str(user_in.email),
        full_name=user_in.full_name,
        hashed_password=get_password_hash(user_in.password),
        role=user_in.role,
        phone=user_in.phone,
        district=user_in.district,
        state=user_in.state,
        is_active=True,
    )
    db.add(user)
    db.add(AuditLog(
        actor_email=current_user.email,
        actor_role=current_user.role.value,
        action=f"Provisioned {user_in.role.value} account",
        target_entity=str(user_in.email),
    ))
    db.commit()
    db.refresh(user)
    return user
