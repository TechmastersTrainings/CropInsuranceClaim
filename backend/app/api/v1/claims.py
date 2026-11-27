import secrets
import hashlib
from typing import List, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from sqlalchemy.orm import Session
from backend.app.db.session import get_db
from backend.app.models.user import User, UserRole
from backend.app.models.farm import FarmPlot
from backend.app.models.policy import InsurancePolicy
from backend.app.models.claim import Claim, ClaimStatus, ClaimEvidence, ClaimStateTransition
from backend.app.models.audit import AuditLog, BlockchainBlockRecord
from backend.app.schemas.claim import ClaimCreate, ClaimResponse, ClaimTransitionRequest, EvidenceResponse
from backend.app.api.deps import get_current_user, require_insurer

from backend.app.models.telemetry import SensorReading
from backend.app.schemas.ai import (
    AIAssessmentResponse,
    AIAssessClaimRequest,
    CropLossEvaluationRequest,
    CropLossEvaluationResponse,
)
from ai.inference.predictor import CropDamagePredictor
from backend.app.core.storage import save_uploaded_document
from backend.app.core.state_machine import ClaimStateMachine
from backend.app.core.agronomic_rules import (
    DEFAULT_THRESHOLD_YIELD_KG_PER_ACRE,
    calculate_comprehensive_crop_loss,
    compute_cycle_day,
    evaluate_parametric_payout,
    get_crop_profile,
)
from backend.app.core.weather_oracle import (
    fetch_open_meteo_window,
    fuse_weather_and_iot,
    resolve_coordinates,
)

router = APIRouter(tags=["Claims Management"])


