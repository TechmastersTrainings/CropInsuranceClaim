import React, { useState } from "react";
import { CloudRain, Sun, Thermometer, Sprout, Scale, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { evaluateClaimCropLoss, evaluateCropLoss } from "../services/api";

export function CropLossAnalyzerCard({ claim, onApplyLoss, onEvaluated }) {
  const cropName = claim?.crop || "";
  const [sowingDate, setSowingDate] = useState("");
  const [actualYield, setActualYield] = useState("");
  const [thresholdYield, setThresholdYield] = useState("");
  const [deductiblePct, setDeductiblePct] = useState("");
  const [fetchLiveWeather, setFetchLiveWeather] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const handleAnalyze = async () => {
    if (!cropName) {
      setError("No crop is recorded on this claim; analysis requires a crop name.");
      return;
    }
    setLoading(true);
    setError(null);
    const payload = {
      crop_name: cropName,
      sowing_date: sowingDate || null,
      event_date: claim?.eventDate || null,
      actual_yield_kg_per_acre: actualYield !== "" ? parseFloat(actualYield) : null,
      threshold_yield_kg_per_acre: thresholdYield !== "" ? parseFloat(thresholdYield) : null,
      sum_insured: claim?.claimedAmount ?? null,
      deductible_pct: deductiblePct !== "" ? parseFloat(deductiblePct) : null,
      fetch_live_weather: fetchLiveWeather,
    };

    try {
      const data = claim?.backendId
        ? await evaluateClaimCropLoss(claim.backendId, payload)
        : await evaluateCropLoss(payload);
      setResult(data);
      onEvaluated?.(data);
    } catch (err) {
      setError(err.message || "Could not evaluate weather & yield loss");
    } finally {
      setLoading(false);
    }
  };

  const perilBars = result
    ? [
        { label: "Excess Rainfall / Flood", value: result.rainfall_loss_pct, color: "var(--color-info)", icon: CloudRain },
        { label: "Drought / Moisture Deficit", value: result.drought_loss_pct, color: "var(--color-accent-amber)", icon: Sun },
        { label: "Heatwave Thermal Stress", value: result.heat_loss_pct, color: "var(--color-danger)", icon: Thermometer },
        { label: "Yield Shortfall (Low Harvest)", value: result.yield_shortfall_loss_pct, color: "var(--color-primary)", icon: Scale },
      ]
    : [];

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: "wrap", gap: 10 }}>
        <h3 className="card-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <CloudRain size={18} style={{ color: "var(--color-info)" }} />
          <span>Live Weather Oracle & Yield Shortfall Loss Engine</span>
        </h3>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleAnalyze}
          disabled={loading || !cropName}
          style={{ padding: "8px 14px", fontSize: "0.84rem" }}
        >
          {loading ? <Loader2 size={15} className="spin-animation" /> : <Sprout size={15} />}
          <span>{loading ? "Evaluating Weather & Yield..." : "Analyze Weather + Yield Loss"}</span>
        </button>
      </div>

      {!cropName && (
        <div className="alert-banner alert-info" style={{ marginBottom: 12, fontSize: "0.84rem" }}>
          No crop is recorded on this claim — analysis is disabled until a crop is available.
        </div>
      )}

      {/* Parameter Inputs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 14 }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" style={{ fontSize: "0.76rem" }}>Sowing Date (Stage Timing)</label>
          <input
            type="date"
            className="form-control"
            value={sowingDate}
            onChange={(e) => setSowingDate(e.target.value)}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" style={{ fontSize: "0.76rem" }}>Measured Yield (kg / acre)</label>
          <input
            type="number"
            min="0"
            step="10"
            className="form-control"
            placeholder="Optional e.g. 340"
            value={actualYield}
            onChange={(e) => setActualYield(e.target.value)}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" style={{ fontSize: "0.76rem" }}>Threshold Yield (kg / acre)</label>
          <input
            type="number"
            min="1"
            step="50"
            className="form-control"
            placeholder="Enter from crop policy"
            value={thresholdYield}
            onChange={(e) => setThresholdYield(e.target.value)}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" style={{ fontSize: "0.76rem" }}>Deductible % (optional)</label>
          <input
            type="number"
            min="0"
            max="100"
            step="0.5"
            className="form-control"
            placeholder="Backend default"
            value={deductiblePct}
            onChange={(e) => setDeductiblePct(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 6 }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.8rem", fontWeight: 600, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={fetchLiveWeather}
              onChange={(e) => setFetchLiveWeather(e.target.checked)}
            />
            <span>Fetch Live Open-Meteo</span>
          </label>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 12, fontSize: "0.84rem" }}>
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Top Outcome Banner */}
          <div style={{
            padding: 14,
            borderRadius: "var(--radius-sm)",
            background: result.trigger_breached ? "var(--color-amber-soft)" : "var(--color-primary-soft)",
            border: `1px solid ${result.trigger_breached ? "var(--color-accent-amber)" : "var(--color-primary-tint)"}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}>
            <div>
              <div style={{ fontSize: "0.78rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)" }}>
                Primary Loss Driver ({result.stage_name} · Day {result.crop_cycle_day} · Vulnerability {result.stage_vulnerability}x)
              </div>
              <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "var(--text-main)", marginTop: 2 }}>
                {result.primary_cause} — Overall Assessed Loss: {result.overall_loss_pct}%
              </div>
            </div>

            {onApplyLoss && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onApplyLoss(result.overall_loss_pct)}
                style={{ fontSize: "0.82rem", padding: "7px 12px" }}
              >
                <CheckCircle2 size={15} />
                <span>Apply {result.overall_loss_pct}% to Payout Calculator</span>
              </button>
            )}
          </div>

          {/* Peril Breakdown Bars */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {perilBars.map((bar) => {
              const Icon = bar.icon;
              return (
                <div key={bar.label} style={{ padding: 10, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", fontWeight: 600, marginBottom: 6 }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                      <Icon size={14} color={bar.color} />
                      {bar.label}
                    </span>
                    <strong>{bar.value ?? "—"}%</strong>
                  </div>
                  <div style={{ height: 7, background: "var(--bg-surface)", borderRadius: "var(--radius-pill)", overflow: "hidden" }}>
                    <div style={{ width: `${Math.min(100, Number(bar.value || 0))}%`, height: "100%", background: bar.color }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Fused Weather Telemetry Grid */}
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(125px, 1fr))",
            gap: 8,
            padding: 12,
            background: "var(--bg-subtle)",
            borderRadius: "var(--radius-sm)",
            fontSize: "0.8rem",
          }}>
            <div><strong>Source:</strong> {result.weather_summary?.source}</div>
            <div><strong>24h Peak Rain:</strong> {result.weather_summary?.max_daily_rainfall_mm} mm</div>
            <div><strong>21d Total Rain:</strong> {result.weather_summary?.cumulative_rainfall_mm} mm</div>
            <div><strong>Max Dry Streak:</strong> {result.weather_summary?.consecutive_dry_days} days</div>
            <div><strong>Peak Temp:</strong> {result.weather_summary?.max_temp_c}°C</div>
            <div><strong>Soil Moisture:</strong> {result.weather_summary?.soil_moisture_pct}%</div>
          </div>

          <div style={{ fontSize: "0.84rem", color: "var(--text-main)", lineHeight: 1.5 }}>
            <strong>Advisory Summary:</strong> {result.advisory_summary}
          </div>
        </div>
      )}
    </div>
  );
}
