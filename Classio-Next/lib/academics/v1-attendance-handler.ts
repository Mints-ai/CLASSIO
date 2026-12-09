import type { NextRequest } from "next/server";
import {
  authorizeStaffRequest,
  DATE_RE,
  jsonNoStore,
  mapPostgresError,
  UUID_RE,
  verifySchoolClassAuthorization,
  type StaffGuardDeps,
} from "./admin-route-guard";
import { schoolAttendanceDate } from "./attendance-date";

const VALID_STATUSES = new Set(["present", "absent", "not_marked"]);

export type V1AttendanceDeps = StaffGuardDeps & {
  getSchoolToday?: () => string;
  verifyClass?: typeof verifySchoolClassAuthorization;
};

export async function handleV1AttendanceGet(request: NextRequest, deps?: V1AttendanceDeps) {
  const guard = await authorizeStaffRequest(request, { requireAdminAal2: false, parseBody: false }, deps);
  if (!guard.ok) return guard.response;

  const { staff, supabase } = guard;
  const classId = request.nextUrl.searchParams.get("classId")?.trim() ?? "";
  const today = deps?.getSchoolToday ? deps.getSchoolToday() : schoolAttendanceDate();
  const date = request.nextUrl.searchParams.get("date")?.trim() || today;

  if (!UUID_RE.test(classId)) {
    return jsonNoStore({ error: "Valid classId query parameter is required." }, 400);
  }
  if (!DATE_RE.test(date)) {
    return jsonNoStore({ error: "Valid YYYY-MM-DD date is required." }, 400);
  }
  if (staff.role === "teacher" && date !== today) {
    return jsonNoStore({ error: "Teachers can only view today's attendance register." }, 403);
  }

  const classAuth = deps?.verifyClass
    ? await deps.verifyClass(supabase, staff, classId)
    : await verifySchoolClassAuthorization(supabase, staff, classId);

  if (!classAuth.ok) {
    return jsonNoStore({ error: classAuth.error }, classAuth.status);
  }

  const { data, error } = await supabase.rpc("get_class_attendance_state", {
    p_school_id: staff.schoolId,
    p_class_id: classId,
    p_attendance_date: date,
  });

  if (error || !data) {
    const mapped = mapPostgresError(error, "Could not load attendance register.");
    return jsonNoStore({ error: mapped.error }, mapped.status);
  }

  return jsonNoStore({
    ok: true,
    schoolId: staff.schoolId,
    classId,
    date,
    today,
    ...(data as Record<string, unknown>),
  });
}

export async function handleV1AttendancePost(request: NextRequest, deps?: V1AttendanceDeps) {
  const guard = await authorizeStaffRequest(request, { requireAdminAal2: false, parseBody: true }, deps);
  if (!guard.ok) return guard.response;

  const { staff, supabase, body } = guard;
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const classId = typeof body.classId === "string" ? body.classId.trim() : "";
  const date = typeof body.date === "string" ? body.date.trim() : "";
  const today = deps?.getSchoolToday ? deps.getSchoolToday() : schoolAttendanceDate();

  if (!UUID_RE.test(classId) || !DATE_RE.test(date)) {
    return jsonNoStore({ error: "Valid classId and YYYY-MM-DD date are required." }, 400);
  }
  if (date !== today) {
    return jsonNoStore({ error: "Live attendance writes apply only to today in India time." }, 400);
  }

  const classAuth = deps?.verifyClass
    ? await deps.verifyClass(supabase, staff, classId)
    : await verifySchoolClassAuthorization(supabase, staff, classId);

  if (!classAuth.ok) {
    return jsonNoStore({ error: classAuth.error }, classAuth.status);
  }

  if (action === "save_draft" || action === "reconcile_draft") {
    const baseVersion = typeof body.baseVersion === "number" ? Math.trunc(body.baseVersion) : -1;
    const rawMarks = Array.isArray(body.marks) ? body.marks : null;
    if (!rawMarks || rawMarks.length > 500 || baseVersion < 0) {
      return jsonNoStore({ error: "Valid baseVersion and draft marks array are required." }, 400);
    }

    const marks: { enrollment_id: string; status: string }[] = [];
    for (const item of rawMarks) {
      const rec = item as { enrollment_id?: unknown; status?: unknown } | null;
      const eid = typeof rec?.enrollment_id === "string" ? rec.enrollment_id.trim() : "";
      const st = typeof rec?.status === "string" ? rec.status.trim() : "";
      if (!UUID_RE.test(eid) || !VALID_STATUSES.has(st)) {
        return jsonNoStore({ error: "Invalid draft mark entry." }, 400);
      }
      marks.push({ enrollment_id: eid, status: st });
    }

    const { data, error } = await supabase.rpc("save_class_attendance_draft", {
      p_school_id: staff.schoolId,
      p_class_id: classId,
      p_attendance_date: date,
      p_base_version: baseVersion,
      p_marks: marks,
      p_reconcile: action === "reconcile_draft",
    });

    if (error || !data) {
      const mapped = mapPostgresError(error, "Could not save attendance draft.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({
      ok: true,
      updatedAt: data,
      reconciled: action === "reconcile_draft",
    });
  }

  if (action === "discard_draft") {
    const { data, error } = await supabase.rpc("discard_class_attendance_draft", {
      p_school_id: staff.schoolId,
      p_class_id: classId,
      p_attendance_date: date,
    });

    if (error) {
      const mapped = mapPostgresError(error, "Could not discard attendance draft.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, discarded: Boolean(data) });
  }

  if (action === "save_register") {
    const expectedVersion = typeof body.expectedVersion === "number" ? Math.trunc(body.expectedVersion) : -1;
    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const rawEntries = Array.isArray(body.entries) ? body.entries : null;

    if (expectedVersion < 0 || !UUID_RE.test(requestId) || !rawEntries || rawEntries.length === 0 || rawEntries.length > 500 || reason.length > 300) {
      return jsonNoStore({ error: "Valid expectedVersion, requestId, and non-empty register entries are required." }, 400);
    }

    const entries: { enrollment_id: string; status: string }[] = [];
    for (const item of rawEntries) {
      const rec = item as { enrollment_id?: unknown; status?: unknown } | null;
      const eid = typeof rec?.enrollment_id === "string" ? rec.enrollment_id.trim() : "";
      const st = typeof rec?.status === "string" ? rec.status.trim() : "";
      if (!UUID_RE.test(eid) || !VALID_STATUSES.has(st)) {
        return jsonNoStore({ error: "Invalid register entry." }, 400);
      }
      entries.push({ enrollment_id: eid, status: st });
    }

    const { data, error } = await supabase.rpc("save_class_attendance_register", {
      p_school_id: staff.schoolId,
      p_class_id: classId,
      p_attendance_date: date,
      p_expected_version: expectedVersion,
      p_entries: entries,
      p_request_id: requestId,
      p_reason: reason,
    });

    if (error || !data) {
      const mapped = mapPostgresError(error, "Could not save class attendance register.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, ...(data as Record<string, unknown>) });
  }

  return jsonNoStore({ error: "Unsupported attendance action." }, 400);
}
