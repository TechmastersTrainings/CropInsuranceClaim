from datetime import date, datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
import httpx


DISTRICT_COORDINATES: Dict[str, Tuple[float, float]] = {
    "dharwad": (15.4589, 75.0078),
    "mandya": (12.5218, 76.8951),
    "belagavi": (15.8497, 74.4977),
    "hassan": (13.0072, 76.0962),
    "kalaburagi": (17.3297, 76.8343),
    "raichur": (16.2076, 77.3463),
    "bengaluru": (12.9716, 77.5946),
    "rangareddy": (17.3850, 78.4867),
    "nagpur": (21.1458, 79.0882),
    "pune": (18.5204, 73.8567),
    "nashik": (19.9975, 73.7898),
    "indore": (22.7196, 75.8577),
    "ludhiana": (30.9010, 75.8573),
    "thanjavur": (10.7870, 79.1378),
}

DEFAULT_COORDINATES: Tuple[float, float] = (15.3647, 75.1240)


def resolve_coordinates(
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    district: Optional[str] = None,
) -> Tuple[float, float]:
    """Resolves farm GPS coordinates, falling back to district centroids when unset."""
    if latitude is not None and longitude is not None:
        return float(latitude), float(longitude)
    if district:
        key = district.strip().lower()
        for dist_name, coords in DISTRICT_COORDINATES.items():
            if dist_name in key or key in dist_name:
                return coords
    return DEFAULT_COORDINATES


def compute_consecutive_dry_days(daily_rainfall_mm: List[float], dry_threshold_mm: float = 2.5) -> int:
    """Computes the maximum streak of consecutive dry days (< 2.5 mm rain)."""
    max_streak = 0
    current = 0
    for rain in daily_rainfall_mm:
        if (rain or 0.0) < dry_threshold_mm:
            current += 1
            if current > max_streak:
                max_streak = current
        else:
            current = 0
    return max_streak


def _parse_event_date(event_date_str: Optional[str]) -> date:
    if event_date_str:
        try:
            return datetime.strptime(event_date_str[:10], "%Y-%m-%d").date()
        except ValueError:
            pass
    return date.today()


def fetch_open_meteo_window(
    latitude: float,
    longitude: float,
    event_date_str: Optional[str] = None,
    window_days: int = 21,
    timeout_seconds: float = 5.0,
) -> Optional[Dict[str, Any]]:
    """Queries Open-Meteo archive or forecast API for rainfall, temperature, ET0, and soil moisture."""
    end_dt = min(_parse_event_date(event_date_str), date.today())
    start_dt = end_dt - timedelta(days=max(1, window_days - 1))

    today = date.today()
    use_archive = end_dt <= (today - timedelta(days=5))
    endpoint = (
        "https://archive-api.open-meteo.com/v1/archive"
        if use_archive
        else "https://api.open-meteo.com/v1/forecast"
    )

    params: Dict[str, Any] = {
        "latitude": round(latitude, 4),
        "longitude": round(longitude, 4),
        "daily": "precipitation_sum,temperature_2m_max,temperature_2m_mean,et0_fao_evapotranspiration",
        "timezone": "Asia/Kolkata",
    }
    if use_archive:
        params["start_date"] = start_dt.isoformat()
        params["end_date"] = end_dt.isoformat()
    else:
        params["past_days"] = min(30, window_days)
        params["forecast_days"] = 1
        params["hourly"] = "soil_moisture_0_to_7cm"

    try:
        with httpx.Client(timeout=timeout_seconds) as client:
            resp = client.get(endpoint, params=params)
            if resp.status_code != 200:
                return None
            payload = resp.json()
    except Exception:
        return None

    daily = payload.get("daily") or {}
    rains = [float(x or 0.0) for x in (daily.get("precipitation_sum") or [])]
    max_temps = [float(x) for x in (daily.get("temperature_2m_max") or []) if x is not None]
    mean_temps = [float(x) for x in (daily.get("temperature_2m_mean") or []) if x is not None]
    et0_vals = [float(x or 0.0) for x in (daily.get("et0_fao_evapotranspiration") or [])]

    if not rains and not max_temps:
        return None

    hourly = payload.get("hourly") or {}
    soil_vals = [float(x) for x in (hourly.get("soil_moisture_0_to_7cm") or []) if x is not None]
    # Open-Meteo soil_moisture_0_to_7cm is volumetric m3/m3 (0.0 to ~0.6); convert to percentage
    mean_soil_moisture_pct = round((sum(soil_vals) / len(soil_vals)) * 100.0, 2) if soil_vals else None

    return {
        "source": "open-meteo-archive" if use_archive else "open-meteo-forecast",
        "latitude": round(latitude, 4),
        "longitude": round(longitude, 4),
        "window_start": start_dt.isoformat(),
        "window_end": end_dt.isoformat(),
        "days_observed": len(rains) or len(max_temps),
        "max_daily_rainfall_mm": round(max(rains), 2) if rains else 0.0,
        "cumulative_rainfall_mm": round(sum(rains), 2) if rains else 0.0,
        "consecutive_dry_days": compute_consecutive_dry_days(rains) if rains else 0,
        "max_temp_c": round(max(max_temps), 2) if max_temps else 30.0,
        "mean_temp_c": round(sum(mean_temps) / len(mean_temps), 2) if mean_temps else 28.0,
        "cumulative_et0_mm": round(sum(et0_vals), 2) if et0_vals else 0.0,
        "mean_soil_moisture_pct": mean_soil_moisture_pct,
        "daily_rainfall_series": [round(x, 2) for x in rains[-14:]],
        "daily_dates": (daily.get("time") or [])[-14:],
    }


