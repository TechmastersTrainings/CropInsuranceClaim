import React, { useState, useEffect } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Calculator,
  Info,
  Upload,
  Trash2,
  AlertTriangle,
  FileCheck,
  ShieldCheck,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { applyForPolicyWithDocs } from "../services/api";

const ENROLLMENT_DOC_TYPES = [
  "Land Record (RoR / Khata / Pahani)",
  "Sowing Certificate",
  "Aadhaar / DBT Bank Passbook",
  "Geotagged Field Boundary Photo",
];

export function PolicyDetailsPage() {
  const { policyId } = useParams();
  const [searchParams] = useSearchParams();
  const requestedFarmId = searchParams.get("farmId");
  const { policies, farms, user, enrollments, refreshEnrollments } = useApp();

  const policy =
    policies.find((p) => String(p.id) === String(policyId) || p.policyCode === policyId) || null;

  const [selectedFarmId, setSelectedFarmId] = useState(
    requestedFarmId || (farms[0]?.id ? String(farms[0].id) : "")
  );

  useEffect(() => {
    if (requestedFarmId && farms.some((f) => String(f.id) === String(requestedFarmId))) {
      setSelectedFarmId(String(requestedFarmId));
    } else if (!selectedFarmId && farms[0]?.id) {
      setSelectedFarmId(String(farms[0].id));
    }
  }, [requestedFarmId, farms, selectedFarmId]);
  const [docType, setDocType] = useState(ENROLLMENT_DOC_TYPES[0]);
  const [attachedDocs, setAttachedDocs] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [enrolledResult, setEnrolledResult] = useState(null);
  const [enrollError, setEnrollError] = useState(null);

  if (!policy) {
    return (
      <div className="page-container">
        <div style={{ marginBottom: 16 }}>
          <Link to="/policies" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.85rem", color: "var(--text-muted)" }}>
            <ArrowLeft size={16} /> Back to Policy Catalog
          </Link>
        </div>
        <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <AlertTriangle size={40} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
          <h3 style={{ marginBottom: 8 }}>Policy not found</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
            No policy matching "{policyId}" is available in the registry.
          </p>
        </div>
      </div>
    );
  }

  const activeFarmId = selectedFarmId || farms[0]?.id;
  const selectedFarm = farms.find((f) => String(f.id) === String(activeFarmId)) || null;
  const effectiveAcres = selectedFarm ? Number(selectedFarm.area) || 0 : 0;

  const totalPremium = Math.round(effectiveAcres * Number(policy.premiumPerAcre || 0));
  const maxPayout = Math.round(effectiveAcres * Number(policy.coveragePerAcre || 0));

  const existingEnrollment = selectedFarm
    ? enrollments.find(
        (e) =>
          String(e.farm_plot_id) === String(selectedFarm.id) &&
          String(e.policy_id) === String(policy.id)
      )
    : null;

  const handleAddFiles = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setAttachedDocs((prev) => [
      ...prev,
      ...files.map((file) => ({
        file,
        documentType: docType,
      })),
    ]);
    setEnrollError(null);
    e.target.value = "";
  };

  const handleRemoveDoc = (idx) => {
    setAttachedDocs((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    setEnrollError(null);
    setEnrolledResult(null);

    if (!user) {
      setEnrollError("Please sign in as a Farmer first to apply for crop insurance.");
      return;
    }
    if (!selectedFarm) {
      setEnrollError("Please register a farm plot before applying for policy coverage.");
      return;
    }
    if (attachedDocs.length === 0) {
      setEnrollError("Supporting evidence is mandatory: attach at least one land record, sowing proof, or field photo.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("farm_plot_id", String(selectedFarm.id));
      formData.append("policy_id", String(policy.id));
      attachedDocs.forEach((item) => {
        formData.append("document_types", item.documentType);
        formData.append("files", item.file);
      });

      const created = await applyForPolicyWithDocs(formData);
      setEnrolledResult(created);
      setAttachedDocs([]);
      await refreshEnrollments?.();
    } catch (err) {
      setEnrollError(err.message || "Failed to apply for insurance policy");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-container">
      <div style={{ marginBottom: 16 }}>
        <Link to="/policies" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.85rem", color: "var(--text-muted)" }}>
          <ArrowLeft size={16} /> Back to Policy Catalog
        </Link>
      </div>

      <div className="page-header">
        <div>
          <span className="badge badge-approved" style={{ marginBottom: 8 }}>{policy.crop} Protection</span>
          <h1 className="page-title">{policy.title}</h1>
          <p className="page-subtitle">
            Policy Code: {policy.policyCode || policy.id} | Underwriter: {policy.provider || "—"}
            {policy.licenseNo ? ` | License: ${policy.licenseNo}` : ""}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link to="/enrollments" className="btn btn-secondary">
            Farmer-Insurance Map
          </Link>
          <Link to="/claim-wizard" className="btn btn-primary">
            Initiate Claim Under Policy
          </Link>
        </div>
      </div>

      {enrolledResult && (
        <div className="alert-banner alert-success" style={{ marginBottom: 20 }}>
          <CheckCircle2 size={18} />
          <div>
            <strong>Application submitted:</strong> Plot #{enrolledResult.farm_plot_id} with{" "}
            {enrolledResult.documents?.length || 0} document(s).
            {enrolledResult.blockchain_tx_hash ? (
              <> Tx: <code>{enrolledResult.blockchain_tx_hash.slice(0, 18)}...</code></>
            ) : null}
          </div>
        </div>
      )}

      {enrollError && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 20 }}>
          <AlertTriangle size={18} />
          <span>{enrollError}</span>
        </div>
      )}

      <div className="grid-3" style={{ marginBottom: 24 }}>
        {/* Core Terms */}
        <div className="card" style={{ gridColumn: "span 2" }}>
          <div className="card-header">
            <h3 className="card-title">Policy Terms & Required Application Documents</h3>
            <span className="badge badge-evidence">Registry Policy</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: "0.9rem" }}>
            <p>
              This parametric policy utilizes verified meteorological data from authorized automated weather stations and on-farm IoT sensors.
              Under PMFBY guidelines, farmers must submit land ownership/tenancy proof and sowing evidence when applying for coverage.
            </p>

            <div style={{ padding: 14, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)", borderLeft: "4px solid var(--color-primary)" }}>
              <div style={{ fontWeight: 700, color: "var(--color-primary)", marginBottom: 4 }}>
                Primary Parametric Index Trigger:
              </div>
              <div>{policy.triggerParameter || "Not specified"}</div>
            </div>

            <div className="grid-2">
              <div><strong>Season Validity:</strong> {policy.season}</div>
              <div><strong>Policy Expiry:</strong> {policy.validUntil}</div>
              <div><strong>Deductible Rate:</strong> {policy.deductible ?? "Not specified"}% of total damage assessment</div>
              <div><strong>Weather Oracle:</strong> Backend configured</div>
            </div>

            <div style={{ padding: 12, background: "var(--color-primary-soft)", borderRadius: "var(--radius-sm)", fontSize: "0.84rem" }}>
              <strong style={{ color: "var(--color-primary)", display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                <FileCheck size={16} /> Mandatory Evidence Checklist While Applying:
              </strong>
              <ul style={{ margin: 0, paddingLeft: 18, color: "var(--text-main)", lineHeight: 1.6 }}>
                <li>Land Record (RoR / Khata / Pahani / Survey Extract) matching registered plot</li>
                <li>Crop Sowing Certificate or Geotagged Field Boundary Photo</li>
                <li>Masked Aadhaar / DBT Bank Passbook for automated payout disbursement</li>
              </ul>
            </div>

            <div style={{ padding: 12, background: "var(--color-info-soft)", borderRadius: "var(--radius-sm)", fontSize: "0.825rem", color: "var(--color-info)" }}>
              <Info size={16} style={{ display: "inline", verticalAlign: "middle", marginRight: 6 }} />
              All uploaded policy documents are fingerprinted with SHA-256 and mapped to your Farmer ↔ Policy relationship record.
            </div>
          </div>
        </div>

        {/* Real Enrollment & Document Upload Form */}
        <div className="card" style={{ gridColumn: "span 1" }}>
          <div className="card-header">
            <h3 className="card-title">
              <Calculator size={18} />
              <span>Apply for Policy & Upload Docs</span>
            </h3>
          </div>

          {!user ? (
            <div style={{ fontSize: "0.86rem", color: "var(--text-muted)", lineHeight: 1.6 }}>
              Sign in as a Farmer to bind one of your registered plots to this insurance policy and upload supporting land records.
              <Link to="/auth/farmer" className="btn btn-primary" style={{ width: "100%", marginTop: 14, justifyContent: "center" }}>
                Sign In / Voice Register as Farmer
              </Link>
            </div>
          ) : farms.length === 0 ? (
            <div style={{ fontSize: "0.86rem", color: "var(--text-muted)", lineHeight: 1.6 }}>
              You need at least one registered agricultural plot before applying for policy coverage.
              <Link to="/farms" className="btn btn-primary" style={{ width: "100%", marginTop: 14, justifyContent: "center" }}>
                Register Farm Plot First
              </Link>
            </div>
          ) : (
            <form onSubmit={handleApplySubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontSize: "0.8rem" }}>Select Farm Plot to Insure</label>
                <select
                  className="form-control"
                  value={activeFarmId || ""}
                  onChange={(e) => setSelectedFarmId(e.target.value)}
                >
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.surveyNo}, {f.area} Ac · {f.activeCrop})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ padding: 12, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4, fontSize: "0.83rem" }}>
                  <span style={{ color: "var(--text-muted)" }}>Insured Area:</span>
                  <strong>{effectiveAcres} Acres</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4, fontSize: "0.83rem" }}>
                  <span style={{ color: "var(--text-muted)" }}>Season Premium:</span>
                  <strong style={{ color: "var(--color-primary)" }}>₹{totalPremium.toLocaleString("en-IN")}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.83rem" }}>
                  <span style={{ color: "var(--text-muted)" }}>Max Coverage:</span>
                  <strong style={{ color: "var(--color-primary-light)" }}>₹{maxPayout.toLocaleString("en-IN")}</strong>
                </div>
              </div>

              {existingEnrollment ? (
                <div className="alert-banner alert-success" style={{ fontSize: "0.82rem" }}>
                  <ShieldCheck size={16} />
                  <div>
                    Already enrolled (Status: <strong>{existingEnrollment.status}</strong>, Docs:{" "}
                    <strong>{existingEnrollment.documents?.length || 0}</strong>).
                  </div>
                </div>
              ) : (
                <>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: "0.8rem" }}>Document Category</label>
                    <select
                      className="form-control"
                      value={docType}
                      onChange={(e) => setDocType(e.target.value)}
                    >
                      {ENROLLMENT_DOC_TYPES.map((typeName) => (
                        <option key={typeName} value={typeName}>{typeName}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: "0.8rem" }}>
                      Upload Supporting Evidence / Land Docs *
                    </label>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      className="form-control"
                      onChange={handleAddFiles}
                    />
                  </div>

                  {attachedDocs.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {attachedDocs.map((item, idx) => (
                        <div
                          key={`${item.file.name}-${idx}`}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "8px 10px",
                            background: "var(--bg-subtle)",
                            borderRadius: "var(--radius-sm)",
                            fontSize: "0.78rem",
                            gap: 8,
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {item.file.name}
                            </div>
                            <div style={{ color: "var(--text-muted)", fontSize: "0.72rem" }}>
                              {item.documentType}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ padding: "4px 8px" }}
                            onClick={() => handleRemoveDoc(idx)}
                            aria-label="Remove document"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {enrollError && (
                    <div className="alert-banner alert-danger" style={{ fontSize: "0.82rem", marginBottom: 0 }}>
                      <AlertTriangle size={16} />
                      <span>{enrollError}</span>
                    </div>
                  )}

                  {enrolledResult && (
                    <div className="alert-banner alert-success" style={{ fontSize: "0.82rem", marginBottom: 0 }}>
                      <CheckCircle2 size={16} />
                      <span>Enrolled successfully! You can now file a claim under this policy.</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="btn btn-primary"
                    style={{ width: "100%", justifyContent: "center" }}
                    disabled={submitting}
                  >
                    <Upload size={16} />
                    <span>{submitting ? "Submitting Application..." : "Apply & Submit Evidence"}</span>
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
