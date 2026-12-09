import type { NextRequest } from "next/server";
import { authorizeStaffRequest, jsonNoStore, type StaffGuardDeps } from "./admin-route-guard";
import { handleAdminStaffPost, type AdminStaffHandlerDeps } from "./admin-staff-handler";
import { handleAdminEnrollmentPost } from "./admin-enrollment-handler";
import { loadAdminAcademicManagement, loadLiveAcademics } from "./live-academics";
import type { createSupabaseServerClient } from "../supabase/server";

const STAFF_ACTIONS = new Set([
  "provision",
  "set_active",
  "assign_class",
  "remove_assignment",
  "issue_staff_invite",
  "revoke_staff_invite",
]);

const ENROLLMENT_ACTIONS = new Set([
  "transfer",
  "promote",
  "complete",
  "create_year",
  "set_current_year",
  "create_class",
]);

export async function handleV1RosterGet(request: NextRequest, deps?: StaffGuardDeps) {
  const guard = await authorizeStaffRequest(request, { requireAdminAal2: false, parseBody: false }, deps);
  if (!guard.ok) return guard.response;

  const { staff, supabase } = guard;
  const client = supabase as unknown as Awaited<ReturnType<typeof createSupabaseServerClient>>;
  const academics = await loadLiveAcademics(staff, client);
  if (academics.status !== "ready") {
    return jsonNoStore({ error: "Roster records unavailable." }, 503);
  }

  const adminManagement =
    staff.role === "school_admin" && staff.aal === "aal2"
      ? await loadAdminAcademicManagement(staff, client)
      : null;

  return jsonNoStore({
    ok: true,
    schoolId: staff.schoolId,
    role: staff.role,
    academics: academics.data,
    adminManagement: adminManagement?.status === "ready" ? adminManagement.data : null,
  });
}

export async function handleV1RosterPost(request: NextRequest, deps?: AdminStaffHandlerDeps) {
  let action = "";
  try {
    const cloned = request.clone();
    const parsed = (await cloned.json()) as { action?: unknown };
    action = typeof parsed?.action === "string" ? parsed.action.trim() : "";
  } catch {
    return jsonNoStore({ error: "Malformed JSON request." }, 400);
  }

  if (STAFF_ACTIONS.has(action)) {
    return handleAdminStaffPost(request, deps);
  }
  if (ENROLLMENT_ACTIONS.has(action)) {
    return handleAdminEnrollmentPost(request, deps);
  }

  const guard = await authorizeStaffRequest(request, { requireAdminAal2: true, parseBody: false }, deps);
  if (!guard.ok) return guard.response;
  return jsonNoStore({ error: "Unsupported roster action." }, 400);
}
