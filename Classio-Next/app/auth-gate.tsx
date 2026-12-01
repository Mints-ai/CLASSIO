"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AuthSession,
  clearAuthSession,
  readAuthSession,
} from "../lib/auth";
import Portal from "./portal";

export default function AuthGate() {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null | undefined>(
    undefined
  );

  useEffect(() => {
    const existing = readAuthSession();
    if (!existing) {
      setSession(null);
      router.replace("/login");
      return;
    }
    setSession(existing);
  }, [router]);

  if (!session) {
    return (
      <div className="login-loading" role="status">
        <div className="classio-brand">
          <span className="classio-brand-mark" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
            <span />
          </span>
          <span>
            classio<span className="classio-brand-period">.</span>
          </span>
        </div>
        <p>Loading Classio…</p>
      </div>
    );
  }

  return (
    <Portal
      initialRole={session.role}
      onLogout={() => {
        clearAuthSession();
        setSession(null);
        router.replace("/login");
      }}
    />
  );
}
