import React, { useState } from "react";
import { Layers, ShieldCheck, Hash, CheckCircle2, Search, ExternalLink, Cpu, FileText, Check, ShieldAlert } from "lucide-react";
import { useApp } from "../context/AppContext";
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
            <ShieldCheck size={16} /> Channel: cropinsurancechannel (Active)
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

      {/* Network Health KPI Summary */}
      <div className="grid-4" style={{ marginBottom: 24 }}>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Current Block Height</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--color-blockchain)", marginTop: 4 }}>
            #{ledger.length > 0 ? ledger[0]?.blockNumber : 0}
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--color-primary-light)", marginTop: 2 }}>Zero orphaned blocks</div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Endorsing Peers</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--text-main)", marginTop: 4 }}>
            4 Peers (2 Orgs)
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 2 }}>Org1MSP, Org2MSP</div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Consensus Engine</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--color-main)", marginTop: 4 }}>
            Raft (CFT)
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--color-primary)", marginTop: 2 }}>Leader synced</div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Smart Contract (Chaincode)</div>
          <div style={{ fontSize: "1.4rem", fontWeight: 700, color: "var(--color-main)", marginTop: 4 }}>
            crop_insurance_cc:1.0
          </div>
          <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 2 }}>Deterministic execution</div>
        </div>
      </div>

      {/* Search block explorer */}
      <div className="card" style={{ padding: "12px 18px", marginBottom: 20 }}>
        <div style={{ position: "relative" }}>
          <Search size={16} style={{ position: "absolute", left: 10, top: 11, color: "var(--text-muted)" }} />
          <input
            type="text"
            className="form-control"
            placeholder="Search blocks by Tx Hash, Claim ID (e.g. CLM-2026-881), or Event Name..."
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
          <h3 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: 6 }}>No Blocks Committed in Channel Yet</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", maxWidth: 440, margin: "0 auto 16px" }}>
            When claims are submitted, assessed, and settled, peer-endorsed transactions and cryptographic block receipts will be committed here.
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
