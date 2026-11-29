import React from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Layers, Shield, Clock, AlertCircle } from "lucide-react";
import { useApp } from "../context/useApp";
import { StatusBadge } from "../components/StatusBadge";

export function ClaimDetailPage() {
  const { claimId } = useParams();
  const { claims } = useApp();

  const claim = claims.find((c) => c.id === claimId);

  if (!claim) {
    return (
      <div className="page-container">
        <div style={{ marginBottom: 16 }}>
          <Link to="/claims" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.85rem", color: "var(--text-muted)" }}>
            <ArrowLeft size={16} /> Back to Claim Tracking
          </Link>
        </div>
        <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <AlertCircle size={40} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
          <h3 style={{ marginBottom: 8 }}>Claim record not found</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
            No claim matching ID "{claimId}" is available. Claims load from the backend when you sign in.
          </p>
          <Link to="/claims" className="btn btn-primary" style={{ marginTop: 14 }}>
            Go to Claim Tracking
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div style={{ marginBottom: 16 }}>
        <Link to="/claims" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.85rem", color: "var(--text-muted)" }}>
          <ArrowLeft size={16} /> Back to Claim Tracking
        </Link>
      </div>

      <div className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
            <h1 className="page-title">{claim.id}</h1>
            <StatusBadge status={claim.status} />
          </div>
          <p className="page-subtitle">
            Farmer: {claim.farmerName || "—"} | Farm Plot: {claim.farmName} | Crop: {claim.crop || "—"}
          </p>
        </div>
        <Link to="/ai-assessment" className="btn btn-secondary">
          Inspect AI Assessment
        </Link>
      </div>

      <div className="grid-3" style={{ marginBottom: 24 }}>
        <div className="card" style={{ gridColumn: "span 2" }}>
          <div className="card-header">
            <h3 className="card-title">
              <Clock size={18} />
              <span>Recorded State Transitions</span>
            </h3>
          </div>

          {claim.timeline.length === 0 ? (
            <div style={{ textAlign: "center", padding: "28px 12px", color: "var(--text-muted)" }}>
              No state transitions recorded for this claim yet.
            </div>
          ) : (
            <div className="timeline">
              {claim.timeline.map((item, idx) => (
                <div key={idx} className="timeline-item">
                  <div className="timeline-dot completed" />
                  <div className="timeline-header">
                    <span>{item.step}</span>
                    <span className="timeline-time">{item.timestamp}</span>
                  </div>
                  <div className="timeline-body">
                    Actor: <strong>{item.actor}</strong>
                    {item.block ? ` | Block: ${item.block}` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ gridColumn: "span 1" }}>
          <div className="card-header">
            <h3 className="card-title">
              <Layers size={18} color="var(--color-blockchain)" />
              <span>Blockchain Anchor</span>
            </h3>
            <span className={`badge ${claim.blockchainTx ? "badge-blockchain" : "badge-review"}`}>
              {claim.blockchainTx ? "Anchored" : "Not Anchored"}
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: "0.85rem" }}>
            <div>
              <span style={{ color: "var(--text-muted)", display: "block", fontSize: "0.75rem" }}>TRANSACTION HASH</span>
              <div style={{
                fontFamily: "var(--font-mono)",
                fontSize: "0.72rem",
                wordBreak: "break-all",
                background: "var(--bg-subtle)",
                padding: "8px",
                borderRadius: "var(--radius-sm)",
                marginTop: 2
              }}>
                {claim.blockchainTx || "No transaction hash recorded"}
              </div>
            </div>

            <div style={{ padding: 10, background: "var(--color-blockchain-soft)", borderRadius: "var(--radius-sm)", fontSize: "0.75rem", color: "var(--color-blockchain)" }}>
              <Shield size={14} style={{ display: "inline", verticalAlign: "middle", marginRight: 4 }} />
              Ledger details shown here come from the backend claim record.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
