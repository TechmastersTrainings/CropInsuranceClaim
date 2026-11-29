import React, { useState } from "react";
import { Activity, ShieldAlert, AlertTriangle, FileText, Info, Loader2, Sparkles, Database } from "lucide-react";
import { useApp } from "../context/useApp";
import { assessClaim } from "../services/api";
import { CropLossAnalyzerCard } from "../components/CropLossAnalyzerCard";

export function AIAssessmentPage() {
  const { claims, updateClaimAIAssessment, backendConnected } = useApp();
  const [selectedClaimId, setSelectedClaimId] = useState("");
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [liveEvaluation, setLiveEvaluation] = useState(null);
  const [evalError, setEvalError] = useState(null);

  const claim = claims.find((c) => c.id === selectedClaimId) || claims[0] || null;
  const assessment = claim?.aiAssessment || {
    status: "Not Assessed",
    conditionIndicator: "No assessment available",
    estimatedDamagePct: 0,
    weatherCorrelationScore: 0,
    reviewRecommendation: "Awaiting officer decision",
    sensorAnomalyNoted: "No backend assessment on record"
  };

  const handleRunAssessment = async () => {
    if (!claim?.backendId) {
      setEvalError("This claim has no backend identifier; assessment cannot be run.");
      return;
    }
    setIsEvaluating(true);
    setEvalError(null);
    try {
      const result = await assessClaim(claim.backendId, {
        claimed_cause: claim.damageReason || null
      });
      setLiveEvaluation(result);
      updateClaimAIAssessment(claim.id, result);
    } catch (err) {
      setEvalError(err?.message || "AI assessment failed. No simulated result was generated.");
      setLiveEvaluation(null);
    } finally {
      setIsEvaluating(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 className="page-title">
            <Activity size={28} />
            <span>Crop Condition & Anomaly Assessment Workspace</span>
          </h1>
          <p className="page-subtitle">
            Multi-source evidence verification correlating field telemetry, weather indices and recorded observations.
          </p>
        </div>

        <button
          className="btn btn-primary"
          onClick={handleRunAssessment}
          disabled={isEvaluating || !claim?.backendId}
          style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 18px", fontWeight: 600 }}
        >
          {isEvaluating ? (
            <>
              <Loader2 size={18} className="spin-animation" />
              <span>Running Assessment...</span>
            </>
          ) : (
            <>
              <Sparkles size={18} />
              <span>Run AI Assessment</span>
            </>
          )}
        </button>
      </div>

      <div className="alert-banner alert-info" style={{ marginBottom: 20 }}>
        <Info size={18} />
        <div>
          <strong>Advisory output:</strong> algorithmic indicators support, but do not replace, decisions issued by
          authorized insurance officers. Assessment results come only from the backend engine.
        </div>
      </div>

      {evalError && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 20 }}>
          <ShieldAlert size={18} />
          <span>{evalError}</span>
        </div>
      )}

      {claims.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "50px 24px" }}>
          <Activity size={48} style={{ color: "var(--text-muted)", margin: "0 auto 16px" }} />
          <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: 8 }}>No claims yet — file a claim to assess</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", maxWidth: 480, margin: "0 auto" }}>
            Assessments become available after a claim is filed and synced from the backend.
          </p>
        </div>
      ) : (
        <>
          <div className="card" style={{ padding: "14px 18px", marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <label style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--text-muted)" }}>
                  Select Claim:
                </label>
                <select
                  className="form-control"
                  style={{ width: "auto" }}
                  value={selectedClaimId || claim.id}
                  onChange={(e) => {
                    setSelectedClaimId(e.target.value);
                    setLiveEvaluation(null);
                    setEvalError(null);
                  }}
                >
                  {claims.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} — {c.farmerName || "Unknown farmer"} ({c.status})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.85rem" }}>
                <Database size={16} color={backendConnected ? "var(--color-primary)" : "var(--text-muted)"} />
                <span style={{ color: "var(--text-muted)" }}>Backend:</span>
                <span className={`badge ${backendConnected ? "badge-approved" : "badge-review"}`}>
                  {backendConnected ? "Reachable" : "Unavailable"}
                </span>
              </div>
            </div>
          </div>

          {liveEvaluation && (
            <div className="card" style={{ marginBottom: 24, border: "1px solid var(--color-primary)", background: "rgba(16, 185, 129, 0.05)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
                <Sparkles size={20} color="var(--color-primary)" />
                <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--color-primary)" }}>
                  AI Assessment Result
                </h3>
                <span className="badge badge-approved">Confidence: {(Number(liveEvaluation.confidence_score || 0) * 100).toFixed(1)}%</span>
                <span className="badge badge-evidence">Severity: {liveEvaluation.severity_level || "—"}</span>
              </div>
              <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--text-main)", lineHeight: 1.5 }}>
                <strong>Advisory rationale:</strong> {liveEvaluation.advisory_rationale || "No rationale returned."}
              </p>
              {liveEvaluation.anomaly_detected && (
                <div style={{ marginTop: 10, padding: "8px 12px", background: "rgba(239, 68, 68, 0.1)", borderRadius: 6, color: "#dc2626", fontSize: "0.85rem", fontWeight: 600 }}>
                  <AlertTriangle size={14} style={{ marginRight: 6 }} />
                  Anomaly flagged: {(liveEvaluation.inconsistency_reasons || []).join("; ") || "See backend assessment."}
                </div>
              )}
            </div>
          )}

          <div className="grid-3" style={{ marginBottom: 24 }}>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Observed Crop Condition</h3>
                <span className={`badge ${assessment.status === "Completed" ? "badge-approved" : "badge-review"}`}>
                  {assessment.status}
                </span>
              </div>
              <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--color-primary)", marginBottom: 8 }}>
                {liveEvaluation?.damage_category || assessment.conditionIndicator}
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Condition indicator recorded by the backend assessment engine.
              </p>
              <div style={{ marginTop: 12, padding: "8px 12px", background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)", fontSize: "0.8rem" }}>
                Estimated loss: <strong>{liveEvaluation?.estimated_loss_percentage ?? assessment.estimatedDamagePct}%</strong>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Environmental Correlation</h3>
                <span className="badge badge-evidence">Backend</span>
              </div>
              <div style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--color-info)", marginBottom: 8 }}>
                {(Number(liveEvaluation?.weather_correlation_score ?? assessment.weatherCorrelationScore) * 100).toFixed(0)}% consistency
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Event date on record: {claim.eventDate || "Not recorded"}
              </p>
              <div style={{ marginTop: 12, padding: "8px 12px", background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)", fontSize: "0.8rem" }}>
                Sensor anomaly: <strong>{liveEvaluation ? (liveEvaluation.anomaly_detected ? "Flagged" : "None detected") : assessment.sensorAnomalyNoted}</strong>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Workflow Decision Indicator</h3>
                <span className="badge badge-review">Advisory Only</span>
              </div>
              <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--color-accent-amber)", marginBottom: 8 }}>
                {assessment.reviewRecommendation}
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Authorized insurance officers issue all payout decisions.
              </p>
            </div>
          </div>

          <div style={{ marginBottom: 24 }}>
            <CropLossAnalyzerCard key={claim.id} claim={claim} />
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <FileText size={18} />
                <span>Evidence on Record</span>
              </h3>
            </div>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Type</th>
                    <th>SHA-256</th>
                    <th>GPS</th>
                    <th>Uploaded</th>
                  </tr>
                </thead>
                <tbody>
                  {(claim.evidence || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", color: "var(--text-muted)" }}>
                        No evidence uploaded for this claim yet — add evidence from the claim detail page.
                      </td>
                    </tr>
                  ) : (
                    claim.evidence.map((item) => (
                      <tr key={item.id || item.filename}>
                        <td>{item.filename || "—"}</td>
                        <td>{item.type || "—"}</td>
                        <td style={{ fontFamily: "monospace", fontSize: "0.75rem" }}>{item.sha256 || "—"}</td>
                        <td>{item.gps || "—"}</td>
                        <td>{item.timestamp || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {liveEvaluation?.environmental_telemetry_summary && (
            <div className="card" style={{ marginTop: 24 }}>
              <div className="card-header">
                <h3 className="card-title">Telemetry Summary Returned by Backend</h3>
              </div>
              <div className="grid-3">
                {Object.entries(liveEvaluation.environmental_telemetry_summary).map(([key, value]) => (
                  <div key={key} style={{ padding: 12, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{key.replaceAll("_", " ")}</div>
                    <div style={{ fontWeight: 700 }}>{value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
