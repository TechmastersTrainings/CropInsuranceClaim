import React from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Compass,
  FilePlus2,
  CheckCircle2,
  Layers,
  Radio,
  Users,
  Cpu,
  Shield,
  BadgeCheck,
} from "lucide-react";
import { useApp } from "../context/useApp";

export function MobileBottomNav() {
  const { user } = useApp();
  if (!user) return null;

  const role = (user.role || "FARMER").toUpperCase();

  let items = [
    { to: "/farmer-dashboard", label: "Home", icon: LayoutDashboard },
    { to: "/farms", label: "Farms", icon: Compass },
    { to: "/claim-wizard", label: "New Claim", icon: FilePlus2 },
    { to: "/claims", label: "Claims", icon: CheckCircle2 },
  ];

  if (role === "INSURER") {
    items = [
      { to: "/insurer-dashboard", label: "Home", icon: LayoutDashboard },
      { to: "/claim-reviews", label: "Reviews", icon: CheckCircle2 },
      { to: "/iot", label: "IoT", icon: Radio },
      { to: "/blockchain", label: "Ledger", icon: Layers },
    ];
  } else if (role === "ADMIN") {
    items = [
      { to: "/admin-dashboard", label: "Home", icon: LayoutDashboard },
      { to: "/users", label: "Users", icon: Users },
      { to: "/devices", label: "Devices", icon: Cpu },
      { to: "/blockchain", label: "Ledger", icon: Layers },
    ];
  } else if (role === "AUDITOR") {
    items = [
      { to: "/blockchain", label: "Ledger", icon: Layers },
      { to: "/claim-reviews", label: "Claims", icon: CheckCircle2 },
      { to: "/audit-logs", label: "Audit", icon: Shield },
      { to: "/enrollments", label: "Policies", icon: BadgeCheck },
    ];
  }

  return (
    <nav className="mobile-bottom-nav" aria-label="Quick mobile navigation">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `mobile-bottom-item${isActive ? " active" : ""}`}
          >
            <Icon size={18} />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
