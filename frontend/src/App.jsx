
import { useEffect, useMemo, useState } from "react";
import "./App.css";

import AdminDashboard from "./pages/AdminDashboard";
import DoctorDashboard from "./pages/DoctorDashboard";
import Register from "./pages/Register";
import Login from "./pages/Login";

import useAppData from "./hooks/useAppData";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import { ErrorBanner } from "./components/common";

import Dashboard from "./pages/Dashboard";
import Patient from "./pages/Patient";
import DigitalTwin from "./pages/DigitalTwin";
import Monitoring from "./pages/Monitoring";
import Prediction from "./pages/Prediction";
import ExplainableAI from "./pages/ExplainableAI";
import MedicalImages from "./pages/MedicalImages";
import DiabetesPrediction from "./pages/DiabetesPrediction";
import CKDPrediction from "./components/CKDPrediction";
import DiseasePredictionCenter from "./components/DiseasePredictionCenter";
import PredictionHistory from "./pages/PredictionHistory";

import {
  normalizeFeatures,
  normalizeMonitoring,
  normalizePatient,
  normalizePrediction,
  normalizeTwin,
} from "./utils/data";

import { API_URL } from "./api";

// ------------------------------------------------------------
// PAGE CONFIGURATION
// ------------------------------------------------------------

const PAGE_META = {
  diseaseCenter: {
    title: "Disease Prediction Center",
    subtitle: "Explore the heart disease, diabetes, and CKD model modules",
    Component: DiseasePredictionCenter,
  },
  predictionHistory: {
    title: "Prediction History",
    subtitle: "Review and compare your saved prediction results",
    Component: PredictionHistory,
  },
  dashboard: {
    title: "Dashboard",
    subtitle: "AI-Driven Digital Twin for Personalized Healthcare Monitoring",
    Component: Dashboard,
  },
  patient: {
    title: "Patient",
    subtitle: "Patient profile and connection status",
    Component: Patient,
  },
  twin: {
    title: "Digital Twin",
    subtitle: "Patient-specific virtual healthcare model",
    Component: DigitalTwin,
  },
  monitoring: {
    title: "Monitoring",
    subtitle: "Health monitoring and wearable history",
    Component: Monitoring,
  },
  prediction: {
    title: "AI Prediction",
    subtitle: "Random Forest heart disease risk model",
    Component: Prediction,
  },
  xai: {
    title: "Explainable AI",
    subtitle: "Understanding model feature contributions",
    Component: ExplainableAI,
  },
  medicalImages: {
    title: "Medical Images",
    subtitle: "Upload and review patient medical images",
    Component: MedicalImages,
  },
  diabetes: {
    title: "Diabetes Prediction",
    subtitle: "Experimental machine-learning risk estimate",
    Component: DiabetesPrediction,
  },
  ckd: {
    title: "CKD Prediction",
    subtitle: "Experimental chronic kidney disease risk estimate",
    Component: CKDPrediction,
  },
};

// ------------------------------------------------------------
// MAIN APP
// ------------------------------------------------------------

