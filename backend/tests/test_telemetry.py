import pytest
from fastapi import status
from backend.app.core.telemetry_integrity import canonical_frame_token, compute_frame_crc


def make_frame(device="ESP-DEV-001", plot=1, temp=38.6, moist=11.4, hum=42.0, rain=0.0, seq=1):
    token = canonical_frame_token(device, plot, temp, moist, hum, rain, seq)
    return {
        "device_identifier": device,
        "farm_plot_id": plot,
        "temperature": temp,
        "moisture": moist,
        "humidity": hum,
        "rainfall": rain,
        "crc_checksum": compute_frame_crc(token),
        "sequence_number": seq,
    }


def test_telemetry_ingestion_and_crc_verification(client):
    response = client.post("/api/v1/telemetry/ingest", json=make_frame(seq=100))
    assert response.status_code == status.HTTP_201_CREATED, response.text
    data = response.json()
    assert data["crc_valid"] is True
    assert data["temperature"] == 38.6
    assert data["moisture"] == 11.4


def test_corrupted_crc_frame_rejected(client):
    frame = make_frame(seq=200)
    frame["moisture"] = 55.0  # payload altered after the checksum was computed
    response = client.post("/api/v1/telemetry/ingest", json=frame)
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT
    assert "CRC32" in response.json()["detail"]


def test_frame_without_sequence_number_rejected(client):
    frame = make_frame(seq=300)
    frame.pop("sequence_number")
    response = client.post("/api/v1/telemetry/ingest", json=frame)
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT


def test_replayed_frame_rejected(client):
    frame = make_frame(device="ESP-REPLAY-01", seq=5)
    first = client.post("/api/v1/telemetry/ingest", json=frame)
    assert first.status_code == status.HTTP_201_CREATED
    replay = client.post("/api/v1/telemetry/ingest", json=frame)
    assert replay.status_code == status.HTTP_409_CONFLICT
    assert "Replayed" in replay.json()["detail"]


def test_device_bound_to_other_plot_rejected(client):
    # ESP-DEV-002 is registered on plot 2 in the fixtures
    response = client.post("/api/v1/telemetry/ingest", json=make_frame(device="ESP-DEV-002", plot=1, seq=10))
    assert response.status_code == status.HTTP_409_CONFLICT


def test_unknown_plot_rejected(client):
    response = client.post("/api/v1/telemetry/ingest", json=make_frame(device="ESP-GHOST-01", plot=9999, seq=1))
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_telemetry_readings_query(client, insurer_token):
    response = client.get("/api/v1/telemetry/readings?farm_plot_id=1&limit=10",
                          headers={"Authorization": f"Bearer {insurer_token}"})
    assert response.status_code == status.HTTP_200_OK
    readings = response.json()
    assert isinstance(readings, list)
    assert len(readings) >= 1


def test_telemetry_requires_authentication_and_tenancy(client, other_farmer_token):
    assert client.get("/api/v1/telemetry/readings").status_code == status.HTTP_401_UNAUTHORIZED
    response = client.get("/api/v1/telemetry/readings?farm_plot_id=1",
                          headers={"Authorization": f"Bearer {other_farmer_token}"})
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_device_registry_query(client, admin_token):
    assert client.get("/api/v1/devices").status_code == status.HTTP_401_UNAUTHORIZED
    response = client.get("/api/v1/devices", headers={"Authorization": f"Bearer {admin_token}"})
    assert response.status_code == status.HTTP_200_OK
    assert len(response.json()) >= 2
