from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from backend.app.db.session import get_db
from backend.app.models.user import User, UserRole
from backend.app.models.farm import FarmPlot
from backend.app.models.crop import CropRegistry
from backend.app.schemas.farm import FarmCreate, FarmUpdate, FarmResponse
from backend.app.schemas.crop import CropResponse
from backend.app.api.deps import get_current_user, require_farmer

router = APIRouter(tags=["Farms & Crops"])


@router.get("/farms", response_model=List[FarmResponse])
def get_farms(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieves farm plots. Farmers access their own plots; Insurers and Admins access all registered plots."""
    if current_user.role in [UserRole.INSURER, UserRole.ADMIN, UserRole.AUDITOR]:
        return db.query(FarmPlot).order_by(FarmPlot.id.desc()).all()
    return db.query(FarmPlot).filter(FarmPlot.farmer_id == current_user.id).order_by(FarmPlot.id.desc()).all()


@router.post("/farms", response_model=FarmResponse, status_code=status.HTTP_201_CREATED)
def create_farm(
    farm_in: FarmCreate,
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db)
):
    """Registers a new farm plot linked to the authenticated farmer."""
    # Empty / missing optional fields fall back to the column defaults instead of NULL,
    # so downstream relationship views (which require district/state/crop) never break.
    required = {"name", "survey_number", "area_acres", "village"}
    values = {
        k: v for k, v in farm_in.model_dump().items()
        if k in required or (v is not None and not (isinstance(v, str) and not v.strip()))
    }
    new_farm = FarmPlot(farmer_id=current_user.id, **values)
    db.add(new_farm)
    db.commit()
    db.refresh(new_farm)
    return new_farm


@router.get("/farms/{farm_id}", response_model=FarmResponse)
def get_farm_by_id(
    farm_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieves a single farm plot by identifier with tenant ownership enforcement."""
    farm = db.query(FarmPlot).filter(FarmPlot.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm plot not found")
    if current_user.role == UserRole.FARMER and farm.farmer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access to other farmer's plot forbidden")
    return farm


@router.patch("/farms/{farm_id}", response_model=FarmResponse)
@router.put("/farms/{farm_id}", response_model=FarmResponse)
def update_farm(
    farm_id: int,
    farm_in: FarmUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Updates an existing farm plot (including linking or changing its active crop)."""
    farm = db.query(FarmPlot).filter(FarmPlot.id == farm_id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm plot not found")
    if current_user.role == UserRole.FARMER and farm.farmer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access to other farmer's plot forbidden")

    updates = farm_in.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if value is not None and not (isinstance(value, str) and not value.strip()):
            setattr(farm, field, value.strip() if isinstance(value, str) else value)

    db.commit()
    db.refresh(farm)
    return farm


@router.get("/crops", response_model=List[CropResponse])
def get_crops(db: Session = Depends(get_db)):
    """Retrieves all active crops from the multi-crop agronomic registry."""
    return db.query(CropRegistry).filter(CropRegistry.is_active == True).order_by(CropRegistry.id.asc()).all()


@router.get("/crops/{crop_name}/agronomic-profile")
def get_crop_agronomic_profile(crop_name: str):
    """Retrieves agronomic stage vulnerability and parametric trigger thresholds for the specified crop."""
    from backend.app.core.agronomic_rules import get_crop_profile
    return get_crop_profile(crop_name)