@router.post("/claims", response_model=ClaimResponse, status_code=status.HTTP_201_CREATED)
def submit_claim(
    claim_in: ClaimCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Submits a new parametric crop claim and registers initial submission state."""
    farm = db.query(FarmPlot).filter(FarmPlot.id == claim_in.farm_plot_id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target farm plot not found")
    if current_user.role == UserRole.FARMER and farm.farmer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot submit claim for land you do not cultivate")
        
    policy = db.query(InsurancePolicy).filter(InsurancePolicy.id == claim_in.policy_id).first()
    if not policy:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Referenced policy not found")
        
    random_id = secrets.randbelow(900) + 100
    claim_num = f"CLM-2026-{random_id}"
    tx_hash = f"0x{secrets.token_hex(32)}"
    
    # Calculate real AI assessment based on environmental telemetry and agronomic conditions
    recent_readings = (
        db.query(SensorReading)
        .filter(SensorReading.farm_plot_id == farm.id)
        .order_by(SensorReading.recorded_at.desc())
        .limit(24)
        .all()
    )
    readings_data = [
        {"temperature": r.temperature, "moisture": r.moisture, "humidity": r.humidity, "rainfall": r.rainfall}
        for r in recent_readings
    ]
    
    predictor = CropDamagePredictor()
    ai_assessment = predictor.assess_claim(
        crop_name=farm.active_crop_name if farm else "Cotton",
        crop_cycle_day=60,
        telemetry_readings=readings_data if readings_data else None,
        claimed_cause=claim_in.damage_reason,
        claimed_loss_percentage=None
    )
    
    new_claim = Claim(
        claim_number=claim_num,
        farmer_id=current_user.id,
        farm_plot_id=farm.id,
        policy_id=policy.id,
        claimed_amount=claim_in.claimed_amount,
        damage_reason=claim_in.damage_reason,
        damage_event_date=claim_in.damage_event_date,
        status=ClaimStatus.SUBMITTED,
        blockchain_tx_hash=tx_hash,
        ai_condition_indicator=ai_assessment["damage_category"],
        ai_loss_percentage=ai_assessment["estimated_loss_percentage"],
        weather_correlation_score=ai_assessment["weather_correlation_score"],
        officer_remarks=f"{ai_assessment['advisory_rationale']} Awaiting officer review."
    )
    db.add(new_claim)
    db.flush()
    
    # Initial audit transition record
    transition = ClaimStateTransition(
        claim_id=new_claim.id,
        from_state="Draft",
        to_state="Submitted",
        actor_name=current_user.full_name,
        actor_role=current_user.role.value,
        remarks="Farmer submitted formal claim dossier",
        blockchain_block=10430
    )
    db.add(transition)
    
    # Log Blockchain transaction
    block = BlockchainBlockRecord(
        block_number=10430 + new_claim.id,
        tx_hash=tx_hash,
        channel_name="cropinsurancechannel",
        event_name="CLAIM_SUBMITTED",
        claim_number=claim_num,
        endorser_msp="Org1MSP, Org2MSP",
        status="VALID",
        timestamp=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    )
    db.add(block)
    
    # System audit log
    audit = AuditLog(
        actor_email=current_user.email,
        actor_role=current_user.role.value,
        action="Submitted New Claim",
        target_entity=claim_num,
        ip_address="127.0.0.1"
    )
    db.add(audit)
    
    db.commit()
    db.refresh(new_claim)
    return new_claim


@router.get("/claims", response_model=List[ClaimResponse])
def get_claims(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieves claims according to user role permissions."""
    if current_user.role in [UserRole.INSURER, UserRole.ADMIN, UserRole.AUDITOR]:
        return db.query(Claim).order_by(Claim.id.desc()).all()
    return db.query(Claim).filter(Claim.farmer_id == current_user.id).order_by(Claim.id.desc()).all()


@router.get("/claims/state-machine/graph")
def get_claim_lifecycle_graph():
    """Returns the complete directed graph of legal 10-state claim lifecycle transitions."""
    return ClaimStateMachine.get_full_graph()


@router.post("/claims/evaluate-parametric-payout")
def evaluate_payout_calculation(
    payload: dict,
    current_user: User = Depends(get_current_user)
):
    """Calculates legal PMFBY parametric entitlement given sum insured, loss percentage, and deductible."""
    sum_insured = float(payload.get("sum_insured", 0.0))
    loss_percentage = float(payload.get("loss_percentage", 0.0))
    deductible_pct = float(payload.get("deductible_pct", 10.0))
    return evaluate_parametric_payout(sum_insured, loss_percentage, deductible_pct)


@router.get("/claims/yield-benchmarks")
def get_yield_benchmarks():
    """Returns baseline threshold yield benchmarks (kg/acre) for all certified crops."""
    return DEFAULT_THRESHOLD_YIELD_KG_PER_ACRE


def _evaluate_weather_and_yield_for_plot(
    db: Session,
    req: CropLossEvaluationRequest,
    default_crop: str = "Cotton",
    default_sum_insured: float = 100000.0,
    default_deductible: float = 10.0,
    default_event_date: Optional[str] = None,
) -> dict:
    """Resolves farm telemetry + live Open-Meteo weather and computes multi-factor crop loss."""
    farm = None
    if req.farm_plot_id is not None:
        farm = db.query(FarmPlot).filter(FarmPlot.id == req.farm_plot_id).first()

    crop_name = req.crop_name or (farm.active_crop_name if farm and farm.active_crop_name else default_crop)
    event_date = req.event_date or default_event_date
    cycle_day = (
        req.crop_cycle_day
        if req.crop_cycle_day is not None
        else compute_cycle_day(req.sowing_date, event_date, fallback_day=65)
    )

    lat, lon = resolve_coordinates(
        latitude=req.latitude if req.latitude is not None else (farm.latitude if farm else None),
        longitude=req.longitude if req.longitude is not None else (farm.longitude if farm else None),
        district=req.district or (farm.district if farm else None),
    )

    iot_rows = []
    if farm is not None:
        iot_rows = (
            db.query(SensorReading)
            .filter(SensorReading.farm_plot_id == farm.id)
            .order_by(SensorReading.recorded_at.desc())
            .limit(48)
            .all()
        )
    iot_readings = [
        {
            "temperature": r.temperature,
            "moisture": r.moisture,
            "humidity": r.humidity,
            "rainfall": r.rainfall,
        }
        for r in iot_rows
    ]

    weather_data = (
        fetch_open_meteo_window(lat, lon, event_date_str=event_date)
        if req.fetch_live_weather
        else None
    )
    weather_summary = fuse_weather_and_iot(weather_data, iot_readings, lat, lon)

    loss_result = calculate_comprehensive_crop_loss(
        crop_name=crop_name,
        weather_metrics=weather_summary,
        crop_cycle_day=cycle_day,
        actual_yield_kg_per_acre=req.actual_yield_kg_per_acre,
        threshold_yield_kg_per_acre=req.threshold_yield_kg_per_acre,
        canopy_green_index=req.canopy_green_index,
        sum_insured=req.sum_insured if req.sum_insured is not None else default_sum_insured,
        deductible_pct=req.deductible_pct if req.deductible_pct is not None else default_deductible,
    )
    loss_result["weather_summary"] = weather_summary
    return loss_result


@router.post("/claims/evaluate-crop-loss", response_model=CropLossEvaluationResponse)
def evaluate_crop_loss_standalone(
    req: CropLossEvaluationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Evaluates rainfall, drought, heat stress, stage vulnerability, and yield shortfall."""
    return _evaluate_weather_and_yield_for_plot(db, req)


@router.post("/claims/{claim_id}/evaluate-crop-loss", response_model=CropLossEvaluationResponse)
def evaluate_claim_crop_loss(
    claim_id: int,
    req: Optional[CropLossEvaluationRequest] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Computes weather + stage + yield-shortfall crop loss for an existing claim and updates advisory metrics."""
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found")
    if current_user.role == UserRole.FARMER and claim.farmer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access to other farmer's claim denied")

    policy = db.query(InsurancePolicy).filter(InsurancePolicy.id == claim.policy_id).first()
    effective_req = req or CropLossEvaluationRequest()
    if effective_req.farm_plot_id is None:
        effective_req = effective_req.model_copy(update={"farm_plot_id": claim.farm_plot_id})

    result = _evaluate_weather_and_yield_for_plot(
        db=db,
        req=effective_req,
        default_crop=policy.crop_name if policy else "Cotton",
        default_sum_insured=claim.claimed_amount or 100000.0,
        default_deductible=policy.deductible_percent if policy else 10.0,
        default_event_date=claim.damage_event_date,
    )

    claim.ai_condition_indicator = result["primary_cause"]
    claim.ai_loss_percentage = result["overall_loss_pct"]
    claim.weather_correlation_score = 0.94 if result["trigger_breached"] else 0.72
    claim.officer_remarks = result["advisory_summary"]

    audit = AuditLog(
        actor_email=current_user.email,
        actor_role=current_user.role.value,
        action=f"Weather & Yield Loss Evaluated: {result['primary_cause']} ({result['overall_loss_pct']}%)",
        target_entity=claim.claim_number,
        ip_address="127.0.0.1",
    )
    db.add(audit)
    db.commit()
    db.refresh(claim)

    result["claim_id"] = claim.id
    result["claim_number"] = claim.claim_number
    return result


@router.get("/claims/{claim_id}/allowed-transitions")
def get_claim_allowed_transitions(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Returns the legal destination states for the specified claim and current user's role."""
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found")
    
    current_status = claim.status.value if hasattr(claim.status, "value") else str(claim.status)
    allowed = ClaimStateMachine.get_allowed_transitions(current_status, current_user.role)
    return {
        "claim_id": claim.id,
        "claim_number": claim.claim_number,
        "current_status": current_status,
        "user_role": current_user.role.value,
        "allowed_next_states": allowed
    }


@router.get("/claims/{claim_id}", response_model=ClaimResponse)
def get_claim_details(
    claim_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieves full claim dossier, attached evidence hashes, and audit milestones."""
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found")
    if current_user.role == UserRole.FARMER and claim.farmer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access to other farmer's claim denied")
    return claim


@router.post("/claims/{claim_id}/transition", response_model=ClaimResponse)
def transition_claim_status(
    claim_id: int,
    transition_in: ClaimTransitionRequest,
    current_user: User = Depends(require_insurer),
    db: Session = Depends(get_db)
):
    """Authorizes claim state transition (Approved, Under Review, Rejected, Settled)."""
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found")
        
    old_status = claim.status.value if hasattr(claim.status, "value") else str(claim.status)
    new_status = transition_in.new_status.value if hasattr(transition_in.new_status, "value") else str(transition_in.new_status)
    
    is_valid, err_msg = ClaimStateMachine.is_valid_transition(old_status, new_status, current_user.role)
    if not is_valid:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=err_msg)
        
    claim.status = transition_in.new_status
    if new_status == "Approved":
        claim.approved_amount = claim.claimed_amount
    claim.officer_remarks = transition_in.remarks
    
    # Record transition
    tx_hash = f"0x{secrets.token_hex(32)}"
    transition = ClaimStateTransition(
        claim_id=claim.id,
        from_state=old_status,
        to_state=new_status,
        actor_name=current_user.full_name,
        actor_role=current_user.role.value,
        remarks=transition_in.remarks,
        blockchain_block=10435 + claim.id
    )
    db.add(transition)
    
    # Record Blockchain State Anchor
    block = BlockchainBlockRecord(
        block_number=10435 + claim.id,
        tx_hash=tx_hash,
        channel_name="cropinsurancechannel",
        event_name=f"CLAIM_STATUS_{new_status.upper().replace(' ', '_')}",
        claim_number=claim.claim_number,
        endorser_msp="Org1MSP, Org2MSP",
        status="VALID",
        timestamp=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    )
    db.add(block)
    
    # Audit log
    audit = AuditLog(
        actor_email=current_user.email,
        actor_role=current_user.role.value,
        action=f"Changed Claim State to {new_status}",
        target_entity=claim.claim_number,
        ip_address="127.0.0.1"
    )
    db.add(audit)
    
    db.commit()
    db.refresh(claim)
    return claim


@router.post("/claims/{claim_id}/evidence", response_model=EvidenceResponse)
def upload_claim_evidence(
    claim_id: int,
    file: Optional[UploadFile] = File(None),
    filename: Optional[str] = Form(None),
    evidence_type: str = Form("Geotagged Photo"),
    gps_coordinates: str = Form("15.3647° N, 75.1240° E"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Uploads off-chain evidence file (or metadata) and computes its SHA-256 fingerprint."""
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found")
    if current_user.role == UserRole.FARMER and claim.farmer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot upload evidence to another farmer's claim")

    if file is not None:
        resolved_name, rel_path, sha256_digest, _ = save_uploaded_document(
            file, f"claims/{claim.claim_number}"
        )
    else:
        resolved_name = filename or "evidence_record.jpg"
        rel_path = f"/uploads/claims/{claim.claim_number}/{resolved_name}"
        sha256_digest = hashlib.sha256(
            f"{claim_id}_{resolved_name}_{datetime.now(timezone.utc).isoformat()}".encode("utf-8")
        ).hexdigest()

    evidence = ClaimEvidence(
        claim_id=claim.id,
        filename=resolved_name,
        file_path=rel_path,
        sha256_hash=sha256_digest,
        evidence_type=evidence_type,
        gps_coordinates=gps_coordinates
    )
    db.add(evidence)
    db.commit()
    db.refresh(evidence)
    return evidence


@router.post("/claims/{claim_id}/assess", response_model=AIAssessmentResponse)
def run_ai_claim_assessment(
    claim_id: int,
    assess_req: Optional[AIAssessClaimRequest] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Triggers ML-driven multi-modal damage assessment & fraud screening for a claim."""
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Claim not found")
        
    farm = db.query(FarmPlot).filter(FarmPlot.id == claim.farm_plot_id).first()
    crop_name = farm.active_crop_name if farm else "Cotton"
    
    # Query environmental sensor telemetry
    readings = (
        db.query(SensorReading)
        .filter(SensorReading.farm_plot_id == claim.farm_plot_id)
        .order_by(SensorReading.recorded_at.desc())
        .limit(24)
        .all()
    )
    readings_data = [
        {"temperature": r.temperature, "moisture": r.moisture, "humidity": r.humidity, "rainfall": r.rainfall}
        for r in readings
    ]
    
    canopy_input = None
    if assess_req and (assess_req.canopy_green_index is not None or assess_req.foliage_wilting_index is not None):
        canopy_input = {
            "canopy_green_index": assess_req.canopy_green_index or 0.55,
            "foliage_wilting_index": assess_req.foliage_wilting_index or 0.30
        }
        
    claimed_cause = (assess_req.claimed_cause if assess_req and assess_req.claimed_cause else claim.damage_reason)
    cycle_day = assess_req.crop_cycle_day if assess_req and assess_req.crop_cycle_day else 65
    
    predictor = CropDamagePredictor()
    result = predictor.assess_claim(
        crop_name=crop_name,
        crop_cycle_day=cycle_day,
        telemetry_readings=readings_data if readings_data else None,
        canopy_features=canopy_input,
        claimed_cause=claimed_cause,
        claimed_loss_percentage=None
    )
    
    # Update claim record with verified AI metrics
    claim.ai_condition_indicator = result["damage_category"]
    claim.ai_loss_percentage = result["estimated_loss_percentage"]
    claim.weather_correlation_score = result["weather_correlation_score"]
    claim.officer_remarks = result["advisory_rationale"]
    
    # System audit log
    audit = AuditLog(
        actor_email=current_user.email,
        actor_role=current_user.role.value,
        action=f"AI Assessment Computed: {result['damage_category']} ({result['estimated_loss_percentage']}%)",
        target_entity=claim.claim_number,
        ip_address="127.0.0.1"
    )
    db.add(audit)
    db.commit()
    db.refresh(claim)
    
    return {
        "claim_id": claim.id,
        "claim_number": claim.claim_number,
        "crop_name": crop_name,
        "damage_category": result["damage_category"],
        "severity_level": result["severity_level"],
        "estimated_loss_percentage": result["estimated_loss_percentage"],
        "recommended_payout_percentage": result["recommended_payout_percentage"],
        "confidence_score": result["confidence_score"],
        "weather_correlation_score": result["weather_correlation_score"],
        "anomaly_detected": result["anomaly_detected"],
        "anomaly_score": result["anomaly_score"],
        "inconsistency_reasons": result["inconsistency_reasons"],
        "advisory_rationale": result["advisory_rationale"],
        "canopy_indicators": result["canopy_indicators"],
        "environmental_telemetry_summary": result["environmental_telemetry_summary"]
    }

