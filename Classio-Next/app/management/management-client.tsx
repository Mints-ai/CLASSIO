"use client";

import { useRouter } from "next/navigation";
import { clearAuthSession } from "../../lib/auth";
import type { AuthenticatedStaffContext } from "../../lib/auth/server-auth";
import type { ClassioAuthMode } from "../../lib/supabase/config";
import ManagementDashboard from "../components/management-dashboard/ManagementDashboard";
import type { TimetableResult } from "../../lib/academics/live-timetable";
import type { LiveOperations } from "../../lib/academics/live-operations";
import type { AcademicResult, AdminAcademicManagementResult } from "../../lib/academics/live-academics";
import { LiveStaffShell } from "../components/shared/LiveStaffShell";

export default function ManagementClient({
  authMode,
  onboarding,
  staff,
  academics,
  operations,
  timetable,
  adminManagement,
}: {
  authMode: ClassioAuthMode;
  onboarding?: boolean;
  staff?: AuthenticatedStaffContext;
  academics?: AcademicResult;
  operations?: LiveOperations;
  timetable?: TimetableResult;
  adminManagement?: AdminAcademicManagementResult;
}) {
  const router = useRouter();

  if (authMode === "supabase" && staff) {
    return (
      <LiveStaffShell
        staff={staff}
        onboarding={onboarding}
        academics={academics ?? { status: "unavailable" }}
        operations={operations ?? { status: "unavailable" }}
        timetable={timetable ?? { status: "unavailable" }}
        adminManagement={adminManagement}
      />
    );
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