export default function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [showRegister, setShowRegister] = useState(false);
  const [page, setPage] = useState("dashboard");
  const [navOpen, setNavOpen] = useState(false);

  // ----------------------------------------------------------
  // RESTORE AND VALIDATE SAVED SESSION
  // ----------------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    const restoreSession = async () => {
      const token = localStorage.getItem("healthTwinToken");

      if (!token) {
        if (!cancelled) {
          setCheckingSession(false);
        }
        return;
      }

      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          throw new Error("Session expired.");
        }

        const verifiedUser = await response.json();

        if (!verifiedUser?.role) {
          throw new Error("Invalid session information.");
        }

        if (!cancelled) {
          localStorage.setItem(
            "healthTwinUser",
            JSON.stringify(verifiedUser)
          );

          setUser(verifiedUser);
          setAuthenticated(true);
        }
      } catch (error) {
        console.warn("Session restoration failed:", error.message);

        if (!cancelled) {
          localStorage.removeItem("healthTwinToken");
          localStorage.removeItem("healthTwinUser");
          setUser(null);
          setAuthenticated(false);
        }
      } finally {
        if (!cancelled) {
          setCheckingSession(false);
        }
      }
    };

    restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  // ----------------------------------------------------------
  // PATIENT DATA
  // ----------------------------------------------------------

  const patientId =
    authenticated && user?.role === "patient"
      ? user.patient_id
      : null;

  const raw = useAppData(patientId);

  const view = useMemo(
    () => ({
      raw,
      patient: normalizePatient(raw.patient, raw.twin),
      twin: raw.twin,
      twinView: normalizeTwin(raw.twin),
      monitoring: normalizeMonitoring(raw.monitoring),
      prediction: normalizePrediction(raw.twin),
      features: normalizeFeatures(raw.explanations),
      errors: raw.errors,
      online: raw.online,
      lastUpdated: raw.lastUpdated,
    }),
    [raw]
  );

  // ----------------------------------------------------------
  // LOGIN
  // ----------------------------------------------------------

  const handleLogin = (loggedInUser) => {
    const token = localStorage.getItem("healthTwinToken");

    if (!token || !loggedInUser?.role) {
      console.error("Login failed: missing token or user.");
      return;
    }

    localStorage.setItem(
      "healthTwinUser",
      JSON.stringify(loggedInUser)
    );

    setUser(loggedInUser);
    setAuthenticated(true);
    setShowRegister(false);
    setPage("dashboard");
    setNavOpen(false);
  };

  // ----------------------------------------------------------
  // LOGOUT
  // ----------------------------------------------------------

  const handleLogout = () => {
    localStorage.removeItem("healthTwinToken");
    localStorage.removeItem("healthTwinUser");

    setUser(null);
    setAuthenticated(false);
    setShowRegister(false);
    setPage("dashboard");
    setNavOpen(false);
  };

  // ----------------------------------------------------------
  // NAVIGATION
  // ----------------------------------------------------------

  const navigate = (id) => {
    if (!PAGE_META[id]) {
      console.warn(`Unknown page requested: ${id}`);
      return;
    }

    setPage(id);
    setNavOpen(false);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // ----------------------------------------------------------
  // SESSION CHECKING
  // ----------------------------------------------------------

  if (checkingSession) {
    return (
      <div className="loading" role="status">
        <span className="spinner" aria-hidden="true" />
        Restoring your HealthTwin session...
      </div>
    );
  }

  // ----------------------------------------------------------
  // LOGIN / REGISTRATION
  // ----------------------------------------------------------

  if (!authenticated || !user) {
    if (showRegister) {
      return (
        <Register
          onBackToLogin={() => setShowRegister(false)}
        />
      );
    }

    return (
      <Login
        onLogin={handleLogin}
        onRegister={() => setShowRegister(true)}
      />
    );
  }

  // ----------------------------------------------------------
  // ADMIN INTERFACE
  // ----------------------------------------------------------

  if (user.role === "admin") {
    return (
      <AdminDashboard
        user={user}
        onLogout={handleLogout}
      />
    );
  }

  // ----------------------------------------------------------
  // DOCTOR INTERFACE
  // ----------------------------------------------------------

  if (user.role === "doctor") {
    return (
      <DoctorDashboard
        user={user}
        onLogout={handleLogout}
      />
    );
  }

  // ----------------------------------------------------------
  // PATIENT INTERFACE
  // ----------------------------------------------------------

  if (user.role !== "patient") {
    handleLogout();
    return null;
  }

  const {
    title,
    subtitle,
    Component,
  } = PAGE_META[page] || PAGE_META.dashboard;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <Sidebar
        active={page}
        onNavigate={navigate}
        open={navOpen}
        onClose={() => setNavOpen(false)}
        online={view.online}
      />

      <div className="main-col">
        <Header
          title={title}
          subtitle={subtitle}
          patientName={view.patient?.name || "Patient"}
          online={view.online}
          onMenu={() => setNavOpen(true)}
        />

        <button
          type="button"
          className="logout-button"
          onClick={handleLogout}
          title={`Logout ${user?.username || ""}`}
        >
          Logout
        </button>

        <main id="main" className="content" key={page}>
          <ErrorBanner errors={view.errors} />

          {page === "medicalImages" ? (
            <MedicalImages />
          ) : page === "diseaseCenter" ? (
            <DiseasePredictionCenter onNavigate={navigate} />
          ) : page === "diabetes" ? (
            <DiabetesPrediction />
          ) : page === "ckd" ? (
            <CKDPrediction />
          ) : page === "predictionHistory" ? (
            <PredictionHistory />
          ) : raw.loading ? (
            <div className="loading" role="status">
              <span className="spinner" aria-hidden="true" />
              Loading patient data...
            </div>
          ) : (
            <Component
              data={view}
              onNavigate={navigate}
            />
          )}
        </main>
      </div>
    </div>
  );
}
