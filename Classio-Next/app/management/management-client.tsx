"use client";

import { useRouter } from "next/navigation";
import { clearAuthSession } from "../../lib/auth";
import type { AuthenticatedStaffContext } from "../../lib/auth/server-auth";
import type { ClassioAuthMode } from "../../lib/supabase/config";
import ManagementDashboard from "../components/management-dashboard/ManagementDashboard";
import { LiveStaffShell } from "../components/shared/LiveStaffShell";

export default function ManagementClient({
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
    <ManagementDashboard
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
