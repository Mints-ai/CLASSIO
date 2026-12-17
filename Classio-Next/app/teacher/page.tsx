import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { enabledFamilyModules, getAuthMode } from "../../lib/supabase/config";
import { loadLiveTimetable } from "../../lib/academics/live-timetable";
import { loadLiveOperations } from "../../lib/academics/live-operations";
import { loadLiveAcademics } from "../../lib/academics/live-academics";
import { resolveAuthenticatedStaff } from "../../lib/auth/server-auth";
import TeacherClient from "./teacher-client";
import { ServiceUnavailableView } from "../components/shared/ServiceUnavailableView";

export const dynamic = "force-dynamic";

async function teacherMessagingEnabled() {
  if (!enabledFamilyModules().includes("messages")) return false;
  try {
    const db = await createSupabaseServerClient();
    const pilot = await db.rpc("is_staff_only_pilot_mode");
    return !pilot.error && pilot.data === false;
  } catch {
    return false;
  }
}

export default async function TeacherPage() {
  const mode = getAuthMode();

  if (mode === "demo") {
    return <TeacherClient authMode="demo" />;
  }

  const auth = await resolveAuthenticatedStaff();

  if (auth.status === "service_unavailable") {
    return <ServiceUnavailableView retryHref="/teacher" />;
  }

  if (auth.status === "unauthenticated") {
    redirect("/login");
  }
  if (auth.status === "denied") {
    redirect(`/login?error=${encodeURIComponent(auth.reason)}`);
  }
  if (auth.status === "mfa_required") {
    redirect("/mfa");
  }
  if (auth.status === "authorized" && auth.staff.role !== "teacher") {
    redirect("/management");
  }

  if (auth.status !== "authorized") {
    redirect("/login");
  }

  const academics = await loadLiveAcademics(auth.staff);
  const [messagingEnabled,operations,timetable] = await Promise.all([teacherMessagingEnabled(),loadLiveOperations(auth.staff,academics),loadLiveTimetable(auth.staff.schoolId,academics.status==="ready"?academics.data.year?.id??null:null)]);
  return <TeacherClient authMode="supabase" messagingEnabled={messagingEnabled} staff={auth.staff} academics={academics} operations={operations} timetable={timetable} />;
}
