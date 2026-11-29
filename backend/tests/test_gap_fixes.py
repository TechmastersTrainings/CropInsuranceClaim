"""Regression tests for the integration gaps found during the end-to-end audit."""
import pytest
from fastapi import status

from backend.app.core.state_machine import ClaimStateMachine
from backend.app.models.audit import BlockchainBlockRecord
from backend.app.models.user import UserRole


def auth(token):
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------- identity & RBAC
@pytest.mark.parametrize("role", ["ADMIN", "INSURER", "AUDITOR"])
def test_privileged_self_registration_blocked(client, role):
    payload = {"email": f"rogue.{role.lower()}@example.org", "full_name": "Rogue", "password": "password123", "role": role}
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_admin_can_provision_privileged_accounts(client, admin_token, farmer_token):
    payload = {"email": "new.officer@naic.in", "full_name": "New Officer", "password": "Officer@2026", "role": "INSURER"}
    assert client.post("/api/v1/admin/users", json=payload, headers=auth(farmer_token)).status_code == 403
    response = client.post("/api/v1/admin/users", json=payload, headers=auth(admin_token))
    assert response.status_code == status.HTTP_201_CREATED
    assert response.json()["role"] == "INSURER"
    login = client.post("/api/v1/auth/login-json", json={"email": "new.officer@naic.in", "password": "Officer@2026"})
    assert login.status_code == 200


def test_audit_logs_restricted_to_auditors(client, farmer_token, auditor_token):
    assert client.get("/api/v1/audit/logs").status_code == status.HTTP_401_UNAUTHORIZED
    assert client.get("/api/v1/audit/logs", headers=auth(farmer_token)).status_code == status.HTTP_403_FORBIDDEN
    assert client.get("/api/v1/audit/logs", headers=auth(auditor_token)).status_code == status.HTTP_200_OK


def test_cross_tenant_claim_access_blocked(client, other_farmer_token):
    headers = auth(other_farmer_token)
    assert client.get("/api/v1/claims/1", headers=headers).status_code == 403
    assert client.post("/api/v1/claims/1/assess", json={}, headers=headers).status_code == 403
    assert client.get("/api/v1/claims/1/allowed-transitions", headers=headers).status_code == 403
    assert client.post("/api/v1/claims/1/evidence", data={"filename": "x.jpg"}, headers=headers).status_code == 403


# ---------------------------------------------------------------- claim submission rules
def test_claim_requires_enrollment(client, farmer_token):
    # Plot 2 is enrolled under policy 1 only; policy 2 has no enrollment
    payload = {"farm_plot_id": 2, "policy_id": 2, "claimed_amount": 5000.0,
               "damage_reason": "Flood", "damage_event_date": "2026-10-02"}
    response = client.post("/api/v1/claims", json=payload, headers=auth(farmer_token))
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "not enrolled" in response.json()["detail"]


def test_claim_cannot_exceed_coverage(client, farmer_token):
    # Plot 1: 4.5 acres x 35,000 coverage/acre = 157,500
    payload = {"farm_plot_id": 1, "policy_id": 1, "claimed_amount": 999999.0,
               "damage_reason": "Drought", "damage_event_date": "2026-09-20"}
    response = client.post("/api/v1/claims", json=payload, headers=auth(farmer_token))
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT


def test_claim_rejects_invalid_amount(client, farmer_token):
    payload = {"farm_plot_id": 1, "policy_id": 1, "claimed_amount": -10,
               "damage_reason": "Drought", "damage_event_date": "2026-09-20"}
    assert client.post("/api/v1/claims", json=payload, headers=auth(farmer_token)).status_code == 422


def test_many_claims_get_unique_numbers_and_blocks(client, farmer_token):
    numbers = set()
    for _ in range(15):
        payload = {"farm_plot_id": 1, "policy_id": 1, "claimed_amount": 1000.0,
                   "damage_reason": "Heat stress", "damage_event_date": "2026-09-20"}
        r = client.post("/api/v1/claims", json=payload, headers=auth(farmer_token))
        assert r.status_code == 201, r.text
        numbers.add(r.json()["claim_number"])
    assert len(numbers) == 15


# ---------------------------------------------------------------- lifecycle
def test_settlement_cannot_bypass_approval():
    ok, code, _ = ClaimStateMachine.check_transition("Under Review", "Settlement Pending", UserRole.INSURER)
    assert ok is False and code == 422


