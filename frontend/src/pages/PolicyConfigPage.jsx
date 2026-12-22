import React, { useCallback, useState } from "react";
import { Sliders, Plus, Pencil, CheckCircle2, AlertTriangle } from "lucide-react";
import { useApp } from "../context/useApp";
import { Modal } from "../components/Modal";
import { createAdminPolicy, updateAdminPolicy, fetchPolicies } from "../services/api";

const emptyPolicy = {
  policyCode: "",
  title: "",
  underwriterName: "",
  licenseNumber: "",
  cropName: "",
  season: "Kharif",
  premiumPerAcre: "",
  coveragePerAcre: "",
  triggerParameter: "",
  deductiblePercent: 5,
  validUntil: "2026-12-31"
};

const mapPolicy = (p) => ({
  id: p.id,
  policyCode: p.policy_code,
  title: p.title,
  provider: p.underwriter_name,
  licenseNo: p.license_number,
  crop: p.crop_name,
  season: p.season,
  premiumPerAcre: p.premium_per_acre,
  coveragePerAcre: p.coverage_per_acre,
  triggerParameter: p.trigger_parameter,
  deductible: p.deductible_percent,
  validUntil: p.valid_until,
  status: p.is_active ? "Active" : "Inactive"
});

export function PolicyConfigPage() {
  const { user, crops, setPolicies } = useApp();
  const isAdmin = (user?.role || "").toUpperCase() === "ADMIN";
  const [policyList, setPolicyList] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPolicyId, setEditingPolicyId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [newPolicy, setNewPolicy] = useState(emptyPolicy);
  const [loadedForAdmin, setLoadedForAdmin] = useState(false);

  const loadPolicies = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchPolicies();
      const mapped = (Array.isArray(data) ? data : []).map(mapPolicy);
      setPolicyList(mapped);
      setPolicies(mapped);
      setErrorMsg("");
    } catch (err) {
      setErrorMsg(err.message || "Failed to load policies.");
    } finally {
      setIsLoading(false);
    }
  }, [setPolicies]);

  // Load once when an admin first sees this screen. The async fetch updates state after
  // render; the flag is set during render so no setState-in-effect pass is needed.
  if (isAdmin && !loadedForAdmin) {
    setLoadedForAdmin(true);
    void loadPolicies();
  }

  const openCreateModal = () => {
    setEditingPolicyId(null);
    setNewPolicy(emptyPolicy);
    setIsModalOpen(true);
  };

  const openEditModal = (p) => {
    setEditingPolicyId(p.id);
    setNewPolicy({
      policyCode: p.policyCode || "",
      title: p.title || "",
      underwriterName: p.provider || "",
      licenseNumber: p.licenseNo || "",
      cropName: p.crop || "",
      season: p.season || "Kharif",
      premiumPerAcre: p.premiumPerAcre ?? "",
      coveragePerAcre: p.coveragePerAcre ?? "",
      triggerParameter: p.triggerParameter || "",
      deductiblePercent: p.deductible ?? 5,
      validUntil: p.validUntil || "2026-12-31"
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setIsSaving(true);
    const payload = {
      policy_code: newPolicy.policyCode.trim(),
      title: newPolicy.title.trim(),
      underwriter_name: newPolicy.underwriterName.trim(),
      license_number: newPolicy.licenseNumber.trim(),
      crop_name: newPolicy.cropName,
      season: newPolicy.season,
      premium_per_acre: Number(newPolicy.premiumPerAcre),
      coverage_per_acre: Number(newPolicy.coveragePerAcre),
      trigger_parameter: newPolicy.triggerParameter.trim(),
      deductible_percent: Number(newPolicy.deductiblePercent),
      valid_until: newPolicy.validUntil
    };
    try {
      if (editingPolicyId) {
        await updateAdminPolicy(editingPolicyId, payload);
      } else {
        await createAdminPolicy(payload);
      }
      setIsModalOpen(false);
      setEditingPolicyId(null);
      setNewPolicy(emptyPolicy);
      await loadPolicies();
      setSuccessMsg(
        editingPolicyId
          ? `Policy "${payload.title}" was updated.`
          : `Policy "${payload.title}" was published in the backend catalog.`
      );
    } catch (err) {
      setErrorMsg(err.message || "Failed to save policy.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="page-container">
        <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <AlertTriangle size={40} style={{ color: "var(--color-danger)", margin: "0 auto 12px" }} />
          <h3 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: 6 }}>Administrator Access Required</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
            Only an administrator can view or publish parametric policy templates.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Sliders size={28} />
            <span>Parametric Policy Trigger Configuration</span>
          </h1>
          <p className="page-subtitle">
            Configure algorithmic payout triggers, coverage limits and underwriter licensing credentials.
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={18} />
          <span>New Policy Configuration</span>
        </button>
      </div>

      {successMsg && (
        <div className="alert-banner alert-success">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Policy Code</th>
                <th>Policy Title</th>
                <th>Crop</th>
                <th>Premium / Acre</th>
                <th>Coverage / Acre</th>
                <th>Parametric Trigger Rule</th>
                <th>Underwriter License</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {policyList.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "28px 12px", color: "var(--text-muted)" }}>
                    {isLoading ? "Loading policies..." : "No policies yet — publish a policy template from the backend."}
                  </td>
                </tr>
              ) : (
                policyList.map((p) => (
                  <tr key={p.id}>
                    <td><strong style={{ fontFamily: "var(--font-mono)" }}>{p.policyCode}</strong></td>
                    <td><strong>{p.title}</strong></td>
                    <td><span className="badge badge-approved">{p.crop}</span></td>
                    <td>₹{Number(p.premiumPerAcre).toLocaleString()}</td>
                    <td><strong>₹{Number(p.coveragePerAcre).toLocaleString()}</strong></td>
                    <td>
                      <div style={{ fontSize: "0.8rem", maxWidth: 280, color: "var(--text-main)" }}>
                        {p.triggerParameter}
                      </div>
                    </td>
                    <td><span style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)" }}>{p.licenseNo}</span></td>
                    <td><span className={`badge ${p.status === "Active" ? "badge-approved" : "badge-rejected"}`}>{p.status}</span></td>
                    <td>
                      <button type="button" className="btn btn-secondary" style={{ padding: "4px 10px", fontSize: "0.78rem" }} onClick={() => openEditModal(p)}>
                        <Pencil size={13} /> Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingPolicyId ? "Edit Parametric Policy Template" : "Configure Parametric Policy Template"}
      >
        <form onSubmit={handleSave}>
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Policy Code</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. POL-RABI-WHEAT-01"
                required
                value={newPolicy.policyCode}
                onChange={(e) => setNewPolicy({ ...newPolicy, policyCode: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Policy Title</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Rabi Wheat Terminal Heat Wave Shield"
                required
                value={newPolicy.title}
                onChange={(e) => setNewPolicy({ ...newPolicy, title: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Underwriter Name</label>
              <input
                type="text"
                className="form-control"
                required
                value={newPolicy.underwriterName}
                onChange={(e) => setNewPolicy({ ...newPolicy, underwriterName: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Underwriter License Number</label>
              <input
                type="text"
                className="form-control"
                required
                value={newPolicy.licenseNumber}
                onChange={(e) => setNewPolicy({ ...newPolicy, licenseNumber: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Applicable Crop</label>
              <select
                className="form-control"
                required
                value={newPolicy.cropName}
                onChange={(e) => setNewPolicy({ ...newPolicy, cropName: e.target.value })}
              >
                <option value="">Select a registered crop</option>
                {crops.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Growing Season</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Kharif 2026, Rabi 2026-27"
                required
                value={newPolicy.season}
                onChange={(e) => setNewPolicy({ ...newPolicy, season: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Premium Rate (₹ / Acre)</label>
              <input
                type="number"
                className="form-control"
                min="0"
                step="0.01"
                required
                value={newPolicy.premiumPerAcre}
                onChange={(e) => setNewPolicy({ ...newPolicy, premiumPerAcre: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Max Coverage (₹ / Acre)</label>
              <input
                type="number"
                className="form-control"
                min="0"
                step="0.01"
                required
                value={newPolicy.coveragePerAcre}
                onChange={(e) => setNewPolicy({ ...newPolicy, coveragePerAcre: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Deductible (%)</label>
              <input
                type="number"
                className="form-control"
                min="0"
                max="99"
                step="0.1"
                required
                value={newPolicy.deductiblePercent}
                onChange={(e) => setNewPolicy({ ...newPolicy, deductiblePercent: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Valid Until</label>
              <input
                type="date"
                className="form-control"
                required
                value={newPolicy.validUntil}
                onChange={(e) => setNewPolicy({ ...newPolicy, validUntil: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Parametric Index Trigger Wording</label>
            <textarea
              className="form-control"
              rows={2}
              placeholder="e.g. Rainfall < 20mm for 18 days OR Temp > 40°C"
              required
              value={newPolicy.triggerParameter}
              onChange={(e) => setNewPolicy({ ...newPolicy, triggerParameter: e.target.value })}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 16 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              {isSaving ? "Saving..." : editingPolicyId ? "Update Policy" : "Publish Policy"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
