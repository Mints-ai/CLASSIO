import { redirect } from "next/navigation";
import { getAuthMode } from "../../lib/supabase/config";
import {resolveLiveFamily} from "../../lib/auth/live-family";
import { resolveAuthenticatedStaff } from "../../lib/auth/server-auth";
import DemoLoginGate from "./demo-login-gate";
import LoginView from "../login-view";
import { ServiceUnavailableView } from "../components/shared/ServiceUnavailableView";

export const dynamic = "force-dynamic";

const DENIED_MESSAGES: Record<string, string> = {
  family_unavailable: "Your family account is not active or verified. Contact your school.",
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

  if(auth.status==="denied"&&auth.reason==="family_unavailable"){const family=await resolveLiveFamily();if(family.status==="ready"||family.status==="migration_required"||family.status==="unavailable")redirect("/student");}
  const errorKey = auth.status === "denied" ? auth.reason : params.error;
  const initialError = errorKey ? DENIED_MESSAGES[errorKey] ?? "Access denied." : undefined;

  return (
    <LoginView
      authMode="supabase"
      initialError={initialError}
      clearExistingSession={auth.status === "denied"}
    />
  );
}
