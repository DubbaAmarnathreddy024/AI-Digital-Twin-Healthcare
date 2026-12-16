
import { useState } from "react";
import {
  Heart,
  Eye,
  EyeOff,
  Loader2,
  UserPlus,
} from "lucide-react";

import { API_URL } from "../api";

export default function Login({ onLogin, onRegister }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!username.trim() || !password) {
      setError("Please enter your username and password.");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.detail || "Invalid username or password."
        );
      }

      if (!data?.access_token || !data?.user) {
        throw new Error(
          "Login response is missing authentication information."
        );
      }

      localStorage.setItem(
        "healthTwinToken",
        data.access_token
      );

      localStorage.setItem(
        "healthTwinUser",
        JSON.stringify(data.user)
      );

      onLogin(data.user);
    } catch (err) {
      if (err?.message === "Failed to fetch") {
        setError(
          "Unable to connect to HealthTwin. Please check whether the backend is running."
        );
      } else {
        setError(err?.message || "Unable to sign in.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-background">
        <div className="login-card">

          <div className="login-logo">
            <div className="login-logo-icon">
              <Heart size={25} fill="currentColor" />
            </div>

            <div>
              <h1>HealthTwin AI</h1>
              <p>Personalized Healthcare Monitoring</p>
            </div>
          </div>

          <div className="login-heading">
            <h2>Sign In</h2>
            <p>
              Sign in to access your personalized Digital Twin.
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <label htmlFor="username">
              Username
            </label>

            <input
              id="username"
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Enter your username"
              autoComplete="username"
              disabled={loading}
              required
            />

            <label htmlFor="password">
              Password
            </label>

            <div className="password-wrapper">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                disabled={loading}
                required
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                disabled={loading}
              >
                {showPassword ? (
                  <>
                    <EyeOff size={14} /> Hide
                  </>
                ) : (
                  <>
                    <Eye size={14} /> Show
                  </>
                )}
              </button>
            </div>

            {error && (
              <div className="login-error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="login-button"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2
                    size={16}
                    style={{
                      verticalAlign: "middle",
                      marginRight: "7px",
                      animation: "loginSpin 1s linear infinite",
                    }}
                  />
                  Signing In...
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <div className="login-register">
            <span>Don't have an account?</span>

            <button
              type="button"
              onClick={onRegister}
              disabled={loading}
            >
              <UserPlus size={15} />
              Create Account
            </button>
          </div>

          <div className="login-demo">
            <strong>Demo Patient Account</strong>
            <span>Username: patient001</span>
            <span>Password: Patient@123</span>
          </div>

          <p className="login-disclaimer">
            Research prototype — not intended for clinical diagnosis.
          </p>

        </div>
      </div>
    </div>
  );
}
