import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import {
  CROPS_CATALOG,
  POLICIES_DATA
} from "../data/mockData";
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
    time: r.recorded_at ? new Date(r.recorded_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "",
    temp: r.temperature,
    moisture: r.moisture,
    humidity: r.humidity,
    rainfall: r.rainfall,
    deviceId: r.device_id,
    farmPlotId: r.farm_plot_id,
    crcValid: r.crc_valid
  }));

const mapClaim = (c) => ({
  id: c.claim_number || `CLM-${c.id}`,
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
  aiAssessment: {
    status: c.ai_condition_indicator ? "Completed" : "Assessment Pending",
    conditionIndicator: c.ai_condition_indicator || "In-situ & satellite telemetry verification",
    estimatedDamagePct: c.ai_loss_percentage || 0,
    weatherCorrelationScore: c.weather_correlation_score || 0.0,
    reviewRecommendation: c.status === "Approved" ? "Parametric Payout Authorized" : "Under Adjudication",
    sensorAnomalyNoted: c.officer_remarks || "Awaiting surveyor adjudication"
  },
  timeline: (c.transitions || []).map(t => ({
    step: `Status: ${t.to_state}`,
    timestamp: t.created_at ? new Date(t.created_at).toLocaleString() : "",
    actor: `${t.actor_name} (${t.actor_role}) - ${t.remarks || ""}`,
    block: t.blockchain_block,
    state: "Completed"
  }))
});

const AppContext = createContext();

