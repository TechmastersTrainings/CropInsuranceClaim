import React, { useState } from "react";
import { Radio, Thermometer, Droplet, RefreshCw } from "lucide-react";
import { useApp } from "../context/useApp";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from "recharts";

export function IoTMonitoringPage() {
  const { telemetrySeries, farms, refreshAll } = useApp();
  const [selectedFarm, setSelectedFarm] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(null);

  const activeFarmId = selectedFarm || farms[0]?.id;
  const visibleSeries = activeFarmId
    ? telemetrySeries.filter((reading) => String(reading.farmPlotId) === String(activeFarmId))
    : telemetrySeries;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      await refreshAll();
    } catch (err) {
      setRefreshError(err?.message || "Failed to refresh telemetry.");
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Radio size={28} />
            <span>IoT Farm Microclimate Telemetry</span>
          </h1>
          <p className="page-subtitle">
            Telemetry readings recorded by the backend from registered farm sensors.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={handleRefresh} disabled={isRefreshing}>
          <RefreshCw size={16} className={isRefreshing ? "spin-animation" : ""} />
          <span>{isRefreshing ? "Refreshing..." : "Refresh Feed"}</span>
        </button>
      </div>

      {refreshError && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
          <span>{refreshError}</span>
        </div>
      )}

      <div className="card" style={{ padding: "12px 18px", marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <label style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--text-muted)" }}>
            Monitored Farm Plot:
          </label>
          <select
            className="form-control"
            style={{ width: "auto" }}
            value={selectedFarm || activeFarmId || ""}
            onChange={(e) => setSelectedFarm(e.target.value)}
          >
            {farms.length === 0 ? (
              <option value="">No farm plots yet — register a plot first</option>
            ) : (
              farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} {f.surveyNo ? `(Survey: ${f.surveyNo})` : ""}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {visibleSeries.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "50px 24px" }}>
          <Radio size={48} style={{ color: "var(--text-muted)", margin: "0 auto 16px" }} />
          <h3 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: 8 }}>
            No telemetry yet — readings appear here once devices report data
          </h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", maxWidth: 480, margin: "0 auto" }}>
            Register a farm plot and provision a sensor device to begin collecting readings.
          </p>
        </div>
      ) : (
        <>
          <div className="grid-2" style={{ marginBottom: 24 }}>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <Droplet size={18} color="var(--color-info)" />
                  <span>Volumetric Soil Moisture (%)</span>
                </h3>
                <span className="badge badge-evidence">{visibleSeries.length} readings</span>
              </div>
              <div style={{ height: 260, width: "100%" }}>
                <ResponsiveContainer>
                  <LineChart data={visibleSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e8e1" />
                    <XAxis dataKey="time" stroke="#536b56" fontSize={12} />
                    <YAxis domain={["auto", "auto"]} stroke="#536b56" fontSize={12} unit="%" />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="moisture" name="Soil Moisture (%)" stroke="#0288d1" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 8 }}>
                Values shown exactly as recorded; no threshold inference is applied.
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <Thermometer size={18} color="var(--color-accent-amber)" />
                  <span>Ambient Temperature (°C) & Humidity (%)</span>
                </h3>
                <span className="badge badge-approved">Recorded</span>
              </div>
              <div style={{ height: 260, width: "100%" }}>
                <ResponsiveContainer>
                  <LineChart data={visibleSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e8e1" />
                    <XAxis dataKey="time" stroke="#536b56" fontSize={12} />
                    <YAxis yAxisId="left" domain={["auto", "auto"]} stroke="#d84315" fontSize={12} unit="°C" />
                    <YAxis yAxisId="right" orientation="right" domain={["auto", "auto"]} stroke="#2e7d32" fontSize={12} unit="%" />
                    <Tooltip />
                    <Legend />
                    <Line yAxisId="left" type="monotone" dataKey="temp" name="Temperature (°C)" stroke="#d84315" strokeWidth={2.5} />
                    <Line yAxisId="right" type="monotone" dataKey="humidity" name="Relative Humidity (%)" stroke="#2e7d32" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 8 }}>
                Charts reflect the latest readings returned by the backend.
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Recorded Telemetry Frames</h3>
            </div>
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reading ID</th>
                    <th>Device ID</th>
                    <th>Recorded</th>
                    <th>Temperature</th>
                    <th>Moisture</th>
                    <th>Humidity</th>
                    <th>Rainfall</th>
                    <th>CRC</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleSeries.map((t) => (
                    <tr key={t.id}>
                      <td><strong>{t.id}</strong></td>
                      <td>{t.deviceId || "—"}</td>
                      <td>{t.time || "—"}</td>
                      <td>{t.temp ?? "—"}°C</td>
                      <td><strong>{t.moisture ?? "—"}%</strong></td>
                      <td>{t.humidity ?? "—"}%</td>
                      <td>{t.rainfall ?? "—"} mm</td>
                      <td>
                        <span className={`badge ${t.crcValid === true ? "badge-approved" : t.crcValid === false ? "badge-rejected" : "badge-review"}`}>
                          {t.crcValid === true ? "Valid" : t.crcValid === false ? "Invalid" : "Unknown"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
