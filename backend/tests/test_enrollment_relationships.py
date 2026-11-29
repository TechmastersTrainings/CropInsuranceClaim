import hashlib
from fastapi import status


def test_apply_policy_requires_document_and_maps_relationship(client, farmer_token, insurer_token):
    farmer_headers = {"Authorization": f"Bearer {farmer_token}"}
    insurer_headers = {"Authorization": f"Bearer {insurer_token}"}

    # Missing file upload must be rejected (422)
    missing_res = client.post(
        "/api/v1/enrollments/apply",
        data={"farm_plot_id": "1", "policy_id": "3", "document_types": "Land Record (RoR / Khata)"},
        headers=farmer_headers,
    )
    assert missing_res.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT

    # Apply with real supporting documents
    land_doc_bytes = b"ROR-KHATA-SY442-1B-VERIFIED-LAND-RECORD"
    sowing_bytes = b"KHARIF-2026-COTTON-SOWING-CERTIFICATE"
    expected_sha = hashlib.sha256(land_doc_bytes).hexdigest()

    apply_res = client.post(
        "/api/v1/enrollments/apply",
        data={
            "farm_plot_id": "1",
            "policy_id": "3",
            "document_types": ["Land Record (RoR / Khata)", "Sowing Certificate"],
        },
        files=[
            ("files", ("khata_442.pdf", land_doc_bytes, "application/pdf")),
            ("files", ("sowing_cert.jpg", sowing_bytes, "image/jpeg")),
        ],
        headers=farmer_headers,
    )
    assert apply_res.status_code == status.HTTP_201_CREATED
    enr = apply_res.json()
    assert enr["farm_plot_id"] == 1
    assert enr["policy_id"] == 3
    assert len(enr["documents"]) == 2
    assert enr["documents"][0]["sha256_hash"] == expected_sha
    assert enr["documents"][0]["verified_status"] == "PENDING_REVIEW"

    # Duplicate active enrollment for the same plot & policy is blocked
    dup_res = client.post(
        "/api/v1/enrollments/apply",
        data={"farm_plot_id": "1", "policy_id": "3", "document_types": ["Land Record (RoR / Khata)"]},
        files=[("files", ("khata_dup.pdf", land_doc_bytes, "application/pdf"))],
        headers=farmer_headers,
    )
    assert dup_res.status_code == status.HTTP_400_BAD_REQUEST

    # Farmer cannot verify their own documents
    forbidden_verify = client.patch(
        f"/api/v1/enrollments/{enr['id']}/verify",
        json={"enrollment_status": "ACTIVE", "document_status": "VERIFIED"},
        headers=farmer_headers,
    )
    assert forbidden_verify.status_code == status.HTTP_403_FORBIDDEN

    # Insurer verifies enrollment documents
    verify_res = client.patch(
        f"/api/v1/enrollments/{enr['id']}/verify",
        json={"enrollment_status": "ACTIVE", "document_status": "VERIFIED"},
        headers=insurer_headers,
    )
    assert verify_res.status_code == status.HTTP_200_OK
    assert verify_res.json()["documents"][0]["verified_status"] == "VERIFIED"

    # Farmer <-> Insurance relationship map connects farmer, plot, policy, underwriter, documents, and claims
    rel_res = client.get("/api/v1/relationships/farmer-insurance", headers=insurer_headers)
    assert rel_res.status_code == status.HTTP_200_OK
    summary = rel_res.json()
    assert summary["total_enrollments"] >= 1
    assert summary["total_documents"] >= 2
    # Plot 1 is pre-enrolled under policy 1 in the fixtures (claims require coverage); this test
    # applies for the multi-peril policy 3 with documents.
    rel = next(r for r in summary["relationships"] if r["enrollment_id"] == enr["id"])
    assert rel["farmer_name"] == "Basavaraj Patil"
    assert rel["survey_number"] == "SY-442/1B"
    assert rel["underwriter_name"]
    assert len(rel["documents"]) == 2
    assert any(len(r["claims"]) >= 1 for r in summary["relationships"])


def test_real_claim_evidence_file_upload_computes_sha256(client, farmer_token):
    farmer_headers = {"Authorization": f"Bearer {farmer_token}"}
    photo_bytes = b"GEOTAGGED-FIELD-DAMAGE-IMAGE-PAYLOAD"
    expected_sha = hashlib.sha256(photo_bytes).hexdigest()

    res = client.post(
        "/api/v1/claims/1/evidence",
        data={"evidence_type": "Geotagged Photo", "gps_coordinates": "15.3647° N, 75.1240° E"},
        files={"file": ("field_damage.jpg", photo_bytes, "image/jpeg")},
        headers=farmer_headers,
    )
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert data["filename"] == "field_damage.jpg"
    assert data["sha256_hash"] == expected_sha

