"use client";

import { useRouter } from "next/navigation";
import { clearAuthSession } from "../../lib/auth";
import type { AuthenticatedStaffContext } from "../../lib/auth/server-auth";
import type { ClassioAuthMode } from "../../lib/supabase/config";
import TeacherDashboard from "../components/teacher-dashboard/TeacherDashboard";
import { LiveStaffShell } from "../components/shared/LiveStaffShell";

export default function TeacherClient({
  authMode,
  staff,
}: {
  authMode: ClassioAuthMode;
  staff?: AuthenticatedStaffContext;
}) {
  const router = useRouter();

  if (authMode === "supabase" && staff) {
    return <LiveStaffShell staff={staff} />;
  }

  return (
    <TeacherDashboard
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