def test_farmer_resubmits_after_evidence_request(client, farmer_token, insurer_token):
    payload = {"farm_plot_id": 1, "policy_id": 1, "claimed_amount": 20000.0,
               "damage_reason": "Hail damage", "damage_event_date": "2026-09-21"}
    claim = client.post("/api/v1/claims", json=payload, headers=auth(farmer_token)).json()
    cid = claim["id"]

    # Farmer cannot adjudicate
    r = client.post(f"/api/v1/claims/{cid}/transition", json={"new_status": "Under Review"}, headers=auth(farmer_token))
    assert r.status_code == 403

    for st in ("Under Review", "Additional Evidence Requested"):
        r = client.post(f"/api/v1/claims/{cid}/transition", json={"new_status": st}, headers=auth(insurer_token))
        assert r.status_code == 200, r.text

    allowed = client.get(f"/api/v1/claims/{cid}/allowed-transitions", headers=auth(farmer_token)).json()
    assert "Evidence Validation" in allowed["allowed_next_states"]
    assert "Rejected" not in allowed["allowed_next_states"]

    r = client.post(f"/api/v1/claims/{cid}/transition", json={"new_status": "Evidence Validation"}, headers=auth(farmer_token))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "Evidence Validation"


def test_officer_payout_override_capped(client, farmer_token, insurer_token):
    payload = {"farm_plot_id": 1, "policy_id": 1, "claimed_amount": 30000.0,
               "damage_reason": "Drought", "damage_event_date": "2026-09-21"}
    cid = client.post("/api/v1/claims", json=payload, headers=auth(farmer_token)).json()["id"]
    too_much = client.post(f"/api/v1/claims/{cid}/transition",
                           json={"new_status": "Approved", "approved_amount": 50000.0}, headers=auth(insurer_token))
    assert too_much.status_code == 422
    ok = client.post(f"/api/v1/claims/{cid}/transition",
                     json={"new_status": "Approved", "approved_amount": 12000.0}, headers=auth(insurer_token))
    assert ok.status_code == 200
    assert ok.json()["approved_amount"] == 12000.0


# ---------------------------------------------------------------- ledger
def test_ledger_detects_database_tampering(client, auditor_token, db_session):
    before = client.get("/api/v1/blockchain/verify", headers=auth(auditor_token)).json()
    assert before["valid"] is True
    assert before["blocks_checked"] > 0

    block = (db_session.query(BlockchainBlockRecord)
             .filter(BlockchainBlockRecord.block_hash.isnot(None))
             .order_by(BlockchainBlockRecord.block_number.asc()).first())
    original = block.payload_json
    block.payload_json = original.replace('"status":"Submitted"', '"status":"Approved"').replace("1000.0", "900000.0")
    if block.payload_json == original:
        block.payload_json = original + " "
    db_session.commit()
    try:
        after = client.get("/api/v1/blockchain/verify", headers=auth(auditor_token)).json()
        assert after["valid"] is False
        assert after["first_invalid_block"] == block.block_number
    finally:
        block.payload_json = original
        db_session.commit()
    assert client.get("/api/v1/blockchain/verify", headers=auth(auditor_token)).json()["valid"] is True


# ---------------------------------------------------------------- farms / relationships
def test_minimal_farm_and_enrollment_relationship_view(client, farmer_token):
    farm = client.post("/api/v1/farms", json={"name": "Minimal Plot", "survey_number": "SY-1", "area_acres": 1.5,
                                              "village": "Hubli", "district": "", "state": None},
                       headers=auth(farmer_token))
    assert farm.status_code == 201, farm.text
    assert farm.json()["district"]  # column default, not NULL
    enr = client.post("/api/v1/enrollments", json={"farm_plot_id": farm.json()["id"], "policy_id": 1},
                      headers=auth(farmer_token))
    assert enr.status_code == 201
    dup = client.post("/api/v1/enrollments", json={"farm_plot_id": farm.json()["id"], "policy_id": 1},
                      headers=auth(farmer_token))
    assert dup.status_code == 400
    rel = client.get("/api/v1/relationships/farmer-insurance", headers=auth(farmer_token))
    assert rel.status_code == 200, rel.text


def test_farm_rejects_non_positive_area(client, farmer_token):
    r = client.post("/api/v1/farms", json={"name": "Bad", "survey_number": "SY-0", "area_acres": 0, "village": "X"},
                    headers=auth(farmer_token))
    assert r.status_code == 422
