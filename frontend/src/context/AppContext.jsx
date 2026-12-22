import React, { useState, useEffect, useCallback } from "react";
import { AppContext } from "./appContext";
import {
  checkBackendHealth,
  fetchCropsRegistry,
  fetchPolicies,
  fetchFarms,
  createFarmPlot,
  fetchClaims,
  fetchEnrollments,
  submitNewClaim,
  transitionClaim,
  uploadClaimEvidence,
  fetchDevices,
  fetchBlockchainBlocks,
  fetchNotifications,
  fetchAuditLogs,
  fetchTelemetry
} from "../services/api";

// ---- backend -> UI shape mappers
const mapDevice = (d) => ({
  id: d.device_identifier,
  backendId: d.id,
  farmId: d.farm_plot_id,
  farm: `Plot #${d.farm_plot_id}`,
  type: d.device_type,
  battery: d.battery_level,
  signal: d.signal_strength,
  status: d.status,
  lastSync: d.last_seen ? new Date(d.last_seen).toLocaleString() : "Never"
});

const mapBlock = (b) => ({
  blockNumber: b.block_number,
  txHash: b.tx_hash,
  claimId: b.claim_number,
  event: b.event_name,
  endorsers: b.endorser_msp,
  timestamp: b.timestamp,
  status: b.status,
  blockHash: b.block_hash,
  previousHash: b.previous_hash
});

const mapNotification = (n) => ({
  id: n.id,
  title: n.title,
  message: n.message,
  type: n.notification_type,
  read: n.is_read,
  timestamp: n.created_at ? new Date(n.created_at).toLocaleString() : ""
});

const mapAuditLog = (l) => ({
  id: l.id,
  timestamp: l.created_at ? new Date(l.created_at).toLocaleString() : "",
  actor: l.actor_email,
  role: l.actor_role,
  action: l.action,
  target: l.target_entity,
  ip: l.ip_address
});