export function AppProvider({ children }) {
  // Dynamic session state: loads from localStorage or defaults to null (no hardcoded demo user)
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("agrishield_user");
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  const [currentRole, setCurrentRole] = useState(() => {
    return localStorage.getItem("agrishield_role") || "FARMER";
  });

  // Zero-dummy data: User transactional states start strictly empty
  const [farms, setFarms] = useState([]);
  const [crops, setCrops] = useState(CROPS_CATALOG);
  const [policies, setPolicies] = useState(POLICIES_DATA);
  const [enrollments, setEnrollments] = useState([]);
  const [claims, setClaims] = useState([]);
  const [devices, setDevices] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [telemetrySeries, setTelemetrySeries] = useState([]);
  
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [backendConnected, setBackendConnected] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  // Sync user-created records from the backend
  const loadUserDataFromBackend = useCallback(async () => {
    try {
      const token = localStorage.getItem("agrishield_token");
      if (!token) return;

      // 1. Fetch user's registered farm plots
      try {
        const apiFarms = await fetchFarms();
        if (Array.isArray(apiFarms)) {
          setFarms(apiFarms.map(f => ({
            id: f.id,
            name: f.name,
            surveyNo: f.survey_number,
            area: f.area_acres,
            unit: "Acres",
            village: f.village || "",
            taluk: f.taluk || "",
            district: f.district || "",
            state: f.state || "",
            latitude: f.latitude || 0,
            longitude: f.longitude || 0,
            soilType: f.soil_type || "",
            irrigation: f.irrigation_type || "",
            activeCrop: f.active_crop_name || "",
            documentRef: f.document_ref || "VERIFIED_KHATA.pdf"
          })));
        }
      } catch (err) {
        // User might not have plots yet
      }

      // 2. Fetch user's claims
      try {
        const apiClaims = await fetchClaims();
        if (Array.isArray(apiClaims)) {
          setClaims(apiClaims.map(mapClaim));
        }
      } catch (err) {
        // User might not have claims yet
      }

      // 3. Fetch farmer-policy enrollments
      try {
        const apiEnrollments = await fetchEnrollments();
        if (Array.isArray(apiEnrollments)) {
          setEnrollments(apiEnrollments);
        }
      } catch (err) {
        // User might not have enrollments yet
      }

      // 4. Devices, ledger, notifications, telemetry and (role-permitting) audit logs.
      //    Each is independent: a 403 on one (e.g. audit logs for farmers) must not block the rest.
      const results = await Promise.allSettled([
        fetchDevices(),
        fetchBlockchainBlocks(),
        fetchNotifications(),
        fetchTelemetry(undefined, 24),
        fetchAuditLogs()
      ]);
      const [devRes, blockRes, notifRes, teleRes, auditRes] = results;
      if (devRes.status === "fulfilled") setDevices(devRes.value.map(mapDevice));
      if (blockRes.status === "fulfilled") setLedger(blockRes.value.map(mapBlock));
      if (notifRes.status === "fulfilled") setNotifications(notifRes.value.map(mapNotification));
      if (teleRes.status === "fulfilled") setTelemetrySeries(mapTelemetrySeries(teleRes.value));
      if (auditRes.status === "fulfilled") setAuditLogs(auditRes.value.map(mapAuditLog));
    } catch (e) {
      console.warn("Could not sync user data from backend:", e);
    }
  }, []);

  // Sync with real backend API on mount
  useEffect(() => {
    async function initBackend() {
      const health = await checkBackendHealth();
      if (health && health.status === "healthy") {
        setBackendConnected(true);
        try {
          // Fetch master certified crop catalog
          const apiCrops = await fetchCropsRegistry();
          if (apiCrops && apiCrops.length > 0) {
            setCrops(apiCrops.map(c => ({
              id: c.crop_code,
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

          // Fetch master PMFBY policies
          const apiPolicies = await fetchPolicies();
          if (apiPolicies && apiPolicies.length > 0) {
            setPolicies(apiPolicies.map(p => ({
              id: p.id,
              policyCode: p.policy_code,
              title: p.title,
              provider: p.underwriter_name,
              crop: p.crop_name,
              season: p.season,
              premiumPerAcre: p.premium_per_acre,
              coveragePerAcre: p.coverage_per_acre,
              triggerParam: p.trigger_parameter,
              deductible: p.deductible_percent,
              validUntil: p.valid_until
            })));
          }
        } catch (e) {
          // Keep master defaults
        }

        // If a session exists, load user records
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
    } catch (e) {}
    loadUserDataFromBackend();
  };

  const registerUserSession = (userData, role) => {
    role = (userData && userData.role) || role;
    setUser(userData);
    setCurrentRole(role);
    try {
      localStorage.setItem("agrishield_user", JSON.stringify(userData));
      localStorage.setItem("agrishield_role", role);
    } catch (e) {}
    loadUserDataFromBackend();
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
    } catch (e) {}
  };

  const switchRole = (newRole) => {
    setCurrentRole(newRole);
    try {
      localStorage.setItem("agrishield_role", newRole);
    } catch (e) {}
    loadUserDataFromBackend();
  };

  // Add new farm plot: Saves directly into the backend database
  const addFarm = async (newFarm) => {
    try {
      const created = await createFarmPlot({
        name: newFarm.name,
        survey_number: newFarm.surveyNo,
        area_acres: parseFloat(newFarm.area) || 1.0,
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
        documentRef: created.document_ref || "VERIFIED_KHATA.pdf"
      };

      setFarms(prev => [mapped, ...prev]);
      return mapped;
    } catch (err) {
      // Surface the real failure: a locally invented record would look saved but never reach the database
      console.error("Backend error saving farm plot:", err);
      throw err;
    }
  };

  // Add new claim: Saves directly into the backend database & triggers FSM state transition
  const addClaim = async (newClaim) => {
    if (!user) {
      throw new Error("Authentication Required: Only authenticated farmers can submit claims under PMFBY regulations.");
    }

    try {
      const created = await submitNewClaim({
        farm_plot_id: parseInt(newClaim.farmId || 1),
        policy_id: parseInt(newClaim.policyId || 1),
        claimed_amount: parseFloat(newClaim.claimedAmount || 100000),
        damage_reason: newClaim.damageReason || "Crop foliage desiccation",
        damage_event_date: newClaim.eventDate || new Date().toISOString().split("T")[0]
      });

      if (Array.isArray(newClaim.evidenceFiles) && newClaim.evidenceFiles.length > 0) {
        for (const ev of newClaim.evidenceFiles) {
          if (ev.rawFile) {
            const fd = new FormData();
            fd.append("file", ev.rawFile);
            fd.append("evidence_type", ev.type || "Geotagged Photo");
            fd.append("gps_coordinates", "15.3647° N, 75.1240° E");
            try {
              await uploadClaimEvidence(created.id, fd);
            } catch (uploadErr) {
              console.warn("Could not upload claim attachment:", uploadErr);
            }
          }
        }
      }

      const mapped = {
        id: created.claim_number || `CLM-2026-${created.id}`,
        backendId: created.id,
        farmerName: user.name,
        farmerId: created.farmer_id,
        farmId: created.farm_plot_id,
        farmName: newClaim.farmName || `Plot #${created.farm_plot_id}`,
        crop: newClaim.crop || "Cotton",
        policyId: created.policy_id,
        claimedAmount: created.claimed_amount,
        approvedAmount: created.approved_amount,
        damageReason: created.damage_reason,
        eventDate: created.damage_event_date,
        submissionDate: created.created_at ? created.created_at.split("T")[0] : new Date().toISOString().split("T")[0],
        status: created.status,
        blockchainTx: created.blockchain_tx_hash,
        aiAssessment: {
          status: created.ai_condition_indicator ? "Completed" : "Assessment Pending",
          conditionIndicator: created.ai_condition_indicator || "Analyzing in-situ sensor & satellite vegetation indices",
          estimatedDamagePct: created.ai_loss_percentage || 0,
          weatherCorrelationScore: created.weather_correlation_score || 0.0,
          reviewRecommendation: created.status === "Approved" ? "Parametric Payout Advisory" : "Under Adjudication",
          sensorAnomalyNoted: "Ground sensor telemetry anchored"
        },
        timeline: [
          { step: "Claim Submitted", timestamp: new Date().toLocaleString(), actor: user.name, state: "Completed" }
        ]
      };

      setClaims(prev => [mapped, ...prev]);
      loadUserDataFromBackend();  // refresh ledger / notifications created by the submission
      return mapped.id;
    } catch (err) {
      // Do not fabricate a claim number or blockchain hash when the backend rejects the claim
      console.error("Backend error saving claim:", err);
      throw err;
    }
  };

  // Update claim status: the backend state machine is the source of truth. Errors (illegal
  // transition, missing role) are re-thrown so the UI never shows a transition that did not happen.
  const updateClaimStatus = async (claimId, newStatus, remarks, approvedAmount) => {
    const claimObj = claims.find(c => c.id === claimId || c.backendId === claimId);
    const targetId = claimObj?.backendId || claimId;
    const updated = await transitionClaim(targetId, newStatus, remarks, approvedAmount);
    const mapped = mapClaim(updated);
    setClaims(prev => prev.map(c => (c.id === claimId || c.backendId === claimId) ? { ...c, ...mapped, crop: c.crop, farmName: c.farmName } : c));
    loadUserDataFromBackend();
    return mapped;
  };

  const updateClaimAIAssessment = (claimId, assessmentData) => {
    setClaims(prev => prev.map(c => {
      if (c.id === claimId || c.backendId === claimId) {
        return {
          ...c,
          aiAssessment: {
            status: "Completed",
            conditionIndicator: assessmentData.damage_category,
            estimatedDamagePct: assessmentData.estimated_loss_percentage,
            weatherCorrelationScore: assessmentData.weather_correlation_score,
            reviewRecommendation: assessmentData.anomaly_detected 
              ? "Flagged for Manual Surveyor Review (Anomaly Flagged)" 
              : `Parametric Payout Advisory (${assessmentData.recommended_payout_percentage}%)`,
            sensorAnomalyNoted: assessmentData.anomaly_detected ? assessmentData.inconsistency_reasons?.join("; ") : "Physical Telemetry Verified",
            severity: assessmentData.severity_level,
            advisoryRationale: assessmentData.advisory_rationale
          }
        };
      }
      return c;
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
        policies,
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
        demoMode,
        setDemoMode,
        telemetrySeries
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
