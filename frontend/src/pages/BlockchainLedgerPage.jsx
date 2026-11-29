import React, { useState } from "react";
import { Layers, ShieldCheck, CheckCircle2, Search, ShieldAlert } from "lucide-react";
import { useApp } from "../context/useApp";
import { verifyLedgerIntegrity } from "../services/api";

export function BlockchainLedgerPage() {
  const { ledger } = useApp();
  const [searchTerm, setSearchTerm] = useState("");
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditResult, setAuditResult] = useState(null);

  const filtered = ledger.filter(b =>
    (b.txHash || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (b.claimId || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (b.event || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const eventTypeCount = new Set(ledger.map((b) => b.event).filter(Boolean)).size;

  // Server-side verification: the backend re-derives every block's data and header hash from
  // genesis to tip and reports the first tampered block. Nothing is assumed client-side.
  const handleRunAudit = async () => {
    setIsAuditing(true);
    setAuditResult(null);
    try {
      const res = await verifyLedgerIntegrity();
      setAuditResult({
        status: res.valid ? "VALID" : "TAMPERED",
        blocksChecked: res.blocks_checked,
        message: res.legacy_unchained_blocks
          ? `${res.message} (${res.legacy_unchained_blocks} legacy unchained block(s) excluded.)`
          : res.message
      });
    } catch (err) {
      setAuditResult({ status: "ERROR", blocksChecked: 0, message: err.message });
    } finally {
      setIsAuditing(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16 }}>
        <div>
          <h1 className="page-title">
            <Layers size={28} color="var(--color-blockchain)" />
            <span>Hyperledger Fabric Audit Ledger</span>
          </h1>
          <p className="page-subtitle">
            Immutable, peer-endorsed state transitions for parametric crop insurance claims.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            className="btn btn-secondary"
            onClick={handleRunAudit}
            disabled={isAuditing}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 16px" }}
          >
            <ShieldCheck size={16} color="var(--color-blockchain)" />
            <span>{isAuditing ? "Auditing Hash Pointers..." : "Verify Ledger Integrity"}</span>
          </button>
          <span className="badge badge-blockchain" style={{ padding: "6px 12px", fontSize: "0.85rem" }}>
            <ShieldCheck size={16} /> {auditResult ? `Audit: ${auditResult.status}` : "Audit not run"}
          </span>
        </div>
      </div>

      {auditResult && (
        <div className={`alert-banner ${auditResult.status === "VALID" ? "alert-success" : "alert-danger"}`} style={{ marginBottom: 20 }}>
          {auditResult.status === "VALID" ? <CheckCircle2 size={18} /> : <ShieldAlert size={18} />}
          <div>
            <strong>
              {auditResult.status === "VALID"
                ? "Cryptographic Verification PASSED:"
                : auditResult.status === "TAMPERED" ? "TAMPERING DETECTED:" : "Verification unavailable:"}
            </strong>{" "}
            {auditResult.message}
          </div>
        </div>
      )}

      <div className="grid-4" style={{ marginBottom: 24 }}>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Total Blocks</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--color-blockchain)", marginTop: 4 }}>
            {ledger.length}
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 2 }}>From the backend ledger</div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Latest Block</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--text-main)", marginTop: 4 }}>
            {ledger.length ? `#${ledger[0]?.blockNumber ?? "—"}` : "—"}
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 2 }}>Most recent entry</div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Event Types</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--text-main)", marginTop: 4 }}>
            {eventTypeCount}
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 2 }}>Distinct recorded events</div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Audit Status</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--text-main)", marginTop: 4 }}>
            {auditResult?.status || "Not run"}
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 2 }}>Backend integrity check</div>
        </div>
      </div>

      {/* Search block explorer */}
      <div className="card" style={{ padding: "12px 18px", marginBottom: 20 }}>
        <div style={{ position: "relative" }}>
          <Search size={16} style={{ position: "absolute", left: 10, top: 11, color: "var(--text-muted)" }} />
          <input
            type="text"
            className="form-control"
            placeholder="Search blocks by transaction hash, claim ID or event..."
            style={{ paddingLeft: 34 }}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* Blocks Table */}
      {filtered.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <Layers size={40} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
          <h3 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: 6 }}>No ledger blocks yet — records appear here as backend events are written</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", maxWidth: 440, margin: "0 auto 16px" }}>
            {searchTerm ? "No block matches your search." : "Blocks are populated from claim and evidence activity."}
          </p>
        </div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Block #</th>
                  <th>Lifecycle Event</th>
                  <th>Target Claim ID</th>
                  <th>Cryptographic Transaction Hash</th>
                  <th>Endorsers</th>
                  <th>Timestamp (UTC)</th>
                  <th>Validation</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => (
                  <tr key={b.blockNumber}>
                    <td>
                      <strong style={{ fontFamily: "var(--font-mono)", color: "var(--color-blockchain)" }}>
                        #{b.blockNumber}
                      </strong>
                    </td>
                    <td>
                      <span className="badge badge-blockchain">{b.event}</span>
                    </td>
                    <td>
                      <strong>{b.claimId}</strong>
                    </td>
                    <td>
                      <code style={{ fontSize: "0.75rem", color: "var(--color-blockchain)" }}>
                        {b.txHash}
                      </code>
                    </td>
                    <td style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{b.endorsers}</td>
                    <td style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{b.timestamp}</td>
                    <td>
                      <span className="badge badge-approved" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <CheckCircle2 size={12} /> {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
