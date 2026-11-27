from fastapi import status
from backend.app.core.agronomic_rules import (
    calculate_comprehensive_crop_loss,
    compute_cycle_day,
    evaluate_yield_shortfall,
    resolve_crop_stage,
)
from backend.app.core.weather_oracle import compute_consecutive_dry_days, fuse_weather_and_iot


def test_consecutive_dry_days_and_stage_vulnerability():
    series = [12.0, 0.0, 1.0, 0.5, 0.0, 0.0, 22.0, 0.0, 0.0]
    assert compute_consecutive_dry_days(series) == 5

    day = compute_cycle_day("2026-06-01", "2026-08-10")
    assert day == 70
    stage = resolve_crop_stage("Cotton", day)
    assert stage["name"] == "Squaring & Flowering"
    assert stage["vulnerability"] == 1.0


def test_excess_rainfall_triggers_flood_loss_and_payout():
    weather = {
        "max_daily_rainfall_mm": 195.0,
        "cumulative_rainfall_mm": 260.0,
        "consecutive_dry_days": 1,
        "soil_moisture_pct": 52.0,
        "max_temp_c": 27.0,
        "cumulative_et0_mm": 40.0,
    }
    res = calculate_comprehensive_crop_loss(
        crop_name="Paddy (Rice)",
        weather_metrics=weather,
        crop_cycle_day=65,
        sum_insured=100000.0,
        deductible_pct=10.0,
    )
    assert res["rainfall_loss_pct"] > 45.0
    assert res["primary_cause"] == "Excess Rainfall / Waterlogging"
    assert res["trigger_breached"] is True
    assert res["payout_summary"]["payout_amount"] > 0.0


def test_drought_and_yield_shortfall_determination():
    yield_eval = evaluate_yield_shortfall("Cotton", actual_yield_kg_per_acre=340.0, threshold_yield_kg_per_acre=850.0)
    assert yield_eval["yield_shortfall_pct"] == 60.0
    assert yield_eval["shortfall_kg_per_acre"] == 510.0

    weather = {
        "max_daily_rainfall_mm": 0.0,
        "cumulative_rainfall_mm": 1.0,
        "consecutive_dry_days": 24,
        "soil_moisture_pct": 9.5,
        "max_temp_c": 39.0,
        "cumulative_et0_mm": 120.0,
    }
    res = calculate_comprehensive_crop_loss(
        crop_name="Cotton",
        weather_metrics=weather,
        crop_cycle_day=70,
        actual_yield_kg_per_acre=340.0,
        threshold_yield_kg_per_acre=850.0,
        sum_insured=100000.0,
        deductible_pct=10.0,
    )
    assert res["drought_loss_pct"] > 50.0
    assert res["yield_shortfall_loss_pct"] == 60.0
    assert res["overall_loss_pct"] >= 60.0
    assert res["trigger_breached"] is True


def test_weather_iot_fusion_handles_offline_weather():
    fused = fuse_weather_and_iot(
        weather_data=None,
        iot_readings=[
            {"temperature": 41.0, "moisture": 10.0, "rainfall": 0.0},
            {"temperature": 42.5, "moisture": 9.0, "rainfall": 0.0},
        ],
        latitude=15.36,
        longitude=75.12,
    )
    assert fused["source"] == "iot-sensor-only"
    assert fused["max_temp_c"] == 42.5
    assert fused["soil_moisture_pct"] == 9.5
    assert fused["consecutive_dry_days"] == 24


def test_api_evaluate_crop_loss_and_claim_endpoint(client, farmer_token, insurer_token):
    headers_farmer = {"Authorization": f"Bearer {farmer_token}"}
    headers_insurer = {"Authorization": f"Bearer {insurer_token}"}

    res = client.post(
        "/api/v1/claims/evaluate-crop-loss",
        json={
            "crop_name": "Wheat",
            "sowing_date": "2026-01-01",
            "event_date": "2026-03-10",
            "actual_yield_kg_per_acre": 640.0,
            "threshold_yield_kg_per_acre": 1600.0,
            "sum_insured": 80000.0,
            "deductible_pct": 10.0,
            "fetch_live_weather": False,
        },
        headers=headers_farmer,
    )
    assert res.status_code == status.HTTP_200_OK
    data = res.json()
    assert data["crop_name"] == "Wheat"
    assert data["yield_shortfall_loss_pct"] == 60.0
    assert data["overall_loss_pct"] >= 60.0
    assert data["payout_summary"]["payout_amount"] > 0

    claim_res = client.post(
        "/api/v1/claims/1/evaluate-crop-loss",
        json={
            "actual_yield_kg_per_acre": 425.0,
            "threshold_yield_kg_per_acre": 850.0,
            "fetch_live_weather": False,
        },
        headers=headers_insurer,
    )
    assert claim_res.status_code == status.HTTP_200_OK
    cdata = claim_res.json()
    assert cdata["claim_id"] == 1
    assert cdata["yield_shortfall_loss_pct"] == 50.0
    assert cdata["primary_cause"] == "Yield Shortfall (Low Harvest / Crop Failure)"

    bench_res = client.get("/api/v1/claims/yield-benchmarks")
    assert bench_res.status_code == status.HTTP_200_OK
    assert bench_res.json()["Cotton"] == 850.0
