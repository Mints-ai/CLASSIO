import { redirect } from "next/navigation";
import { resolveAuthenticatedStaff } from "../../lib/auth/server-auth";
import MfaClient from "./mfa-client";
import { ServiceUnavailableView } from "../components/shared/ServiceUnavailableView";

export const dynamic = "force-dynamic";

export default async function MfaPage() {
  const auth = await resolveAuthenticatedStaff();

  if (auth.status === "demo") {
    redirect("/");
  }
  if (auth.status === "service_unavailable") {
    return <ServiceUnavailableView retryHref="/mfa" />;
  }
  if (auth.status === "unauthenticated") {
    redirect("/login");
  }
  if (auth.status === "denied") {
    redirect(`/login?error=${encodeURIComponent(auth.reason)}`);
  }
  if (auth.status === "authorized") {
    redirect(auth.staff.role === "school_admin" ? "/management" : "/teacher");
  }

  return <MfaClient staff={auth.staff} />;
}
