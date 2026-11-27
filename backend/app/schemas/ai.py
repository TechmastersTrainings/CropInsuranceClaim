from typing import Optional, List, Dict, Any
from pydantic import BaseModel


class AIAssessClaimRequest(BaseModel):
    claimed_cause: Optional[str] = None
    crop_cycle_day: Optional[int] = 60
    canopy_green_index: Optional[float] = None
    foliage_wilting_index: Optional[float] = None


class AIAssessmentResponse(BaseModel):
    claim_id: int
    claim_number: str
    crop_name: str
    damage_category: str
    severity_level: str
    estimated_loss_percentage: float
    recommended_payout_percentage: float
    confidence_score: float
    weather_correlation_score: float
    anomaly_detected: bool
    anomaly_score: float
    inconsistency_reasons: List[str] = []
    advisory_rationale: str
    canopy_indicators: Dict[str, float]
    environmental_telemetry_summary: Dict[str, float]


class CropLossEvaluationRequest(BaseModel):
    farm_plot_id: Optional[int] = None
    crop_name: Optional[str] = None
    sowing_date: Optional[str] = None
    crop_cycle_day: Optional[int] = None
    event_date: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    district: Optional[str] = None
    actual_yield_kg_per_acre: Optional[float] = None
    threshold_yield_kg_per_acre: Optional[float] = None
    canopy_green_index: Optional[float] = None
    sum_insured: Optional[float] = None
    deductible_pct: Optional[float] = None
    fetch_live_weather: bool = True


class CropLossEvaluationResponse(BaseModel):
    claim_id: Optional[int] = None
    claim_number: Optional[str] = None
    crop_name: str
    crop_cycle_day: int
    stage_name: str
    stage_vulnerability: float
    rainfall_loss_pct: float
    drought_loss_pct: float
    heat_loss_pct: float
    yield_shortfall_loss_pct: float
    overall_loss_pct: float
    primary_cause: str
    trigger_breached: bool
    trigger_reasons: List[str] = []
    weather_summary: Dict[str, Any]
    yield_evaluation: Dict[str, Any]
    payout_summary: Dict[str, Any]
    advisory_summary: str
