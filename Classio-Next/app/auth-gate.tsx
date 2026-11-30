"use client";

import { useEffect, useState } from "react";
import {
  AuthSession,
  clearAuthSession,
  readAuthSession,
} from "../lib/auth";
import LoginView from "./login-view";
import Portal from "./portal";

export default function AuthGate() {
  const [session, setSession] = useState<AuthSession | null | undefined>(
    undefined
  );

  useEffect(() => {
    setSession(readAuthSession());
  }, []);

  if (session === undefined) {
    return (
      <div className="login-loading" role="status">
        <span className="brand-mark" aria-hidden="true">
          ◒
        </span>
        <p>Loading Classio…</p>
      </div>
    );
  }

  if (!session) {
    return <LoginView onLogin={(next) => setSession(next)} />;
  }

  return (
    <Portal
      initialRole={session.role}
      onLogout={() => {
        clearAuthSession();
        setSession(null);
      }}
    />
  );
}
