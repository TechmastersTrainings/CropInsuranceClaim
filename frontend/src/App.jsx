import React, { lazy, Suspense, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Header } from "./components/Header";
import { Sidebar } from "./components/Sidebar";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { Footer } from "./components/Footer";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { useApp } from "./context/useApp";

// Pages are lazy-loaded so the initial bundle only carries the app shell.
const lazyPage = (loader, name) =>
  lazy(() => loader().then((module) => ({ default: module[name] })));

const LandingPage = lazyPage(() => import("./pages/LandingPage"), "LandingPage");
const WorkingProcedurePage = lazyPage(() => import("./pages/WorkingProcedurePage"), "WorkingProcedurePage");
const AuthPage = lazyPage(() => import("./pages/AuthPage"), "AuthPage");
const FarmerDashboard = lazyPage(() => import("./pages/FarmerDashboard"), "FarmerDashboard");
const FarmRegistryPage = lazyPage(() => import("./pages/FarmRegistryPage"), "FarmRegistryPage");
const FarmDetailsPage = lazyPage(() => import("./pages/FarmDetailsPage"), "FarmDetailsPage");
const CropRegistrationPage = lazyPage(() => import("./pages/CropRegistrationPage"), "CropRegistrationPage");
const PolicyListingPage = lazyPage(() => import("./pages/PolicyListingPage"), "PolicyListingPage");
const PolicyDetailsPage = lazyPage(() => import("./pages/PolicyDetailsPage"), "PolicyDetailsPage");
const InsuranceRelationshipsPage = lazyPage(() => import("./pages/InsuranceRelationshipsPage"), "InsuranceRelationshipsPage");
const ClaimSubmissionWizard = lazyPage(() => import("./pages/ClaimSubmissionWizard"), "ClaimSubmissionWizard");
const EvidenceUploadPage = lazyPage(() => import("./pages/EvidenceUploadPage"), "EvidenceUploadPage");
const ClaimTrackingPage = lazyPage(() => import("./pages/ClaimTrackingPage"), "ClaimTrackingPage");
const ClaimDetailPage = lazyPage(() => import("./pages/ClaimDetailPage"), "ClaimDetailPage");
const AIAssessmentPage = lazyPage(() => import("./pages/AIAssessmentPage"), "AIAssessmentPage");
const IoTMonitoringPage = lazyPage(() => import("./pages/IoTMonitoringPage"), "IoTMonitoringPage");
const DeviceManagementPage = lazyPage(() => import("./pages/DeviceManagementPage"), "DeviceManagementPage");
const BlockchainLedgerPage = lazyPage(() => import("./pages/BlockchainLedgerPage"), "BlockchainLedgerPage");
const InsurerDashboard = lazyPage(() => import("./pages/InsurerDashboard"), "InsurerDashboard");
const ClaimReviewPage = lazyPage(() => import("./pages/ClaimReviewPage"), "ClaimReviewPage");
const AdminDashboard = lazyPage(() => import("./pages/AdminDashboard"), "AdminDashboard");
const CropConfigPage = lazyPage(() => import("./pages/CropConfigPage"), "CropConfigPage");
const PolicyConfigPage = lazyPage(() => import("./pages/PolicyConfigPage"), "PolicyConfigPage");
const UserManagementPage = lazyPage(() => import("./pages/UserManagementPage"), "UserManagementPage");
const NotificationsPage = lazyPage(() => import("./pages/NotificationsPage"), "NotificationsPage");
const AuditLogsPage = lazyPage(() => import("./pages/AuditLogsPage"), "AuditLogsPage");
const SettingsPage = lazyPage(() => import("./pages/SettingsPage"), "SettingsPage");
const SystemStatesPage = lazyPage(() => import("./pages/SystemStatesPage"), "SystemStatesPage");

