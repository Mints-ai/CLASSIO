import { redirect } from "next/navigation";
import { getAuthMode, enabledFamilyModules, familyOnboardingEnabled } from "../../lib/supabase/config";
import { resolveAuthenticatedStaff } from "../../lib/auth/server-auth";
import { resolveLiveFamily } from "../../lib/auth/live-family";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import DemoStudentPage from "./demo-student-page";
import { ServiceUnavailableView } from "../components/shared/ServiceUnavailableView";
import LiveFamilyDashboard from "./live-family-dashboard";
import ParentAttendanceSignIn from "./parent-attendance-sign-in";

export const dynamic = "force-dynamic";

export default async function StudentPage() {
  const mode = getAuthMode();

  if (mode === "demo") {
    return <DemoStudentPage />;
  }

  const auth = await resolveAuthenticatedStaff();

  if (auth.status === "service_unavailable") {
    return <ServiceUnavailableView retryHref="/login" />;
  }
  if (auth.status === "mfa_required") {
    redirect("/mfa");
  }
  if (auth.status === "authorized") {
    redirect(auth.staff.role === "school_admin" ? "/management" : "/teacher");
  }
  const onboarding = familyOnboardingEnabled();
  const modules = enabledFamilyModules();
  const pending = onboarding && auth.status === "denied" && auth.reason === "inactive_or_missing_staff";
  const familySession = auth.status === "denied" && auth.reason === "family_unavailable";
  if (modules.length && (auth.status === "unauthenticated" || familySession || pending)) {
    const db = await createSupabaseServerClient();
    const pilot = await db.rpc("is_staff_only_pilot_mode");
    if (pilot.error) return <ServiceUnavailableView retryHref="/student" />;
    if (pilot.data === false) {
      if (auth.status === "unauthenticated") return <ParentAttendanceSignIn onboarding={onboarding} />;
      if (pending) redirect("/family/invite");
      const family = await resolveLiveFamily();
      if (family.status === "ready") {
        return <LiveFamilyDashboard key={family.userId} children={family.children} history={family.history} historyUnavailable={family.historyUnavailable} modules={modules} />;
      }
      if (family.status === "unavailable" || family.status === "migration_required") {
        return <ServiceUnavailableView retryHref="/student" />;
      }
      return <ParentAttendanceSignIn onboarding={onboarding} denied />;
    }
  }
  if (auth.status === "denied") {
    redirect(`/login?error=${encodeURIComponent(auth.reason)}`);
  }

  redirect("/login?error=family_unavailable");
}
