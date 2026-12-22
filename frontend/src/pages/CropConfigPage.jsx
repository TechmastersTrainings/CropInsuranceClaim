import React, { useEffect, useState } from "react";
import { Sprout, Plus, Pencil, CheckCircle2, AlertTriangle } from "lucide-react";
import { useApp } from "../context/useApp";
import { Modal } from "../components/Modal";
import { createAdminCrop, updateAdminCrop, fetchCropsRegistry } from "../services/api";

const emptyCrop = {
  cropCode: "",
  name: "",
  season: "Kharif",
  cycleDays: 120,
  minTemp: 18,
  maxTemp: 38,
  minRain: 500,
  soilType: "Loamy Soil",
  moistureThreshold: 20
};

const mapCrop = (c) => ({
  id: c.crop_code || `Crop #${c.id}`,
  backendId: c.id,
  name: c.name,
  season: c.season,
  cycleDays: c.cycle_days,
  minTemp: c.min_temp,
  maxTemp: c.max_temp,
  minRain: c.min_rain,
  soilType: c.soil_type,
  moistureThreshold: c.moisture_threshold,
  status: c.is_active ? "Active" : "Inactive"
});

export function CropConfigPage() {
  const { user, setCrops } = useApp();
  const isAdmin = (user?.role || "").toUpperCase() === "ADMIN";
  const [cropList, setCropList] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCropId, setEditingCropId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [newCrop, setNewCrop] = useState(emptyCrop);

  const loadCrops = async () => {
    setIsLoading(true);
    try {
      const data = await fetchCropsRegistry();
      const mapped = (Array.isArray(data) ? data : []).map(mapCrop);
      setCropList(mapped);
      setCrops(mapped);
    } catch (err) {
      setErrorMsg(err.message || "Failed to load the crop registry.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) loadCrops();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const openCreateModal = () => {
    setEditingCropId(null);
    setNewCrop(emptyCrop);
    setIsModalOpen(true);
  };

  const openEditModal = (c) => {
    setEditingCropId(c.backendId);
    setNewCrop({
      cropCode: c.id,
      name: c.name,
      season: c.season || "Kharif",
      cycleDays: c.cycleDays ?? 120,
      minTemp: c.minTemp ?? 18,
      maxTemp: c.maxTemp ?? 38,
      minRain: c.minRain ?? 500,
      soilType: c.soilType || "Loamy Soil",
      moistureThreshold: c.moistureThreshold ?? 20
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setIsSaving(true);
    const payload = {
      crop_code: newCrop.cropCode.trim(),
      name: newCrop.name.trim(),
      season: newCrop.season,
      cycle_days: Number(newCrop.cycleDays),
      min_temp: Number(newCrop.minTemp),
      max_temp: Number(newCrop.maxTemp),
      min_rain: Number(newCrop.minRain),
      soil_type: newCrop.soilType,
      moisture_threshold: Number(newCrop.moistureThreshold)
    };
    try {
      if (editingCropId) {
        await updateAdminCrop(editingCropId, payload);
      } else {
        await createAdminCrop(payload);
      }
      setIsModalOpen(false);
      setEditingCropId(null);
      setNewCrop(emptyCrop);
      await loadCrops();
      setSuccessMsg(
        editingCropId
          ? `Crop configuration for "${payload.name}" was updated.`
          : `Crop configuration for "${payload.name}" was created in the backend registry.`
      );
    } catch (err) {
      setErrorMsg(err.message || "Failed to save crop configuration.");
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
            Only an administrator can view or modify the crop configuration registry.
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
            <Sprout size={28} />
            <span>Multi-Crop Agronomic Configuration</span>
          </h1>
          <p className="page-subtitle">
            Section 5 Compliance: Configurable species metadata, growth duration, thermal bounds and soil moisture indices.
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={18} />
          <span>Add Crop Configuration</span>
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
                <th>Crop Code</th>
                <th>Crop Name</th>
                <th>Season</th>
                <th>Cycle Days</th>
                <th>Optimal Temp</th>
                <th>Moisture Threshold</th>
                <th>Soil Suitability</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {cropList.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "28px 12px", color: "var(--text-muted)" }}>
                    {isLoading ? "Loading crop registry..." : "No crop configurations yet — add a crop variety to populate the registry."}
                  </td>
                </tr>
              ) : (
                cropList.map((c) => (
                  <tr key={c.id}>
                    <td><strong style={{ fontFamily: "var(--font-mono)" }}>{c.id}</strong></td>
                    <td><strong>{c.name}</strong></td>
                    <td>{c.season}</td>
                    <td>{c.cycleDays} Days</td>
                    <td>{c.minTemp}°C - {c.maxTemp}°C</td>
                    <td><span className="badge badge-evidence">&lt; {c.moistureThreshold}%</span></td>
                    <td>{c.soilType}</td>
                    <td><span className={`badge ${c.status === "Active" ? "badge-approved" : "badge-rejected"}`}>{c.status}</span></td>
                    <td>
                      <button type="button" className="btn btn-secondary" style={{ padding: "4px 10px", fontSize: "0.78rem" }} onClick={() => openEditModal(c)}>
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

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingCropId ? "Edit Crop Configuration" : "Register New Crop Variety"}>
        <form onSubmit={handleSave}>
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Crop Code</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. C10"
                required
                value={newCrop.cropCode}
                onChange={(e) => setNewCrop({ ...newCrop, cropCode: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Crop Name</label>
              <input
                type="text"
                className="form-control"
                placeholder="Enter crop name"
                required
                value={newCrop.name}
                onChange={(e) => setNewCrop({ ...newCrop, name: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Season</label>
              <select
                className="form-control"
                value={newCrop.season}
                onChange={(e) => setNewCrop({ ...newCrop, season: e.target.value })}
              >
                <option value="Kharif">Kharif</option>
                <option value="Rabi">Rabi</option>
                <option value="Zaid">Zaid</option>
                <option value="Perennial">Perennial</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Cycle Duration (Days)</label>
              <input
                type="number"
                className="form-control"
                required
                value={newCrop.cycleDays}
                onChange={(e) => setNewCrop({ ...newCrop, cycleDays: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Minimum Temperature (°C)</label>
              <input
                type="number"
                step="0.1"
                className="form-control"
                required
                value={newCrop.minTemp}
                onChange={(e) => setNewCrop({ ...newCrop, minTemp: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Maximum Temperature (°C)</label>
              <input
                type="number"
                step="0.1"
                className="form-control"
                required
                value={newCrop.maxTemp}
                onChange={(e) => setNewCrop({ ...newCrop, maxTemp: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Minimum Rainfall (mm)</label>
              <input
                type="number"
                step="0.1"
                className="form-control"
                required
                value={newCrop.minRain}
                onChange={(e) => setNewCrop({ ...newCrop, minRain: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Moisture Trigger Threshold (%)</label>
              <input
                type="number"
                step="0.1"
                className="form-control"
                required
                value={newCrop.moistureThreshold}
                onChange={(e) => setNewCrop({ ...newCrop, moistureThreshold: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Soil Suitability</label>
            <input
              type="text"
              className="form-control"
              value={newCrop.soilType}
              onChange={(e) => setNewCrop({ ...newCrop, soilType: e.target.value })}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 16 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              {isSaving ? "Saving..." : editingCropId ? "Update Crop Variety" : "Save Crop Variety"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
