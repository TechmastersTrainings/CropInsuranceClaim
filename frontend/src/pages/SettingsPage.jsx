import React from "react";
import { Settings as SettingsIcon, Globe, Shield, User, Wifi, WifiOff, Lock } from "lucide-react";
import { useApp } from "../context/useApp";
import { useLocale } from "../locales/useLocale";

export function SettingsPage() {
  const { user, currentRole, isOnline } = useApp();
  const { lang, setLang } = useLocale();

  return (
    <div className="page-container" style={{ maxWidth: 880 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <SettingsIcon size={28} />
            <span>Platform Settings & Localization</span>
          </h1>
          <p className="page-subtitle">
            View the active session and manage regional language preferences.
          </p>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <User size={18} />
              <span>User Profile & Identification</span>
            </h3>
            <span className="badge badge-approved">{currentRole}</span>
          </div>

          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input type="text" className="form-control" value={user?.name || ""} readOnly />
          </div>

          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input type="email" className="form-control" value={user?.email || ""} readOnly />
            <span className="form-hint">Email serves as the unique identifier.</span>
          </div>

          <div className="form-group">
            <label className="form-label">Jurisdiction / State</label>
            <input
              type="text"
              className="form-control"
              value={user ? [user.district, user.state].filter(Boolean).join(", ") : ""}
              readOnly
            />
          </div>

          <div className="alert-banner alert-info" style={{ marginTop: 8 }}>
            <Lock size={16} />
            <span>
              Profile updates are not available: the backend exposes no profile-edit endpoint.
              Contact an administrator to change account details.
            </span>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Globe size={18} />
              <span>Language & Accessibility</span>
            </h3>
          </div>

          <div className="form-group">
            <label className="form-label">Interface Language</label>
            <select className="form-control" value={lang} onChange={(e) => setLang(e.target.value)}>
              <option value="en">English (EN)</option>
              <option value="hi">हिन्दी (HI)</option>
              <option value="kn">ಕನ್ನಡ (KN)</option>
            </select>
            <span className="form-hint">
              Navigation, status badges and form fields adapt immediately.
            </span>
          </div>

          <div style={{ marginTop: 24, paddingTop: 16, borderTop: "1px solid var(--border-light)" }}>
            <h4 style={{ fontSize: "0.95rem", fontWeight: 600, marginBottom: 8 }}>Connectivity</h4>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.85rem" }}>
              {isOnline ? <Wifi size={16} /> : <WifiOff size={16} />}
              <span>{isOnline ? "Backend reachable" : "Backend unavailable"}</span>
            </div>
          </div>

          <div style={{ marginTop: 16, padding: 12, background: "var(--bg-subtle)", borderRadius: "var(--radius-sm)", fontSize: "0.8rem", color: "var(--text-muted)" }}>
            <Shield size={14} style={{ display: "inline", marginRight: 4 }} />
            Your session token is stored in this browser. Sign out on shared devices.
          </div>
        </div>
      </div>
    </div>
  );
}
