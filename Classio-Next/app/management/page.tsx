import { redirect } from "next/navigation";
import { familyPortalAvailable } from "../../lib/auth/family-access";
import { familyOnboardingEnabled, getAuthMode } from "../../lib/supabase/config";
import { loadLiveTimetable } from "../../lib/academics/live-timetable";
import { loadLiveOperations } from "../../lib/academics/live-operations";
import { loadLiveAcademics, loadAdminAcademicManagement } from "../../lib/academics/live-academics";
import { resolveAuthenticatedStaff } from "../../lib/auth/server-auth";
import ManagementClient from "./management-client";
import { ServiceUnavailableView } from "../components/shared/ServiceUnavailableView";

export const dynamic = "force-dynamic";

export default async function ManagementPage() {
  const mode = getAuthMode();

  if (mode === "demo") {
    return <ManagementClient authMode="demo" />;
  }

  const auth = await resolveAuthenticatedStaff();

  if (auth.status === "service_unavailable") {
    return <ServiceUnavailableView retryHref="/management" />;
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
  if (auth.status === "authorized" && auth.staff.role !== "school_admin") {
    redirect("/teacher");
  }

  if (auth.status !== "authorized") {
    redirect("/login");
  }

  const academics = await loadLiveAcademics(auth.staff);
  const [operations, timetable, adminManagement, onboarding] = await Promise.all([
    loadLiveOperations(auth.staff, academics),
    loadLiveTimetable(auth.staff.schoolId, academics.status === "ready" ? academics.data.year?.id ?? null : null),
    loadAdminAcademicManagement(auth.staff),
    familyOnboardingEnabled() && familyPortalAvailable(),
  ]);
  return <ManagementClient authMode="supabase" onboarding={onboarding} staff={auth.staff} academics={academics} operations={operations} timetable={timetable} adminManagement={adminManagement} />;
}
