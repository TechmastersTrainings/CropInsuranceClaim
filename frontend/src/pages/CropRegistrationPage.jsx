import React, { useState } from "react";
import { Sprout, Info, Droplet, Sun, CheckCircle2, AlertTriangle } from "lucide-react";
import { useApp } from "../context/useApp";
import { updateFarmPlot } from "../services/api";

export function CropRegistrationPage() {
  const { crops, farms, refreshEnrollments } = useApp();
  const [selectedCropId, setSelectedCropId] = useState("");
  const [selectedFarm, setSelectedFarm] = useState("");
  const [sowingDate, setSowingDate] = useState("");
  const [estimatedYield, setEstimatedYield] = useState("");
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const crop = crops.find((c) => c.id === selectedCropId) || crops[0] || null;
  const activeFarmId = selectedFarm || (farms[0]?.id ? String(farms[0].id) : "");

  const handleLinkCrop = async (e) => {
    e.preventDefault();
    setSuccessMsg("");
    setErrorMsg("");
    if (!activeFarmId) {
      setErrorMsg("Please select or register a farm plot first.");
      return;
    }
    if (!crop) {
      setErrorMsg("Please select a crop type.");
      return;
    }
    setSaving(true);
    try {
      await updateFarmPlot(activeFarmId, {
        active_crop_name: crop.name,
        ...(crop.soilType ? { soil_type: crop.soilType } : {}),
      });
      await refreshEnrollments?.();
      const targetFarm = farms.find((f) => String(f.id) === String(activeFarmId));
      setSuccessMsg(
        `Updated "${targetFarm?.name || `Plot #${activeFarmId}`}" active crop to ${crop.name}.`
      );
    } catch (err) {
      setErrorMsg(err.message || "Failed to update plot crop.");
    } finally {
      setSaving(false);
    }
  };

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

      {successMsg && (
        <div className="alert-banner alert-success" style={{ marginBottom: 20 }}>
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 20 }}>
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid-3" style={{ marginBottom: 24 }}>
        <div className="card" style={{ gridColumn: "span 1" }}>
          <div className="card-header">
            <h3 className="card-title">Assign / Edit Plot Crop</h3>
          </div>
          <form onSubmit={handleLinkCrop}>
            <div className="form-group">
              <label className="form-label">Farm Plot</label>
              <select
                className="form-control"
                value={activeFarmId}
                onChange={(e) => setSelectedFarm(e.target.value)}
                disabled={farms.length === 0}
              >
                {farms.length === 0 ? (
                  <option value="">No farm plots yet</option>
                ) : (
                  farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} {f.surveyNo ? `(${f.surveyNo})` : ""} — {f.activeCrop || "No crop"}
                    </option>
                  ))
                )}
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
              <input type="date" className="form-control" value={sowingDate} onChange={(e) => setSowingDate(e.target.value)} />
            </div>

            <div className="form-group">
              <label className="form-label">Estimated Yield (Quintals/Acre)</label>
              <input
                type="number"
                step="0.5"
                className="form-control"
                value={estimatedYield}
                onChange={(e) => setEstimatedYield(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: 8 }}
              disabled={saving || farms.length === 0 || crops.length === 0}
            >
              {saving ? "Saving..." : "Update Plot Crop"}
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
