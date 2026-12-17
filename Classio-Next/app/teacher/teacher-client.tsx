"use client";

import { useRouter } from "next/navigation";
import { clearAuthSession } from "../../lib/auth";
import type { AuthenticatedStaffContext } from "../../lib/auth/server-auth";
import type { ClassioAuthMode } from "../../lib/supabase/config";
import TeacherDashboard from "../components/teacher-dashboard/TeacherDashboard";
import type { TimetableResult } from "../../lib/academics/live-timetable";
import type { LiveOperations } from "../../lib/academics/live-operations";
import type { AcademicResult } from "../../lib/academics/live-academics";
import { LiveStaffShell } from "../components/shared/LiveStaffShell";
import { ServiceUnavailableView } from "../components/shared/ServiceUnavailableView";

export default function TeacherClient({
  authMode,
  messagingEnabled,
  staff,
  academics,
  operations,
  timetable,
}: {
  authMode: ClassioAuthMode;
  messagingEnabled?: boolean;
  staff?: AuthenticatedStaffContext;
  academics?: AcademicResult;
  operations?: LiveOperations;
  timetable?: TimetableResult;
}) {
  const router = useRouter();

  if (authMode === "supabase") {
    if (!staff) return <ServiceUnavailableView retryHref="/teacher" />;
    return <LiveStaffShell key={staff.userId} messagingEnabled={messagingEnabled} staff={staff} academics={academics ?? {status:"unavailable"}} operations={operations ?? {status:"unavailable"}} timetable={timetable ?? {status:"unavailable"}} />;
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
