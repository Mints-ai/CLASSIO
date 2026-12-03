import { redirect } from "next/navigation";
import { getAuthMode } from "../../lib/supabase/config";
import { resolveAuthenticatedStaff } from "../../lib/auth/server-auth";
import TeacherClient from "./teacher-client";
import { ServiceUnavailableView } from "../components/shared/ServiceUnavailableView";

export const dynamic = "force-dynamic";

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

  return <TeacherClient authMode="supabase" staff={auth.staff} />;
}
