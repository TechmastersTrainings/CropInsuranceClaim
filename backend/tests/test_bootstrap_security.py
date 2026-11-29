"""Regression tests for single-admin bootstrap and fail-closed telemetry ingestion."""

import os

from backend.app.core.config import settings


DEMO_ACCOUNTS = [
    "farmer.rajesh@agrishield.org",
    "officer.suresh@icici-agri.com",
    "admin.sunita@agrishield.org",
    "v.sharma@agri.gov.in",
]


def test_only_bootstrap_admin_is_seeded(client):
    response = client.post("/api/v1/auth/login-json", json={
        "email": "techmastersinnovations@gmail.com",
        "password": "Fri10Feb@2023",
    })
    assert response.status_code == 200, response.text
    assert response.json()["user"]["role"] == "ADMIN"

    for email in DEMO_ACCOUNTS:
        denied = client.post("/api/v1/auth/login-json", json={"email": email, "password": "anything"})
        assert denied.status_code in (400, 401), (email, denied.text)


def test_telemetry_fails_closed_without_device_key_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "IOT_INGEST_API_KEY", "")
    response = client.post("/api/v1/telemetry/ingest", json={
        "device_identifier": "ESP-GHOST-01",
        "farm_plot_id": 1,
        "temperature": 25.0,
        "moisture": 30.0,
        "humidity": 60.0,
        "rainfall": 0.0,
        "crc_checksum": "CRC32-00000000",
        "sequence_number": 1,
    })
    assert response.status_code == 503, response.text
    assert "IOT_INGEST_API_KEY" in response.json()["detail"]


def test_uploaded_evidence_is_served(client):
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    filename = "static_route_smoke.txt"
    path = os.path.join(settings.UPLOAD_DIR, filename)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write("evidence")

    try:
        response = client.get(f"/uploads/{filename}")
        assert response.status_code == 200, response.text
        assert response.text == "evidence"
    finally:
        os.remove(path)
