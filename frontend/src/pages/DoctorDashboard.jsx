import { useEffect, useRef, useState } from "react";
import axios from "axios";

import {
  LayoutDashboard,
  Users,
  HeartPulse,
  Activity,
  Brain,
  ShieldAlert,
  Database,
  Bell,
  FileText,
  LogOut,
  RefreshCw,
  UserRound,
  Menu,
  X,
} from "lucide-react";

import { API_URL, getAuthToken } from "../api";

export default function DoctorDashboard({ user, onLogout }) {
  // ============================================================
  // STATE
  // ============================================================

  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);

  const [monitoring, setMonitoring] = useState(null);
  const [twin, setTwin] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState("");
  const [alertFilter, setAlertFilter] = useState("all");
  const [alertActionId, setAlertActionId] = useState(null);
  const [alertActionError, setAlertActionError] = useState("");

  const [loading, setLoading] = useState(true);
  const [patientLoading, setPatientLoading] = useState(false);
  const [error, setError] = useState("");

  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Current sidebar section
  const [activeSection, setActiveSection] = useState("dashboard");
  const [trendMetric, setTrendMetric] = useState("heart_rate");

  // Prevent stale requests from replacing data for a newer patient selection.
  const patientRequestId = useRef(0);

  // ============================================================
  // AUTH
  // ============================================================

  const token = getAuthToken();

  const authConfig = {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };

  // ============================================================
  // NAVIGATION
  // ============================================================

  const navigateToSection = (section) => {
    setActiveSection(section);
    setSidebarOpen(false);

    if (section === "dashboard") {
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });

      return;
    }

    const element = document.getElementById(`doctor-${section}`);

    if (element) {
      element.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  };

  // ============================================================
  // LOAD PATIENTS
  // ============================================================

  
  const loadPatients = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await axios.get(
        `${API_URL}/patients/`,
        authConfig
      );

      const data = Array.isArray(response.data)
        ? response.data
        : response.data?.patients || [];

      setPatients(data);

      if (data.length > 0) {
        // Keep the current patient if they are still assigned.
        const currentPatient = data.find(
          (patient) =>
            patient.patient_id === selectedPatient?.patient_id
        );

        await selectPatient(currentPatient || data[0]);
      } else {
        patientRequestId.current += 1;
        setSelectedPatient(null);
        setTwin(null);
        setMonitoring(null);
        setAlerts([]);
        setAlertsError("");
        setPatientLoading(false);
      }
    } catch (err) {
      console.error("DOCTOR PATIENT ERROR:", err);

      patientRequestId.current += 1;
      setPatients([]);
      setSelectedPatient(null);
      setTwin(null);
      setMonitoring(null);
      setAlerts([]);
      setAlertsError("");
      setPatientLoading(false);

      setError(
        err?.response?.data?.detail ||
          "Unable to load assigned patients."
      );
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // SELECT PATIENT
  // ============================================================

  const selectPatient = async (patient) => {
    if (!patient?.patient_id) return;

    const requestId = ++patientRequestId.current;

    setPatientLoading(true);
    setSelectedPatient(patient);
    setError("");
    setTwin(null);
    setMonitoring(null);
    setAlerts([]);
    setAlertsError("");
    setAlertsLoading(true);

    const [twinResult, monitoringResult, alertsResult] = await Promise.allSettled([
      axios.get(
        `${API_URL}/digital-twin/${patient.patient_id}`,
        authConfig
      ),
      axios.get(
        `${API_URL}/monitoring/${patient.patient_id}`,
        authConfig
      ),
      axios.get(
        `${API_URL}/alerts/${patient.patient_id}?limit=50`,
        authConfig
      ),
    ]);

    // Ignore responses if another patient was selected meanwhile.
    if (requestId !== patientRequestId.current) return;

    const errors = [];

    if (twinResult.status === "fulfilled") {
      setTwin(twinResult.value.data);
    } else {
      setTwin(null);
      errors.push("Digital Twin data is unavailable.");
      console.error("DIGITAL TWIN ERROR:", twinResult.reason);
    }

    if (monitoringResult.status === "fulfilled") {
      setMonitoring(monitoringResult.value.data);
    } else {
      setMonitoring(null);
      errors.push("Monitoring data is unavailable.");
      console.error("MONITORING ERROR:", monitoringResult.reason);
    }

    if (alertsResult.status === "fulfilled") {
      const alertData = alertsResult.value.data;
      setAlerts(Array.isArray(alertData?.alerts) ? alertData.alerts : []);
      setAlertsError("");
    } else {
      setAlerts([]);
      setAlertsError("Unable to load recorded alerts.");
      console.error("ALERTS ERROR:", alertsResult.reason);
    }

    if (errors.length > 0) {
      setError(errors.join(" "));
    }

    setAlertsLoading(false);
    setPatientLoading(false);
  };

  // ============================================================
  // INITIAL LOAD
  // ============================================================

  useEffect(() => {
    loadPatients();
    // Intentional one-time initial load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ============================================================
  // ALERT LIFECYCLE ACTIONS
  // ============================================================

  const refreshAlerts = async (patient = selectedPatient) => {
    if (!patient?.patient_id) return;
    setAlertsLoading(true);
    setAlertsError("");
    try {
      const response = await axios.get(
        `${API_URL}/alerts/${patient.patient_id}?limit=100`,
        authConfig
      );
      setAlerts(Array.isArray(response.data?.alerts) ? response.data.alerts : []);
    } catch (err) {
      setAlertsError(err?.response?.data?.detail || "Unable to refresh alerts.");
    } finally {
      setAlertsLoading(false);
    }
  };

  const performAlertAction = async (alert, action) => {
    if (!selectedPatient?.patient_id || !alert?.id) return;

    let note = "";
    if (action === "resolve" || action === "dismiss") {
      const enteredNote = window.prompt(
        action === "resolve"
          ? "Optional doctor note for resolving this alert:"
          : "Optional doctor note for dismissing this alert:",
        alert.doctor_note || ""
      );
      if (enteredNote === null) return;
      note = enteredNote.trim();
    }

    if (action === "dismiss" && !window.confirm("Dismiss this alert?")) return;

    setAlertActionId(alert.id);
    setAlertActionError("");
    try {
      const response = await axios.patch(
        `${API_URL}/alerts/${selectedPatient.patient_id}/${alert.id}/${action}`,
        action === "resolve" || action === "dismiss" ? { note } : {},
        authConfig
      );
      const updatedAlert = response.data?.alert;
      if (updatedAlert) {
        setAlerts((current) =>
          current.map((item) => item.id === updatedAlert.id ? updatedAlert : item)
        );
      } else {
        await refreshAlerts(selectedPatient);
      }
    } catch (err) {
      setAlertActionError(
        err?.response?.data?.detail ||
        `Unable to ${action} this alert. Please try again.`
      );
    } finally {
      setAlertActionId(null);
    }
  };

  // ============================================================
  // DATA
  // ============================================================

  const latest =
    monitoring?.latest_reading || {};

  const predictions =
    twin?.predictions || [];

  const latestPrediction =
    predictions.length > 0
      ? predictions[predictions.length - 1]
      : null;

  const riskProbability =
    latestPrediction?.probability != null
      ? Number(latestPrediction.probability) * 100
      : null;

  const riskLevel =
    latestPrediction?.risk_level || "Unknown";

  const alertCount = alerts.length;
  const filteredAlerts = alertFilter === "all"
    ? alerts
    : alerts.filter((alert) => (alert.status || "open").toLowerCase() === alertFilter);
  const alertStatusCounts = alerts.reduce((counts, alert) => {
    const status = (alert.status || "open").toLowerCase();
    counts[status] = (counts[status] || 0) + 1;
    return counts;
  }, { open: 0, acknowledged: 0, resolved: 0, dismissed: 0 });

  const monitoringStatus =
    monitoring?.monitoring_status || "Unavailable";

  const hasLatestReading =
    Object.keys(latest).length > 0;

  // API returns the newest 20 readings first. Reverse a copy for
  // chronological chart plotting; keep the table newest-first.
  const wearableHistory = Array.isArray(monitoring?.wearable_history)
    ? monitoring.wearable_history
    : [];

  const chronologicalHistory = [...wearableHistory].reverse();
  const trendConfig = {
    heart_rate: { label: "Heart Rate", unit: "BPM" },
    spo2: { label: "SpO₂", unit: "%" },
    steps: { label: "Steps", unit: "steps" },
    sleep_hours: { label: "Sleep", unit: "hours" },
    calories: { label: "Calories", unit: "kcal" },
  };
  const trendValues = chronologicalHistory
    .map((reading) => Number(reading?.[trendMetric]))
    .filter((value) => Number.isFinite(value));
  const chartWidth = 720;
  const chartHeight = 220;
  const chartPadding = 28;
  const trendMin = trendValues.length ? Math.min(...trendValues) : 0;
  const trendMax = trendValues.length ? Math.max(...trendValues) : 1;
  const trendRange = trendMax - trendMin || 1;
  const chartPoints = chronologicalHistory
    .map((reading, index) => {
      const value = Number(reading?.[trendMetric]);
      if (!Number.isFinite(value)) return null;
      const x = chronologicalHistory.length <= 1
        ? chartWidth / 2
        : chartPadding + (index / (chronologicalHistory.length - 1)) * (chartWidth - chartPadding * 2);
      const y = chartHeight - chartPadding - ((value - trendMin) / trendRange) * (chartHeight - chartPadding * 2);
      return { x, y, value, reading };
    })
    .filter(Boolean);
  const chartPolyline = chartPoints.map((point) => `${point.x},${point.y}`).join(" ");
  const syntheticReadingCount = wearableHistory.filter(
    (reading) => reading?.data_source === "synthetic"
  ).length;
  const hasSyntheticHistory = syntheticReadingCount > 0;

  const formatReadingTime = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
  };

  // ============================================================
  // RISK CLASS
  // ============================================================

  const getRiskClass = () => {
    if (riskLevel === "High") {
      return "badge-danger";
    }

    if (riskLevel === "Moderate") {
      return "badge-warning";
    }

    if (riskLevel === "Low") {
      return "badge-success";
    }

    return "badge-neutral";
  };

  const escapeHtml = (value) =>
    String(value ?? "—").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);

  const handlePrintReport = () => {
    if (!selectedPatient) return;
    const reportWindow = window.open("", "_blank", "width=950,height=750");
    if (!reportWindow) {
      setError("Please allow pop-ups to generate the printable report.");
      return;
    }
    const historyRows = wearableHistory.map((reading) => `
      <tr>
        <td>${escapeHtml(formatReadingTime(reading.recorded_at))}</td>
        <td>${escapeHtml(reading.heart_rate)} BPM</td>
        <td>${escapeHtml(reading.spo2)}%</td>
        <td>${escapeHtml(reading.steps)}</td>
        <td>${escapeHtml(reading.sleep_hours)} h</td>
        <td>${escapeHtml(reading.calories)} kcal</td>
        <td>${escapeHtml(reading.data_source || "legacy")}</td>
      </tr>`).join("");
    const reportSex =
      selectedPatient.sex === 1
        ? "Male"
        : selectedPatient.sex === 0
        ? "Female"
        : "—";
    const alertRows = alerts.map((alert) => `
      <tr>
        <td>${escapeHtml(alert.type)}</td>
        <td>${escapeHtml(alert.severity)}</td>
        <td>${escapeHtml(alert.status || "open")}</td>
        <td>${escapeHtml(alert.message)}</td>
        <td>${escapeHtml(formatReadingTime(alert.created_at))}</td>
        <td>${escapeHtml(alert.doctor_note || "—")}</td>
      </tr>`).join("");
    reportWindow.document.write(`<!doctype html><html><head><title>HealthTwin Patient Report</title>
      <meta charset="utf-8"><style>body{font-family:Arial,sans-serif;color:#172033;padding:32px;line-height:1.45}h1{margin-bottom:4px}h2{margin-top:28px;border-bottom:1px solid #dbe3ee;padding-bottom:8px}.muted{color:#64748b}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.box{border:1px solid #dbe3ee;border-radius:8px;padding:12px}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}th,td{text-align:left;padding:9px;border-bottom:1px solid #e2e8f0}th{background:#f1f5f9}.warning{margin-top:24px;padding:12px;background:#fff7ed;border:1px solid #fed7aa;border-radius:8px}@media print{button{display:none}body{padding:0}}</style></head><body>
      <h1>HealthTwin — Patient Health Report</h1><div class="muted">Generated ${escapeHtml(new Date().toLocaleString())}</div>
      <h2>Patient Information</h2><div class="grid">
      <div class="box"><b>Name</b><br>${escapeHtml(selectedPatient.name)}</div>
      <div class="box"><b>Patient ID</b><br>${escapeHtml(selectedPatient.patient_id)}</div>
      <div class="box"><b>Age</b><br>${escapeHtml(selectedPatient.age)}</div>
      <div class="box"><b>Sex</b><br>${escapeHtml(reportSex)}</div></div>
      <h2>Latest Wearable Reading</h2><div class="grid">
      <div class="box"><b>Heart rate</b><br>${escapeHtml(latest.heart_rate)} BPM</div>
      <div class="box"><b>SpO₂</b><br>${escapeHtml(latest.spo2)}%</div>
      <div class="box"><b>Steps</b><br>${escapeHtml(latest.steps)}</div>
      <div class="box"><b>Sleep</b><br>${escapeHtml(latest.sleep_hours)} hours</div>
      <div class="box"><b>AI risk level</b><br>${escapeHtml(riskLevel)}</div>
      <div class="box"><b>Model probability</b><br>${riskProbability == null ? "—" : escapeHtml(riskProbability.toFixed(1) + "%")}</div>
      <div class="box"><b>AI model</b><br>Random Forest</div></div>
      <h2>Recorded Alerts (${alerts.length})</h2><table><thead><tr><th>Type</th><th>Severity</th><th>Status</th><th>Message</th><th>Recorded at</th><th>Doctor note</th></tr></thead><tbody>${alertRows || "<tr><td colspan=6>No recorded alerts.</td></tr>"}</tbody></table>
      <h2>Wearable Reading History (${wearableHistory.length})</h2><table><thead><tr><th>Recorded at</th><th>Heart rate</th><th>SpO₂</th><th>Steps</th><th>Sleep</th><th>Calories</th><th>Source</th></tr></thead><tbody>${historyRows || "<tr><td colspan=7>No readings available.</td></tr>"}</tbody></table>
      ${hasSyntheticHistory ? `<div class="warning"><b>IMPORTANT — SYNTHETIC DATA NOTICE:</b> ${syntheticReadingCount} of ${wearableHistory.length} wearable history records are marked as synthetic test data. These readings are simulated, not actual patient measurements, and must not be interpreted as clinical evidence.</div>` : ""}
      <div class="warning"><b>Research prototype disclaimer:</b> HealthTwin is a research prototype, not a medical device or clinical decision system. AI-generated risk estimates and recorded alerts are informational only, are not a diagnosis, and must not be used alone to make treatment decisions. Clinical decisions must be made by qualified healthcare professionals using verified patient information.</div>
      <p class="muted">Prepared by HealthTwin Doctor Portal.</p><script>window.onload=()=>window.print();</script></body></html>`);
    reportWindow.document.close();
  };

  // ============================================================
  // UI
  // ============================================================

  return (
    <div className="app-shell doctor-page">

      {/* ======================================================
          MOBILE SIDEBAR BACKDROP
          ====================================================== */}

      <div
        className={
          sidebarOpen
            ? "sidebar-backdrop show"
            : "sidebar-backdrop"
        }
        onClick={() => setSidebarOpen(false)}
      />

      {/* ======================================================
          SIDEBAR
          ====================================================== */}

      <aside
        className={
          sidebarOpen
            ? "sidebar open"
            : "sidebar"
        }
      >

        {/* BRAND */}

        <div className="brand">

          <div className="brand-mark">
            <HeartPulse size={21} />
          </div>

          <div>
            <div className="brand-name">
              HealthTwin AI
            </div>

            <div className="brand-sub">
              Doctor Portal
            </div>
          </div>

          <button
            type="button"
            className="sidebar-close icon-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>

        </div>

        {/* ====================================================
            NAVIGATION
            ==================================================== */}

        <nav className="nav">
          <ul>

            {/* Dashboard */}

            <li>
              <button
                type="button"
                className={
                  activeSection === "dashboard"
                    ? "nav-item active"
                    : "nav-item"
                }
                onClick={() =>
                  navigateToSection("dashboard")
                }
              >
                <LayoutDashboard size={18} />
                <span>Dashboard</span>
              </button>
            </li>

            {/* Patients */}

            <li>
              <button
                type="button"
                className={
                  activeSection === "patients"
                    ? "nav-item active"
                    : "nav-item"
                }
                onClick={() =>
                  navigateToSection("patients")
                }
              >
                <Users size={18} />
                <span>Patients</span>
              </button>
            </li>

            {/* Digital Twins */}

            <li>
              <button
                type="button"
                className={
                  activeSection === "twin"
                    ? "nav-item active"
                    : "nav-item"
                }
                onClick={() =>
                  navigateToSection("twin")
                }
              >
                <Database size={18} />
                <span>Digital Twins</span>
              </button>
            </li>

            {/* Monitoring */}

            <li>
              <button
                type="button"
                className={
                  activeSection === "monitoring"
                    ? "nav-item active"
                    : "nav-item"
                }
                onClick={() =>
                  navigateToSection("monitoring")
                }
              >
                <Activity size={18} />
                <span>Monitoring</span>
              </button>
            </li>

            {/* AI Insights */}

            <li>
              <button
                type="button"
                className={
                  activeSection === "ai"
                    ? "nav-item active"
                    : "nav-item"
                }
                onClick={() =>
                  navigateToSection("ai")
                }
              >
                <Brain size={18} />
                <span>AI Insights</span>
              </button>
            </li>

            {/* Alerts */}
            <li>
              <button
                type="button"
                className={activeSection === "alerts" ? "nav-item active" : "nav-item"}
                onClick={() => navigateToSection("alerts")}
              >
                <Bell size={18} />
                <span>Alerts & Reports</span>
                {alertCount > 0 && <span className="badge badge-warning">{alertCount}</span>}
              </button>
            </li>

          </ul>
        </nav>

        {/* ====================================================
            SIDEBAR FOOTER
            ==================================================== */}

        <div className="sidebar-foot">

          <div className="system-status">

            <span className="status-dot ok" />

            <div>
              <div className="system-title">
                System Online
              </div>

              <div className="system-sub">
                FastAPI connected
              </div>
            </div>

          </div>

          <div className="version">
            Doctor Portal v1.0
          </div>

          <button
            type="button"
            className="doctor-sidebar-logout"
            onClick={onLogout}
          >
            <LogOut size={15} />
            Logout
          </button>

        </div>

      </aside>

      {/* ======================================================
          MAIN COLUMN
          ====================================================== */}

      <div className="main-col">

        {/* ====================================================
            TOP BAR
            ==================================================== */}

        <header className="topbar">

          <div className="topbar-left">

            <button
              type="button"
              className="menu-btn icon-btn"
              onClick={() =>
                setSidebarOpen(true)
              }
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>

            <div>

              <h1 className="page-title">
                Doctor Dashboard
              </h1>

              <div className="page-subtitle">
                Patient monitoring and AI-powered
                healthcare insights
              </div>

            </div>

          </div>

          <div className="topbar-right">

            <div className="doctor-top-user">

              <div className="avatar">
                <UserRound size={16} />
              </div>

              <div className="doctor-top-user-info">

                <strong>
                  Dr. {user?.username || "Doctor"}
                </strong>

                <span>
                  Healthcare Professional
                </span>

              </div>

            </div>

            <button
              type="button"
              className="icon-btn doctor-top-logout"
              onClick={onLogout}
              title="Logout"
              aria-label="Logout"
            >
              <LogOut size={18} />
            </button>

          </div>

        </header>

        {/* ====================================================
            CONTENT
            ==================================================== */}

        <main className="content">

          <div className="page">

            {/* ==================================================
                WELCOME
                ================================================== */}

            <div className="doctor-welcome-bar">

              <div>

                <h2>
                  Welcome, Dr.{" "}
                  {user?.username || "Doctor"}
                </h2>

                <p>
                  Monitor patients, Digital Twins,
                  real-time wearable data and AI
                  predictions from one place.
                </p>

              </div>

              <button
                type="button"
                className="doctor-refresh-btn"
                onClick={loadPatients}
                disabled={loading}
              >
                <RefreshCw
                  size={16}
                  className={
                    loading
                      ? "doctor-spin"
                      : ""
                  }
                />

                Refresh Data
              </button>

            </div>

            {/* ==================================================
                ERROR
                ================================================== */}

            {error && (
              <div className="error-banner">

                <ShieldAlert size={17} />

                <span>
                  {error}
                </span>

              </div>
            )}

            {/* ==================================================
                METRIC CARDS
                ================================================== */}

            <div className="grid grid-4">

              {/* Patients */}

              <div className="metric-card">

                <div className="metric-top">

                  <div className="metric-icon">
                    <Users size={19} />
                  </div>

                  <span className="badge badge-info">
                    Active
                  </span>

                </div>

                <div className="metric-label">
                  Total Patients
                </div>

                <div className="metric-value">

                  <span className="metric-number">
                    {patients.length}
                  </span>

                  <span className="metric-unit">
                    registered
                  </span>

                </div>

              </div>

              {/* Monitoring */}

              <div className="metric-card tone-success">

                <div className="metric-top">

                  <div className="metric-icon">
                    <Activity size={19} />
                  </div>

                  <span className="badge badge-info">
                    Latest Reading
                  </span>

                </div>

                <div className="metric-label">
                  Monitoring
                </div>

                <div className="metric-value">

                  <span className="metric-number">
                    {hasLatestReading ? "Available" : "Unavailable"}
                  </span>

                </div>

              </div>

              {/* AI */}

              <div className="metric-card">

                <div className="metric-top">

                  <div className="metric-icon">
                    <Brain size={19} />
                  </div>

                  <span className="badge badge-info">
                    AI
                  </span>

                </div>

                <div className="metric-label">
                  Prediction Model
                </div>

                <div className="metric-value">

                  <span
                    className="metric-number"
                    style={{
                      fontSize: "24px",
                    }}
                  >
                    Random Forest
                  </span>

                </div>

              </div>

              {/* Alerts */}

              <div className="metric-card tone-warning">

                <div className="metric-top">

                  <div className="metric-icon">
                    <ShieldAlert size={19} />
                  </div>

                  <span
                    className={
                      alertCount > 0
                        ? "badge badge-warning"
                        : "badge badge-success"
                    }
                  >
                    {alertCount > 0
                      ? "Recorded"
                      : "No Records"}
                  </span>

                </div>

                <div className="metric-label">
                  Recorded Alerts
                </div>

                <div className="metric-value">

                  <span className="metric-number">
                    {alertCount}
                  </span>

                </div>

              </div>

            </div>

            {/* ==================================================
                PATIENTS + OVERVIEW
                ================================================== */}

            <div
              id="doctor-patients"
              className="grid grid-2-wide doctor-scroll-section"
            >

              {/* PATIENT LIST */}

              <section className="card">

                <div className="section-header">

                  <div className="section-title-wrap">

                    <div className="section-icon">
                      <Users size={17} />
                    </div>

                    <div>

                      <h2 className="section-title">
                        Patients
                      </h2>

                      <p className="section-subtitle">
                        Select a patient to inspect
                        their Digital Twin
                      </p>

                    </div>

                  </div>

                  <span className="badge badge-neutral">
                    {patients.length} patients
                  </span>

                </div>

                {loading ? (

                  <div className="loading">

                    <div className="spinner" />

                    Loading patients...

                  </div>

                ) : patients.length === 0 ? (

                  <div className="empty-state">
                    No patients are assigned to your account yet.
                  </div>

                ) : (

                  <div className="doctor-patient-table">

                    {patients.map((patient) => {

                      const isSelected =
                        selectedPatient?.patient_id ===
                        patient.patient_id;

                      return (

                        <button
                          type="button"
                          key={patient.patient_id}
                          className={
                            isSelected
                              ? "doctor-patient-row selected"
                              : "doctor-patient-row"
                          }
                          onClick={() =>
                            selectPatient(patient)
                          }
                        >

                          <div className="avatar">
                            {patient.name
                              ?.charAt(0)
                              ?.toUpperCase() || "P"}
                          </div>

                          <div className="doctor-patient-main">

                            <strong>
                              {patient.name}
                            </strong>

                            <span>
                              {patient.patient_id}
                            </span>

                          </div>

                          <span className="badge badge-neutral">
                            Assigned
                          </span>

                        </button>

                      );
                    })}

                  </div>

                )}

              </section>

              {/* PATIENT OVERVIEW */}

              <section className="card">

                <div className="section-header">

                  <div className="section-title-wrap">

                    <div className="section-icon">
                      <UserRound size={17} />
                    </div>

                    <div>

                      <h2 className="section-title">
                        Patient Overview
                      </h2>

                      <p className="section-subtitle">
                        Current patient health status
                      </p>

                    </div>

                  </div>

                  {selectedPatient && (
                    <span className="badge badge-info">
                      Latest Reading
                    </span>
                  )}

                </div>

                {selectedPatient ? (

                  patientLoading ? (

                    <div className="loading">

                      <div className="spinner" />

                      Loading patient data...

                    </div>

                  ) : (

                    <>

                      <div className="doctor-patient-heading">

                        <div className="avatar avatar-lg">
                          {selectedPatient.name
                            ?.charAt(0)
                            ?.toUpperCase() || "P"}
                        </div>

                        <div>

                          <h3>
                            {selectedPatient.name}
                          </h3>

                          <span>
                            {selectedPatient.patient_id}
                          </span>

                        </div>

                      </div>

                      <dl className="stat-list two">

                        <div>

                          <dt>
                            Age
                          </dt>

                          <dd>
                            {selectedPatient.age ?? "—"}
                          </dd>

                        </div>

                        <div>

                          <dt>
                            Sex
                          </dt>

                          <dd>
                            {selectedPatient.sex === 1
                              ? "Male"
                              : selectedPatient.sex === 0
                              ? "Female"
                              : "—"}
                          </dd>

                        </div>

                        <div>

                          <dt>
                            Heart Rate
                          </dt>

                          <dd>
                            {latest.heart_rate ?? "—"} BPM
                          </dd>

                        </div>

                        <div>

                          <dt>
                            SpO₂
                          </dt>

                          <dd>
                            {latest.spo2 ?? "—"}%
                          </dd>

                        </div>

                      </dl>

                      <div className="doctor-status-panel">

                        <div className="doctor-status-icon">
                          <Activity size={20} />
                        </div>

                        <div>

                          <div className="status-panel-title">
                            Monitoring Status
                          </div>

                          <div className="small">
                            {monitoringStatus}
                          </div>

                        </div>

                      </div>

                    </>

                  )

                ) : (

                  <div className="empty-state">
                    Select a patient to view their health
                    information.
                  </div>

                )}

              </section>

            </div>

            {/* ==================================================
                AI INSIGHTS
                ================================================== */}

            <section
              id="doctor-ai"
              className="card doctor-scroll-section"
            >

              <div className="section-header">

                <div className="section-title-wrap">

                  <div className="section-icon">
                    <Brain size={17} />
                  </div>

                  <div>

                    <h2 className="section-title">
                      AI Health Insights
                    </h2>

                    <p className="section-subtitle">
                      Random Forest heart disease
                      prediction
                    </p>

                  </div>

                </div>

                <span className="badge badge-info">
                  Explainable AI
                </span>

              </div>

              {selectedPatient ? (

                <div className="doctor-ai-layout">

                  <div className="doctor-risk-card">

                    <div className="doctor-risk-label">
                      AI Heart Disease Risk
                    </div>

                    <div className="doctor-risk-number">

                      {riskProbability !== null
                        ? `${riskProbability.toFixed(1)}%`
                        : "—"}

                    </div>

                    <span
                      className={`badge ${getRiskClass()}`}
                    >
                      {riskLevel}
                    </span>

                    <div className="doctor-risk-model">
                      Random Forest prediction
                    </div>

                  </div>

                  <div className="doctor-ai-details">

                    <div className="doctor-ai-detail">

                      <span>
                        Prediction
                      </span>

                      <strong>
                        {latestPrediction?.prediction === 1
                          ? "Positive"
                          : latestPrediction?.prediction === 0
                          ? "Negative"
                          : "Not Available"}
                      </strong>

                    </div>

                    <div className="doctor-ai-detail">

                      <span>
                        Model
                      </span>

                      <strong>
                        Random Forest
                      </strong>

                    </div>

                    <div className="doctor-ai-detail">

                      <span>
                        Patient
                      </span>

                      <strong>
                        {selectedPatient.patient_id}
                      </strong>

                    </div>

                    <div className="doctor-ai-detail">

                      <span>
                        Risk Level
                      </span>

                      <strong>
                        {riskLevel}
                      </strong>

                    </div>

                  </div>

                </div>

              ) : (

                <div className="empty-state">
                  Select a patient to view AI insights.
                </div>

              )}

            </section>

            {/* ==================================================
                MONITORING
                ================================================== */}

            <section
              id="doctor-monitoring"
              className="card doctor-scroll-section"
            >

              <div className="section-header">

                <div className="section-title-wrap">

                  <div className="section-icon">
                    <Activity size={17} />
                  </div>

                  <div>

                    <h2 className="section-title">
                      Latest Monitoring
                    </h2>

                    <p className="section-subtitle">
                      Latest wearable health readings
                    </p>

                  </div>

                </div>

                <span className="badge badge-info">
                  Latest Reading
                </span>

              </div>

              {selectedPatient ? (

                <>
                <div className="live-strip">

                  {/* Heart Rate */}

                  <div className="live-item">

                    <HeartPulse size={21} />

                    <div>

                      <div className="small muted">
                        Heart Rate
                      </div>

                      <div className="live-value">

                        {latest.heart_rate ?? "—"}

                        <span className="small muted">
                          {" "}BPM
                        </span>

                      </div>

                    </div>

                  </div>

                  {/* SpO2 */}

                  <div className="live-item">

                    <Activity size={21} />

                    <div>

                      <div className="small muted">
                        SpO₂
                      </div>

                      <div className="live-value">

                        {latest.spo2 ?? "—"}

                        <span className="small muted">
                          {" "}%
                        </span>

                      </div>

                    </div>

                  </div>

                  {/* Steps */}

                  <div className="live-item">

                    <Activity size={21} />

                    <div>

                      <div className="small muted">
                        Steps
                      </div>

                      <div className="live-value">
                        {latest.steps ?? "—"}
                      </div>

                    </div>

                  </div>

                  {/* Sleep */}

                  <div className="live-item">

                    <HeartPulse size={21} />

                    <div>

                      <div className="small muted">
                        Sleep
                      </div>

                      <div className="live-value">

                        {latest.sleep_hours ?? "—"}

                        <span className="small muted">
                          {" "}hrs
                        </span>

                      </div>

                    </div>

                  </div>

                </div>

                {/* HISTORICAL HEALTH TRENDS */}
                <div style={{ marginTop: 28 }}>
                  <div className="section-header" style={{ marginBottom: 14 }}>
                    <div>
                      <h3 className="section-title">Historical Health Trends</h3>
                      <p className="section-subtitle">Up to 20 most recent wearable records, plotted oldest to newest</p>
                    </div>
                    <span className="badge badge-neutral">{wearableHistory.length} records</span>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                    {Object.entries(trendConfig).map(([key, config]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTrendMetric(key)}
                        aria-pressed={trendMetric === key}
                        className={trendMetric === key ? "badge badge-info" : "badge badge-neutral"}
                        style={{ border: "1px solid #dbe3ee", cursor: "pointer", padding: "8px 12px" }}
                      >
                        {config.label}
                      </button>
                    ))}
                  </div>

                  {wearableHistory.length === 0 ? (
                    <div className="empty-state">No historical wearable readings are available for this patient.</div>
                  ) : chartPoints.length < 2 ? (
                    <div className="empty-state">At least two valid {trendConfig[trendMetric].label.toLowerCase()} readings are needed to display a trend.</div>
                  ) : (
                    <div style={{ width: "100%", overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: 12, padding: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
                        <strong>{trendConfig[trendMetric].label} trend</strong>
                        <span className="small muted">{trendMin.toLocaleString()} – {trendMax.toLocaleString()} {trendConfig[trendMetric].unit}</span>
                      </div>
                      <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`${trendConfig[trendMetric].label} trend across ${chartPoints.length} historical readings`} style={{ display: "block", width: "100%", minWidth: 420, height: "auto" }}>
                        {[0, 1, 2, 3].map((line) => {
                          const y = chartPadding + (line / 3) * (chartHeight - chartPadding * 2);
                          return <line key={line} x1={chartPadding} y1={y} x2={chartWidth - chartPadding} y2={y} stroke="#e2e8f0" strokeDasharray="4 5" />;
                        })}
                        <polyline points={chartPolyline} fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                        {chartPoints.map((point, index) => (
                          <circle key={`${point.x}-${index}`} cx={point.x} cy={point.y} r="4" fill="#2563eb">
                            <title>{`${point.value} ${trendConfig[trendMetric].unit} — ${formatReadingTime(point.reading.recorded_at)}`}</title>
                          </circle>
                        ))}
                      </svg>
                      <div className="small muted" style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                        <span>{formatReadingTime(chronologicalHistory[0]?.recorded_at)}</span>
                        <span>{formatReadingTime(chronologicalHistory[chronologicalHistory.length - 1]?.recorded_at)}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* READING HISTORY TABLE */}
                <div style={{ marginTop: 24 }}>
                  <h3 className="section-title" style={{ marginBottom: 12 }}>Reading History</h3>
                  {wearableHistory.length === 0 ? (
                    <div className="empty-state">No readings to display.</div>
                  ) : (
                    <div style={{ overflowX: "auto" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 680, fontSize: 13 }}>
                        <thead>
                          <tr style={{ textAlign: "left", background: "#f8fafc" }}>
                            { ["Recorded At", "Heart Rate", "SpO₂", "Steps", "Sleep", "Calories", "Source"].map((heading) => (
                              <th key={heading} style={{ padding: "11px 10px", borderBottom: "1px solid #e2e8f0", whiteSpace: "nowrap" }}>{heading}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {wearableHistory.map((reading, index) => (
                            <tr key={`${reading.recorded_at || "reading"}-${index}`}>
                              <td style={{ padding: "11px 10px", borderBottom: "1px solid #edf2f7", whiteSpace: "nowrap" }}>{formatReadingTime(reading.recorded_at)}</td>
                              <td style={{ padding: "11px 10px", borderBottom: "1px solid #edf2f7" }}>{reading.heart_rate ?? "—"} BPM</td>
                              <td style={{ padding: "11px 10px", borderBottom: "1px solid #edf2f7" }}>{reading.spo2 ?? "—"}%</td>
                              <td style={{ padding: "11px 10px", borderBottom: "1px solid #edf2f7" }}>{reading.steps ?? "—"}</td>
                              <td style={{ padding: "11px 10px", borderBottom: "1px solid #edf2f7" }}>{reading.sleep_hours ?? "—"} h</td>
                              <td style={{ padding: "11px 10px", borderBottom: "1px solid #edf2f7" }}>{reading.calories ?? "—"} kcal</td>
                              <td style={{ padding: "11px 10px", borderBottom: "1px solid #edf2f7" }}>
                                <span className={`badge ${reading.data_source === "synthetic" ? "badge-warning" : "badge-neutral"}`}>
                                  {reading.data_source || "legacy"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {hasSyntheticHistory && (
                  <div className="disclaimer" style={{ marginTop: 16 }}>
                    <ShieldAlert size={15} />
                    <span>Some historical readings are synthetic test data. They are simulated and must not be treated as actual patient measurements or clinical evidence.</span>
                  </div>
                )}
                </>
              ) : (

                <div className="empty-state">
                  Select a patient to view monitoring data.
                </div>

              )}

            </section>

            {/* ==================================================
                DIGITAL TWIN
                ================================================== */}

            <section
              id="doctor-twin"
              className="card doctor-scroll-section"
            >

              <div className="section-header">

                <div className="section-title-wrap">

                  <div className="section-icon">
                    <Database size={17} />
                  </div>

                  <div>

                    <h2 className="section-title">
                      Digital Twin Status
                    </h2>

                    <p className="section-subtitle">
                      Patient-specific virtual health
                      representation
                    </p>

                  </div>

                </div>

                <span className={`badge ${twin ? "badge-success" : "badge-neutral"}`}>
                  {twin ? "Available" : "Unavailable"}
                </span>

              </div>

              {selectedPatient ? (

                <div className="doctor-twin-grid">

                  <div className="doctor-twin-item">

                    <span>
                      Patient
                    </span>

                    <strong>
                      {selectedPatient.patient_id}
                    </strong>

                  </div>

                  <div className="doctor-twin-item">

                    <span>
                      Clinical Data
                    </span>

                    <strong>
                      {twin?.clinical_data
                        ? Object.keys(
                            twin.clinical_data
                          ).length
                        : 0}{" "}
                      fields
                    </strong>

                  </div>

                  <div className="doctor-twin-item">

                    <span>
                      Wearable Records
                    </span>

                    <strong>
                      {twin?.wearable_data?.length || 0}
                    </strong>

                  </div>

                  <div className="doctor-twin-item">

                    <span>
                      Predictions
                    </span>

                    <strong>
                      {predictions.length}
                    </strong>

                  </div>

                </div>

              ) : (

                <div className="empty-state">
                  Select a patient to view Digital Twin
                  information.
                </div>

              )}

            </section>

            {/* ==================================================
                ALERTS & REPORTS
                ================================================== */}
            <section id="doctor-alerts" className="card doctor-scroll-section">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Alerts & Reports</h2>
                  <p className="section-subtitle">Review recorded alerts and manage their lifecycle</p>
                </div>
                <span className="badge badge-neutral">{alertCount} recorded</span>
              </div>
              {!selectedPatient ? (
                <div className="empty-state">Select an assigned patient to view alerts and prepare a report.</div>
              ) : (
                <>
                  <div className="doctor-twin-grid" style={{ marginBottom: 18 }}>
                    <div className="doctor-twin-item"><span>Critical</span><strong>{alerts.filter((item) => item.severity === "critical").length}</strong></div>
                    <div className="doctor-twin-item"><span>High</span><strong>{alerts.filter((item) => item.severity === "high").length}</strong></div>
                    <div className="doctor-twin-item"><span>Warning</span><strong>{alerts.filter((item) => item.severity === "warning").length}</strong></div>
                    <div className="doctor-twin-item"><span>Other</span><strong>{alerts.filter((item) => !["critical", "high", "warning"].includes(item.severity)).length}</strong></div>
                  </div>
                  <div className="doctor-twin-grid" style={{ marginBottom: 18 }}>
                    <div className="doctor-twin-item"><span>Open</span><strong>{alertStatusCounts.open}</strong></div>
                    <div className="doctor-twin-item"><span>Acknowledged</span><strong>{alertStatusCounts.acknowledged}</strong></div>
                    <div className="doctor-twin-item"><span>Resolved</span><strong>{alertStatusCounts.resolved}</strong></div>
                    <div className="doctor-twin-item"><span>Dismissed</span><strong>{alertStatusCounts.dismissed}</strong></div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {[
                        ["all", "All"], ["open", "Open"], ["acknowledged", "Acknowledged"],
                        ["resolved", "Resolved"], ["dismissed", "Dismissed"],
                      ].map(([value, label]) => (
                        <button key={value} type="button"
                          className="doctor-refresh-btn" style={{ opacity: alertFilter === value ? 1 : 0.72 }}
                          onClick={() => setAlertFilter(value)} aria-pressed={alertFilter === value}>
                          {label}
                        </button>
                      ))}
                    </div>
                    <button type="button" className="doctor-refresh-btn"
                      onClick={() => refreshAlerts(selectedPatient)} disabled={alertsLoading}>
                      <RefreshCw size={15} /> Refresh alerts
                    </button>
                  </div>
                  {alertsLoading ? (
                    <div className="empty-state">Loading recorded alerts…</div>
                  ) : alertsError ? (
                    <div className="empty-state">{alertsError}</div>
                  ) : filteredAlerts.length === 0 ? (
                    <div className="empty-state">
                      {alerts.length === 0 ? "No recorded alerts are available for this patient." : `No ${alertFilter === "all" ? "" : alertFilter + " "}alerts found.`}
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: 12 }}>
                      {filteredAlerts.map((alert) => {
                        const status = (alert.status || "open").toLowerCase();
                        const busy = alertActionId === alert.id;
                        return (
                          <div key={alert.id} className="doctor-status-panel" style={{ alignItems: "flex-start" }}>
                            <div className="doctor-status-icon"><ShieldAlert size={19} /></div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                                <strong>{alert.type || "Health alert"}</strong>
                                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                  <span className={`badge ${alert.severity === "critical" || alert.severity === "high" ? "badge-danger" : alert.severity === "warning" ? "badge-warning" : "badge-neutral"}`}>{alert.severity || "Unspecified"}</span>
                                  <span className={`badge ${status === "resolved" ? "badge-success" : status === "dismissed" ? "badge-neutral" : status === "acknowledged" ? "badge-warning" : "badge-danger"}`}>{status}</span>
                                </div>
                              </div>
                              <p className="small" style={{ margin: "6px 0" }}>{alert.message}</p>
                              <span className="small muted">
                                {formatReadingTime(alert.created_at)}
                                {alert.value != null ? ` · Value: ${alert.value}` : ""}
                                {alert.occurrence_count > 1 ? ` · Occurrences: ${alert.occurrence_count}` : ""}
                              </span>
                              {alert.acknowledged_at && <p className="small muted" style={{ margin: "5px 0 0" }}>Acknowledged: {formatReadingTime(alert.acknowledged_at)}</p>}
                              {alert.resolved_at && <p className="small muted" style={{ margin: "5px 0 0" }}>Resolved: {formatReadingTime(alert.resolved_at)}</p>}
                              {alert.dismissed_at && <p className="small muted" style={{ margin: "5px 0 0" }}>Dismissed: {formatReadingTime(alert.dismissed_at)}</p>}
                              {alert.doctor_note && <p className="small" style={{ margin: "7px 0 0" }}><strong>Doctor note:</strong> {alert.doctor_note}</p>}
                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                                {status === "open" && (
                                  <button type="button" className="doctor-refresh-btn" disabled={busy} onClick={() => performAlertAction(alert, "acknowledge")}>
                                    {busy ? "Updating…" : "Acknowledge"}
                                  </button>
                                )}
                                {(status === "open" || status === "acknowledged") && (
                                  <>
                                    <button type="button" className="doctor-refresh-btn" disabled={busy} onClick={() => performAlertAction(alert, "resolve")}>Resolve</button>
                                    <button type="button" className="doctor-refresh-btn" style={{ opacity: 0.82 }} disabled={busy} onClick={() => performAlertAction(alert, "dismiss")}>Dismiss</button>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {alertActionError && <div className="disclaimer" role="alert" style={{ marginTop: 12 }}><ShieldAlert size={15} /><span>{alertActionError}</span></div>}
                  <div className="disclaimer" style={{ marginTop: 16 }}>
                    <ShieldAlert size={15} />
                    <span>Alert actions are recorded in the database. Review the underlying patient information; this research prototype does not provide clinical diagnosis or treatment instructions.</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
                    <button type="button" className="doctor-refresh-btn" onClick={handlePrintReport}>
                      <FileText size={16} /> Generate / Print Health Report
                    </button>
                  </div>
                </>
              )}
            </section>

            {/* ==================================================
                FOOTER
                ================================================== */}

            <div className="disclaimer">

              <ShieldAlert size={15} />

              <span>
                Research prototype — AI predictions and
                monitoring outputs are for demonstration
                and are not intended for clinical diagnosis.
              </span>

            </div>

          </div>

        </main>

      </div>

    </div>
  );
}