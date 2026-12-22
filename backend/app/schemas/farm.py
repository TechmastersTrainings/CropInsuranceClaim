from typing import Optional
from datetime import datetime
from pydantic import BaseModel, Field


class FarmCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    survey_number: str = Field(min_length=1, max_length=100)
    area_acres: float = Field(gt=0, le=10_000)
    village: str
    taluk: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    soil_type: Optional[str] = None
    irrigation_type: Optional[str] = None
    active_crop_name: Optional[str] = None


class FarmUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    survey_number: Optional[str] = Field(default=None, min_length=1, max_length=100)
    area_acres: Optional[float] = Field(default=None, gt=0, le=10_000)
    village: Optional[str] = None
    taluk: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    soil_type: Optional[str] = None
    irrigation_type: Optional[str] = None
    active_crop_name: Optional[str] = None


class FarmResponse(FarmCreate):
    id: int
    farmer_id: int
    document_ref: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
