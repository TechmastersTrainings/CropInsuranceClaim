from datetime import datetime, timezone
from typing import Dict, Any, Optional, List


DEFAULT_THRESHOLD_YIELD_KG_PER_ACRE: Dict[str, float] = {
    "Cotton": 850.0,
    "Paddy (Rice)": 2200.0,
    "Maize": 1800.0,
    "Soybean": 900.0,
    "Wheat": 1600.0,
    "Pulses": 600.0,
    "Sugarcane": 32000.0,
    "Vegetables": 7000.0,
    "Fruits": 4500.0,
}


AGRONOMIC_CROP_REGISTRY: Dict[str, Dict[str, Any]] = {
    "Cotton": {
        "scientific_name": "Gossypium hirsutum",
        "crop_category": "Fiber / Cash Crop",
        "standard_cycle_days": 160,
        "base_sum_insured_per_acre": 45000.0,
        "stages": [
            {"name": "Sowing & Germination", "day_start": 0, "day_end": 20, "vulnerability": 0.4},
            {"name": "Vegetative Growth", "day_start": 21, "day_end": 50, "vulnerability": 0.6},
            {"name": "Squaring & Flowering", "day_start": 51, "day_end": 90, "vulnerability": 1.0},
            {"name": "Boll Formation & Maturation", "day_start": 91, "day_end": 135, "vulnerability": 0.9},
            {"name": "Harvest & Picking", "day_start": 136, "day_end": 160, "vulnerability": 0.7}
        ],
        "parametric_triggers": {
            "drought_min_soil_moisture_pct": 14.0,
            "drought_max_dry_days": 18,
            "excess_rain_24h_mm": 120.0,
            "heatwave_continuous_temp_c": 40.0
        }
    },
    "Paddy (Rice)": {
        "scientific_name": "Oryza sativa",
        "crop_category": "Cereal / Staple Grain",
        "standard_cycle_days": 130,
        "base_sum_insured_per_acre": 40000.0,
        "stages": [
            {"name": "Nursery & Transplanting", "day_start": 0, "day_end": 25, "vulnerability": 0.5},
            {"name": "Tillering", "day_start": 26, "day_end": 55, "vulnerability": 0.7},
            {"name": "Panicle Initiation & Flowering", "day_start": 56, "day_end": 85, "vulnerability": 1.0},
            {"name": "Grain Filling & Milk Stage", "day_start": 86, "day_end": 110, "vulnerability": 0.85},
            {"name": "Maturity & Ripening", "day_start": 111, "day_end": 130, "vulnerability": 0.5}
        ],
        "parametric_triggers": {
            "drought_min_soil_moisture_pct": 20.0,
            "drought_max_dry_days": 12,
            "excess_rain_24h_mm": 180.0,
            "heatwave_continuous_temp_c": 38.0
        }
    },
    "Maize": {
        "scientific_name": "Zea mays",
        "crop_category": "Coarse Cereal / Fodder",
        "standard_cycle_days": 110,
        "base_sum_insured_per_acre": 32000.0,
        "stages": [
            {"name": "Germination & Emergence", "day_start": 0, "day_end": 15, "vulnerability": 0.4},
            {"name": "Knee-High Vegetative", "day_start": 16, "day_end": 45, "vulnerability": 0.7},
            {"name": "Tasseling & Silking", "day_start": 46, "day_end": 75, "vulnerability": 1.0},
            {"name": "Dough & Denting", "day_start": 76, "day_end": 95, "vulnerability": 0.75},
            {"name": "Physiological Maturity", "day_start": 96, "day_end": 110, "vulnerability": 0.3}
        ],
        "parametric_triggers": {
            "drought_min_soil_moisture_pct": 16.0,
            "drought_max_dry_days": 15,
            "excess_rain_24h_mm": 110.0,
            "heatwave_continuous_temp_c": 39.0
        }
    },
    "Soybean": {
        "scientific_name": "Glycine max",
        "crop_category": "Oilseed / Legume",
        "standard_cycle_days": 105,
        "base_sum_insured_per_acre": 35000.0,
        "stages": [
            {"name": "Emergence & Unifoliate", "day_start": 0, "day_end": 15, "vulnerability": 0.4},
            {"name": "Trifoliate Vegetative", "day_start": 16, "day_end": 40, "vulnerability": 0.6},
            {"name": "Flowering & Pod Initiation", "day_start": 41, "day_end": 70, "vulnerability": 1.0},
            {"name": "Pod Filling & Seed Enlargement", "day_start": 71, "day_end": 90, "vulnerability": 0.85},
            {"name": "Maturity & Leaf Senescence", "day_start": 91, "day_end": 105, "vulnerability": 0.4}
        ],
        "parametric_triggers": {
            "drought_min_soil_moisture_pct": 15.0,
            "drought_max_dry_days": 14,
            "excess_rain_24h_mm": 100.0,
            "heatwave_continuous_temp_c": 38.5
        }
    },
    "Wheat": {
        "scientific_name": "Triticum aestivum",
        "crop_category": "Rabi Cereal",
        "standard_cycle_days": 125,
        "base_sum_insured_per_acre": 38000.0,
        "stages": [
            {"name": "Crown Root Initiation (CRI)", "day_start": 0, "day_end": 25, "vulnerability": 0.8},
            {"name": "Jointing & Stem Extension", "day_start": 26, "day_end": 55, "vulnerability": 0.6},
            {"name": "Heading & Anthesis (Flowering)", "day_start": 56, "day_end": 80, "vulnerability": 1.0},
            {"name": "Grain Milking & Dough", "day_start": 81, "day_end": 105, "vulnerability": 0.8},
            {"name": "Ripening & Harvesting", "day_start": 106, "day_end": 125, "vulnerability": 0.3}
        ],
        "parametric_triggers": {
            "drought_min_soil_moisture_pct": 16.0,
            "drought_max_dry_days": 20,
            "excess_rain_24h_mm": 80.0,
            "heatwave_continuous_temp_c": 34.0  # Terminal heat sensitivity
        }
    },
    "Pulses": {
        "scientific_name": "Cajanus cajan / Cicer arietinum",
        "crop_category": "Legume / Protein",
        "standard_cycle_days": 120,
        "base_sum_insured_per_acre": 28000.0,
        "stages": [
            {"name": "Seedling & Vegetative", "day_start": 0, "day_end": 35, "vulnerability": 0.5},
            {"name": "Branching & Budding", "day_start": 36, "day_end": 60, "vulnerability": 0.7},
            {"name": "Flowering & Pod Setting", "day_start": 61, "day_end": 90, "vulnerability": 1.0},
            {"name": "Pod Development", "day_start": 91, "day_end": 110, "vulnerability": 0.8},
            {"name": "Harvesting", "day_start": 111, "day_end": 120, "vulnerability": 0.4}
        ],
        "parametric_triggers": {
            "drought_min_soil_moisture_pct": 12.0,
            "drought_max_dry_days": 22,
            "excess_rain_24h_mm": 75.0,  # Highly prone to root rot in waterlogging
            "heatwave_continuous_temp_c": 39.0
        }
    },
    "Sugarcane": {
        "scientific_name": "Saccharum officinarum",
        "crop_category": "Perennial / Commercial",
        "standard_cycle_days": 360,
        "base_sum_insured_per_acre": 75000.0,
        "stages": [
            {"name": "Germination", "day_start": 0, "day_end": 45, "vulnerability": 0.5},
            {"name": "Tillering & Formative", "day_start": 46, "day_end": 120, "vulnerability": 0.7},
            {"name": "Grand Growth & Elongation", "day_start": 121, "day_end": 270, "vulnerability": 0.9},
            {"name": "Ripening & Sucrose Accumulation", "day_start": 271, "day_end": 360, "vulnerability": 0.6}
        ],
        "parametric_triggers": {
            "drought_min_soil_moisture_pct": 18.0,
            "drought_max_dry_days": 25,
            "excess_rain_24h_mm": 250.0,
            "heatwave_continuous_temp_c": 44.0
        }
    },
    "Vegetables": {
        "scientific_name": "Solanum lycopersicum et al.",
        "crop_category": "Horticultural / Perishable",
        "standard_cycle_days": 90,
        "base_sum_insured_per_acre": 55000.0,
        "stages": [
            {"name": "Transplanting", "day_start": 0, "day_end": 15, "vulnerability": 0.6},
            {"name": "Vegetative & Foliage Growth", "day_start": 16, "day_end": 40, "vulnerability": 0.8},
            {"name": "Flowering & Fruit Setting", "day_start": 41, "day_end": 65, "vulnerability": 1.0},
            {"name": "Fruit Ripening & Multiple Pickings", "day_start": 66, "day_end": 90, "vulnerability": 0.9}
        ],
        "parametric_triggers": {
            "drought_min_soil_moisture_pct": 22.0,
            "drought_max_dry_days": 8,
            "excess_rain_24h_mm": 90.0,
            "heatwave_continuous_temp_c": 37.0
        }
    },
    "Fruits": {
        "scientific_name": "Mangifera indica / Punica granatum",
        "crop_category": "Orchard / Perennial",
        "standard_cycle_days": 240,
        "base_sum_insured_per_acre": 90000.0,
        "stages": [
            {"name": "Dormancy & Flush", "day_start": 0, "day_end": 40, "vulnerability": 0.3},
            {"name": "Blossoming & Pollination", "day_start": 41, "day_end": 80, "vulnerability": 1.0},
            {"name": "Fruit Set & Marble Stage", "day_start": 81, "day_end": 140, "vulnerability": 0.9},
            {"name": "Fruit Enlargement", "day_start": 141, "day_end": 200, "vulnerability": 0.7},
            {"name": "Maturity & Harvest", "day_start": 201, "day_end": 240, "vulnerability": 0.5}
        ],
        "parametric_triggers": {
            "drought_min_soil_moisture_pct": 18.0,
            "drought_max_dry_days": 20,
            "excess_rain_24h_mm": 130.0,
            "heatwave_continuous_temp_c": 42.0
        }
    }
}


