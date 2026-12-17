import { redirect } from "next/navigation";
import { familyPortalAvailable } from "../../lib/auth/family-access";
import { getAuthMode } from "../../lib/supabase/config";
import { resolveAuthenticatedStaff } from "../../lib/auth/server-auth";
import DemoLoginGate from "./demo-login-gate";
import LoginView from "../login-view";
import { ServiceUnavailableView } from "../components/shared/ServiceUnavailableView";

export const dynamic = "force-dynamic";

const DENIED_MESSAGES: Record<string, string> = {
  family_unavailable:
    "Family accounts are not enabled in this two-role staff pilot. Sign in with a school administrator or teacher account.",
  inactive_or_missing_staff: "Your staff profile is inactive or not provisioned for this school.",
  suspended_school: "This school account is currently suspended or archived.",
  mfa_db_check_failed: "Administrator MFA verification failed.",
  missing_code: "Authentication callback code was missing.",
  auth_callback_failed: "Authentication callback could not be completed.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const mode = getAuthMode();

  if (mode === "demo") {
    return <DemoLoginGate />;
  }

  const params = await searchParams;
  const auth = await resolveAuthenticatedStaff();

  if (auth.status === "service_unavailable") {
    return <ServiceUnavailableView retryHref="/login" />;
  }
  if (auth.status === "authorized") {
    redirect(auth.staff.role === "school_admin" ? "/management" : "/teacher");
  }
  if (auth.status === "mfa_required") {
    redirect("/mfa");
  }

  const familyEnabled = await familyPortalAvailable();
  if (familyEnabled && auth.status === "denied" && auth.reason === "family_unavailable") {
    redirect("/student");
  }
  const errorKey = auth.status === "denied" ? auth.reason : params.error;
  const initialError = familyEnabled && errorKey === "family_unavailable"
    ? "Family access is unavailable. Contact your school."
    : errorKey ? DENIED_MESSAGES[errorKey] ?? "Access denied." : undefined;

  return (
    <LoginView
      authMode="supabase"
      familyEnabled={familyEnabled}
      initialError={initialError}
      clearExistingSession={auth.status === "denied"}
    />
  );
}
