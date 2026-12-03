import { createSupabaseServerClient } from "../supabase/server";
import { getAuthMode, type ClassioAuthMode } from "../supabase/config";

export interface AuthenticatedStaffContext {
  userId: string;
  email: string | null;
  schoolId: string;
  schoolName: string;
  schoolCode: string;
  staffId: string;
  fullName: string;
  title: string;
  role: "school_admin" | "teacher";
  aal: "aal1" | "aal2";
}

export type StaffAuthResolution =
  | { status: "demo" }
  | { status: "unauthenticated" }
  | { status: "service_unavailable" }
  | { status: "mfa_required"; staff: AuthenticatedStaffContext }
  | { status: "authorized"; staff: AuthenticatedStaffContext }
  | {
      status: "denied";
      reason:
        | "family_unavailable"
        | "inactive_or_missing_staff"
        | "suspended_school"
        | "mfa_db_check_failed";
    };

export function getResolvedAuthMode(): ClassioAuthMode {
  return getAuthMode();
}

function isTransientAuthError(error: { name?: string; status?: number; message?: string } | null): boolean {
  if (!error) return false;
  if (error.name === "AuthRetryableFetchError") return true;
  if (typeof error.status === "number") {
    if (error.status === 0 || error.status >= 500) return true;
    if (error.status === 400 || error.status === 401 || error.status === 403) return false;
  }
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("fetch") || msg.includes("network") || msg.includes("timeout");
}

type ServerSupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * Centralized server-side staff identity & authorization resolver.
 * - Distinguishes temporary infrastructure/DB errors (service_unavailable) from
 *   unauthenticated sessions and denied records.
 * - Separates AAL1 identity resolution from AAL2 administrative authorization.
 * - Never trusts client-selected roles.
 */
export async function resolveAuthenticatedStaff(
  clientOverride?: ServerSupabaseClient
): Promise<StaffAuthResolution> {
  let mode: ClassioAuthMode;
  try {
    mode = getAuthMode();
  } catch {
    return { status: "service_unavailable" };
  }

  if (mode === "demo") {
    return { status: "demo" };
  }

  let supabase: ServerSupabaseClient;
  try {
    supabase = clientOverride ?? (await createSupabaseServerClient());
  } catch {
    return { status: "service_unavailable" };
  }

  let userResult: Awaited<ReturnType<ServerSupabaseClient["auth"]["getUser"]>>;
  try {
    userResult = await supabase.auth.getUser();
  } catch {
    return { status: "service_unavailable" };
  }

  const {
    data: { user },
    error: userError,
  } = userResult;

  if (userError) {
    if (isTransientAuthError(userError)) {
      return { status: "service_unavailable" };
    }
    return { status: "unauthenticated" };
  }

  if (!user) {
    return { status: "unauthenticated" };
  }

  // 1. Resolve user_profiles (allowed at AAL1 via "User reads own profile" RLS)
  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("id, school_id, role, full_name, email, status")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return { status: "service_unavailable" };
  }

  if (!profile || profile.status !== "active") {
    return { status: "denied", reason: "inactive_or_missing_staff" };
  }

  if (profile.role === "family") {
    return { status: "denied", reason: "family_unavailable" };
  }

  if (profile.role !== "school_admin" && profile.role !== "teacher") {
    return { status: "denied", reason: "inactive_or_missing_staff" };
  }

  // 2. Resolve school_staff & schools (allowed at AAL1 via own-staff & active-school RLS)
  const [{ data: staff, error: staffError }, { data: school, error: schoolError }] =
    await Promise.all([
      supabase
        .from("school_staff")
        .select("id, school_id, user_id, staff_role, full_name, title, is_active")
        .eq("school_id", profile.school_id)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("schools")
        .select("id, name, code, status")
        .eq("id", profile.school_id)
        .maybeSingle(),
    ]);

  if (schoolError || staffError) {
    return { status: "service_unavailable" };
  }

  if (!school || school.status !== "active") {
    return { status: "denied", reason: "suspended_school" };
  }

  if (!staff || !staff.is_active || staff.staff_role !== profile.role) {
    return { status: "denied", reason: "inactive_or_missing_staff" };
  }

  // 3. Check MFA Assurance Level
  const { data: aalData, error: aalError } =
    await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError) {
    return { status: "service_unavailable" };
  }

  const currentAal: "aal1" | "aal2" =
    aalData?.currentLevel === "aal2" ? "aal2" : "aal1";

  const context: AuthenticatedStaffContext = {
    userId: user.id,
    email: user.email ?? profile.email ?? null,
    schoolId: school.id,
    schoolName: school.name,
    schoolCode: school.code,
    staffId: staff.id,
    fullName: staff.full_name || profile.full_name,
    title: staff.title,
    role: profile.role,
    aal: currentAal,
  };

  if (profile.role === "school_admin") {
    // Do not require is_school_admin() before MFA because the DB helper requires AAL2.
    if (currentAal !== "aal2") {
      return { status: "mfa_required", staff: context };
    }

    const { data: isDbAdmin, error: rpcError } = await supabase.rpc(
      "is_school_admin",
      { p_school_id: school.id }
    );
    if (rpcError) {
      return { status: "service_unavailable" };
    }
    if (isDbAdmin !== true) {
      return { status: "denied", reason: "mfa_db_check_failed" };
    }
  }

  return { status: "authorized", staff: context };
}