def get_canonical_crop_name(crop_name: str) -> str:
    """Resolves a crop string or alias to a canonical key in AGRONOMIC_CROP_REGISTRY."""
    if not crop_name:
        return "Cotton"
    lowered = crop_name.lower()
    for key in AGRONOMIC_CROP_REGISTRY:
        if key.lower() in lowered or lowered in key.lower():
            return key
    return "Cotton"


def get_crop_profile(crop_name: str) -> Dict[str, Any]:
    """Retrieves agronomic profile by crop name with fallback."""
    return AGRONOMIC_CROP_REGISTRY[get_canonical_crop_name(crop_name)]


def compute_cycle_day(
    sowing_date_str: Optional[str],
    event_date_str: Optional[str] = None,
    fallback_day: int = 60,
) -> int:
    """Calculates crop cycle day elapsed from sowing date to damage event date."""
    if not sowing_date_str:
        return max(0, fallback_day)
    try:
        sowing_dt = datetime.strptime(sowing_date_str[:10], "%Y-%m-%d").date()
        ref_dt = (
            datetime.strptime(event_date_str[:10], "%Y-%m-%d").date()
            if event_date_str
            else datetime.now(timezone.utc).date()
        )
        return max(0, (ref_dt - sowing_dt).days)
    except ValueError:
        return max(0, fallback_day)


