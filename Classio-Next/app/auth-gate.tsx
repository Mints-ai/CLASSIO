"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen } from "lucide-react";
import { clearAuthSession, readAuthSession, writeAuthSession, type AuthSession } from "../lib/auth";
import Portal from "./portal";

export default function AuthGate() {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);

  useEffect(() => {
    const existing = readAuthSession();
    if (existing) {
      setSession(existing);
      return;
    }
    try {
      if (window.sessionStorage.getItem("classio-signed-out") === "1") {
        router.replace("/login");
        return;
      }
    } catch {}
    setSession({ role: "student", pupilId: "anaya" });
  }, [router]);

  if (!session) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-3"
        role="status"
        style={{
          background: "linear-gradient(135deg, #F4F1FF 0%, #ECE6FE 50%, #E3DCFE 100%)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#18181B] text-white">
            <BookOpen className="h-4.5 w-4.5 stroke-[2]" />
          </span>
          <span className="text-[20px] font-semibold tracking-[-0.02em] text-[#0F172A]">
            classio<span className="text-indigo-500">.</span>
          </span>
        </div>
        <p className="text-xs font-medium text-[#64748B]">Loading Classio…</p>
      </div>
    );
  }

  return (
    <Portal
      session={session}
      onSwitchRole={(nextRole) => {
        const nextSession: AuthSession =
          nextRole === "student" ? { role: "student", pupilId: "anaya" } : { role: nextRole };
        writeAuthSession(nextSession, false);
        setSession(nextSession);
      }}
      onLogout={() => {
        try {
          window.sessionStorage.setItem("classio-signed-out", "1");
        } catch {}
        clearAuthSession();
        setSession(null);
        router.replace("/login");
      }}
    />
  );
}
