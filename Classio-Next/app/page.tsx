import { redirect } from "next/navigation";
import { getAuthMode } from "../lib/supabase/config";
import { resolveAuthenticatedStaff } from "../lib/auth/server-auth";
import AuthGate from "./auth-gate";
import { ServiceUnavailableView } from "./components/shared/ServiceUnavailableView";

export const dynamic = "force-dynamic";

export default async function Home() {
  const mode = getAuthMode();

  if (mode === "demo") {
    return <AuthGate />;
  }

  const auth = await resolveAuthenticatedStaff();

  if (auth.status === "service_unavailable") {
    return <ServiceUnavailableView retryHref="/" />;
  }

  if (auth.status === "unauthenticated") {
    redirect("/login");
  }
  if(auth.status==="denied"&&auth.reason==="family_unavailable")redirect("/student");
  if (auth.status === "denied") {
    redirect(`/login?error=${encodeURIComponent(auth.reason)}`);
  }
  if (auth.status === "mfa_required") {
    redirect("/mfa");
  }

  if (auth.status === "authorized") {
    redirect(auth.staff.role === "school_admin" ? "/management" : "/teacher");
  }

  redirect("/login");
}
