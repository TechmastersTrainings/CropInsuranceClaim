import React from "react";
import { Link } from "react-router-dom";
import { ShieldCheck, PhoneCall } from "lucide-react";

export function Footer() {
  return (
    <footer style={{
      background: "var(--bg-surface)",
      borderTop: "1px solid var(--border-light)",
      marginTop: "auto",
      padding: "24px 16px",
      color: "var(--text-muted)",
      fontSize: "0.82rem",
    }}>
      <div style={{
        maxWidth: 1200,
        margin: "0 auto",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{
            background: "var(--color-primary)",
            color: "#fff",
            padding: 5,
            borderRadius: "var(--radius-sm)",
            display: "flex",
            alignItems: "center",
          }}>
            <ShieldCheck size={16} />
          </div>
          <span style={{ fontWeight: 700, color: "var(--text-main)" }}>AgriClaim Shield</span>
          <span>— Parametric Crop Insurance</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--color-primary)", fontWeight: 600 }}>
            <PhoneCall size={14} /> Kisan Helpline: 1800-180-1551
          </span>
          <Link to="/working-procedure" style={{ color: "var(--text-muted)" }}>How It Works</Link>
          <Link to="/policies" style={{ color: "var(--text-muted)" }}>Policies</Link>
          <Link to="/auth" style={{ color: "var(--text-muted)" }}>Sign In</Link>
        </div>
      </div>
    </footer>
  );
}
