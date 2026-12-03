import Link from "next/link";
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
    return <ServiceUnavailableView retryHref="/student" />;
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

  const targetHref = auth.status === "authorized" && auth.staff.role === "school_admin"
    ? "/management"
    : "/teacher";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F6FA] p-6">
      <section className="w-full max-w-md rounded-[28px] border border-slate-200 bg-white p-7 shadow-sm">
        <h1 className="text-xl font-medium tracking-tight text-[#0F172A]">
          Family &amp; Student Portal Unavailable
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
          Live family authentication and student views are deferred to Phase 6. Students do not
          have independent login credentials in V1.
        </p>
        <div className="mt-5 flex items-center gap-3">
          <Link
            href={targetHref}
            className="rounded-full bg-[#18181B] px-4 py-2 text-xs font-medium text-white"
          >
            Return to Staff Workspace
          </Link>
        </div>
      </section>
    </main>
  );
}