// Oldest -> newest so line charts read left to right
const mapTelemetrySeries = (readings) =>
  [...readings].reverse().map((r) => ({
    id: r.id,
    time: r.recorded_at ? new Date(r.recorded_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "",
    temp: r.temperature,
    moisture: r.moisture,
    humidity: r.humidity,
    rainfall: r.rainfall,
    deviceId: r.device_id,
    farmPlotId: r.farm_plot_id,
    crcValid: r.crc_valid
  }));

const mapClaim = (c) => {
  const hasAssessment = Boolean(c.ai_condition_indicator || c.ai_loss_percentage !== null && c.ai_loss_percentage !== undefined);
  return {
    id: c.claim_number || `Claim #${c.id}`,
    backendId: c.id,
    farmerId: c.farmer_id,
    farmId: c.farm_plot_id,
    farmName: `Plot #${c.farm_plot_id}`,
    policyId: c.policy_id,
    claimedAmount: c.claimed_amount,
    approvedAmount: c.approved_amount,
    damageReason: c.damage_reason,
    eventDate: c.damage_event_date,
    submissionDate: c.created_at ? c.created_at.split("T")[0] : "",
    status: c.status,
    blockchainTx: c.blockchain_tx_hash || "",
    evidence: (c.evidence_items || []).map((e) => ({
      id: e.id,
      filename: e.filename,
      sha256: e.sha256_hash,
      type: e.evidence_type,
      gps: e.gps_coordinates || "Not provided",
      timestamp: e.uploaded_at ? new Date(e.uploaded_at).toLocaleString() : ""
    })),
    aiAssessment: {
      status: hasAssessment ? "Completed" : "Not Assessed",
      conditionIndicator: c.ai_condition_indicator || "Awaiting backend assessment",
      estimatedDamagePct: c.ai_loss_percentage ?? 0,
      weatherCorrelationScore: c.weather_correlation_score ?? 0.0,
      reviewRecommendation: c.status === "Approved" ? "Parametric payout authorized" : "Pending officer decision",
      sensorAnomalyNoted: c.officer_remarks || "No assessment remarks yet"
    },
    timeline: (c.transitions || []).map((t) => ({
      step: `Status: ${t.to_state}`,
      timestamp: t.created_at ? new Date(t.created_at).toLocaleString() : "",
      actor: `${t.actor_name || "System"} (${t.actor_role || "platform"})${t.remarks ? ` - ${t.remarks}` : ""}`,
      block: t.blockchain_block,
      state: "Completed"
    }))
  };
};

export function AppProvider({ children }) {
  // Session state comes from localStorage only; there is no built-in demo user.
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("agrishield_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [currentRole, setCurrentRole] = useState(() => {
    return localStorage.getItem("agrishield_role") || "FARMER";
  });

  // All business records start empty and are populated exclusively from the backend.
  const [farms, setFarms] = useState([]);
  const [crops, setCrops] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [claims, setClaims] = useState([]);
  const [devices, setDevices] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [telemetrySeries, setTelemetrySeries] = useState([]);

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [backendConnected, setBackendConnected] = useState(false);

  // Sync user-owned records from the backend. Each request is independent: a failure on one
  // resource must not hide the records the caller is allowed to see.
  const loadUserDataFromBackend = useCallback(async (roleOverride) => {
    try {
      const token = localStorage.getItem("agrishield_token");
      if (!token) return;

      let effectiveRole = (roleOverride || "").toUpperCase();
      if (!effectiveRole) {
        try {
          const savedUser = JSON.parse(localStorage.getItem("agrishield_user") || "null");
          effectiveRole = (savedUser?.role || localStorage.getItem("agrishield_role") || "").toUpperCase();
        } catch {
          effectiveRole = (localStorage.getItem("agrishield_role") || "").toUpperCase();
        }
      }
      const canViewAuditLogs = effectiveRole === "AUDITOR" || effectiveRole === "ADMIN";

      const [
        farmRes,
        claimRes,
        enrollRes,
        devRes,
        blockRes,
        notifRes,
        teleRes,
        auditRes,
      ] = await Promise.allSettled([
        fetchFarms(),
        fetchClaims(),
        fetchEnrollments(),
        fetchDevices(),
        fetchBlockchainBlocks(),
        fetchNotifications(),
        fetchTelemetry(undefined, 24),
        canViewAuditLogs ? fetchAuditLogs() : Promise.resolve(null),
      ]);

      if (farmRes.status === "fulfilled" && Array.isArray(farmRes.value)) {
        setFarms(farmRes.value.map((f) => ({
          id: f.id,
          name: f.name,
          surveyNo: f.survey_number,
          area: f.area_acres,
          unit: "Acres",
          village: f.village || "",
          taluk: f.taluk || "",
          district: f.district || "",
          state: f.state || "",
          latitude: f.latitude,
          longitude: f.longitude,
          soilType: f.soil_type || "",
          irrigation: f.irrigation_type || "",
          activeCrop: f.active_crop_name || "",
          documentRef: f.document_ref || "Not provided"
        })));
      }
      if (claimRes.status === "fulfilled" && Array.isArray(claimRes.value)) {
        setClaims(claimRes.value.map(mapClaim));
      }
      if (enrollRes.status === "fulfilled" && Array.isArray(enrollRes.value)) {
        setEnrollments(enrollRes.value);
      }
      if (devRes.status === "fulfilled" && Array.isArray(devRes.value)) {
        setDevices(devRes.value.map(mapDevice));
      }
      if (blockRes.status === "fulfilled" && Array.isArray(blockRes.value)) {
        setLedger(blockRes.value.map(mapBlock));
      }
      if (notifRes.status === "fulfilled" && Array.isArray(notifRes.value)) {
        setNotifications(notifRes.value.map(mapNotification));
      }
      if (teleRes.status === "fulfilled" && Array.isArray(teleRes.value)) {
        setTelemetrySeries(mapTelemetrySeries(teleRes.value));
      }
      if (canViewAuditLogs && auditRes.status === "fulfilled" && Array.isArray(auditRes.value)) {
        setAuditLogs(auditRes.value.map(mapAuditLog));
      } else if (!canViewAuditLogs) {
        setAuditLogs([]);
      }
    } catch (e) {
      console.warn("Could not sync user data from backend:", e);
    }
  }, []);

  // Catalogs are shared master data and are loaded even before a session exists.
  useEffect(() => {
    async function initBackend() {
      const health = await checkBackendHealth();
      if (health && health.status === "healthy") {
        setBackendConnected(true);
      }

      const [cropRes, policyRes] = await Promise.allSettled([fetchCropsRegistry(), fetchPolicies()]);
      if (cropRes.status === "fulfilled" && Array.isArray(cropRes.value)) {
        setCrops(cropRes.value.map((c) => ({
          id: c.crop_code,
          backendId: c.id,
          name: c.name,
          season: c.season,
          cycleDays: c.cycle_days,
          minTemp: c.min_temp,
          maxTemp: c.max_temp,
          minRain: c.min_rain,
          soilType: c.soil_type,
          moistureThreshold: c.moisture_threshold
        })));
      }
      if (policyRes.status === "fulfilled" && Array.isArray(policyRes.value)) {
        setPolicies(policyRes.value.map((p) => ({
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
          validUntil: p.valid_until
        })));
      }

      if (localStorage.getItem("agrishield_token")) {
        loadUserDataFromBackend();
      }
    }
    initBackend();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [loadUserDataFromBackend]);

  const loginUserSession = (userData, role) => {
    role = (userData && userData.role) || role;
    setUser(userData);
    setCurrentRole(role);
    try {
      localStorage.setItem("agrishield_user", JSON.stringify(userData));
      localStorage.setItem("agrishield_role", role);
    } catch {
      // Storage can be disabled; the in-memory session still works.
    }
    loadUserDataFromBackend(role);
  };

  const registerUserSession = (userData, role) => {
    role = (userData && userData.role) || role;
    setUser(userData);
    setCurrentRole(role);
    try {
      localStorage.setItem("agrishield_user", JSON.stringify(userData));
      localStorage.setItem("agrishield_role", role);
    } catch {
      // Storage can be disabled; the in-memory session still works.
    }
    loadUserDataFromBackend(role);
  };

  const logoutUserSession = () => {
    setUser(null);
    setCurrentRole("FARMER");
    setFarms([]);
    setClaims([]);
    setEnrollments([]);
    setDevices([]);
    setLedger([]);
    setNotifications([]);
    setAuditLogs([]);
    setTelemetrySeries([]);
    try {
      localStorage.removeItem("agrishield_user");
      localStorage.removeItem("agrishield_role");
      localStorage.removeItem("agrishield_token");
    } catch {
      // Storage can be disabled.
    }
  };

  const switchRole = (newRole) => {
    setCurrentRole(newRole);
    try {
      localStorage.setItem("agrishield_role", newRole);
    } catch {
      // Storage can be disabled.
    }
    loadUserDataFromBackend();
  };

  // Add new farm plot: persists to the backend before updating local state.
  const addFarm = async (newFarm) => {
    const created = await createFarmPlot({
      name: newFarm.name,
      survey_number: newFarm.surveyNo,
      area_acres: parseFloat(newFarm.area),
      village: newFarm.village || "",
      taluk: newFarm.taluk || "",
      district: newFarm.district || "",
      state: newFarm.state || "",
      latitude: newFarm.latitude ? parseFloat(newFarm.latitude) : null,
      longitude: newFarm.longitude ? parseFloat(newFarm.longitude) : null,
      soil_type: newFarm.soilType || "",
      irrigation_type: newFarm.irrigation || "",
      active_crop_name: newFarm.activeCrop || ""
    });

    const mapped = {
      id: created.id,
      name: created.name,
      surveyNo: created.survey_number,
      area: created.area_acres,
      unit: "Acres",
      village: created.village,
      taluk: created.taluk,
      district: created.district,
      state: created.state,
      soilType: created.soil_type,
      irrigation: created.irrigation_type,
      activeCrop: created.active_crop_name,
      latitude: created.latitude,
      longitude: created.longitude,
      documentRef: created.document_ref || "Not provided"
    };

    setFarms((prev) => [mapped, ...prev]);
    return mapped;
  };

  // Add new claim: persists to the backend; no claim number or hash is invented on failure.
  const addClaim = async (newClaim) => {
    if (!user) {
      throw new Error("Authentication Required: Only authenticated farmers can submit claims under PMFBY regulations.");
    }
    const farmPlotId = Number(newClaim.farmId);
    const policyId = Number(newClaim.policyId);
    const claimedAmount = Number(newClaim.claimedAmount);
    if (!farmPlotId || !policyId || !(claimedAmount > 0)) {
      throw new Error("A registered plot, an enrolled policy and a positive claim amount are required.");
    }
    if (!newClaim.damageReason || !newClaim.eventDate) {
      throw new Error("Damage reason and event date are required.");
    }

    const created = await submitNewClaim({
      farm_plot_id: farmPlotId,
      policy_id: policyId,
      claimed_amount: claimedAmount,
      damage_reason: newClaim.damageReason,
      damage_event_date: newClaim.eventDate
    });

    if (Array.isArray(newClaim.evidenceFiles)) {
      for (const ev of newClaim.evidenceFiles) {
        if (!ev.rawFile) continue;
        const fd = new FormData();
        fd.append("file", ev.rawFile);
        fd.append("evidence_type", ev.type || "Field Evidence");
        if (ev.gps) fd.append("gps_coordinates", ev.gps);
        try {
          await uploadClaimEvidence(created.id, fd);
        } catch (uploadErr) {
          console.warn("Could not upload claim attachment:", uploadErr);
        }
      }
    }

    const mapped = {
      ...mapClaim(created),
      farmerName: user.name,
      crop: newClaim.crop || "",
      farmName: newClaim.farmName || `Plot #${created.farm_plot_id}`
    };

    setClaims((prev) => [mapped, ...prev]);
    loadUserDataFromBackend();
    return mapped.id;
  };

  // The backend state machine is the source of truth; rejected transitions are re-thrown.
  const updateClaimStatus = async (claimId, newStatus, remarks, approvedAmount) => {
    const claimObj = claims.find((c) => c.id === claimId || c.backendId === claimId);
    const targetId = claimObj?.backendId || claimId;
    const updated = await transitionClaim(targetId, newStatus, remarks, approvedAmount);
    const mapped = mapClaim(updated);
    setClaims((prev) => prev.map((c) =>
      (c.id === claimId || c.backendId === claimId)
        ? { ...c, ...mapped, crop: c.crop, farmName: c.farmName }
        : c
    ));
    loadUserDataFromBackend();
    return mapped;
  };

  const updateClaimAIAssessment = (claimId, assessmentData) => {
    setClaims((prev) => prev.map((c) => {
      if (c.id !== claimId && c.backendId !== claimId) return c;
      return {
        ...c,
        aiAssessment: {
          status: "Completed",
          conditionIndicator: assessmentData.damage_category,
          estimatedDamagePct: assessmentData.estimated_loss_percentage,
          weatherCorrelationScore: assessmentData.weather_correlation_score,
          reviewRecommendation: assessmentData.anomaly_detected
            ? "Flagged for Manual Surveyor Review"
            : `Parametric payout advisory (${assessmentData.recommended_payout_percentage}%)`,
          sensorAnomalyNoted: assessmentData.anomaly_detected
            ? (assessmentData.inconsistency_reasons || []).join("; ")
            : assessmentData.advisory_rationale,
          severity: assessmentData.severity_level
        }
      };
    }));
  };

  return (
    <AppContext.Provider
      value={{
        currentRole,
        switchRole,
        user,
        setUser,
        loginUserSession,
        registerUserSession,
        logoutUserSession,
        farms,
        addFarm,
        crops,
        setCrops,
        policies,
        setPolicies,
        enrollments,
        refreshEnrollments: loadUserDataFromBackend,
        refreshAll: loadUserDataFromBackend,
        claims,
        addClaim,
        updateClaimStatus,
        updateClaimAIAssessment,
        devices,
        ledger,
        notifications,
        auditLogs,
        isOnline,
        backendConnected,
        telemetrySeries
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
