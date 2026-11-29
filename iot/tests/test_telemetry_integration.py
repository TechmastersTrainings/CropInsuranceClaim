import pytest
from fastapi import status
from iot.simulator.esp32_simulator import ESP32DeviceSimulator, AgronomicScenario, build_ingest_payload


def test_esp32_frame_ingestion_api(client):
    sim = ESP32DeviceSimulator("ESP-LIVE-TEST-001", farm_plot_id=1, scenario=AgronomicScenario.NORMAL)
    frame = sim.simulate_telemetry_reading()

    response = client.post("/api/v1/telemetry/ingest", json=build_ingest_payload(frame))
    assert response.status_code == status.HTTP_201_CREATED, response.text
    data = response.json()
    assert data["crc_valid"] is True
    assert data["temperature"] == frame["temperature"]
    assert data["moisture"] == frame["moisture"]


def test_drought_threshold_alert_generation(client, farmer_token):
    sim = ESP32DeviceSimulator("ESP-DROUGHT-ALERT-001", farm_plot_id=1, scenario=AgronomicScenario.DROUGHT)
    frame = sim.simulate_telemetry_reading()
    # Force critical desiccated moisture, then recompute the CRC exactly as the firmware would
    frame["moisture"] = 9.5
    frame["rainfall"] = 0.0
    token = (f"{frame['device_identifier']}:{frame['farm_plot_id']}:{frame['temperature']:.2f}:"
             f"{frame['moisture']:.2f}:{frame['humidity']:.2f}:{frame['rainfall']:.2f}:{frame['sequence_number']}")
    frame["crc_checksum"] = ESP32DeviceSimulator.calculate_crc32(token)

    response = client.post("/api/v1/telemetry/ingest", json=build_ingest_payload(frame))
    assert response.status_code == status.HTTP_201_CREATED, response.text
    assert response.json()["moisture"] == 9.5

    notes = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {farmer_token}"}).json()
    assert any("9.5%" in n["message"] for n in notes)


def test_simulator_frame_crc_matches_backend_rule():
    from backend.app.core.telemetry_integrity import canonical_frame_token, compute_frame_crc
    sim = ESP32DeviceSimulator("ESP-CRC-PARITY", farm_plot_id=3, scenario=AgronomicScenario.FLOOD)
    for _ in range(25):
        f = sim.simulate_telemetry_reading()
        token = canonical_frame_token(f["device_identifier"], f["farm_plot_id"], f["temperature"],
                                      f["moisture"], f["humidity"], f["rainfall"], f["sequence_number"])
        assert compute_frame_crc(token) == f["crc_checksum"]
