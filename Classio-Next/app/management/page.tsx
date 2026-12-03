import { redirect } from "next/navigation";
import { getAuthMode } from "../../lib/supabase/config";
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

  return <ManagementClient authMode="supabase" staff={auth.staff} />;
}
