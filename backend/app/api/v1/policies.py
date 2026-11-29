from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from backend.app.core.ledger import append_ledger_block
from backend.app.core.storage import save_uploaded_document
from backend.app.db.session import get_db
from backend.app.models.user import User, UserRole
from backend.app.models.farm import FarmPlot
from backend.app.models.claim import Claim
from backend.app.models.audit import AuditLog
from backend.app.models.policy import InsurancePolicy, PolicyEnrollment, EnrollmentDocument
from backend.app.schemas.policy import (
    PolicyResponse,
    EnrollmentCreate,
    EnrollmentResponse,
    EnrollmentDocumentResponse,
    EnrollmentVerificationUpdate,
    FarmerInsuranceRelationshipItem,
    FarmerInsuranceRelationshipSummary,
    RelationshipClaimBrief,
)
from backend.app.api.deps import get_current_user, require_insurer

router = APIRouter(tags=["Insurance Policies"])


def _validate_plot_and_policy(
    db: Session,
    farm_plot_id: int,
    policy_id: int,
    current_user: User,
):
    farm = db.query(FarmPlot).filter(FarmPlot.id == farm_plot_id).first()
    if not farm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Farm plot not found")
    if current_user.role == UserRole.FARMER and farm.farmer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot enroll plot belonging to another farmer")

    policy = db.query(InsurancePolicy).filter(InsurancePolicy.id == policy_id).first()
    if not policy or not policy.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Selected policy is inactive or unavailable")

    return farm, policy


