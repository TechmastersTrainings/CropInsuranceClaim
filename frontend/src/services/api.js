// API client connecting the React frontend to the FastAPI backend service

// In production nginx proxies /api/v1; in `vite dev` vite.config.js proxies /api to 127.0.0.1:8000,
// so relative /api/v1 works from localhost, 127.0.0.1, or any LAN IP without CORS/Failed-to-fetch errors.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

function formatApiError(err, fallback) {
  if (!err || !err.detail) return fallback;
  if (typeof err.detail === "string") return err.detail;
  if (Array.isArray(err.detail) && err.detail.length > 0) {
    return err.detail.map((item) => item.msg || JSON.stringify(item)).join("; ");
  }
  return fallback;
}

function getToken() {
  return localStorage.getItem("agrishield_token");
}

function getAuthHeaders(json = true) {
  const token = getToken();
  const headers = json ? { "Content-Type": "application/json" } : {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

// Single request helper: always surfaces the server's own error message (e.g. "Illegal state
// transition ...") instead of a generic string, and attaches the HTTP status to the Error.
async function request(path, { method = "GET", body, auth = true, json = true, fallback = "Request failed" } = {}) {
  const headers = auth ? getAuthHeaders(json) : json ? { "Content-Type": "application/json" } : {};
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : json ? JSON.stringify(body) : body
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const error = new Error(formatApiError(err, fallback));
    error.status = res.status;
    throw error;
  }
  return res.status === 204 ? null : res.json();
}

// ---------------------------------------------------------------- CRC32 (IEEE 802.3)
// Same polynomial as the ESP32 firmware and Python zlib.crc32.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32Hex(text) {
  const bytes = new TextEncoder().encode(text);
  let crc = 0xffffffff;
  for (const b of bytes) crc = CRC_TABLE[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return ((crc ^ 0xffffffff) >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

/** Builds a telemetry frame whose CRC the backend will accept (values fixed to 2 decimals). */
export function buildTelemetryFrame({ deviceId, farmPlotId, temperature, moisture, humidity, rainfall, sequenceNumber }) {
  const f2 = (v) => Number(v).toFixed(2);
  const token = `${deviceId}:${farmPlotId}:${f2(temperature)}:${f2(moisture)}:${f2(humidity)}:${f2(rainfall)}:${sequenceNumber}`;
  return {
    device_identifier: deviceId,
    farm_plot_id: farmPlotId,
    temperature: Number(f2(temperature)),
    moisture: Number(f2(moisture)),
    humidity: Number(f2(humidity)),
    rainfall: Number(f2(rainfall)),
    sequence_number: sequenceNumber,
    crc_checksum: `CRC32-${crc32Hex(token)}`
  };
}

// ---------------------------------------------------------------- health & auth
export async function checkBackendHealth() {
  try {
    const res = await fetch(`${API_BASE_URL}/health`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function loginUser(email, password) {
  const data = await request("/auth/login-json", {
    method: "POST", auth: false, body: { email, password }, fallback: "Authentication failed"
  });
  if (data.access_token) {
    localStorage.setItem("agrishield_token", data.access_token);
  }
  return data;
}

export function registerUser(userData) {
  return request("/auth/register", { method: "POST", auth: false, body: userData, fallback: "Registration failed" });
}

// ---------------------------------------------------------------- catalogs
export const fetchCropsRegistry = () => request("/crops", { auth: false, fallback: "Failed to fetch crop registry" });
export const fetchPolicies = () => request("/policies", { auth: false, fallback: "Failed to fetch policies" });
export const fetchCropAgronomicProfile = (cropName) =>
  request(`/crops/${encodeURIComponent(cropName)}/agronomic-profile`, { auth: false, fallback: "Failed to fetch crop agronomic profile" });
export const fetchYieldBenchmarks = () => request("/claims/yield-benchmarks", { auth: false, fallback: "Failed to fetch yield benchmarks" });
export const fetchStateMachineGraph = () => request("/claims/state-machine/graph", { auth: false, fallback: "Failed to fetch state machine graph" });

// ---------------------------------------------------------------- farms
export const fetchFarms = () => request("/farms", { fallback: "Failed to fetch farm plots" });
export const createFarmPlot = (farmData) => request("/farms", { method: "POST", body: farmData, fallback: "Failed to register plot" });
export const updateFarmPlot = (farmId, farmData) =>
  request(`/farms/${farmId}`, { method: "PATCH", body: farmData, fallback: "Failed to update farm plot" });

// ---------------------------------------------------------------- claims
export const fetchClaims = () => request("/claims", { fallback: "Failed to fetch claims" });
export const submitNewClaim = (claimData) => request("/claims", { method: "POST", body: claimData, fallback: "Failed to submit claim" });
export const transitionClaim = (claimId, newStatus, remarks, approvedAmount) =>
  request(`/claims/${claimId}/transition`, {
    method: "POST",
    body: approvedAmount === undefined
      ? { new_status: newStatus, remarks }
      : { new_status: newStatus, remarks, approved_amount: approvedAmount },
    fallback: "Failed to transition claim status"
  });
export const fetchAllowedTransitions = (claimId) =>
  request(`/claims/${claimId}/allowed-transitions`, { fallback: "Failed to fetch allowed transitions" });
export const assessClaim = (claimId, assessmentPayload = {}) =>
  request(`/claims/${claimId}/assess`, { method: "POST", body: assessmentPayload, fallback: "Failed to assess claim with AI engine" });
export const evaluateParametricPayout = (sumInsured, lossPercentage, deductiblePct = 10.0) =>
  request("/claims/evaluate-parametric-payout", {
    method: "POST",
    body: { sum_insured: sumInsured, loss_percentage: lossPercentage, deductible_pct: deductiblePct },
    fallback: "Failed to evaluate parametric payout"
  });
export const evaluateCropLoss = (payload) =>
  request("/claims/evaluate-crop-loss", { method: "POST", body: payload, fallback: "Failed to evaluate crop loss" });
export const evaluateClaimCropLoss = (claimId, payload = {}) =>
  request(`/claims/${claimId}/evaluate-crop-loss`, { method: "POST", body: payload, fallback: "Failed to evaluate claim weather & yield loss" });
export const uploadClaimEvidence = (claimId, formData) =>
  request(`/claims/${claimId}/evidence`, { method: "POST", body: formData, json: false, fallback: "Failed to upload claim evidence" });

// ---------------------------------------------------------------- enrollments
export const fetchEnrollments = () => request("/enrollments", { fallback: "Failed to fetch policy enrollments" });
export const applyForPolicyWithDocs = (formData) =>
  request("/enrollments/apply", { method: "POST", body: formData, json: false, fallback: "Failed to submit insurance application" });
export const fetchFarmerInsuranceRelationships = () =>
  request("/relationships/farmer-insurance", { fallback: "Failed to load farmer-insurance relationships" });
export const verifyEnrollmentDocs = (enrollmentId, enrollmentStatus = "ACTIVE", documentStatus = "VERIFIED") =>
  request(`/enrollments/${enrollmentId}/verify`, {
    method: "PATCH",
    body: { enrollment_status: enrollmentStatus, document_status: documentStatus },
    fallback: "Failed to verify enrollment documents"
  });

// ---------------------------------------------------------------- IoT
export const fetchTelemetry = (farmPlotId, limit = 24) =>
  request(`/telemetry/readings?limit=${limit}${farmPlotId ? `&farm_plot_id=${farmPlotId}` : ""}`, {
    fallback: "Failed to fetch sensor telemetry"
  });
export const fetchDevices = () => request("/devices", { fallback: "Failed to fetch devices" });
export const createDevice = (device) => request("/devices", { method: "POST", body: device, fallback: "Failed to provision device" });
// Direct ingestion endpoint used by provisioned probes that post their own CRC frame.
export const ingestTelemetry = (frame) =>
  request("/telemetry/ingest", { method: "POST", auth: false, body: frame, fallback: "Failed to ingest telemetry frame" });

// ---------------------------------------------------------------- ledger, audit, notifications
export const fetchBlockchainBlocks = () => request("/blockchain/blocks", { fallback: "Failed to fetch blockchain ledger" });
export const verifyLedgerIntegrity = () => request("/blockchain/verify", { fallback: "Failed to verify ledger integrity" });
export const fetchAuditLogs = () => request("/audit/logs", { fallback: "Failed to fetch audit logs" });
export const fetchNotifications = () => request("/notifications", { fallback: "Failed to fetch notifications" });
export const markNotificationRead = (id) =>
  request(`/notifications/${id}/read`, { method: "PATCH", fallback: "Failed to update notification" });

// ---------------------------------------------------------------- admin configuration
export const fetchAdminUsers = () => request("/admin/users", { fallback: "Failed to fetch platform users" });
export const createAdminCrop = (crop) =>
  request("/admin/crops", { method: "POST", body: crop, fallback: "Failed to create crop configuration" });
export const updateAdminCrop = (cropId, crop) =>
  request(`/admin/crops/${cropId}`, { method: "PUT", body: crop, fallback: "Failed to update crop configuration" });
export const createAdminPolicy = (policy) =>
  request("/admin/policies", { method: "POST", body: policy, fallback: "Failed to publish policy" });
export const updateAdminPolicy = (policyId, policy) =>
  request(`/admin/policies/${policyId}`, { method: "PUT", body: policy, fallback: "Failed to update policy" });
export const createAdminUser = (user) =>
  request("/admin/users", { method: "POST", body: user, fallback: "Failed to provision user" });
