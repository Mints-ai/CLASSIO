import { redirect } from "next/navigation";
import { getAuthMode } from "../../lib/supabase/config";
import { resolveAuthenticatedStaff } from "../../lib/auth/server-auth";
import DemoStudentPage from "./demo-student-page";
import { ServiceUnavailableView } from "../components/shared/ServiceUnavailableView";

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
  if (auth.status === "denied") {
    redirect(`/login?error=${encodeURIComponent(auth.reason)}`);
  }

  redirect("/login?error=family_unavailable");
}
