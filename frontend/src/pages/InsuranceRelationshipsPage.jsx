import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  Users,
  Compass,
  FileCheck,
  Search,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Building2,
  Hash,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { fetchFarmerInsuranceRelationships, verifyEnrollmentDocs } from "../services/api";

export function InsuranceRelationshipsPage() {
  const { user } = useApp();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [verifyingId, setVerifyingId] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);

  const userRole = (user?.role || "").toUpperCase();
  const canVerify = userRole === "INSURER" || userRole === "ADMIN";

  const loadRelationships = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchFarmerInsuranceRelationships();
      setSummary(data);
    } catch (err) {
      setError(err.message || "Could not load farmer-insurance relationship records");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchFarmerInsuranceRelationships()
      .then((data) => {
        if (!cancelled) {
          setSummary(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "Could not load farmer-insurance relationship records");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleVerifyEnrollment = async (enrollmentId) => {
    setVerifyingId(enrollmentId);
    setStatusMessage(null);
    try {
      await verifyEnrollmentDocs(enrollmentId, "ACTIVE", "VERIFIED");
      setStatusMessage(`Enrollment #${enrollmentId} and attached documents verified.`);
      await loadRelationships();
    } catch (err) {
      setError(err.message || "Verification failed");
    } finally {
      setVerifyingId(null);
    }
  };

  const rows = summary?.relationships || [];
  const filtered = rows.filter((item) => {
    const q = searchTerm.toLowerCase();
    return (
      item.farmer_name.toLowerCase().includes(q) ||
      item.survey_number.toLowerCase().includes(q) ||
      item.policy_code.toLowerCase().includes(q) ||
      item.underwriter_name.toLowerCase().includes(q) ||
      item.active_crop.toLowerCase().includes(q)
    );
  });

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14 }}>
        <div>
          <h1 className="page-title">
            <ShieldCheck size={28} />
            <span>Farmer & Insurance Policy Relationship Map</span>
          </h1>
          <p className="page-subtitle">
            End-to-end linkage between Registered Farmers, Land Parcels, Underwritten Policies, Supporting Documents, and Claims.
          </p>
        </div>

        <Link to="/policies" className="btn btn-primary">
          <Plus size={16} />
          <span>Apply for Policy Coverage</span>
        </Link>
      </div>

      {statusMessage && (
        <div className="alert-banner alert-success" style={{ marginBottom: 16 }}>
          <CheckCircle2 size={18} />
          <span>{statusMessage}</span>
        </div>
      )}

      {error && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Relationship KPI Cards */}
      <div className="grid-4" style={{ marginBottom: 20 }}>
        <div className="stat-card">
          <div className="stat-icon"><Users size={22} /></div>
          <div className="stat-content">
            <div className="stat-label">Insured Farmers</div>
            <div className="stat-value">{summary?.total_farmers || 0}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><Compass size={22} /></div>
          <div className="stat-content">
            <div className="stat-label">Insured Acres</div>
            <div className="stat-value">{summary?.total_insured_acres || 0}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><Building2 size={22} /></div>
          <div className="stat-content">
            <div className="stat-label">Active Policies</div>
            <div className="stat-value">{summary?.total_enrollments || 0}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon"><FileCheck size={22} /></div>
          <div className="stat-content">
            <div className="stat-label">Submitted Docs</div>
            <div className="stat-value">{summary?.total_documents || 0}</div>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="card" style={{ padding: "12px 16px", marginBottom: 20 }}>
        <div style={{ position: "relative" }}>
          <Search size={16} style={{ position: "absolute", left: 10, top: 11, color: "var(--text-muted)" }} />
          <input
            type="text"
            className="form-control"
            style={{ paddingLeft: 34 }}
            placeholder="Search by farmer name, survey number, crop, policy code, or insurer..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* Relationship Cards */}
      {loading ? (
        <div className="card" style={{ textAlign: "center", padding: 36, color: "var(--text-muted)" }}>
          Loading farmer-insurance relationships...
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "44px 20px" }}>
          <ShieldCheck size={42} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
          <h3 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: 6 }}>No Farmer-Policy Enrollments Yet</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", maxWidth: 460, margin: "0 auto 18px" }}>
            Select a crop insurance policy and submit your land records to establish a verified Farmer ↔ Insurance relationship.
          </p>
          <Link to="/policies" className="btn btn-primary">Browse Insurance Policies</Link>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {filtered.map((rel) => (
            <div key={rel.enrollment_id} className="card">
              <div className="card-header" style={{ flexWrap: "wrap", gap: 10 }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <h3 className="card-title" style={{ margin: 0 }}>
                      {rel.farmer_name} &harr; {rel.policy_code}
                    </h3>
                    <span className="badge badge-approved">{rel.status}</span>
                    <span className="badge badge-evidence">{rel.active_crop}</span>
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 4 }}>
                    {rel.policy_title} · Underwriter: <strong>{rel.underwriter_name}</strong> ({rel.license_number})
                  </div>
                </div>

                {canVerify && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={verifyingId === rel.enrollment_id}
                    onClick={() => handleVerifyEnrollment(rel.enrollment_id)}
                    style={{ fontSize: "0.82rem", padding: "7px 12px" }}
                  >
                    <CheckCircle2 size={15} />
                    <span>{verifyingId === rel.enrollment_id ? "Verifying..." : "Verify Policy & Docs"}</span>
                  </button>
                )}
              </div>

              <div className="grid-3" style={{ gap: 14, fontSize: "0.85rem", marginBottom: 14 }}>
                <div style={{ padding: 10, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)" }}>
                    Insured Farmer
                  </div>
                  <div style={{ fontWeight: 700, marginTop: 3 }}>{rel.farmer_name}</div>
                  <div>Phone: {rel.farmer_phone || "—"}</div>
                  <div>Aadhaar: {rel.farmer_aadhaar_masked || "—"}</div>
                </div>

                <div style={{ padding: 10, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)" }}>
                    Linked Land Parcel
                  </div>
                  <div style={{ fontWeight: 700, marginTop: 3 }}>{rel.farm_name}</div>
                  <div>Survey: <strong>{rel.survey_number}</strong> · {rel.area_acres} Acres</div>
                  <div>{rel.village}, {rel.district}, {rel.state}</div>
                </div>

                <div style={{ padding: 10, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)" }}>
                  <div style={{ fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)" }}>
                    Policy Coverage & Terms
                  </div>
                  <div style={{ fontWeight: 700, color: "var(--color-primary)", marginTop: 3 }}>
                    Coverage: ₹{rel.coverage_amount?.toLocaleString("en-IN")}
                  </div>
                  <div>Premium Paid: ₹{rel.premium_paid?.toLocaleString("en-IN")}</div>
                  <div>Season: {rel.season} · Deductible: {rel.deductible_percent}%</div>
                </div>
              </div>

              {/* Submitted Documents & Linked Claims */}
              <div className="grid-2" style={{ gap: 12 }}>
                <div style={{ padding: 10, border: "1px solid var(--border-light)", borderRadius: "var(--radius-sm)" }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, marginBottom: 6, color: "var(--text-main)" }}>
                    Application Documents ({rel.documents?.length || 0})
                  </div>
                  {rel.documents?.length ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {rel.documents.map((doc) => (
                        <div key={doc.id} style={{ fontSize: "0.78rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <div>
                            <strong>{doc.filename}</strong> ({doc.document_type})
                            <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.7rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 3 }}>
                              <Hash size={11} /> {doc.sha256_hash.slice(0, 20)}...
                            </div>
                          </div>
                          <span className={`badge ${doc.verified_status === "VERIFIED" ? "badge-approved" : "badge-review"}`}>
                            {doc.verified_status}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>No documents attached</div>
                  )}
                </div>

                <div style={{ padding: 10, border: "1px solid var(--border-light)", borderRadius: "var(--radius-sm)" }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 700, marginBottom: 6, color: "var(--text-main)" }}>
                    Linked Claims ({rel.claims?.length || 0})
                  </div>
                  {rel.claims?.length ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {rel.claims.map((c) => (
                        <div key={c.id} style={{ fontSize: "0.78rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <Link to={`/claims/${c.claim_number}`} style={{ fontWeight: 700, color: "var(--color-primary)" }}>
                            {c.claim_number} (₹{c.claimed_amount?.toLocaleString("en-IN")})
                          </Link>
                          <span className="badge badge-draft">{c.status}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>No claims filed under this policy yet</div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
