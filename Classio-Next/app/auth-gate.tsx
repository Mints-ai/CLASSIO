"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearAuthSession, readAuthSession, type AuthSession } from "../lib/auth";
import Portal from "./portal";

export default function AuthGate() {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);

  useEffect(() => {
    const existing = readAuthSession();
    if (existing) setSession(existing);
    else router.replace("/login");
  }, [router]);

  if (!session) return <p className="login-loading" role="status">Loading Classio…</p>;

  return <Portal session={session} onLogout={() => {
    clearAuthSession();
    setSession(null);
    router.replace("/login");
  }} />;
}