def resolve_crop_stage(crop_name: str, crop_cycle_day: int) -> Dict[str, Any]:
    """Determines the active growth stage and vulnerability factor (0.3-1.0) for a given cycle day."""
    profile = get_crop_profile(crop_name)
    stages = profile.get("stages", [])
    for stage in stages:
        if stage["day_start"] <= crop_cycle_day <= stage["day_end"]:
            return dict(stage)
    if stages:
        return dict(stages[-1])
    return {"name": "Vegetative / Mid-Season", "day_start": 0, "day_end": 120, "vulnerability": 0.7}


def evaluate_yield_shortfall(
    crop_name: str,
    actual_yield_kg_per_acre: Optional[float],
    threshold_yield_kg_per_acre: Optional[float] = None,
) -> Dict[str, Any]:
    """Calculates PMFBY yield shortfall percentage against the crop's threshold benchmark yield."""
    canonical = get_canonical_crop_name(crop_name)
    threshold = float(
        threshold_yield_kg_per_acre
        if threshold_yield_kg_per_acre and threshold_yield_kg_per_acre > 0
        else DEFAULT_THRESHOLD_YIELD_KG_PER_ACRE.get(canonical, 1000.0)
    )
    if actual_yield_kg_per_acre is None:
        return {
            "evaluated": False,
            "threshold_yield_kg_per_acre": round(threshold, 2),
            "actual_yield_kg_per_acre": None,
            "yield_shortfall_pct": 0.0,
            "shortfall_kg_per_acre": 0.0,
        }

    actual = max(0.0, float(actual_yield_kg_per_acre))
    shortfall_kg = max(0.0, threshold - actual)
    shortfall_pct = round(min(100.0, (shortfall_kg / threshold) * 100.0), 1)
    return {
        "evaluated": True,
        "threshold_yield_kg_per_acre": round(threshold, 2),
        "actual_yield_kg_per_acre": round(actual, 2),
        "yield_shortfall_pct": shortfall_pct,
        "shortfall_kg_per_acre": round(shortfall_kg, 2),
    }


