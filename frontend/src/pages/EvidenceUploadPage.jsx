import React, { useState } from "react";
import { Upload, FileCheck, CheckCircle2, Shield, Image, FileText, Hash } from "lucide-react";
import { useApp } from "../context/useApp";
import { uploadClaimEvidence } from "../services/api";

const EVIDENCE_TYPES = [
  { value: "Field Foliage / Crop Damage Photo", label: "Field Foliage / Crop Damage Photo" },
  { value: "Drone Orthomosaic Map", label: "Drone Orthomosaic Map" },
  { value: "Ground Soil Test Certificate", label: "Ground Soil Test Certificate" },
  { value: "Pahani / RTC Cadastral Title", label: "Pahani / RTC Cadastral Title" }
];

export function EvidenceUploadPage() {
  const { claims, refreshAll } = useApp();
  const [selectedClaimId, setSelectedClaimId] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [evidenceType, setEvidenceType] = useState(EVIDENCE_TYPES[0].value);
  const [gpsCoordinates, setGpsCoordinates] = useState("");

  const claim = claims.find((c) => c.id === selectedClaimId) || claims[0] || null;
  const evidenceItems = claim?.evidence || [];

  const handleUpload = async (e) => {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    if (!claim?.backendId) {
      setUploadError("No claim is available for evidence upload — file a claim first.");
      return;
    }
    if (!selectedFile) {
      setUploadError("Please choose a file to upload.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("evidence_type", evidenceType);
      formData.append("gps_coordinates", gpsCoordinates.trim());

      const uploaded = await uploadClaimEvidence(claim.backendId, formData);
      setUploadSuccess(uploaded?.sha256_hash || "Evidence uploaded.");
      setSelectedFile(null);
      setGpsCoordinates("");
      await refreshAll();
    } catch (err) {
      setUploadError(err?.message || "Failed to upload evidence file.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Upload size={28} />
            <span>Claim Evidence Upload</span>
          </h1>
          <p className="page-subtitle">
            Upload evidence files to the backend. The returned SHA-256 fingerprint is displayed exactly as stored.
          </p>
        </div>
      </div>

      {uploadSuccess && (
        <div className="alert-banner alert-success" style={{ marginBottom: 16 }}>
          <CheckCircle2 size={18} />
          <span>Evidence uploaded. SHA-256: {uploadSuccess}</span>
        </div>
      )}

      {uploadError && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
          <span>{uploadError}</span>
        </div>
      )}

      <div className="grid-3" style={{ marginBottom: 24 }}>
        <div className="card" style={{ gridColumn: "span 1" }}>
          <div className="card-header">
            <h3 className="card-title">Upload New Evidence</h3>
          </div>

          <form onSubmit={handleUpload}>
            <div className="form-group">
              <label className="form-label">Link to Claim</label>
              <select
                className="form-control"
                value={selectedClaimId || claim?.id || ""}
                onChange={(e) => {
                  setSelectedClaimId(e.target.value);
                  setUploadSuccess(null);
                  setUploadError(null);
                }}
              >
                {claims.length === 0 ? (
                  <option value="">No claims yet — file a claim first</option>
                ) : (
                  claims.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} — {c.status}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Evidence Category</label>
              <select className="form-control" value={evidenceType} onChange={(e) => setEvidenceType(e.target.value)}>
                {EVIDENCE_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">GPS Coordinates (optional)</label>
              <input
                type="text"
                className="form-control"
                value={gpsCoordinates}
                onChange={(e) => setGpsCoordinates(e.target.value)}
                placeholder="Leave blank if unavailable"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Select Document / Photo File</label>
              <input
                type="file"
                className="form-control"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
              {selectedFile && (
                <div style={{ fontSize: "0.8rem", color: "var(--color-primary)", marginTop: 6, fontWeight: 600 }}>
                  Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </div>
              )}
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: "100%", marginTop: 8 }} disabled={uploading || claims.length === 0}>
              <Upload size={16} /> {uploading ? "Uploading..." : "Upload Evidence"}
            </button>
          </form>

          <div style={{ marginTop: 16, padding: 12, background: "var(--color-info-soft)", borderRadius: "var(--radius-sm)", fontSize: "0.78rem", color: "var(--color-info)" }}>
            <Shield size={14} style={{ display: "inline", marginRight: 4 }} />
            Files are stored off-chain. The backend computes and anchors the SHA-256 fingerprint.
          </div>
        </div>

        <div className="card" style={{ gridColumn: "span 2" }}>
          <div className="card-header">
            <h3 className="card-title">Evidence on Record ({evidenceItems.length})</h3>
          </div>

          {evidenceItems.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px 16px", color: "var(--text-muted)" }}>
              <FileCheck size={40} style={{ margin: "0 auto 12px", opacity: 0.5 }} />
              <div style={{ fontWeight: 600, fontSize: "0.95rem", color: "var(--text-main)", marginBottom: 4 }}>
                No evidence yet — upload a file for the selected claim
              </div>
              <div style={{ fontSize: "0.82rem" }}>
                {claim ? `Claim: ${claim.id}` : "No claim exists yet."}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {evidenceItems.map((item) => (
                <div
                  key={item.id || item.filename}
                  style={{
                    padding: "14px 16px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border-light)",
                    background: "var(--bg-surface)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 12
                  }}
                >
                  <div style={{ display: "flex", gap: 12 }}>
                    <div style={{
                      padding: 10,
                      borderRadius: "var(--radius-sm)",
                      background: "var(--color-primary-soft)",
                      color: "var(--color-primary)"
                    }}>
                      {item.filename?.endsWith(".pdf") ? <FileText size={22} /> : <Image size={22} />}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.925rem" }}>{item.filename || "Unnamed evidence"}</div>
                      <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 2 }}>
                        {item.type || "Unspecified"} | Uploaded: {item.timestamp || "—"}
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "var(--color-primary-light)", marginTop: 2 }}>
                        GPS: {item.gps || "Not recorded"}
                      </div>
                      <div style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                        fontSize: "0.72rem",
                        color: "var(--text-subtle)",
                        fontFamily: "var(--font-mono)",
                        marginTop: 4
                      }}>
                        <Hash size={12} /> SHA-256: {item.sha256 || "Not available"}
                      </div>
                    </div>
                  </div>

                  <span className="badge badge-approved">Recorded</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
