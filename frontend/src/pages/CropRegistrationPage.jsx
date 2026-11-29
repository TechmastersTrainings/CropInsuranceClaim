import React, { useState } from "react";
import { Sprout, Info, Droplet, Sun, Lock } from "lucide-react";
import { useApp } from "../context/useApp";

export function CropRegistrationPage() {
  const { crops, farms } = useApp();
  const [selectedCropId, setSelectedCropId] = useState("");
  const [selectedFarm, setSelectedFarm] = useState("");
  const [sowingDate, setSowingDate] = useState("");
  const [estimatedYield, setEstimatedYield] = useState("");

  const crop = crops.find((c) => c.id === selectedCropId) || crops[0] || null;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Sprout size={28} />
            <span>Crop & Growing-Period Registry</span>
          </h1>
          <p className="page-subtitle">
            Crop-specific growth cycles and environmental thresholds recorded in the backend registry.
          </p>
        </div>
      </div>

      <div className="alert-banner alert-info" style={{ marginBottom: 20 }}>
        <Lock size={18} />
        <span>
          Linking a crop cycle to a plot is disabled: the backend exposes no crop-to-plot update endpoint.
          The form below is read-only.
        </span>
      </div>

      <div className="grid-3" style={{ marginBottom: 24 }}>
        <div className="card" style={{ gridColumn: "span 1" }}>
          <div className="card-header">
            <h3 className="card-title">Growing Season (Read-Only)</h3>
          </div>
          <form onSubmit={(e) => e.preventDefault()}>
            <div className="form-group">
              <label className="form-label">Farm Plot</label>
              <select className="form-control" value={selectedFarm} onChange={(e) => setSelectedFarm(e.target.value)} disabled>
                <option value="">{farms.length === 0 ? "No farm plots yet" : "Select a plot"}</option>
                {farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} {f.surveyNo ? `(${f.surveyNo})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Crop Type</label>
              <select
                className="form-control"
                value={crop?.id || ""}
                onChange={(e) => setSelectedCropId(e.target.value)}
                disabled={crops.length === 0}
              >
                {crops.length === 0 ? (
                  <option value="">No crops yet — add crops in Crop Config</option>
                ) : (
                  crops.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.season})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Sowing Date</label>
              <input type="date" className="form-control" value={sowingDate} onChange={(e) => setSowingDate(e.target.value)} disabled />
            </div>

            <div className="form-group">
              <label className="form-label">Estimated Yield (Quintals/Acre)</label>
              <input
                type="number"
                step="0.5"
                className="form-control"
                value={estimatedYield}
                onChange={(e) => setEstimatedYield(e.target.value)}
                disabled
              />
            </div>

            <button type="submit" className="btn btn-secondary" style={{ width: "100%", marginTop: 8 }} disabled>
              Link Crop to Plot (Unavailable)
            </button>
          </form>
        </div>

        <div className="card" style={{ gridColumn: "span 2" }}>
          <div className="card-header">
            <div>
              <h3 className="card-title" style={{ color: "var(--color-primary)" }}>
                {crop ? `${crop.name} — Biological & Climate Thresholds` : "No crop selected"}
              </h3>
              {crop && (
                <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                  Season: {crop.season || "—"} | Cycle: {crop.cycleDays ?? "—"} days
                </span>
              )}
            </div>
            <span className="badge badge-evidence">Registry Data</span>
          </div>

          {crop ? (
            <>
              <div className="grid-2" style={{ marginBottom: 16 }}>
                <div style={{ padding: 12, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--color-accent-amber)", fontWeight: 600, fontSize: "0.85rem" }}>
                    <Sun size={16} /> Temperature Bounds
                  </div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, marginTop: 4 }}>
                    {crop.minTemp ?? "—"}°C - {crop.maxTemp ?? "—"}°C
                  </div>
                </div>

                <div style={{ padding: 12, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--color-info)", fontWeight: 600, fontSize: "0.85rem" }}>
                    <Droplet size={16} /> Moisture Trigger
                  </div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, marginTop: 4 }}>
                    Min moisture: {crop.moistureThreshold ?? "—"}%
                  </div>
                </div>
              </div>

              <div style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: 16 }}>
                <strong>Soil type:</strong> {crop.soilType || "—"} | <strong>Minimum annual rainfall:</strong> {crop.minRain ?? "—"} mm
              </div>
            </>
          ) : (
            <div style={{ textAlign: "center", padding: "28px 12px", color: "var(--text-muted)" }}>
              No crops yet — add crops from the Crop Config page.
            </div>
          )}

          <div style={{ padding: 12, background: "var(--color-primary-soft)", borderRadius: "var(--radius-sm)", fontSize: "0.825rem", color: "var(--color-primary)" }}>
            <Info size={16} style={{ display: "inline", verticalAlign: "middle", marginRight: 6 }} />
            Crop thresholds are displayed for reference only; no automatic payout calibration is performed by this page.
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Crop Registry ({crops.length})</h3>
        </div>
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Crop Code</th>
                <th>Crop Name</th>
                <th>Season</th>
                <th>Duration (Days)</th>
                <th>Temperature Range</th>
                <th>Soil Type</th>
                <th>Moisture Trigger</th>
              </tr>
            </thead>
            <tbody>
              {crops.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                    No crops yet — add one in Crop Config.
                  </td>
                </tr>
              ) : (
                crops.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.id}</strong></td>
                    <td><strong>{c.name}</strong></td>
                    <td>{c.season || "—"}</td>
                    <td>{c.cycleDays ?? "—"} days</td>
                    <td>{c.minTemp ?? "—"}°C - {c.maxTemp ?? "—"}°C</td>
                    <td>{c.soilType || "—"}</td>
                    <td><span className="badge badge-evidence">{c.moistureThreshold ?? "—"}%</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
