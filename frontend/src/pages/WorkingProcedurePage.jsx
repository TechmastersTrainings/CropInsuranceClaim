import React, { useState } from "react";
import { Link } from "react-router-dom";
import { FileText, ArrowRight } from "lucide-react";

const ROLE_WORKFLOWS = {
  farmer: [
    {
      title: "1. Register & Add Farm Plot",
      desc: "Sign up with email or Voice Registration (mobile + 6-digit PIN) and save your survey number, acreage, and crop.",
      to: "/farms",
      cta: "Open Farm Registry",
    },
    {
      title: "2. Enroll in a Policy",
      desc: "Browse active crop insurance policies and link your farm plot to receive coverage.",
      to: "/policies",
      cta: "Browse Policies",
    },
    {
      title: "3. File Claim & Upload Photos",
      desc: "Submit a claim with the damage cause, event date, and geotagged field photos.",
      to: "/claim-wizard",
      cta: "Submit Claim",
    },
    {
      title: "4. Track Claim Status",
      desc: "Follow each step from submission to verification, approval, and settlement.",
      to: "/claims",
      cta: "Track Claims",
    },
  ],
  insurer: [
    {
      title: "1. Review Incoming Claims",
      desc: "Inspect submitted claims alongside linked policy coverage and farmer plot records.",
      to: "/claim-reviews",
      cta: "Open Claim Reviews",
    },
    {
      title: "2. Check AI & IoT Evidence",
      desc: "Evaluate uploaded crop photos, sensor moisture/temperature trends, and anomaly alerts.",
      to: "/ai-assessment",
      cta: "AI Assessment",
    },
    {
      title: "3. Authorize State & Payout",
      desc: "Approve, request more evidence, or reject claims using the lifecycle state machine and payout calculator.",
      to: "/claim-reviews",
      cta: "Adjudicate Claims",
    },
  ],
  admin: [
    {
      title: "1. Configure Crops & Policies",
      desc: "Define crop thresholds and create parametric insurance policies.",
      to: "/policy-config",
      cta: "Policy Config",
    },
    {
      title: "2. Provision Users & Devices",
      desc: "Create insurer, auditor, and admin accounts and register field IoT devices.",
      to: "/users",
      cta: "Manage Users",
    },
    {
      title: "3. Monitor System Logs",
      desc: "Inspect audit trails and verify the integrity of the hash-chained ledger.",
      to: "/audit-logs",
      cta: "Audit Logs",
    },
  ],
  auditor: [
    {
      title: "1. Verify Ledger Integrity",
      desc: "Run live cryptographic verification across all recorded claim and policy blocks.",
      to: "/blockchain",
      cta: "Open Ledger",
    },
    {
      title: "2. Inspect Claims & Logs",
      desc: "Review historical state transitions, evidence hashes, and user action logs.",
      to: "/audit-logs",
      cta: "View Audit Logs",
    },
  ],
};

export function WorkingProcedurePage() {
  const [activeTab, setActiveTab] = useState("farmer");
  const steps = ROLE_WORKFLOWS[activeTab] || ROLE_WORKFLOWS.farmer;

  return (
    <div className="page-container" style={{ maxWidth: 1000 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <FileText size={24} />
            <span>How It Works</span>
          </h1>
          <p className="page-subtitle">
            Step-by-step workflow for each role on the platform.
          </p>
        </div>
      </div>

      <div className="tabs-nav">
        {[
          { key: "farmer", label: "Farmer" },
          { key: "insurer", label: "Insurance Officer" },
          { key: "admin", label: "Administrator" },
          { key: "auditor", label: "Auditor" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`tab-btn ${activeTab === tab.key ? "active" : ""}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid-2">
        {steps.map((step) => (
          <div key={step.title} className="card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
            <div>
              <h3 style={{ fontSize: "1.02rem", fontWeight: 700, marginBottom: 6, color: "var(--text-main)" }}>
                {step.title}
              </h3>
              <p style={{ fontSize: "0.86rem", color: "var(--text-muted)", lineHeight: 1.5 }}>
                {step.desc}
              </p>
            </div>
            <Link to={step.to} className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }}>
              <span>{step.cta}</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
