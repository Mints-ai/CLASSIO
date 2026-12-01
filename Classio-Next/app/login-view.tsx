"use client";

import { FormEvent, useState } from "react";
import {
  AuthSession,
  ClassioRole,
  DEMO_ACCOUNTS,
  writeAuthSession,
} from "../lib/auth";

interface LoginViewProps {
  onLogin: (session: AuthSession) => void;
}

const ROLES: ClassioRole[] = ["management", "teacher"];

function BookLogo() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

function HeartIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  );
}

export default function LoginView({ onLogin }: LoginViewProps) {
  const [role, setRole] = useState<ClassioRole>("management");
  const [email, setEmail] = useState(DEMO_ACCOUNTS.management.email);
  const [password, setPassword] = useState(DEMO_ACCOUNTS.management.password);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");

  function selectRole(nextRole: ClassioRole) {
    setRole(nextRole);
    setEmail(DEMO_ACCOUNTS[nextRole].email);
    setPassword(DEMO_ACCOUNTS[nextRole].password);
    setError("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid school email address.");
      return;
    }
    if (password.trim().length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    setError("");
    const session: AuthSession = {
      role,
      email: trimmedEmail,
      name: DEMO_ACCOUNTS[role].name,
    };
    writeAuthSession(session, remember);
    onLogin(session);
  }

  return (
    <div className="login-page">
      <header className="login-topbar">
        <div className="classio-brand">
          <span className="classio-brand-mark">
            <BookLogo />
            <span />
          </span>
          <span>
            classio<span className="classio-brand-period">.</span>
          </span>
        </div>
        <span className="login-space-pill">SCHOOL PORTAL</span>
      </header>

      <main className="login-container" id="main" tabIndex={-1}>
        <section className="login-card" aria-labelledby="login-heading">
          <div className="login-card-heading">
            <span className="login-welcome-icon">
              <HeartIcon />
            </span>
            <div>
              <h2 id="login-heading">Welcome back.</h2>
              <p>Sunrise Public School · Classes 1–4</p>
            </div>
          </div>

          <div className="login-roles" role="tablist" aria-label="Portal role">
            {ROLES.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={role === item}
                className={role === item ? "active" : ""}
                onClick={() => selectRole(item)}
              >
                {DEMO_ACCOUNTS[item].label}
              </button>
            ))}
          </div>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="login-form">
            <div className="form-row">
              <label htmlFor="login-email">Your email address</label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError("");
                }}
                placeholder="name@sunrisepublic.edu"
                required
              />
            </div>

            <div className="form-row">
              <label htmlFor="login-password">Password</label>
              <div className="login-password-wrap">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError("");
                  }}
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  className="btn secondary login-toggle-pw"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <label className="login-remember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
              />
              <span>Keep me signed in on this browser</span>
            </label>

            <button type="submit" className="btn primary login-submit">
              <span>Sign in as {DEMO_ACCOUNTS[role].label}</span>
              <span aria-hidden="true">→</span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
