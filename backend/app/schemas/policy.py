from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel


class PolicyCreate(BaseModel):
    policy_code: str
    title: str
    underwriter_name: str
    license_number: str
    crop_name: str
    season: str
    premium_per_acre: float
    coverage_per_acre: float
    trigger_parameter: str
    deductible_percent: float = 5.0
    valid_until: Optional[str] = "2026-12-31"


class PolicyUpdate(BaseModel):
    policy_code: Optional[str] = None
    title: Optional[str] = None
    underwriter_name: Optional[str] = None
    license_number: Optional[str] = None
    crop_name: Optional[str] = None
    season: Optional[str] = None
    premium_per_acre: Optional[float] = None
    coverage_per_acre: Optional[float] = None
    trigger_parameter: Optional[str] = None
    deductible_percent: Optional[float] = None
    valid_until: Optional[str] = None
    is_active: Optional[bool] = None


class PolicyResponse(PolicyCreate):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class EnrollmentCreate(BaseModel):
    farm_plot_id: int
    policy_id: int


class EnrollmentDocumentResponse(BaseModel):
    id: int
    enrollment_id: int
    document_type: str
    filename: str
    sha256_hash: str
    file_size_bytes: int
    verified_status: str
    uploaded_at: datetime

    class Config:
        from_attributes = True


class EnrollmentVerificationUpdate(BaseModel):
    enrollment_status: str = "ACTIVE"
    document_status: str = "VERIFIED"
    remarks: Optional[str] = None


class EnrollmentResponse(BaseModel):
    id: int
    farmer_id: int
    farm_plot_id: int
    policy_id: int
    premium_paid: float
    coverage_amount: float
    blockchain_tx_hash: Optional[str] = None
    status: str
    enrolled_at: datetime
    documents: List[EnrollmentDocumentResponse] = []

    class Config:
        from_attributes = True


class RelationshipClaimBrief(BaseModel):
    id: int
    claim_number: str
    status: str
    claimed_amount: float
    approved_amount: float
    damage_event_date: str


class FarmerInsuranceRelationshipItem(BaseModel):
    enrollment_id: int
    status: str
    enrolled_at: datetime
    premium_paid: float
    coverage_amount: float
    blockchain_tx_hash: Optional[str] = None
    farmer_id: int
    farmer_name: str
    farmer_email: str
    farmer_phone: Optional[str] = None
    farmer_aadhaar_masked: Optional[str] = None
    farm_plot_id: int
    farm_name: str
    survey_number: str
    area_acres: float
    village: str
    district: str
    state: str
    active_crop: str
    policy_id: int
    policy_code: str
    policy_title: str
    underwriter_name: str
    license_number: str
    season: str
    deductible_percent: float
    documents: List[EnrollmentDocumentResponse] = []
    claims: List[RelationshipClaimBrief] = []


class FarmerInsuranceRelationshipSummary(BaseModel):
    total_enrollments: int
    total_farmers: int
    total_insured_acres: float
    total_coverage_amount: float
    total_premium_collected: float
    total_documents: int
    relationships: List[FarmerInsuranceRelationshipItem] = []