def fuse_weather_and_iot(
    weather_data: Optional[Dict[str, Any]],
    iot_readings: Optional[List[Dict[str, Any]]],
    latitude: float,
    longitude: float,
) -> Dict[str, Any]:
    """Combines external meteorological data with on-farm IoT probe readings."""
    iot_list = iot_readings or []
    if iot_list:
        iot_temps = [float(r.get("temperature", 28.0)) for r in iot_list]
        iot_moists = [float(r.get("moisture", 24.0)) for r in iot_list]
        iot_rains = [float(r.get("rainfall", 0.0)) for r in iot_list]
        iot_max_temp = max(iot_temps)
        iot_mean_temp = sum(iot_temps) / len(iot_temps)
        iot_mean_moisture = sum(iot_moists) / len(iot_moists)
        iot_total_rain = sum(iot_rains)
        iot_max_rain = max(iot_rains)
        iot_dry_frames = sum(1 for m, r in zip(iot_moists, iot_rains) if r == 0.0 and m < 18.0)
        iot_dry_days_est = int(round(iot_dry_frames * (24 / max(1, len(iot_list)))))
    else:
        iot_max_temp = None
        iot_mean_temp = None
        iot_mean_moisture = None
        iot_total_rain = None
        iot_max_rain = None
        iot_dry_days_est = 0

    if weather_data and iot_list:
        source = f"{weather_data['source']} + iot-sensor-fusion"
        max_daily_rain = max(weather_data["max_daily_rainfall_mm"], iot_max_rain or 0.0)
        cum_rain = max(weather_data["cumulative_rainfall_mm"], iot_total_rain or 0.0)
        dry_days = max(weather_data["consecutive_dry_days"], iot_dry_days_est)
        max_temp = max(weather_data["max_temp_c"], iot_max_temp or 0.0)
        mean_temp = round((weather_data["mean_temp_c"] + (iot_mean_temp or weather_data["mean_temp_c"])) / 2.0, 2)
        soil_moisture = round(iot_mean_moisture, 2)
        et0 = weather_data.get("cumulative_et0_mm", 0.0)
    elif weather_data:
        source = weather_data["source"]
        max_daily_rain = weather_data["max_daily_rainfall_mm"]
        cum_rain = weather_data["cumulative_rainfall_mm"]
        dry_days = weather_data["consecutive_dry_days"]
        max_temp = weather_data["max_temp_c"]
        mean_temp = weather_data["mean_temp_c"]
        soil_moisture = weather_data.get("mean_soil_moisture_pct")
        if soil_moisture is None:
            soil_moisture = 24.0
        et0 = weather_data.get("cumulative_et0_mm", 0.0)
    elif iot_list:
        source = "iot-sensor-only"
        max_daily_rain = round(iot_max_rain or 0.0, 2)
        cum_rain = round(iot_total_rain or 0.0, 2)
        dry_days = iot_dry_days_est
        max_temp = round(iot_max_temp or 28.0, 2)
        mean_temp = round(iot_mean_temp or 26.0, 2)
        soil_moisture = round(iot_mean_moisture or 24.0, 2)
        et0 = round(max(0.0, (mean_temp - 15.0) * 0.28) * 21, 2)
    else:
        source = "agronomic-baseline-fallback"
        max_daily_rain = 0.0
        cum_rain = 12.0
        dry_days = 4
        max_temp = 31.0
        mean_temp = 27.5
        soil_moisture = 24.0
        et0 = 85.0

    return {
        "source": source,
        "latitude": round(latitude, 4),
        "longitude": round(longitude, 4),
        "max_daily_rainfall_mm": round(max_daily_rain, 2),
        "cumulative_rainfall_mm": round(cum_rain, 2),
        "consecutive_dry_days": int(dry_days),
        "max_temp_c": round(max_temp, 2),
        "mean_temp_c": round(mean_temp, 2),
        "soil_moisture_pct": round(float(soil_moisture), 2),
        "cumulative_et0_mm": round(float(et0), 2),
        "iot_reading_count": len(iot_list),
        "daily_rainfall_series": weather_data.get("daily_rainfall_series", []) if weather_data else [],
        "daily_dates": weather_data.get("daily_dates", []) if weather_data else [],
    }
