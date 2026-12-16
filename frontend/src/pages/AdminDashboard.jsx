
import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  Users,
  Stethoscope,
  LogOut,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  UserPlus,
  LayoutDashboard,
  AlertCircle,
  Search,
  ClipboardList,
  Activity,
} from "lucide-react";

import { API_URL, getAuthToken } from "../api";

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f4f7fb",
    padding: "28px",
    color: "#172b4d",
  },
  card: {
    background: "#fff",
    border: "1px solid #e5eaf1",
    borderRadius: "13px",
    padding: "21px",
    boxShadow: "0 2px 8px rgba(15,31,56,0.025)",
  },
  button: {
    border: "none",
    borderRadius: "8px",
    padding: "10px 15px",
    cursor: "pointer",
    fontWeight: 600,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "7px",
    fontSize: "13px",
  },
  input: {
    width: "100%",
    padding: "11px 12px",
    border: "1px solid #dce3ed",
    borderRadius: "8px",
    fontSize: "13px",
    outline: "none",
    boxSizing: "border-box",
    background: "#fff",
  },
  label: {
    display: "block",
    fontSize: "12px",
    fontWeight: 600,
    marginBottom: "8px",
    color: "#334155",
  },
};

export default function AdminDashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState("overview");

  const [pendingDoctors, setPendingDoctors] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [existingAssignments, setExistingAssignments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");

  const [assignment, setAssignment] = useState({
    doctor_user_id: "",
    patient_id: "",
  });

  const token = getAuthToken();

  // --------------------------------------------------
  // API REQUEST HELPER
  // --------------------------------------------------

  const apiRequest = async (path, options = {}) => {
    if (!token) {
      throw new Error("Admin session not found. Please sign in again.");
    }

    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.detail || `Request failed with status ${response.status}`
      );
    }

    return data;
  };

  // --------------------------------------------------
  // LOAD DASHBOARD DATA
  // --------------------------------------------------

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [pendingResult, usersResult, assignmentsResult] =
        await Promise.all([
          apiRequest("/admin/doctors/pending"),
          apiRequest("/admin/users"),
          apiRequest("/admin/assignments"),
        ]);

      setPendingDoctors(pendingResult.doctors || []);
      setAllUsers(usersResult.users || []);
      setExistingAssignments(assignmentsResult.assignments || []);
    } catch (err) {
      setError(err.message || "Unable to load administrator data.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // --------------------------------------------------
  // NOTIFICATIONS
  // --------------------------------------------------

  const showMessage = (text) => {
    setMessage(text);
    setError("");
  };

  // --------------------------------------------------
  // APPROVE DOCTOR
  // --------------------------------------------------

  const approveDoctor = async (doctorId) => {
    const confirmed = window.confirm(
      "Are you sure you want to approve this doctor?"
    );

    if (!confirmed) return;

    setActionLoading(doctorId);
    setError("");
    setMessage("");

    try {
      await apiRequest(`/admin/doctors/${doctorId}/approve`, {
        method: "PATCH",
      });

      showMessage("Doctor approved successfully.");
      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  // --------------------------------------------------
  // REJECT DOCTOR
  // --------------------------------------------------

  const rejectDoctor = async (doctorId) => {
    const reason = window.prompt(
      "Enter the reason for rejecting this registration:"
    );

    if (reason === null) return;

    if (reason.trim().length < 5) {
      setError("Rejection reason must contain at least 5 characters.");
      return;
    }

    setActionLoading(doctorId);
    setError("");
    setMessage("");

    try {
      await apiRequest(`/admin/doctors/${doctorId}/reject`, {
        method: "PATCH",
        body: JSON.stringify({
          reason: reason.trim(),
        }),
      });

      showMessage("Doctor registration rejected.");
      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  // --------------------------------------------------
  // DERIVED USER LISTS
  // --------------------------------------------------

  const patients = allUsers.filter(
    (item) =>
      item.role === "patient" &&
      item.account_status === "active" &&
      item.patient_database_id
  );

  const doctors = allUsers.filter(
    (item) => item.role === "doctor"
  );

  const activeDoctors = doctors.filter(
    (item) => item.account_status === "active"
  );

  // --------------------------------------------------
  // ASSIGNMENT SUBMISSION
  // --------------------------------------------------

  const assignPatient = async (event) => {
    event.preventDefault();

    setError("");
    setMessage("");

    const doctorId = Number(assignment.doctor_user_id);
    const patientDatabaseId = Number(assignment.patient_id);

    if (!doctorId || !patientDatabaseId) {
      setError("Please select both a doctor and a patient.");
      return;
    }

    // Frontend duplicate check
    const alreadyAssigned = existingAssignments.some(
      (item) =>
        Number(item.doctor_user_id) === doctorId &&
        Number(item.patient_database_id) === patientDatabaseId
    );

    if (alreadyAssigned) {
      setError("This patient is already assigned to this doctor.");
      return;
    }

    setActionLoading("assignment");

    try {
      const result = await apiRequest("/admin/assignments", {
        method: "POST",
        body: JSON.stringify({
          doctor_user_id: doctorId,
          patient_id: patientDatabaseId,
        }),
      });

      showMessage(
        `Patient ${result.patient_id || ""} assigned successfully.`
      );

      setAssignment({
        doctor_user_id: "",
        patient_id: "",
      });

      await loadDashboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(null);
    }
  };

  // --------------------------------------------------
  // SEARCH
  // --------------------------------------------------

  const filteredUsers = allUsers.filter((item) => {
    const term = search.toLowerCase();

    return (
      String(item.id).includes(term) ||
      item.username?.toLowerCase().includes(term) ||
      item.full_name?.toLowerCase().includes(term) ||
      item.email?.toLowerCase().includes(term) ||
      item.role?.toLowerCase().includes(term) ||
      item.patient_id?.toLowerCase().includes(term)
    );
  });

  // --------------------------------------------------
  // DASHBOARD STATISTICS
  // --------------------------------------------------

  const statCards = [
    {
      label: "Total Patients",
      value: allUsers.filter((item) => item.role === "patient").length,
      icon: <Users size={23} />,
      color: "#2563eb",
      background: "#eff6ff",
    },
    {
      label: "Total Doctors",
      value: doctors.length,
      icon: <Stethoscope size={23} />,
      color: "#059669",
      background: "#ecfdf5",
    },
    {
      label: "Active Doctors",
      value: activeDoctors.length,
      icon: <CheckCircle2 size={23} />,
      color: "#7c3aed",
      background: "#f5f3ff",
    },
    {
      label: "Pending Approvals",
      value: pendingDoctors.length,
      icon: <Clock size={23} />,
      color: "#d97706",
      background: "#fffbeb",
    },
  ];

  // --------------------------------------------------
  // NAVIGATION
  // --------------------------------------------------

  const tabs = [
    {
      id: "overview",
      label: "Overview",
      icon: <LayoutDashboard size={17} />,
    },
    {
      id: "approvals",
      label: "Doctor Approvals",
      icon: <ShieldCheck size={17} />,
    },
    {
      id: "users",
      label: "User Management",
      icon: <Users size={17} />,
    },
    {
      id: "assignments",
      label: "Assignments",
      icon: <UserPlus size={17} />,
    },
  ];

  // --------------------------------------------------
  // STATUS BADGE
  // --------------------------------------------------

  const statusBadge = (status) => {
    const colors = {
      active: { color: "#047857", background: "#ecfdf5" },
      pending: { color: "#b45309", background: "#fffbeb" },
      rejected: { color: "#b91c1c", background: "#fef2f2" },
    };

    const style = colors[status] || colors.pending;

    return (
      <span
        style={{
          ...style,
          padding: "5px 10px",
          borderRadius: "20px",
          fontSize: "11px",
          fontWeight: 700,
          textTransform: "capitalize",
          whiteSpace: "nowrap",
        }}
      >
        {status || "unknown"}
      </span>
    );
  };

  // --------------------------------------------------
  // TABLE HEADER STYLE
  // --------------------------------------------------

  const thStyle = {
    padding: "13px 10px",
    textAlign: "left",
    background: "#f8fafc",
    color: "#475569",
    fontWeight: 700,
    whiteSpace: "nowrap",
  };

  const tdStyle = {
    padding: "13px 10px",
    borderBottom: "1px solid #edf0f5",
    color: "#475569",
  };

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div style={styles.page}>
      {/* HEADER */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "15px",
          background: "#fff",
          padding: "20px 25px",
          borderRadius: "14px",
          border: "1px solid #e5eaf1",
          marginBottom: "25px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "13px" }}>
          <div
            style={{
              background: "#1d4ed8",
              color: "white",
              width: "46px",
              height: "46px",
              borderRadius: "12px",
              display: "grid",
              placeItems: "center",
            }}
          >
            <ShieldCheck size={25} />
          </div>

          <div>
            <h2 style={{ margin: 0, fontSize: "21px" }}>
              HealthTwin Admin
            </h2>
            <p
              style={{
                margin: "4px 0 0",
                color: "#64748b",
                fontSize: "12px",
              }}
            >
              Administrator Portal
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "13px", fontWeight: 700 }}>
              {user?.name || user?.username || "Administrator"}
            </div>
            <div style={{ fontSize: "11px", color: "#64748b" }}>
              System Administrator
            </div>
          </div>

          <button
            style={{
              ...styles.button,
              background: "#fef2f2",
              color: "#dc2626",
            }}
            onClick={onLogout}
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </header>

      {/* NAVIGATION */}
      <nav
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "7px",
          marginBottom: "25px",
          background: "#fff",
          padding: "8px",
          borderRadius: "11px",
          border: "1px solid #e5eaf1",
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setMessage("");
              setError("");
            }}
            style={{
              ...styles.button,
              background:
                activeTab === tab.id ? "#1d4ed8" : "transparent",
              color: activeTab === tab.id ? "#fff" : "#64748b",
            }}
          >
            {tab.icon}
            {tab.label}

            {tab.id === "approvals" && pendingDoctors.length > 0 && (
              <span
                style={{
                  background: "#dc2626",
                  color: "white",
                  borderRadius: "20px",
                  padding: "2px 7px",
                  fontSize: "10px",
                }}
              >
                {pendingDoctors.length}
              </span>
            )}
          </button>
        ))}

        <button
          onClick={loadDashboard}
          style={{
            ...styles.button,
            background: "#f1f5f9",
            color: "#475569",
            marginLeft: "auto",
          }}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      </nav>

      {/* ERROR MESSAGE */}
      {error && (
        <div
          role="alert"
          style={{
            padding: "13px 16px",
            background: "#fef2f2",
            color: "#b91c1c",
            borderRadius: "9px",
            marginBottom: "17px",
            fontSize: "13px",
            display: "flex",
            gap: "9px",
          }}
        >
          <AlertCircle size={17} />
          {error}
        </div>
      )}

      {/* SUCCESS MESSAGE */}
      {message && (
        <div
          role="status"
          style={{
            padding: "13px 16px",
            background: "#ecfdf5",
            color: "#047857",
            borderRadius: "9px",
            marginBottom: "17px",
            fontSize: "13px",
            display: "flex",
            gap: "9px",
          }}
        >
          <CheckCircle2 size={17} />
          {message}
        </div>
      )}

      {/* LOADING */}
      {loading ? (
        <div
          style={{
            ...styles.card,
            textAlign: "center",
            padding: "55px",
          }}
        >
          <RefreshCw size={27} />
          <p>Loading administrator data...</p>
        </div>
      ) : (
        <>
          {/* =========================================
              OVERVIEW
          ========================================= */}
          {activeTab === "overview" && (
            <>
              <div style={{ marginBottom: "23px" }}>
                <h2 style={{ margin: 0 }}>
                  Administration Overview
                </h2>
                <p style={{ color: "#64748b", fontSize: "13px" }}>
                  Monitor users, doctor applications and assignments.
                </p>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(205px, 1fr))",
                  gap: "16px",
                  marginBottom: "25px",
                }}
              >
                {statCards.map((stat) => (
                  <div key={stat.label} style={styles.card}>
                    <div
                      style={{
                        width: "43px",
                        height: "43px",
                        display: "grid",
                        placeItems: "center",
                        borderRadius: "10px",
                        background: stat.background,
                        color: stat.color,
                        marginBottom: "15px",
                      }}
                    >
                      {stat.icon}
                    </div>

                    <div style={{ fontSize: "28px", fontWeight: 750 }}>
                      {stat.value}
                    </div>

                    <div
                      style={{
                        color: "#64748b",
                        fontSize: "12px",
                        marginTop: "5px",
                      }}
                    >
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>

              <div style={styles.card}>
                <h3 style={{ marginTop: 0 }}>
                  Recent Doctor Applications
                </h3>

                {pendingDoctors.length === 0 ? (
                  <p style={{ color: "#64748b", fontSize: "13px" }}>
                    No pending doctor applications.
                  </p>
                ) : (
                  pendingDoctors.slice(0, 5).map((doctor) => (
                    <div
                      key={doctor.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "10px",
                        padding: "13px 0",
                        borderBottom: "1px solid #edf0f5",
                      }}
                    >
                      <div>
                        <strong>{doctor.full_name}</strong>
                        <div style={{ color: "#64748b", fontSize: "12px" }}>
                          {doctor.specialization} · {doctor.username}
                        </div>
                      </div>

                      {statusBadge("pending")}
                    </div>
                  ))
                )}

                <button
                  style={{
                    ...styles.button,
                    background: "#eff6ff",
                    color: "#1d4ed8",
                    marginTop: "14px",
                  }}
                  onClick={() => setActiveTab("approvals")}
                >
                  Review Applications
                </button>
              </div>
            </>
          )}

          {/* =========================================
              DOCTOR APPROVALS
          ========================================= */}
          {activeTab === "approvals" && (
            <section>
              <h2>Doctor Applications</h2>

              <p style={{ color: "#64748b", fontSize: "13px" }}>
                Review professional information before approving access.
              </p>

              {pendingDoctors.length === 0 ? (
                <div
                  style={{
                    ...styles.card,
                    textAlign: "center",
                    padding: "45px",
                  }}
                >
                  <CheckCircle2 size={35} color="#059669" />
                  <h3>No Pending Applications</h3>
                  <p style={{ color: "#64748b", fontSize: "13px" }}>
                    All doctor applications have been reviewed.
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(290px, 1fr))",
                    gap: "17px",
                  }}
                >
                  {pendingDoctors.map((doctor) => (
                    <div key={doctor.id} style={styles.card}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: "10px",
                        }}
                      >
                        <div>
                          <h3 style={{ margin: "0 0 5px" }}>
                            {doctor.full_name}
                          </h3>

                          <span
                            style={{ fontSize: "12px", color: "#64748b" }}
                          >
                            @{doctor.username}
                          </span>
                        </div>

                        {statusBadge("pending")}
                      </div>

                      <div
                        style={{
                          marginTop: "18px",
                          fontSize: "12px",
                          lineHeight: 2,
                          color: "#475569",
                        }}
                      >
                        <div>
                          <strong>Email:</strong> {doctor.email || "Not provided"}
                        </div>
                        <div>
                          <strong>Specialization:</strong> {doctor.specialization}
                        </div>
                        <div>
                          <strong>Qualification:</strong> {doctor.qualification}
                        </div>
                        <div>
                          <strong>Institution:</strong> {doctor.institution}
                        </div>
                        <div>
                          <strong>Registration No:</strong> {doctor.registration_number}
                        </div>
                        <div>
                          <strong>Experience:</strong> {doctor.experience_years} years
                        </div>
                        <div>
                          <strong>Account ID:</strong> {doctor.id}
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: "9px",
                          marginTop: "19px",
                        }}
                      >
                        <button
                          disabled={actionLoading === doctor.id}
                          onClick={() => approveDoctor(doctor.id)}
                          style={{
                            ...styles.button,
                            background: "#059669",
                            color: "white",
                            flex: 1,
                            opacity: actionLoading === doctor.id ? 0.6 : 1,
                          }}
                        >
                          <CheckCircle2 size={15} />
                          Approve
                        </button>

                        <button
                          disabled={actionLoading === doctor.id}
                          onClick={() => rejectDoctor(doctor.id)}
                          style={{
                            ...styles.button,
                            background: "#fef2f2",
                            color: "#dc2626",
                            flex: 1,
                            opacity: actionLoading === doctor.id ? 0.6 : 1,
                          }}
                        >
                          <XCircle size={15} />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* =========================================
              USER MANAGEMENT
          ========================================= */}
          {activeTab === "users" && (
            <section>
              <h2>User Management</h2>

              <p style={{ color: "#64748b", fontSize: "13px" }}>
                View registered patient and doctor accounts.
              </p>

              <div style={{ ...styles.card, marginTop: "18px" }}>
                <div style={{ position: "relative", marginBottom: "18px" }}>
                  <Search
                    size={17}
                    style={{
                      position: "absolute",
                      left: "12px",
                      top: "12px",
                      color: "#94a3b8",
                    }}
                  />

                  <input
                    style={{
                      ...styles.input,
                      paddingLeft: "38px",
                    }}
                    placeholder="Search by name, username, email or role..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: "12px",
                      minWidth: "720px",
                    }}
                  >
                    <thead>
                      <tr>
                        {[
                          "User ID",
                          "Name",
                          "Username",
                          "Role",
                          "Patient ID",
                          "Status",
                        ].map((heading) => (
                          <th key={heading} style={thStyle}>
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {filteredUsers.map((item) => (
                        <tr key={item.id}>
                          <td style={tdStyle}>{item.id}</td>
                          <td style={tdStyle}>{item.full_name || "—"}</td>
                          <td style={tdStyle}>{item.username}</td>
                          <td
                            style={{
                              ...tdStyle,
                              textTransform: "capitalize",
                            }}
                          >
                            {item.role}
                          </td>
                          <td style={tdStyle}>
                            {item.patient_id || "—"}
                          </td>
                          <td style={tdStyle}>
                            {statusBadge(item.account_status)}
                          </td>
                        </tr>
                      ))}

                      {filteredUsers.length === 0 && (
                        <tr>
                          <td
                            colSpan="6"
                            style={{
                              padding: "25px",
                              textAlign: "center",
                              color: "#64748b",
                            }}
                          >
                            No matching users found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* =========================================
              PATIENT ASSIGNMENTS
          ========================================= */}
          {activeTab === "assignments" && (
            <section>
              <h2>Patient Assignments</h2>

              <p style={{ color: "#64748b", fontSize: "13px" }}>
                Assign registered patients to approved doctors.
              </p>

              {/* NEW ASSIGNMENT FORM */}
              <div
                style={{
                  ...styles.card,
                  maxWidth: "650px",
                  marginTop: "20px",
                }}
              >
                <h3 style={{ marginTop: 0 }}>
                  <UserPlus
                    size={19}
                    style={{ verticalAlign: "middle" }}
                  />{" "}
                  New Assignment
                </h3>

                <form onSubmit={assignPatient}>
                  <label style={styles.label}>
                    Approved Doctor
                  </label>

                  <select
                    style={styles.input}
                    value={assignment.doctor_user_id}
                    onChange={(e) =>
                      setAssignment((prev) => ({
                        ...prev,
                        doctor_user_id: e.target.value,
                      }))
                    }
                    required
                  >
                    <option value="">Select a doctor</option>

                    {activeDoctors.map((doctor) => (
                      <option key={doctor.id} value={doctor.id}>
                        {doctor.full_name || doctor.username}
                        {" — "}
                        {doctor.specialization || "Doctor"}
                        {" (ID: "}
                        {doctor.id}
                        {")"}
                      </option>
                    ))}
                  </select>

                  <label
                    style={{
                      ...styles.label,
                      marginTop: "18px",
                    }}
                  >
                    Select Patient
                  </label>

                  <select
                    style={styles.input}
                    value={assignment.patient_id}
                    onChange={(e) =>
                      setAssignment((prev) => ({
                        ...prev,
                        patient_id: e.target.value,
                      }))
                    }
                    required
                  >
                    <option value="">Select a patient</option>

                    {patients.map((patient) => (
                      <option
                        key={patient.patient_database_id}
                        value={patient.patient_database_id}
                      >
                        {patient.full_name || patient.username}
                        {" — "}
                        {patient.patient_id || "No patient code"}
                      </option>
                    ))}
                  </select>

                  <p
                    style={{
                      color: "#64748b",
                      fontSize: "11px",
                      lineHeight: 1.5,
                      marginTop: "9px",
                    }}
                  >
                    Select the patient by name. The system sends the
                    internal numeric patient ID automatically.
                  </p>

                  <button
                    type="submit"
                    disabled={
                      actionLoading === "assignment" ||
                      activeDoctors.length === 0 ||
                      patients.length === 0
                    }
                    style={{
                      ...styles.button,
                      background: "#1d4ed8",
                      color: "white",
                      width: "100%",
                      marginTop: "15px",
                      padding: "13px",
                      opacity:
                        actionLoading === "assignment" ? 0.6 : 1,
                    }}
                  >
                    <UserPlus size={16} />
                    {actionLoading === "assignment"
                      ? "Assigning..."
                      : "Assign Patient"}
                  </button>
                </form>

                {activeDoctors.length === 0 && (
                  <p
                    style={{
                      color: "#b45309",
                      fontSize: "12px",
                      marginTop: "12px",
                    }}
                  >
                    No approved doctors are available for assignment.
                  </p>
                )}

                {patients.length === 0 && (
                  <p
                    style={{
                      color: "#b45309",
                      fontSize: "12px",
                      marginTop: "12px",
                    }}
                  >
                    No active patient accounts with linked patient
                    profiles are available.
                  </p>
                )}
              </div>

              {/* EXISTING ASSIGNMENTS */}
              <div
                style={{
                  ...styles.card,
                  marginTop: "22px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "10px",
                    marginBottom: "15px",
                  }}
                >
                  <h3 style={{ margin: 0 }}>
                    <ClipboardList
                      size={19}
                      style={{ verticalAlign: "middle" }}
                    />{" "}
                    Existing Patient Assignments
                  </h3>

                  <span
                    style={{
                      background: "#eff6ff",
                      color: "#1d4ed8",
                      padding: "6px 11px",
                      borderRadius: "20px",
                      fontSize: "11px",
                      fontWeight: 700,
                    }}
                  >
                    {existingAssignments.length} Assignments
                  </span>
                </div>

                {existingAssignments.length === 0 ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "35px 10px",
                      color: "#64748b",
                    }}
                  >
                    <ClipboardList size={30} />
                    <p>No patient assignments found.</p>
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table
                      style={{
                        width: "100%",
                        borderCollapse: "collapse",
                        fontSize: "12px",
                        minWidth: "600px",
                      }}
                    >
                      <thead>
                        <tr>
                          {[
                            "Assignment ID",
                            "Doctor",
                            "Patient",
                            "Patient Code",
                          ].map((heading) => (
                            <th key={heading} style={thStyle}>
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody>
                        {existingAssignments.map((item) => (
                          <tr key={item.id}>
                            <td style={tdStyle}>{item.id}</td>

                            <td style={tdStyle}>
                              {item.doctor_name || "Unknown Doctor"}
                            </td>

                            <td style={tdStyle}>
                              {item.patient_name || "Unknown Patient"}
                            </td>

                            <td style={tdStyle}>
                              {item.patient_id || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}

      {/* FOOTER */}
      <footer
        style={{
          textAlign: "center",
          color: "#94a3b8",
          fontSize: "11px",
          marginTop: "35px",
        }}
      >
        HealthTwin AI · Administrator Portal · Research Prototype
      </footer>
    </div>
  );
}
