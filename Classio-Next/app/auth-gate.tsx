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
        <span className="brand-mark" aria-hidden="true">
          ◒
        </span>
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
