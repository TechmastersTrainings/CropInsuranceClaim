import React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  Bell,
  Wifi,
  WifiOff,
  Globe,
  LogOut,
  LogIn,
  UserPlus,
  LayoutDashboard,
  Menu,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { useLocale } from "../locales/useLocale";

export function Header({ onOpenMobileMenu, showMenuButton = false }) {
  const { user, logoutUserSession, isOnline, notifications } = useApp();
  const { lang, setLang, t } = useLocale();
  const navigate = useNavigate();
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = () => {
    logoutUserSession();
    navigate("/");
  };

  const getDashboardPath = () => {
    if (!user) return "/auth";
    const role = (user.role || "").toUpperCase();
    if (role === "INSURER") return "/insurer-dashboard";
    if (role === "ADMIN") return "/admin-dashboard";
    if (role === "AUDITOR") return "/blockchain";
    return "/farmer-dashboard";
  };

  const getRoleBadge = () => {
    if (!user) return null;
    const role = (user.role || "").toUpperCase();
    if (role === "INSURER") return { label: "Insurer", color: "var(--color-primary)" };
    if (role === "ADMIN") return { label: "Admin", color: "#6a1b9a" };
    if (role === "AUDITOR") return { label: "Auditor", color: "#e65100" };
    return { label: "Farmer", color: "var(--color-primary)" };
  };

  const roleInfo = getRoleBadge();

  return (
    <header className="app-header">
      {/* Left: Mobile menu toggle + Brand + Desktop Nav */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        {showMenuButton && (
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
          >
            <Menu size={20} />
          </button>
        )}

        <Link to="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", minWidth: 0 }}>
          <div style={{
            background: "var(--color-primary)",
            color: "#fff",
            padding: "7px",
            borderRadius: "var(--radius-sm)",
            display: "flex",
            alignItems: "center",
            flexShrink: 0,
          }}>
            <ShieldCheck size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{
              fontWeight: 800,
              fontSize: "1.02rem",
              color: "var(--color-primary)",
              letterSpacing: "-0.01em",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}>
              {t("app_title")}
            </div>
            <div className="header-brand-subtitle" style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
              {t("app_subtitle")}
            </div>
          </div>
        </Link>

        {/* Desktop Global Links */}
        <nav className="header-desktop-nav">
          <Link to="/" style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--text-main)" }}>
            Home
          </Link>
          <Link to="/working-procedure" style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--text-muted)" }}>
            How It Works
          </Link>
          {user ? (
            <Link
              to={getDashboardPath()}
              style={{
                fontSize: "0.85rem",
                fontWeight: 600,
                color: "var(--color-primary)",
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <LayoutDashboard size={14} /> Workspace
            </Link>
          ) : (
            <Link to="/auth" style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--color-primary)" }}>
              Portals
            </Link>
          )}
        </nav>
      </div>

      {/* Right Controls */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
        <div
          className="header-status-pill"
          style={{
            alignItems: "center",
            gap: 6,
            fontSize: "0.78rem",
            color: isOnline ? "var(--color-primary)" : "var(--color-accent-amber)",
            background: isOnline ? "var(--color-primary-soft)" : "var(--color-amber-soft)",
            padding: "4px 9px",
            borderRadius: "var(--radius-pill)",
          }}
        >
          {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
          <span>{isOnline ? "Online" : "Offline"}</span>
        </div>

        {/* Language Selector */}
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <Globe size={15} color="var(--text-muted)" />
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            style={{
              padding: "6px 6px",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--border-light)",
              background: "var(--bg-surface)",
              color: "var(--text-main)",
              fontSize: "0.8rem",
              cursor: "pointer",
            }}
            aria-label="Language"
          >
            <option value="en">EN</option>
            <option value="hi">HI</option>
            <option value="kn">KN</option>
          </select>
        </div>

        {user && (
          <Link
            to="/notifications"
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 36,
              height: 36,
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--border-light)",
              background: "var(--bg-surface)",
              color: "var(--text-main)",
            }}
            aria-label="Notifications"
          >
            <Bell size={16} />
            {unreadCount > 0 && (
              <span style={{
                position: "absolute",
                top: -4,
                right: -4,
                background: "var(--color-danger)",
                color: "#fff",
                fontSize: "0.65rem",
                fontWeight: 700,
                width: 16,
                height: 16,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}>
                {unreadCount}
              </span>
            )}
          </Link>
        )}

        {user ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, paddingLeft: 8, borderLeft: "1px solid var(--border-light)" }}>
            <div className="header-user-meta">
              <div style={{ fontSize: "0.82rem", fontWeight: 700, lineHeight: 1.2, color: "var(--text-main)" }}>
                {user.name || user.email}
              </div>
              <div style={{ fontSize: "0.68rem", color: roleInfo?.color, fontWeight: 600 }}>
                {roleInfo?.label}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign Out"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "7px 10px",
                borderRadius: "var(--radius-sm)",
                border: "1px solid var(--border-light)",
                background: "var(--bg-subtle)",
                color: "var(--color-danger)",
                fontSize: "0.78rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <LogOut size={14} />
              <span className="header-user-meta">Exit</span>
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Link
              to="/auth"
              className="btn btn-primary btn-sm"
              style={{ minHeight: 36, padding: "6px 12px", fontSize: "0.82rem" }}
            >
              <LogIn size={14} />
              <span>Sign In</span>
            </Link>
            <Link
              to="/auth/farmer"
              className="btn btn-secondary btn-sm header-desktop-nav"
              style={{ minHeight: 36, padding: "6px 12px", fontSize: "0.82rem", marginLeft: 0 }}
            >
              <UserPlus size={14} />
              <span>Register</span>
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
