import React, { useEffect, useState } from "react";
import { Users, Plus, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useApp } from "../context/useApp";
import { Modal } from "../components/Modal";
import { createAdminUser, fetchAdminUsers } from "../services/api";

const emptyUser = {
  email: "",
  fullName: "",
  password: "",
  role: "FARMER",
  phone: "",
  district: "",
  state: ""
};

const ROLES = ["FARMER", "INSURER", "ADMIN", "AUDITOR"];

const mapUser = (u) => ({
  id: u.id,
  name: u.full_name,
  email: u.email,
  role: u.role,
  phone: u.phone || "",
  district: u.district || "",
  state: u.state || "",
  status: u.is_active ? "Active" : "Inactive",
  joined: u.created_at ? u.created_at.split("T")[0] : ""
});

const accessScope = (role) => {
  if (role === "FARMER") return "Own farm plots & claims";
  if (role === "INSURER") return "All claims & policy reviews";
  if (role === "ADMIN") return "Full administrative control";
  if (role === "AUDITOR") return "Read-only blockchain ledger & logs";
  return "Restricted access";
};

export function UserManagementPage() {
  const { user } = useApp();
  const isAdmin = (user?.role || "").toUpperCase() === "ADMIN";
  const [usersList, setUsersList] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [newUser, setNewUser] = useState(emptyUser);

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const data = await fetchAdminUsers();
      setUsersList((Array.isArray(data) ? data : []).map(mapUser));
      setErrorMsg("");
    } catch (err) {
      setErrorMsg(err.message || "Failed to load platform users.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setIsSaving(true);
    try {
      await createAdminUser({
        email: newUser.email.trim(),
        full_name: newUser.fullName.trim(),
        password: newUser.password,
        role: newUser.role,
        phone: newUser.phone.trim(),
        district: newUser.district.trim(),
        state: newUser.state.trim()
      });
      setIsModalOpen(false);
      setNewUser(emptyUser);
      await loadUsers();
      setSuccessMsg(`User "${newUser.fullName}" was provisioned in the backend.`);
    } catch (err) {
      setErrorMsg(err.message || "Failed to provision user.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="page-container">
        <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <AlertTriangle size={40} style={{ color: "var(--color-danger)", margin: "0 auto 12px" }} />
          <h3 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: 6 }}>Administrator Access Required</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
            Only an administrator can view or provision platform accounts and role assignments.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            <Users size={28} />
            <span>User & Role-Based Access Control (RBAC)</span>
          </h1>
          <p className="page-subtitle">
            Section 6 Compliance: Granular permissions for Farmers, Insurance Officers, Administrators and Auditors.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
          <Plus size={18} />
          <span>Provision User</span>
        </button>
      </div>

      {successMsg && (
        <div className="alert-banner alert-success">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="alert-banner alert-danger" style={{ marginBottom: 16 }}>
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {usersList.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "40px 20px" }}>
          <Users size={40} style={{ color: "var(--text-muted)", margin: "0 auto 12px" }} />
          <h3 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: 6 }}>No platform users yet</h3>
          <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", maxWidth: 400, margin: "0 auto 16px" }}>
            {isLoading
              ? "Loading platform users..."
              : "No users have been provisioned yet — add a user account to populate access control."}
          </p>
          <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
            <Plus size={16} /> Provision User
          </button>
        </div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>User ID</th>
                  <th>Full Name</th>
                  <th>Email Address</th>
                  <th>Assigned Role</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Created Date</th>
                  <th>Access Scope</th>
                </tr>
              </thead>
              <tbody>
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td><strong style={{ fontFamily: "var(--font-mono)" }}>{u.id}</strong></td>
                    <td><strong>{u.name}</strong></td>
                    <td>{u.email}</td>
                    <td>
                      <span className={`badge ${u.role === "ADMIN" ? "badge-rejected" : u.role === "INSURER" ? "badge-review" : u.role === "AUDITOR" ? "badge-blockchain" : "badge-approved"}`}>
                        {u.role}
                      </span>
                    </td>
                    <td>{[u.district, u.state].filter(Boolean).join(", ") || "Not provided"}</td>
                    <td><span className={`badge ${u.status === "Active" ? "badge-approved" : "badge-rejected"}`}>{u.status}</span></td>
                    <td>{u.joined || "—"}</td>
                    <td style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{accessScope(u.role)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Provision Platform User"
      >
        <form onSubmit={handleCreate}>
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                type="text"
                className="form-control"
                placeholder="e.g. Ramesh Chandra"
                required
                value={newUser.fullName}
                onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                className="form-control"
                placeholder="e.g. ramesh@example.org"
                required
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Temporary Password</label>
              <input
                type="password"
                className="form-control"
                minLength={8}
                required
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Role Assignment</label>
              <select
                className="form-control"
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
              >
                {ROLES.map((role) => (
                  <option key={role} value={role}>{role}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Phone (optional)</label>
              <input
                type="tel"
                className="form-control"
                value={newUser.phone}
                onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">District (optional)</label>
              <input
                type="text"
                className="form-control"
                value={newUser.district}
                onChange={(e) => setNewUser({ ...newUser, district: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">State (optional)</label>
            <input
              type="text"
              className="form-control"
              value={newUser.state}
              onChange={(e) => setNewUser({ ...newUser, state: e.target.value })}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 16 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSaving}>
              {isSaving ? "Provisioning..." : "Provision User"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
