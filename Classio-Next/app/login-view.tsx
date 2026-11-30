"use client";

import { useState, type FormEvent } from "react";
import { STAFF_DEMO_ACCOUNTS, STUDENT_DEMO_ACCOUNTS, writeAuthSession, type AuthSession } from "../lib/auth";

const roles = ["management", "teacher", "student"] as const;
type Role = typeof roles[number];
const labels = { management: "School Admin", teacher: "Teacher", student: "Student" };
const roleIcons = { management: "⌂", teacher: "▤", student: "◉" };

export default function LoginView({ onLogin }: { onLogin: () => void }) {
  const [role, setRole] = useState<Role>("management");
  const [identifier, setIdentifier] = useState(STAFF_DEMO_ACCOUNTS.management.email);
  const [password, setPassword] = useState(STAFF_DEMO_ACCOUNTS.management.password);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");

  function selectRole(nextRole: Role) {
    setRole(nextRole);
    setError("");
    setShowPassword(false);
    if (nextRole === "student") {
      selectStudent(STUDENT_DEMO_ACCOUNTS[0]);
    } else {
      setIdentifier(STAFF_DEMO_ACCOUNTS[nextRole].email);
      setPassword(STAFF_DEMO_ACCOUNTS[nextRole].password);
    }
  }

  function selectStudent(student: typeof STUDENT_DEMO_ACCOUNTS[number]) {
    setIdentifier(student.id);
    setPassword(student.password);
    setError("");
    setShowPassword(false);
  }

  function signIn(session: AuthSession) {
    if (!writeAuthSession(session, remember)) {
      setError("Allow browser storage to sign in to the demo.");
      return;
    }
    onLogin();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (role === "student") {
      const id = identifier.trim().toUpperCase();
      const account = STUDENT_DEMO_ACCOUNTS.find(student => student.id === id || student.label.toUpperCase() === id);
      if (!account || password !== account.password) {
        return setError("Use a demo School ID and its password, or select a student to fill both fields.");
      }
      return signIn({ role, pupilId: account.pupilId });
    }

    const account = STAFF_DEMO_ACCOUNTS[role];
    if (identifier.trim().toLowerCase() !== account.email || password !== account.password) {
      return setError("Use the demo email and password for this role.");
    }
    signIn({ role });
  }

  const selectedStudentId = identifier.trim().toUpperCase();

  return <div className="login-shell">
    <aside className="login-aside" aria-label="Classio">
      <div className="login-brand"><span className="brand-mark" aria-hidden="true">◒</span><strong>Classio</strong></div>
      <div className="login-school">
        <strong>Sunrise Public<br className="login-school-break" /> School</strong>
        <span>Classes 1–4</span>
      </div>
    </aside>
    <main className="login-main">
      <section className="login-card" aria-labelledby="login-heading">
        <header className="login-heading">
          <h1 id="login-heading">Sign in to Classio</h1>
          <p>Choose your role to open the school portal.</p>
        </header>
        <div className="login-roles" role="group" aria-label="Portal role">
          {roles.map(item => <button key={item} type="button" aria-pressed={item === role} onClick={() => item !== role && selectRole(item)}>
            <span className="login-role-icon" aria-hidden="true">{roleIcons[item]}</span>
            {labels[item]}
          </button>)}
        </div>
        <form onSubmit={handleSubmit}>
          {role === "student" && <div className="login-students" role="group" aria-label="Fill demo student details">
            <span>Demo students</span>
            <div>
              {STUDENT_DEMO_ACCOUNTS.map(student => <button key={student.id} type="button"
                aria-pressed={selectedStudentId === student.id || selectedStudentId === student.label.toUpperCase()}
                onClick={() => selectStudent(student)}>{student.label}</button>)}
            </div>
          </div>}
          <div className="form-row">
            <label htmlFor={role === "student" ? "login-student-id" : "login-email"}>{role === "student" ? "School ID" : "Demo email address"}</label>
            <input id={role === "student" ? "login-student-id" : "login-email"} type={role === "student" ? "text" : "email"}
              value={identifier} onChange={event => { setIdentifier(event.target.value); setError(""); }} autoComplete="off"
              placeholder={role === "student" ? "CLASS-401" : undefined} maxLength={role === "student" ? 40 : undefined} required />
          </div>
          <div className="form-row">
            <label htmlFor="login-password">Demo password</label>
            <div className="login-password-wrap">
              <input id="login-password" type={showPassword ? "text" : "password"} value={password}
                onChange={event => { setPassword(event.target.value); setError(""); }} autoComplete="off" required />
              <button type="button" className="btn secondary" aria-controls="login-password" aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button>
            </div>
          </div>
          {error && <p className="login-error" role="alert">{error}</p>}
          <label className="login-remember"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} /> Keep me signed in on this browser</label>
          <button type="submit" className="btn primary login-submit">Sign in as {labels[role]}</button>
          <p className="login-demo-note">Demo credentials are pre-filled.</p>
        </form>
      </section>
    </main>
  </div>;
}
