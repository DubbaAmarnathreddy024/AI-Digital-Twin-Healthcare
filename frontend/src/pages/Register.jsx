
import { useState } from "react";
import {
  Heart,
  UserRound,
  Stethoscope,
  Eye,
  EyeOff,
  Loader2,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";

import { API_URL } from "../api";

export default function Register({ onBackToLogin }) {
  const [accountType, setAccountType] = useState("patient");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    full_name: "",
    username: "",
    email: "",
    password: "",
    age: "",
    specialization: "",
    qualification: "",
    institution: "",
    registration_number: "",
    experience_years: "",
  });

  const updateField = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (
      !form.full_name.trim() ||
      !form.username.trim() ||
      !form.password
    ) {
      setError("Please complete all required fields.");
      return;
    }

    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (accountType === "doctor") {
      const requiredDoctorFields = [
        form.email,
        form.specialization,
        form.qualification,
        form.institution,
        form.registration_number,
        form.experience_years,
      ];

      if (requiredDoctorFields.some((value) => !String(value).trim())) {
        setError("Please complete all professional details.");
        return;
      }
    }

    const payload =
      accountType === "patient"
        ? {
            full_name: form.full_name.trim(),
            username: form.username.trim(),
            password: form.password,
            email: form.email.trim() || null,
            age: form.age ? Number(form.age) : null,
          }
        : {
            full_name: form.full_name.trim(),
            username: form.username.trim(),
            password: form.password,
            email: form.email.trim(),
            specialization: form.specialization.trim(),
            qualification: form.qualification.trim(),
            institution: form.institution.trim(),
            registration_number: form.registration_number.trim(),
            experience_years: Number(form.experience_years),
          };

    try {
      setLoading(true);

      const endpoint =
        accountType === "patient"
          ? "/registration/patient"
          : "/registration/doctor";

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.detail || "Registration failed. Please try again."
        );
      }

      if (accountType === "patient") {
        setSuccess(
          `Registration successful! Your Patient ID is ${data?.patient?.patient_id || "created successfully"}. You can now sign in.`
        );
      } else {
        setSuccess(
          "Doctor registration submitted successfully. Your account is pending admin verification."
        );
      }

      setForm({
        full_name: "",
        username: "",
        email: "",
        password: "",
        age: "",
        specialization: "",
        qualification: "",
        institution: "",
        registration_number: "",
        experience_years: "",
      });
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Cannot connect to HealthTwin server. Please check whether the backend is running."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="register-page">
      <div className="register-background">
        <div className="register-card">
          <button
            type="button"
            className="register-back"
            onClick={onBackToLogin}
          >
            <ArrowLeft size={17} />
            Back to Sign In
          </button>

          <div className="register-logo">
            <div className="register-logo-icon">
              <Heart size={24} fill="currentColor" />
            </div>

            <div>
              <h1>HealthTwin AI</h1>
              <p>Personalized Healthcare Monitoring</p>
            </div>
          </div>

          <div className="register-heading">
            <h2>Create your account</h2>
            <p>
              Join HealthTwin to access your personalized healthcare
              platform.
            </p>
          </div>

          <div className="register-tabs">
            <button
              type="button"
              className={accountType === "patient" ? "active" : ""}
              onClick={() => {
                setAccountType("patient");
                setError("");
                setSuccess("");
              }}
              disabled={loading}
            >
              <UserRound size={17} />
              Patient
            </button>

            <button
              type="button"
              className={accountType === "doctor" ? "active" : ""}
              onClick={() => {
                setAccountType("doctor");
                setError("");
                setSuccess("");
              }}
              disabled={loading}
            >
              <Stethoscope size={17} />
              Doctor
            </button>
          </div>

          {success ? (
            <div className="register-success">
              <CheckCircle2 size={34} />

              <h3>Registration submitted!</h3>
              <p>{success}</p>

              {accountType === "doctor" && (
                <div className="register-pending-note">
                  <ShieldCheck size={17} />
                  Your account will become accessible after admin approval.
                </div>
              )}

              <button
                type="button"
                className="register-submit"
                onClick={onBackToLogin}
              >
                Continue to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="register-form">
              <div className="register-section-title">
                <span>Basic Information</span>
              </div>

              <label htmlFor="register-name">Full Name *</label>
              <input
                id="register-name"
                name="full_name"
                value={form.full_name}
                onChange={updateField}
                placeholder="Enter your full name"
                autoComplete="name"
                required
                disabled={loading}
              />

              <div className="register-two-column">
                <div>
                  <label htmlFor="register-username">Username *</label>
                  <input
                    id="register-username"
                    name="username"
                    value={form.username}
                    onChange={updateField}
                    placeholder="Choose username"
                    autoComplete="username"
                    required
                    minLength={3}
                    disabled={loading}
                  />
                </div>

                <div>
                  <label htmlFor="register-email">
                    Email {accountType === "doctor" ? "*" : "(Optional)"}
                  </label>
                  <input
                    id="register-email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={updateField}
                    placeholder="name@example.com"
                    autoComplete="email"
                    required={accountType === "doctor"}
                    disabled={loading}
                  />
                </div>
              </div>

              <label htmlFor="register-password">Password *</label>
              <div className="register-password">
                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={updateField}
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  disabled={loading}
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  disabled={loading}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {accountType === "patient" ? (
                <>
                  <div className="register-section-title">
                    <span>Patient Details</span>
                  </div>

                  <label htmlFor="register-age">Age (Optional)</label>
                  <input
                    id="register-age"
                    name="age"
                    type="number"
                    min="1"
                    max="120"
                    value={form.age}
                    onChange={updateField}
                    placeholder="Enter your age"
                    disabled={loading}
                  />

                  <div className="register-info">
                    <Heart size={17} />
                    Your patient profile and Digital Twin will be initialized
                    automatically after registration.
                  </div>
                </>
              ) : (
                <>
                  <div className="register-section-title">
                    <span>Professional Information</span>
                  </div>

                  <label htmlFor="register-specialization">
                    Specialization *
                  </label>
                  <input
                    id="register-specialization"
                    name="specialization"
                    value={form.specialization}
                    onChange={updateField}
                    placeholder="e.g. Cardiology"
                    required
                    disabled={loading}
                  />

                  <label htmlFor="register-qualification">
                    Qualification *
                  </label>
                  <input
                    id="register-qualification"
                    name="qualification"
                    value={form.qualification}
                    onChange={updateField}
                    placeholder="e.g. MBBS, MD"
                    required
                    disabled={loading}
                  />

                  <label htmlFor="register-institution">
                    Hospital / Institution *
                  </label>
                  <input
                    id="register-institution"
                    name="institution"
                    value={form.institution}
                    onChange={updateField}
                    placeholder="Enter hospital or institution"
                    required
                    disabled={loading}
                  />

                  <div className="register-two-column">
                    <div>
                      <label htmlFor="register-number">
                        Medical Registration No. *
                      </label>
                      <input
                        id="register-number"
                        name="registration_number"
                        value={form.registration_number}
                        onChange={updateField}
                        placeholder="Registration number"
                        required
                        disabled={loading}
                      />
                    </div>

                    <div>
                      <label htmlFor="register-experience">
                        Experience (Years) *
                      </label>
                      <input
                        id="register-experience"
                        name="experience_years"
                        type="number"
                        min="0"
                        max="70"
                        value={form.experience_years}
                        onChange={updateField}
                        placeholder="e.g. 5"
                        required
                        disabled={loading}
                      />
                    </div>
                  </div>

                  <div className="register-info doctor-info">
                    <ShieldCheck size={17} />
                    Doctor accounts require administrator verification
                    before login is enabled.
                  </div>
                </>
              )}

              {error && (
                <div className="register-error" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="register-submit"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 size={17} className="register-spinner" />
                    Submitting...
                  </>
                ) : (
                  accountType === "patient"
                    ? "Create Patient Account"
                    : "Submit Doctor Registration"
                )}
              </button>
            </form>
          )}

          <p className="register-disclaimer">
            HealthTwin AI is a research prototype and is not intended for
            clinical diagnosis.
          </p>
        </div>
      </div>
    </div>
  );
}
