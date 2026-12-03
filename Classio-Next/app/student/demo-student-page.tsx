"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearAuthSession, readAuthSession, type AuthSession } from "../../lib/auth";
import Portal from "../portal";

export default function DemoStudentPage() {
  const router = useRouter();
  const [session, setSession] = useState<Extract<AuthSession, { role: "student" }> | null>(null);
  useEffect(() => {
    const existing = readAuthSession();
    if (existing?.role === "student") setSession(existing);
    else setSession({ role: "student", pupilId: "anaya" });
  }, []);
  if (!session) return <p role="status">Loading Classio…</p>;

  return (
    <Portal
      session={session}
      onSwitchRole={(role) => router.push(`/${role}`)}
      onLogout={() => {
        try {
          window.sessionStorage.setItem("classio-signed-out", "1");
        } catch {}
        clearAuthSession();
        router.push("/login");
      }}
    />
  );
}
