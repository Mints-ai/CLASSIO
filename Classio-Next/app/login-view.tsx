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

  function completeLogin(targetRole: ClassioRole, targetEmail: string) {
    const session: AuthSession = {
      role: targetRole,
      email: targetEmail,
      name: DEMO_ACCOUNTS[targetRole].name,
    };
    writeAuthSession(session, remember);
    onLogin(session);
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
    completeLogin(role, trimmedEmail);
  }

  return (
    <div className="login-shell">
      <aside className="login-aside">
        <div className="login-brand">
          <span className="brand-mark" aria-hidden="true">
            ◒
          </span>
          <div>
            <strong>Classio</strong>
            <small>Sunrise Public School · Classes 1–4</small>
          </div>
        </div>

        <div className="login-aside-copy">
          <p className="login-eyebrow">One School. One Connected Community.</p>
          <h1>Sign in to your school portal</h1>
        </div>
      </aside>

      <main className="login-main" id="main" tabIndex={-1}>
        <section className="card login-card" aria-labelledby="login-heading">
          <div className="login-card-head">
            <p className="eyebrow">Sunrise Public School</p>
            <h2 id="login-heading">Welcome back</h2>
            <p className="muted small">
              Choose your role and sign in with your account or demo credentials.
            </p>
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

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-row">
              <label htmlFor="login-email">Email address</label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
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
                  onChange={(event) => setPassword(event.target.value)}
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
              <small>
                Demo credentials are pre-filled for{" "}
                {DEMO_ACCOUNTS[role].label.toLowerCase()}.
              </small>
            </div>

            <label className="login-remember">
              <input
                type="checkbox"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
              />
              <span>Keep me signed in on this browser</span>
            </label>

            <div className="login-actions">
              <button type="submit" className="btn primary login-submit">
                Sign in as {DEMO_ACCOUNTS[role].label}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