def _create_enrollment_record(
    db: Session,
    farm: FarmPlot,
    policy: InsurancePolicy,
    owner_id: int,
    initial_status: str = "ACTIVE",
    event_name: str = "POLICY_ENROLLED",
) -> PolicyEnrollment:
    existing = (
        db.query(PolicyEnrollment)
        .filter(
            PolicyEnrollment.farm_plot_id == farm.id,
            PolicyEnrollment.policy_id == policy.id,
            PolicyEnrollment.status.in_(["ACTIVE", "PENDING_VERIFICATION", "VERIFIED"]),
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This farm plot is already enrolled in the selected policy.",
        )

    premium = round(farm.area_acres * policy.premium_per_acre, 2)
    coverage = round(farm.area_acres * policy.coverage_per_acre, 2)

    enrollment = PolicyEnrollment(
        farmer_id=owner_id,
        farm_plot_id=farm.id,
        policy_id=policy.id,
        premium_paid=premium,
        coverage_amount=coverage,
        status=initial_status,
    )
    db.add(enrollment)
    db.flush()
    block = append_ledger_block(db, event_name, f"ENR-{enrollment.id:04d}", {
        "enrollment_id": enrollment.id,
        "farmer_id": owner_id,
        "farm_plot_id": farm.id,
        "policy_code": policy.policy_code,
        "premium": premium,
        "coverage": coverage,
        "status": initial_status,
    })
    enrollment.blockchain_tx_hash = block.tx_hash
    return enrollment


@router.get("/policies", response_model=List[PolicyResponse])
def get_policies(db: Session = Depends(get_db)):
    """Retrieves all active parametric insurance policy templates."""
    return db.query(InsurancePolicy).filter(InsurancePolicy.is_active == True).order_by(InsurancePolicy.id.desc()).all()


@router.get("/policies/{policy_id}", response_model=PolicyResponse)
def get_policy(policy_id: int, db: Session = Depends(get_db)):
    """Retrieves specific parametric policy terms and trigger parameters."""
    policy = db.query(InsurancePolicy).filter(InsurancePolicy.id == policy_id).first()
    if not policy:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Policy not found")
    return policy


@router.post("/enrollments", response_model=EnrollmentResponse, status_code=status.HTTP_201_CREATED)
def enroll_policy(
    enroll_in: EnrollmentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Enrolls an eligible farm plot in a parametric insurance policy."""
    farm, policy = _validate_plot_and_policy(db, enroll_in.farm_plot_id, enroll_in.policy_id, current_user)
    enrollment = _create_enrollment_record(db, farm, policy, owner_id=farm.farmer_id)
    db.commit()
    db.refresh(enrollment)
    return enrollment


@router.post("/enrollments/apply", response_model=EnrollmentResponse, status_code=status.HTTP_201_CREATED)
def apply_for_insurance_with_documents(
    farm_plot_id: int = Form(...),
    policy_id: int = Form(...),
    document_types: List[str] = Form(["Land Record (RoR / Khata)"]),
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Submits an insurance policy application with mandatory land/crop verification documents."""
    if not files:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="At least one supporting document (land record, sowing proof, or field photo) is required to apply for insurance.",
        )

    farm, policy = _validate_plot_and_policy(db, farm_plot_id, policy_id, current_user)
    enrollment = _create_enrollment_record(
        db, farm, policy, owner_id=farm.farmer_id, initial_status="ACTIVE",
        event_name="POLICY_ENROLLED_WITH_EVIDENCE",
    )

    for idx, upload in enumerate(files):
        doc_type = document_types[idx] if idx < len(document_types) else document_types[-1]
        safe_name, rel_path, sha256_hex, size_bytes = save_uploaded_document(
            upload, f"enrollments/{enrollment.id}"
        )
        db.add(
            EnrollmentDocument(
                enrollment_id=enrollment.id,
                farmer_id=farm.farmer_id,
                document_type=doc_type,
                filename=safe_name,
                file_path=rel_path,
                sha256_hash=sha256_hex,
                file_size_bytes=size_bytes,
                verified_status="PENDING_REVIEW",
            )
        )

    db.add(
        AuditLog(
            actor_email=current_user.email,
            actor_role=current_user.role.value,
            action=f"Applied for policy {policy.policy_code} with {len(files)} document(s)",
            target_entity=f"PLOT-{farm.id} / {policy.policy_code}",
        )
    )

    db.commit()
    db.refresh(enrollment)
    return enrollment


@router.post("/enrollments/{enrollment_id}/documents", response_model=EnrollmentDocumentResponse, status_code=status.HTTP_201_CREATED)
def upload_enrollment_document(
    enrollment_id: int,
    document_type: str = Form("Land Record (RoR / Khata)"),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Attaches an additional supporting document to an existing policy enrollment."""
    enrollment = db.query(PolicyEnrollment).filter(PolicyEnrollment.id == enrollment_id).first()
    if not enrollment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Policy enrollment not found")
    if current_user.role == UserRole.FARMER and enrollment.farmer_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot upload documents to another farmer's enrollment")

    safe_name, rel_path, sha256_hex, size_bytes = save_uploaded_document(file, f"enrollments/{enrollment.id}")
    doc = EnrollmentDocument(
        enrollment_id=enrollment.id,
        farmer_id=enrollment.farmer_id,
        document_type=document_type,
        filename=safe_name,
        file_path=rel_path,
        sha256_hash=sha256_hex,
        file_size_bytes=size_bytes,
        verified_status="PENDING_REVIEW",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


@router.patch("/enrollments/{enrollment_id}/verify", response_model=EnrollmentResponse)
def verify_enrollment_and_documents(
    enrollment_id: int,
    verification: EnrollmentVerificationUpdate,
    current_user: User = Depends(require_insurer),
    db: Session = Depends(get_db),
):
    """Allows Insurance Officers and Admins to verify or flag policy enrollment documents."""
    enrollment = db.query(PolicyEnrollment).filter(PolicyEnrollment.id == enrollment_id).first()
    if not enrollment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Policy enrollment not found")

    allowed_enrollment = {"ACTIVE", "VERIFIED", "PENDING_VERIFICATION", "REJECTED", "SUSPENDED"}
    allowed_document = {"VERIFIED", "PENDING_REVIEW", "REJECTED", "FLAGGED"}
    if verification.enrollment_status not in allowed_enrollment or verification.document_status not in allowed_document:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"enrollment_status must be one of {sorted(allowed_enrollment)}; document_status one of {sorted(allowed_document)}",
        )
    enrollment.status = verification.enrollment_status
    for doc in enrollment.documents:
        doc.verified_status = verification.document_status

    db.add(
        AuditLog(
            actor_email=current_user.email,
            actor_role=current_user.role.value,
            action=f"Verified Enrollment #{enrollment.id} ({verification.enrollment_status} / {verification.document_status})",
            target_entity=f"ENR-{enrollment.id:04d}",
        )
    )
    db.commit()
    db.refresh(enrollment)
    return enrollment


@router.get("/enrollments", response_model=List[EnrollmentResponse])
def get_enrollments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieves enrolled farm policies for the current user or institutional reviewer."""
    if current_user.role in [UserRole.INSURER, UserRole.ADMIN, UserRole.AUDITOR]:
        return db.query(PolicyEnrollment).order_by(PolicyEnrollment.id.desc()).all()
    return db.query(PolicyEnrollment).filter(PolicyEnrollment.farmer_id == current_user.id).order_by(PolicyEnrollment.id.desc()).all()


@router.get("/relationships/farmer-insurance", response_model=FarmerInsuranceRelationshipSummary)
def get_farmer_insurance_relationships(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Maps Farmer -> Farm Plot -> Insurance Policy -> Underwriter -> Supporting Docs -> Claims."""
    query = db.query(PolicyEnrollment)
    if current_user.role == UserRole.FARMER:
        query = query.filter(PolicyEnrollment.farmer_id == current_user.id)
    enrollments = query.order_by(PolicyEnrollment.id.desc()).all()

    items: List[FarmerInsuranceRelationshipItem] = []
    seen_farmers = set()
    seen_plots = set()
    total_insured_acres = 0.0
    total_coverage = 0.0
    total_premium = 0.0
    total_docs = 0

    for enr in enrollments:
        farmer = enr.farmer
        plot = enr.farm_plot
        pol = enr.policy
        if not farmer or not plot or not pol:
            continue

        seen_farmers.add(farmer.id)
        if plot.id not in seen_plots:
            seen_plots.add(plot.id)
            total_insured_acres += float(plot.area_acres or 0.0)
        total_coverage += float(enr.coverage_amount or 0.0)
        total_premium += float(enr.premium_paid or 0.0)
        total_docs += len(enr.documents or [])

        linked_claims = (
            db.query(Claim)
            .filter(Claim.farm_plot_id == plot.id, Claim.policy_id == pol.id)
            .order_by(Claim.id.desc())
            .all()
        )
        claim_briefs = [
            RelationshipClaimBrief(
                id=c.id,
                claim_number=c.claim_number,
                status=c.status.value if hasattr(c.status, "value") else str(c.status),
                claimed_amount=c.claimed_amount,
                approved_amount=c.approved_amount,
                damage_event_date=c.damage_event_date,
            )
            for c in linked_claims
        ]

        items.append(
            FarmerInsuranceRelationshipItem(
                enrollment_id=enr.id,
                status=enr.status,
                enrolled_at=enr.enrolled_at,
                premium_paid=enr.premium_paid,
                coverage_amount=enr.coverage_amount,
                blockchain_tx_hash=enr.blockchain_tx_hash,
                farmer_id=farmer.id,
                farmer_name=farmer.full_name,
                farmer_email=farmer.email,
                farmer_phone=farmer.phone,
                farmer_aadhaar_masked=farmer.aadhaar_masked,
                farm_plot_id=plot.id,
                farm_name=plot.name,
                survey_number=plot.survey_number,
                area_acres=plot.area_acres,
                village=plot.village,
                district=plot.district,
                state=plot.state,
                active_crop=plot.active_crop_name,
                policy_id=pol.id,
                policy_code=pol.policy_code,
                policy_title=pol.title,
                underwriter_name=pol.underwriter_name,
                license_number=pol.license_number,
                season=pol.season,
                deductible_percent=pol.deductible_percent,
                documents=list(enr.documents or []),
                claims=claim_briefs,
            )
        )

    return FarmerInsuranceRelationshipSummary(
        total_enrollments=len(items),
        total_farmers=len(seen_farmers),
        total_insured_acres=round(total_insured_acres, 2),
        total_coverage_amount=round(total_coverage, 2),
        total_premium_collected=round(total_premium, 2),
        total_documents=total_docs,
        relationships=items,
    )
