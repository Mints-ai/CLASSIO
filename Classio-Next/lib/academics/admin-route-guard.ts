import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "../supabase/server";
import { getAuthMode } from "../supabase/config";
import { resolveAuthenticatedStaff, type AuthenticatedStaffContext, type StaffAuthResolution } from "../auth/server-auth";
import { sameOrigin } from "../session";

export type AdminRpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
  from?: (table: string) => unknown;
};

export function jsonNoStore(body: unknown, status = 200): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
  response.headers.set("Pragma", "no-cache");
  return response;
}

export function mapPostgresError(error: { code?: string; message?: string } | null | undefined, fallback: string) {
  const code = error?.code ?? "";
  if (code === "42501") return { status: 403, error: error?.message || "Access denied." };
  if (code === "23505") return { status: 409, error: error?.message || "Duplicate or conflicting record." };
  if (code === "23503") return { status: 409, error: error?.message || "Referenced record prevents this change." };
  if (code === "40001") return { status: 409, error: error?.message || "Record changed. Refresh and try again." };
  if (code === "22023" || code === "P0002" || code === "P0001" || code === "P0005") {
    return { status: 400, error: error?.message || "Invalid request details." };
  }
  return { status: 500, error: fallback };
}

export type StaffGuardOptions = {
  requireAdminAal2?: boolean;
  parseBody?: boolean;
  allowGet?: boolean;
};

export type StaffGuardDeps<Client extends AdminRpcClient = AdminRpcClient> = {
  createClient?: () => Promise<Client>;
  resolveStaff?: (client: Client) => Promise<StaffAuthResolution>;
  checkOrigin?: (req: NextRequest) => boolean;
  getMode?: () => "demo" | "supabase";
};

export type StaffGuardSuccess<Client extends AdminRpcClient = AdminRpcClient> = {
  ok: true;
  staff: AuthenticatedStaffContext;
  supabase: Client;
  body: Record<string, unknown>;
};

export async function authorizeStaffRequest<Client extends AdminRpcClient = AdminRpcClient>(
  request: NextRequest,
  options: StaffGuardOptions = {},
  deps?: StaffGuardDeps<Client>
): Promise<StaffGuardSuccess<Client> | { ok: false; response: NextResponse }> {
  const { requireAdminAal2 = true, parseBody = true } = options;

  if (request.method !== "GET" && request.method !== "HEAD") {
    const originOk = deps?.checkOrigin ? deps.checkOrigin(request) : sameOrigin(request);
    if (!originOk) {
      return { ok: false, response: jsonNoStore({ error: "Origin denied." }, 403) };
    }
  }

  let mode: "demo" | "supabase";
  try {
    mode = deps?.getMode ? deps.getMode() : getAuthMode();
  } catch {
    return { ok: false, response: jsonNoStore({ error: "Authentication mode is not configured." }, 503) };
  }

  if (mode !== "supabase") {
    return { ok: false, response: jsonNoStore({ error: "Live API routes are disabled in demo mode." }, 403) };
  }

  let supabase: Client;
  try {
    supabase = deps?.createClient
      ? await deps.createClient()
      : (await createSupabaseServerClient()) as unknown as Client;
  } catch {
    return { ok: false, response: jsonNoStore({ error: "Service temporarily unavailable." }, 503) };
  }

  const auth = deps?.resolveStaff
    ? await deps.resolveStaff(supabase)
    : await resolveAuthenticatedStaff(supabase as unknown as Awaited<ReturnType<typeof createSupabaseServerClient>>);

  if (auth.status === "service_unavailable") {
    return { ok: false, response: jsonNoStore({ error: "Authentication service temporarily unavailable." }, 503) };
  }
  if (auth.status === "unauthenticated") {
    return { ok: false, response: jsonNoStore({ error: "Authentication required." }, 401) };
  }
  if (auth.status === "mfa_required") {
    return { ok: false, response: jsonNoStore({ error: "Administrator MFA (AAL2) verification is required." }, 403) };
  }
  if (auth.status !== "authorized") {
    return { ok: false, response: jsonNoStore({ error: "Authorized staff access required." }, 403) };
  }

  if (requireAdminAal2 && (auth.staff.role !== "school_admin" || auth.staff.aal !== "aal2")) {
    return { ok: false, response: jsonNoStore({ error: "School administrator MFA access required." }, 403) };
  }

  if (auth.staff.role === "school_admin" && auth.staff.aal !== "aal2") {
    return { ok: false, response: jsonNoStore({ error: "Administrator MFA (AAL2) verification is required." }, 403) };
  }

  let body: Record<string, unknown> = {};
  if (parseBody && request.method !== "GET" && request.method !== "HEAD") {
    try {
      const raw = await request.text();
      if (!raw || raw.length > 65536) {
        return { ok: false, response: jsonNoStore({ error: "Invalid request payload." }, 400) };
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, response: jsonNoStore({ error: "Invalid request payload." }, 400) };
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return { ok: false, response: jsonNoStore({ error: "Malformed JSON request." }, 400) };
    }
  }

  const querySchoolId = request.nextUrl.searchParams.get("schoolId")?.trim();
  const bodySchoolId = typeof body.schoolId === "string" ? body.schoolId.trim() : "";
  if ((querySchoolId && querySchoolId !== auth.staff.schoolId) || (bodySchoolId && bodySchoolId !== auth.staff.schoolId)) {
    return { ok: false, response: jsonNoStore({ error: "School scope mismatch." }, 403) };
  }

  return { ok: true, staff: auth.staff, supabase, body };
}

export async function authorizeAdminJsonPost<Client extends AdminRpcClient = AdminRpcClient>(
  request: NextRequest,
  deps?: StaffGuardDeps<Client>
) {
  return authorizeStaffRequest<Client>(request, { requireAdminAal2: true, parseBody: true }, deps);
}

export async function verifySchoolClassAuthorization(
  supabase: AdminRpcClient,
  staff: AuthenticatedStaffContext,
  classId: string
): Promise<{ ok: true; academicYearId: string } | { ok: false; status: number; error: string }> {
  if (!UUID_RE.test(classId)) {
    return { ok: false, status: 400, error: "Valid classId is required." };
  }
  const client = supabase as unknown as Awaited<ReturnType<typeof createSupabaseServerClient>>;
  const { data: year, error: yearErr } = await client
    .from("academic_years")
    .select("id")
    .eq("school_id", staff.schoolId)
    .eq("is_current", true)
    .maybeSingle();

  if (yearErr) return { ok: false, status: 503, error: "Could not verify current academic year." };
  if (!year) return { ok: false, status: 400, error: "No current academic year is configured." };

  const { data: cls, error: clsErr } = await client
    .from("classes")
    .select("id")
    .eq("school_id", staff.schoolId)
    .eq("academic_year_id", year.id)
    .eq("id", classId)
    .maybeSingle();

  if (clsErr) return { ok: false, status: 503, error: "Could not verify class authorization." };
  if (!cls) return { ok: false, status: 403, error: "Class is not in your authorized school or current year." };

  if (staff.role === "teacher") {
    const { data: assign, error: assignErr } = await client
      .from("teacher_class_assignments")
      .select("id")
      .eq("school_id", staff.schoolId)
      .eq("academic_year_id", year.id)
      .eq("class_id", classId)
      .eq("staff_id", staff.staffId)
      .maybeSingle();

    if (assignErr) return { ok: false, status: 503, error: "Could not verify teacher class assignment." };
    if (!assign) return { ok: false, status: 403, error: "You are not assigned to this class." };
  }

  return { ok: true, academicYearId: year.id };
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