def calculate_comprehensive_crop_loss(
    crop_name: str,
    weather_metrics: Dict[str, Any],
    crop_cycle_day: int = 60,
    actual_yield_kg_per_acre: Optional[float] = None,
    threshold_yield_kg_per_acre: Optional[float] = None,
    canopy_green_index: Optional[float] = None,
    sum_insured: float = 100000.0,
    deductible_pct: float = 10.0,
) -> Dict[str, Any]:
    """Determines crop loss across excess rainfall, drought deficit, heat stress, and yield shortfall."""
    canonical = get_canonical_crop_name(crop_name)
    profile = AGRONOMIC_CROP_REGISTRY[canonical]
    triggers = profile["parametric_triggers"]
    stage = resolve_crop_stage(canonical, crop_cycle_day)
    vulnerability = float(stage.get("vulnerability", 0.7))
    # Stage multiplier scales impact between 0.65x (low vulnerability) and 1.15x (peak flowering/reproductive stage)
    stage_multiplier = 0.65 + (vulnerability * 0.50)

    max_daily_rain = float(weather_metrics.get("max_daily_rainfall_mm", 0.0))
    cum_rain = float(weather_metrics.get("cumulative_rainfall_mm", 0.0))
    dry_days = int(weather_metrics.get("consecutive_dry_days", 0))
    soil_moisture = float(weather_metrics.get("soil_moisture_pct", 24.0))
    max_temp = float(weather_metrics.get("max_temp_c", 30.0))
    et0 = float(weather_metrics.get("cumulative_et0_mm", 0.0))

    trigger_reasons: List[str] = []

    # 1. Excess Rainfall & Waterlogging Loss %
    rain_limit = float(triggers["excess_rain_24h_mm"])
    rain_loss = 0.0
    if max_daily_rain >= rain_limit:
        excess_ratio = (max_daily_rain - rain_limit) / max(1.0, rain_limit)
        base_rain_loss = 35.0 + min(50.0, excess_ratio * 65.0)
        if soil_moisture > 40.0:
            base_rain_loss += 10.0
        rain_loss = round(min(100.0, base_rain_loss * stage_multiplier), 1)
        trigger_reasons.append(
            f"24h rainfall ({max_daily_rain:.1f}mm) breached {canonical} flood threshold ({rain_limit:.1f}mm)"
        )
    elif cum_rain >= rain_limit * 1.8 and soil_moisture > 42.0:
        rain_loss = round(min(85.0, 28.0 * stage_multiplier), 1)
        trigger_reasons.append(
            f"Prolonged waterlogging ({cum_rain:.1f}mm cumulative rain, {soil_moisture:.1f}% soil saturation)"
        )

    # 2. Drought & Moisture Deficit Loss %
    drought_moisture_limit = float(triggers["drought_min_soil_moisture_pct"])
    max_dry_limit = int(triggers["drought_max_dry_days"])
    drought_loss = 0.0
    if dry_days >= max_dry_limit or soil_moisture <= drought_moisture_limit:
        dry_ratio = max(0.0, (dry_days - max_dry_limit * 0.6) / max(1.0, max_dry_limit))
        moist_deficit = max(0.0, (drought_moisture_limit - soil_moisture) / max(1.0, drought_moisture_limit))
        et_stress = 8.0 if (et0 > 95.0 and cum_rain < 15.0) else 0.0
        base_drought = 25.0 + min(45.0, dry_ratio * 35.0) + min(30.0, moist_deficit * 55.0) + et_stress
        drought_loss = round(min(100.0, base_drought * stage_multiplier), 1)
        trigger_reasons.append(
            f"Drought deficit ({dry_days} dry days vs {max_dry_limit}d limit; {soil_moisture:.1f}% moisture vs {drought_moisture_limit:.1f}% min)"
        )

    # 3. Heatwave Thermal Stress Loss %
    heat_limit = float(triggers["heatwave_continuous_temp_c"])
    heat_loss = 0.0
    if max_temp >= heat_limit:
        temp_excess = max_temp - heat_limit
        base_heat = 22.0 + min(55.0, temp_excess * 7.5)
        heat_loss = round(min(100.0, base_heat * stage_multiplier), 1)
        trigger_reasons.append(
            f"Peak temperature ({max_temp:.1f}°C) exceeded {canonical} heatwave limit ({heat_limit:.1f}°C)"
        )

    # 4. Yield Shortfall ("No Proper Yield") Loss %
    yield_eval = evaluate_yield_shortfall(
        canonical,
        actual_yield_kg_per_acre=actual_yield_kg_per_acre,
        threshold_yield_kg_per_acre=threshold_yield_kg_per_acre,
    )
    yield_loss = yield_eval["yield_shortfall_pct"]
    if yield_eval["evaluated"] and yield_loss > 0:
        trigger_reasons.append(
            f"Measured yield ({yield_eval['actual_yield_kg_per_acre']} kg/ac) fell {yield_loss}% below threshold ({yield_eval['threshold_yield_kg_per_acre']} kg/ac)"
        )
    elif not yield_eval["evaluated"] and canopy_green_index is not None and canopy_green_index < 0.40:
        # Vegetative canopy stress proxy before final harvest weight is available
        yield_loss = round(min(90.0, (0.55 - canopy_green_index) * 140.0), 1)
        trigger_reasons.append(
            f"Low canopy vigor index ({canopy_green_index:.2f}) indicates projected yield reduction"
        )

    # Combine weather perils (capped at 100%) and reconcile with measured yield shortfall
    weather_combined = min(100.0, round(max(rain_loss, drought_loss, heat_loss) + 0.25 * (
        rain_loss + drought_loss + heat_loss - max(rain_loss, drought_loss, heat_loss)
    ), 1))
    overall_loss = round(max(weather_combined, yield_loss), 1)

    cause_scores = {
        "Excess Rainfall / Waterlogging": rain_loss,
        "Severe Drought / Moisture Deficit": drought_loss,
        "Heatwave Thermal Stress": heat_loss,
        "Yield Shortfall (Low Harvest / Crop Failure)": yield_loss,
    }
    top_cause, top_score = max(cause_scores.items(), key=lambda item: item[1])
    primary_cause = top_cause if top_score > 0 else "Normal Agronomic Conditions (No Trigger Breached)"
    trigger_breached = len(trigger_reasons) > 0 and overall_loss > deductible_pct

    payout_summary = evaluate_parametric_payout(
        sum_insured=sum_insured,
        loss_percentage=overall_loss,
        deductible_pct=deductible_pct,
    )

    if trigger_reasons:
        advisory = (
            f"Detected {primary_cause} for {canonical} during '{stage['name']}' "
            f"(cycle day {crop_cycle_day}, vulnerability {vulnerability:.2f}). "
            f"Reasons: {'; '.join(trigger_reasons)}. "
            f"Overall estimated loss: {overall_loss}% -> {payout_summary['status_note']}"
        )
    else:
        advisory = (
            f"No parametric weather trigger or yield shortfall breached for {canonical} "
            f"during '{stage['name']}' (cycle day {crop_cycle_day}). Estimated loss: {overall_loss}%."
        )

    return {
        "crop_name": canonical,
        "crop_cycle_day": crop_cycle_day,
        "stage_name": stage["name"],
        "stage_vulnerability": vulnerability,
        "rainfall_loss_pct": rain_loss,
        "drought_loss_pct": drought_loss,
        "heat_loss_pct": heat_loss,
        "yield_shortfall_loss_pct": yield_loss,
        "overall_loss_pct": overall_loss,
        "primary_cause": primary_cause,
        "trigger_breached": trigger_breached,
        "trigger_reasons": trigger_reasons,
        "yield_evaluation": yield_eval,
        "payout_summary": payout_summary,
        "advisory_summary": advisory,
    }


