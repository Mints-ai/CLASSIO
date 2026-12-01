"use client";

import { useState, type FormEvent } from "react";
import {
  STAFF_DEMO_ACCOUNTS,
  STUDENT_DEMO_ACCOUNTS,
  writeAuthSession,
  type AuthSession,
} from "../lib/auth";

const ROLES = ["management", "teacher", "student"] as const;
type Role = (typeof ROLES)[number];
const ROLE_LABELS = {
  management: STAFF_DEMO_ACCOUNTS.management.label,
  teacher: STAFF_DEMO_ACCOUNTS.teacher.label,
  student: "Student",
};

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

export default function LoginView({ onLogin }: { onLogin: () => void }) {
  const [role, setRole] = useState<Role>("management");
  const [identifier, setIdentifier] = useState(STAFF_DEMO_ACCOUNTS.management.email);
  const [password, setPassword] = useState(STAFF_DEMO_ACCOUNTS.management.password);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");

  function selectStudent(student: (typeof STUDENT_DEMO_ACCOUNTS)[number]) {
    setIdentifier(student.id);
    setPassword(student.password);
    setError("");
    setShowPassword(false);
  }

  function selectRole(nextRole: Role) {
    if (nextRole === role) return;
    setRole(nextRole);
    if (nextRole === "student") {
      selectStudent(STUDENT_DEMO_ACCOUNTS[0]);
      return;
    }
    setIdentifier(STAFF_DEMO_ACCOUNTS[nextRole].email);
    setPassword(STAFF_DEMO_ACCOUNTS[nextRole].password);
    setError("");
    setShowPassword(false);
  }

  function signIn(session: AuthSession) {
    try {
      window.sessionStorage.removeItem("classio-signed-out");
    } catch {}
    if (!writeAuthSession(session, remember)) {
      setError("Allow browser storage to sign in to the demo.");
      return;
    }
    setError("");
    onLogin();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (role === "student") {
      const id = identifier.trim().toUpperCase();
      const student = STUDENT_DEMO_ACCOUNTS.find(account => account.id === id || account.label.toUpperCase() === id);
      if (!student || password !== student.password) {
        setError("Use a demo School ID and password, or choose a demo student.");
        return;
      }
      signIn({ role, pupilId: student.pupilId });
      return;
    }

    const trimmedEmail = identifier.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid school email address.");
      return;
    }
    if (password.trim().length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    signIn({ role });
  }

  const isStudent = role === "student";
  const selectedStudentId = identifier.trim().toUpperCase();

  return (
    <div className="login-page">
      <header className="login-topbar">
        <div className="classio-brand">
          <span className="classio-brand-mark">
            <BookLogo />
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

          <div className="login-roles" role="group" aria-label="Portal role">
            {ROLES.map(item => (
              <button
                key={item}
                type="button"
                aria-pressed={role === item}
                className={role === item ? "active" : ""}
                onClick={() => selectRole(item)}
              >
                {ROLE_LABELS[item]}
              </button>
            ))}
          </div>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="login-form">
            {isStudent && (
              <div className="form-row">
                <label htmlFor="demo-student">Demo student</label>
                <select
                  id="demo-student"
                  value={STUDENT_DEMO_ACCOUNTS.find(account => account.id === selectedStudentId || account.label.toUpperCase() === selectedStudentId)?.id ?? ""}
                  onChange={event => {
                    const student = STUDENT_DEMO_ACCOUNTS.find(account => account.id === event.target.value);
                    if (student) selectStudent(student);
                  }}
                >
                  <option value="" disabled>Choose a demo student</option>
                  {STUDENT_DEMO_ACCOUNTS.map(student => (
                    <option key={student.id} value={student.id}>{student.label}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="form-row">
              <label htmlFor="login-identifier">{isStudent ? "School ID" : "Your email address"}</label>
              <input
                id="login-identifier"
                name={isStudent ? "school-id" : "email"}
                type={isStudent ? "text" : "email"}
                autoComplete="username"
                value={identifier}
                onChange={event => {
                  setIdentifier(event.target.value);
                  setError("");
                }}
                placeholder={isStudent ? "CLASS-401" : "name@sunrisepublic.edu"}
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
                  onChange={event => {
                    setPassword(event.target.value);
                    setError("");
                  }}
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  className="btn secondary login-toggle-pw"
                  onClick={() => setShowPassword(previous => !previous)}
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
                onChange={event => setRemember(event.target.checked)}
              />
              <span>Keep me signed in on this browser</span>
            </label>

            <button type="submit" className="btn primary login-submit">
              <span>Sign in as {ROLE_LABELS[role]}</span>
              <span aria-hidden="true">→</span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
