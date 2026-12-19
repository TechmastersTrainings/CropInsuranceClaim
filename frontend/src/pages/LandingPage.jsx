import React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  Radio,
  Layers,
  ArrowRight,
  Calculator,
  Mic,
  Sprout,
  ShieldCheck,
  Building2,
} from "lucide-react";
import { useApp } from "../context/useApp";

export function LandingPage() {
  const { user, crops, policies } = useApp();
  const navigate = useNavigate();

  const handleFarmerAction = () => {
    if (user && (user.role === "FARMER" || user.role === "ADMIN")) {
      navigate("/claim-wizard");
    } else {
      navigate("/auth/farmer");
    }
  };

  const handleInsurerAction = () => {
    if (user && (user.role === "INSURER" || user.role === "ADMIN")) {
      navigate("/claim-reviews");
    } else {
      navigate("/auth/insurer");
    }
  };

  const handleRoleCard = (roleKey, authedPath) => {
    if (user && user.role?.toUpperCase() === roleKey.toUpperCase()) {
      navigate(authedPath);
    } else {
      navigate(`/auth/${roleKey.toLowerCase()}`);
    }
  };

  const roleCards = [
    {
      role: "FARMER",
      path: "/farmer-dashboard",
      icon: Sprout,
      accent: "var(--color-primary)",
      soft: "var(--color-primary-soft)",
      title: "Farmer",
      summary: "Register land plots, enroll in policies, upload field photos, and track claim payouts.",
      cta: user?.role?.toUpperCase() === "FARMER" ? "Open Workspace" : "Farmer Sign In / Register",
    },
    {
      role: "INSURER",
      path: "/claim-reviews",
      icon: ShieldCheck,
      accent: "var(--color-accent-amber)",
      soft: "var(--color-amber-soft)",
      title: "Insurance Officer",
      summary: "Review sensor telemetry, AI loss estimates, and approve or reject parametric claims.",
      cta: user?.role?.toUpperCase() === "INSURER" ? "Open Reviews" : "Officer Sign In",
    },
    {
      role: "ADMIN",
      path: "/admin-dashboard",
      icon: Building2,
      accent: "var(--color-info)",
      soft: "var(--color-info-soft)",
      title: "Administrator",
      summary: "Manage crops, policy triggers, IoT devices, and user accounts.",
      cta: user?.role?.toUpperCase() === "ADMIN" ? "Open Console" : "Admin Sign In",
    },
    {
      role: "AUDITOR",
      path: "/blockchain",
      icon: Layers,
      accent: "var(--color-blockchain)",
      soft: "var(--color-blockchain-soft)",
      title: "Auditor",
      summary: "Inspect immutable claim blocks, verify hash chains, and audit system logs.",
      cta: user?.role?.toUpperCase() === "AUDITOR" ? "Open Ledger" : "Auditor Sign In",
    },
  ];

  return (
    <div style={{ background: "var(--bg-app)" }}>
      {/* Hero */}
      <section style={{
        background: "linear-gradient(180deg, #eef7ee 0%, var(--bg-app) 100%)",
        padding: "36px 16px 32px",
        borderBottom: "1px solid var(--border-light)",
      }}>
        <div style={{ maxWidth: 960, margin: "0 auto", textAlign: "center" }}>
          <h1 style={{
            fontSize: "clamp(1.75rem, 4.5vw, 3rem)",
            fontWeight: 800,
            color: "var(--color-primary)",
            lineHeight: 1.15,
            letterSpacing: "-0.025em",
            margin: "0 auto 14px",
          }}>
            Automated Crop Insurance Claims
          </h1>

          <p style={{
            fontSize: "clamp(0.95rem, 2vw, 1.1rem)",
            color: "var(--text-muted)",
            lineHeight: 1.55,
            maxWidth: 640,
            margin: "0 auto 24px",
          }}>
            Register your farm, stream field sensor readings, file geotagged claims by text or voice, and track transparent payouts.
          </p>

          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginBottom: 28 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: "12px 20px" }}
              onClick={handleFarmerAction}
            >
              <span>{user ? "Submit Crop Claim" : "Farmer Sign In / Voice Register"}</span>
              <ArrowRight size={17} />
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: "12px 20px" }}
              onClick={handleInsurerAction}
            >
              <span>{user ? "Review Claims" : "Officer Portal"}</span>
            </button>

            <Link
              to="/policies"
              className="btn btn-secondary"
              style={{ padding: "12px 20px" }}
            >
              <span>Browse Policies</span>
            </Link>
          </div>

          {/* Live Platform Capabilities */}
          <div className="grid-4" style={{ maxWidth: 900, margin: "0 auto", textAlign: "left" }}>
            <div className="card" style={{ padding: "14px 16px" }}>
              <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-primary)" }}>
                {crops.length > 0 ? `${crops.length} Crops` : "Multi-Crop"}
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", fontWeight: 600 }}>
                Agronomic Trigger Profiles
              </div>
            </div>

            <div className="card" style={{ padding: "14px 16px" }}>
              <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-primary)" }}>
                {policies.length > 0 ? `${policies.length} Policies` : "Parametric"}
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", fontWeight: 600 }}>
                Active Insurance Plans
              </div>
            </div>

            <div className="card" style={{ padding: "14px 16px" }}>
              <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-primary)", display: "flex", alignItems: "center", gap: 6 }}>
                <Mic size={18} /> EN / HI / KN
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", fontWeight: 600 }}>
                Voice Registration &amp; Login
              </div>
            </div>

            <div className="card" style={{ padding: "14px 16px" }}>
              <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-blockchain)" }}>
                SHA-256
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", fontWeight: 600 }}>
                Tamper-Evident Audit Chain
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Role Portals */}
      <section className="page-container" style={{ paddingTop: 32, paddingBottom: 32 }}>
        <div style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: "clamp(1.25rem, 3vw, 1.6rem)", fontWeight: 800, color: "var(--text-main)" }}>
            Access Portals
          </h2>
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
            Choose your role to enter your workspace.
          </p>
        </div>

        <div className="grid-4">
          {roleCards.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.role}
                className="card"
                style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14, borderTop: `4px solid ${item.accent}` }}
              >
                <div>
                  <div style={{
                    width: 40,
                    height: 40,
                    borderRadius: "var(--radius-sm)",
                    background: item.soft,
                    color: item.accent,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 10,
                  }}>
                    <Icon size={20} />
                  </div>
                  <h3 style={{ fontSize: "1.08rem", fontWeight: 700, marginBottom: 6 }}>{item.title}</h3>
                  <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", lineHeight: 1.5 }}>{item.summary}</p>
                </div>

                <button
                  type="button"
                  className={item.role === "FARMER" ? "btn btn-primary" : "btn btn-secondary"}
                  style={{ width: "100%", justifyContent: "center" }}
                  onClick={() => handleRoleCard(item.role, item.path)}
                >
                  <span>{item.cta}</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="page-container" style={{ paddingTop: 8, paddingBottom: 40 }}>
        <div className="grid-2">
          <div className="card" style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
            <div style={{ padding: 10, background: "var(--color-primary-soft)", color: "var(--color-primary)", borderRadius: "var(--radius-sm)", flexShrink: 0 }}>
              <Radio size={20} />
            </div>
            <div>
              <h4 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: 4 }}>Live Field Telemetry</h4>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Soil moisture, temperature, humidity, and rainfall readings validated with CRC32 checksums and replay protection.
              </p>
            </div>
          </div>

          <div className="card" style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
            <div style={{ padding: 10, background: "var(--color-primary-soft)", color: "var(--color-primary)", borderRadius: "var(--radius-sm)", flexShrink: 0 }}>
              <Activity size={20} />
            </div>
            <div>
              <h4 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: 4 }}>AI Damage Screening</h4>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Combines uploaded crop photos, weather data, and sensor history to estimate crop loss and flag anomalies.
              </p>
            </div>
          </div>

          <div className="card" style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
            <div style={{ padding: 10, background: "var(--color-amber-soft)", color: "var(--color-accent-amber)", borderRadius: "var(--radius-sm)", flexShrink: 0 }}>
              <Calculator size={20} />
            </div>
            <div>
              <h4 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: 4 }}>Parametric Payouts</h4>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Computes claim eligibility from policy deductible thresholds, sum insured, and verified loss percentage.
              </p>
            </div>
          </div>

          <div className="card" style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
            <div style={{ padding: 10, background: "var(--color-blockchain-soft)", color: "var(--color-blockchain)", borderRadius: "var(--radius-sm)", flexShrink: 0 }}>
              <Layers size={20} />
            </div>
            <div>
              <h4 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: 4 }}>Verifiable Audit Trail</h4>
              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Every claim submission, evidence upload, and approval is chained with SHA-256 hashes and HMAC verification.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