def evaluate_parametric_payout(
    sum_insured: float,
    loss_percentage: float,
    deductible_pct: float = 10.0
) -> Dict[str, Any]:
    """Computes legal parametric payout entitlement in accordance with PMFBY standards.
    
    Formula:
    Payout = Sum_Insured * min(1.0, max(0.0, (Loss% - Deductible%) / (100% - Deductible%)))
    """
    sum_insured = max(0.0, float(sum_insured or 0.0))
    loss_percentage = min(100.0, max(0.0, float(loss_percentage or 0.0)))
    deductible_pct = min(99.0, max(0.0, float(deductible_pct or 0.0)))  # avoids division by zero at 100%

    if loss_percentage <= deductible_pct:
        payout_pct = 0.0
        payout_amount = 0.0
        status_note = f"Observed loss ({loss_percentage}%) below policy deductible threshold ({deductible_pct}%)."
    else:
        effective_factor = (loss_percentage - deductible_pct) / (100.0 - deductible_pct)
        payout_pct = min(100.0, max(0.0, round(effective_factor * 100.0, 1)))
        payout_amount = round(sum_insured * (payout_pct / 100.0), 2)
        status_note = f"Parametric claim entitled to {payout_pct}% payout (₹{payout_amount:,.2f}) after {deductible_pct}% deductible deduction."

    return {
        "sum_insured": sum_insured,
        "loss_percentage": loss_percentage,
        "deductible_pct": deductible_pct,
        "payout_percentage": payout_pct,
        "payout_amount": payout_amount,
        "status_note": status_note
    }
