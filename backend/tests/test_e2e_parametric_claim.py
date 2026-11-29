import pytest
from fastapi import status
from iot.simulator.esp32_simulator import ESP32DeviceSimulator, AgronomicScenario, build_ingest_payload
from blockchain.client.gateway import FabricLedgerGateway
from backend.app.core.agronomic_rules import evaluate_parametric_payout


def test_end_to_end_parametric_insurance_pipeline(client, farmer_token, insurer_token):
    """Validates the complete parametric claim lifecycle:
    Farmer Plot -> IoT Telemetry Streaming -> Claim Submission -> Real AI Assessment ->
    Geotagged Evidence -> Insurer Adjudication (PMFBY payout) -> Hash-chained ledger finality.
    """
    farmer_headers = {"Authorization": f"Bearer {farmer_token}"}
    insurer_headers = {"Authorization": f"Bearer {insurer_token}"}

    # Step 1: Query Farmer's registered plots (seeded plot 1 is enrolled under policy 1)
    farm_resp = client.get("/api/v1/farms", headers=farmer_headers)
    assert farm_resp.status_code == status.HTTP_200_OK
    farms = farm_resp.json()
    target_plot = next(f for f in farms if f["id"] == 1)
    plot_id = target_plot["id"]

    # Step 2: Stream simulated ESP32 drought telemetry frames with verified CRC32 + sequence numbers
    sim = ESP32DeviceSimulator("ESP-E2E-PROBE-01", farm_plot_id=plot_id, scenario=AgronomicScenario.DROUGHT)
    for _ in range(3):
        frame = sim.simulate_telemetry_reading()
        res = client.post("/api/v1/telemetry/ingest", json=build_ingest_payload(frame))
        assert res.status_code == status.HTTP_201_CREATED, res.text
        assert res.json()["crc_valid"] is True

    # Step 3: Farmer submits parametric claim
    claim_payload = {
        "farm_plot_id": plot_id,
        "policy_id": 1,
        "claimed_amount": 135000.0,
        "damage_reason": "Severe Drought Desiccation & Foliage Wilting",
        "damage_event_date": "2026-09-24"
    }
    claim_res = client.post("/api/v1/claims", json=claim_payload, headers=farmer_headers)
    assert claim_res.status_code == status.HTTP_201_CREATED, claim_res.text
    claim_data = claim_res.json()
    claim_id = claim_data["id"]
    claim_number = claim_data["claim_number"]
    assert claim_data["status"] == "Submitted"
    assert claim_data["blockchain_tx_hash"].startswith("0x")

    # Step 4: Run Real-Time AI Multi-Modal Damage Assessment
    ai_req = {
        "claimed_cause": "Severe Drought Desiccation",
        "crop_cycle_day": 72,
        "canopy_green_index": 0.26,
        "foliage_wilting_index": 0.84
    }
    ai_resp = client.post(f"/api/v1/claims/{claim_id}/assess", json=ai_req, headers=farmer_headers)
    assert ai_resp.status_code == status.HTTP_200_OK
    ai_result = ai_resp.json()
    assert "Drought" in ai_result["damage_category"]
    assert ai_result["estimated_loss_percentage"] >= 45.0
    assert ai_result["weather_correlation_score"] >= 0.80
    assert ai_result["anomaly_detected"] is False
    assert len(ai_result["advisory_rationale"]) > 20
    ai_loss = ai_result["estimated_loss_percentage"]

    # Step 5: Upload Geotagged Field Evidence
    evidence_payload = {
        "filename": "Canopy_Desiccation_Plot4B.jpg",
        "evidence_type": "Geotagged Photo",
        "gps_coordinates": "15.3647° N, 75.1240° E"
    }
    ev_resp = client.post(f"/api/v1/claims/{claim_id}/evidence", data=evidence_payload, headers=farmer_headers)
    assert ev_resp.status_code == status.HTTP_200_OK
    assert len(ev_resp.json()["sha256_hash"]) == 64

    # Step 6: Insurer approves; payout follows the PMFBY formula, not the claimed amount
    transition_payload = {
        "new_status": "Approved",
        "remarks": "Automated meteorological telemetry, AI canopy loss and on-chain evidence verified."
    }
    trans_resp = client.post(f"/api/v1/claims/{claim_id}/transition", json=transition_payload, headers=insurer_headers)
    assert trans_resp.status_code == status.HTTP_200_OK, trans_resp.text
    updated_claim = trans_resp.json()
    assert updated_claim["status"] == "Approved"
    expected = evaluate_parametric_payout(135000.0, ai_loss, 10.0)["payout_amount"]
    assert updated_claim["approved_amount"] == pytest.approx(expected)
    assert 0 < updated_claim["approved_amount"] < 135000.0

    # Step 7: Settlement path and hash-chained ledger verification through the API
    for nxt in ("Settlement Pending", "Settled", "Closed"):
        r = client.post(f"/api/v1/claims/{claim_id}/transition",
                        json={"new_status": nxt, "remarks": f"Moved to {nxt}"}, headers=insurer_headers)
        assert r.status_code == status.HTTP_200_OK, r.text
    final = client.get(f"/api/v1/claims/{claim_id}", headers=farmer_headers).json()
    assert [t["to_state"] for t in final["transitions"]] == [
        "Submitted", "Approved", "Settlement Pending", "Settled", "Closed"
    ]
    assert len({t["blockchain_block"] for t in final["transitions"]}) == 5  # distinct blocks, no collisions

    verify = client.get("/api/v1/blockchain/verify", headers=insurer_headers)
    assert verify.status_code == status.HTTP_200_OK
    assert verify.json()["valid"] is True

    # Step 8: The standalone Fabric gateway produces a verifiable chain for the same events
    blockchain_gw = FabricLedgerGateway()
    blockchain_gw.anchor_claim_submission(
        claim_number=claim_number,
        farmer_id=target_plot["farmer_id"],
        farm_plot_id=plot_id,
        policy_id=1,
        claimed_amount=135000.0,
        damage_reason="Severe Drought Desiccation",
        damage_event_date="2026-09-24"
    )
    blockchain_gw.anchor_state_transition(
        claim_number=claim_number,
        from_state="Submitted",
        to_state="Approved",
        actor_name="Officer Suresh (Insurer)",
        actor_role="Insurer",
        remarks="Parametric threshold verified. Approved payout."
    )
    is_valid, msg = blockchain_gw.verify_ledger_integrity()
    assert is_valid is True
    assert "cryptographically verified" in msg