function AppShell() {
  const { user } = useApp();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Public routes do not display the left sidebar workspace panel
  const isPublicPage =
    location.pathname === "/" ||
    location.pathname === "/working-procedure" ||
    location.pathname.startsWith("/auth");

  // Show left sidebar ONLY when a user is authenticated AND inside their workspace
  const showSidebar = Boolean(user) && !isPublicPage;

  const content = (
    <>
      <Header
        showMenuButton={showSidebar}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />
      <main style={{ flex: 1, minHeight: "calc(100vh - 140px)" }}>
        <Suspense fallback={<div className="page-container">Loading page...</div>}>
        <Routes>
          {/* Public Homepage & Operational Guides */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/working-procedure" element={<WorkingProcedurePage />} />

          {/* Dedicated Persona Authentication & Registration */}
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/auth/:targetRole" element={<AuthPage />} />

          {/* Public Policy Directory */}
          <Route path="/policies" element={<PolicyListingPage />} />
          <Route path="/policies/:policyId" element={<PolicyDetailsPage />} />
          <Route
            path="/enrollments"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "INSURER", "ADMIN", "AUDITOR"]}>
                <InsuranceRelationshipsPage />
              </ProtectedRoute>
            }
          />

          {/* Farmer Protected Modules */}
          <Route
            path="/farmer-dashboard"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "ADMIN"]}>
                <FarmerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/farms"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "ADMIN"]}>
                <FarmRegistryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/farms/:farmId"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "ADMIN"]}>
                <FarmDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crops"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "ADMIN"]}>
                <CropRegistrationPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/claim-wizard"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "ADMIN"]}>
                <ClaimSubmissionWizard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/claims"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "INSURER", "ADMIN", "AUDITOR"]}>
                <ClaimTrackingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/claims/:claimId"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "INSURER", "ADMIN", "AUDITOR"]}>
                <ClaimDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/evidence"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "INSURER", "ADMIN"]}>
                <EvidenceUploadPage />
              </ProtectedRoute>
            }
          />

          {/* Insurer / Underwriter Protected Modules */}
          <Route
            path="/insurer-dashboard"
            element={
              <ProtectedRoute allowedRoles={["INSURER", "ADMIN", "AUDITOR"]}>
                <InsurerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/claim-reviews"
            element={
              <ProtectedRoute allowedRoles={["INSURER", "ADMIN", "AUDITOR"]}>
                <ClaimReviewPage />
              </ProtectedRoute>
            }
          />

          {/* Admin Protected Modules */}
          <Route
            path="/admin-dashboard"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crop-config"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <CropConfigPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/policy-config"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <PolicyConfigPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/users"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <UserManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devices"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]}>
                <DeviceManagementPage />
              </ProtectedRoute>
            }
          />

          {/* AI, IoT & Blockchain Deep Inspection (Authenticated) */}
          <Route
            path="/ai-assessment"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "INSURER", "ADMIN", "AUDITOR"]}>
                <AIAssessmentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/iot"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "INSURER", "ADMIN", "AUDITOR"]}>
                <IoTMonitoringPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/blockchain"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "INSURER", "ADMIN", "AUDITOR"]}>
                <BlockchainLedgerPage />
              </ProtectedRoute>
            }
          />

          {/* System & Support (Authenticated) */}
          <Route
            path="/notifications"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "INSURER", "ADMIN", "AUDITOR"]}>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/audit-logs"
            element={
              <ProtectedRoute allowedRoles={["INSURER", "ADMIN", "AUDITOR"]}>
                <AuditLogsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute allowedRoles={["FARMER", "INSURER", "ADMIN", "AUDITOR"]}>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/system-states"
            element={
              <ProtectedRoute allowedRoles={["ADMIN", "AUDITOR"]}>
                <SystemStatesPage />
              </ProtectedRoute>
            }
          />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </main>
      <Footer />
    </>
  );

  if (showSidebar) {
    return (
      <div className="app-container">
        <Sidebar isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
        <div className="main-content-wrapper main-content-with-bottom-nav">
          {content}
        </div>
        <MobileBottomNav />
      </div>
    );
  }

  return (
    <div className={`main-content-wrapper${user ? " main-content-with-bottom-nav" : ""}`} style={{ minHeight: "100vh" }}>
      {content}
      <MobileBottomNav />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
