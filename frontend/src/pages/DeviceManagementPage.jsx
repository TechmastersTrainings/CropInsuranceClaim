import React, { useState } from "react";
import { Cpu, Plus, Wifi, Battery, Key, Send, Radio } from "lucide-react";
import { useApp } from "../context/useApp";
import { Modal } from "../components/Modal";
import { createDevice, fetchTelemetry } from "../services/api";

export function DeviceManagementPage() {
  const { devices, farms, refreshAll } = useApp();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pingStatus, setPingStatus] = useState(null);
  const [pingingId, setPingingId] = useState(null);
  const [createError, setCreateError] = useState(null);
  const [newDevice, setNewDevice] = useState({
    id: "",
    farmId: "",
    type: "ESP32 Multi-Probe"
  });

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError(null);
    const farmId = Number(newDevice.farmId || farms[0]?.id);
    if (!farmId) {
      setCreateError("No farm plot exists yet — register a plot before provisioning a device.");
      return;
    }
    try {
      await createDevice({
        device_identifier: newDevice.id,
        farm_plot_id: farmId,
        device_type: newDevice.type
      });
      await refreshAll();
      setNewDevice({ id: "", farmId: "", type: "ESP32 Multi-Probe" });
      setIsModalOpen(false);
    } catch (err) {
      setCreateError(err?.message || "Failed to provision device.");
    }
  };

  const handleCheckTelemetry = async (dev) => {
    setPingingId(dev.id);
    setPingStatus(null);
    try {
      const readings = await fetchTelemetry(Number(dev.farmId), 5);
      const list = Array.isArray(readings) ? readings : [];
      if (list.length === 0) {
        setPingStatus({ type: "warning", message: `No telemetry readings yet for ${dev.id}.` });
      } else {
        const latest = list[list.length - 1];
        setPingStatus({
          type: "success",
          message: `${list.length} reading(s) for ${dev.id}; latest: ${latest.temperature ?? "—"}°C, ${latest.moisture ?? "—"}% moisture, ${latest.rainfall ?? "—"} mm rain.`
        });
      }
    } catch (err) {
      setPingStatus({ type: "warning", message: `Telemetry check failed for ${dev.id}: ${err?.message || "unknown error"}` });
    } finally {
      setPingingId(null);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Cpu size={28} />
            <span>IoT Sensor & Gateway Device Management</span>
          </h1>
          <p className="page-subtitle">
            Provision devices and inspect the telemetry recorded by the backend.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setIsModalOpen(true)} disabled={farms.length === 0}>
          <Plus size={18} />
          <span>Provision New Sensor Node</span>
        </button>
      </div>

      {createError && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
          <span>{createError}</span>
        </div>
      )}

      {pingStatus && (
        <div className={`alert-banner alert-${pingStatus.type}`} style={{ marginBottom: 16 }}>
          <Radio size={18} />
          <span>{pingStatus.message}</span>
        </div>
      )}

      <div className="alert-banner alert-info" style={{ marginBottom: 16 }}>
        <Key size={18} />
        <span>
          Per-device key rotation is unavailable: the backend uses a single shared ingestion key and exposes no rotation endpoint.
        </span>
      </div>

      {devices.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <Cpu size={40} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
          <h3 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: 6 }}>No devices yet — provision a sensor node</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", maxWidth: 420, margin: "0 auto 16px" }}>
            {farms.length === 0
              ? "Register a farm plot first; devices must be bound to a plot."
              : "Devices registered in the backend will appear here."}
          </p>
          <button className="btn btn-primary" onClick={() => setIsModalOpen(true)} disabled={farms.length === 0}>
            <Plus size={16} /> Provision New Sensor Node
          </button>
        </div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Hardware ID</th>
                  <th>Device Type</th>
                  <th>Farm Plot</th>
                  <th>Battery</th>
                  <th>Signal</th>
                  <th>Status</th>
                  <th>Last Seen</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {devices.map((dev) => (
                  <tr key={dev.id}>
                    <td><strong>{dev.id}</strong></td>
                    <td>{dev.type}</td>
                    <td>{dev.farm}</td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <Battery size={16} />
                        <span>{dev.battery || "Not reported"}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.8rem" }}>
                        <Wifi size={14} />
                        <span>{dev.signal || "Not reported"}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${dev.status === "Online" ? "badge-approved" : dev.status === "Warning" ? "badge-review" : "badge-rejected"}`}>
                        {dev.status || "Unknown"}
                      </span>
                    </td>
                    <td>{dev.lastSync || "Never"}</td>
                    <td>
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => handleCheckTelemetry(dev)}
                        disabled={pingingId === dev.id}
                        title="Read recorded telemetry"
                      >
                        <Send size={14} /> Check Telemetry
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Provision Sensor Probe">
        <form onSubmit={handleCreate}>
          <div className="form-group">
            <label className="form-label">Hardware Device ID</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. ESP-DEV-005"
              required
              value={newDevice.id}
              onChange={(e) => setNewDevice({ ...newDevice, id: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Assigned Farm Plot</label>
            <select
              className="form-control"
              value={newDevice.farmId}
              onChange={(e) => setNewDevice({ ...newDevice, farmId: e.target.value })}
              required
            >
              <option value="">Select a plot</option>
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.surveyNo ? `(${f.surveyNo})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Sensor Device Type</label>
            <select
              className="form-control"
              value={newDevice.type}
              onChange={(e) => setNewDevice({ ...newDevice, type: e.target.value })}
            >
              <option value="ESP32 Multi-Probe">ESP32 Multi-Probe (Temp, Moist, Humidity, Rain)</option>
              <option value="LoRaWAN Micro-Station">LoRaWAN Agronomic Micro-Station</option>
              <option value="Cellular NB-IoT Soil Node">Cellular NB-IoT Deep Probe</option>
            </select>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 24 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={farms.length === 0}>
              Provision Device
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
