import type { NextRequest } from "next/server";
import type { StaffAuthResolution } from "../auth/server-auth";
import {
  authorizeAdminJsonPost,
  DATE_RE,
  jsonNoStore,
  mapPostgresError,
  UUID_RE,
  type AdminRpcClient,
} from "./admin-route-guard";

export type AdminEnrollmentHandlerDeps = {
  createClient?: () => Promise<AdminRpcClient>;
  resolveStaff?: (client: AdminRpcClient) => Promise<StaffAuthResolution>;
  checkOrigin?: (req: NextRequest) => boolean;
  getMode?: () => "demo" | "supabase";
};

export async function handleAdminEnrollmentPost(request: NextRequest, deps?: AdminEnrollmentHandlerDeps) {
  const guard = await authorizeAdminJsonPost(request, deps);
  if (!guard.ok) return guard.response;

  const { staff, supabase, body } = guard;
  const action = typeof body.action === "string" ? body.action.trim() : "";
  const schoolId = staff.schoolId;

  if (action === "transfer") {
    const fromEnrollmentId = typeof body.fromEnrollmentId === "string" ? body.fromEnrollmentId.trim() : "";
    const toClassId = typeof body.toClassId === "string" ? body.toClassId.trim() : "";
    const newRollNumber = typeof body.newRollNumber === "string" ? body.newRollNumber.trim() : "";
    const effectiveDate = typeof body.effectiveDate === "string" ? body.effectiveDate.trim() : "";
    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const carryTransport = Boolean(body.carryTransport);

    if (
      !UUID_RE.test(fromEnrollmentId) ||
      !UUID_RE.test(toClassId) ||
      !UUID_RE.test(requestId) ||
      !DATE_RE.test(effectiveDate) ||
      !newRollNumber ||
      newRollNumber.length > 40 ||
      reason.length > 500
    ) {
      return jsonNoStore({ error: "Invalid transfer details." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_transfer_enrollment", {
      p_school_id: schoolId,
      p_from_enrollment_id: fromEnrollmentId,
      p_to_class_id: toClassId,
      p_new_roll_number: newRollNumber,
      p_effective_date: effectiveDate,
      p_request_id: requestId,
      p_reason: reason,
      p_carry_transport: carryTransport,
    });

    if (error || !data) {
      const mapped = mapPostgresError(error, "Could not transfer pupil enrolment.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, enrollmentId: data });
  }

  if (action === "promote") {
    const fromEnrollmentId = typeof body.fromEnrollmentId === "string" ? body.fromEnrollmentId.trim() : "";
    const toAcademicYearId = typeof body.toAcademicYearId === "string" ? body.toAcademicYearId.trim() : "";
    const toClassId = typeof body.toClassId === "string" ? body.toClassId.trim() : "";
    const newRollNumber = typeof body.newRollNumber === "string" ? body.newRollNumber.trim() : "";
    const effectiveDate = typeof body.effectiveDate === "string" ? body.effectiveDate.trim() : "";
    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    if (
      !UUID_RE.test(fromEnrollmentId) ||
      !UUID_RE.test(toAcademicYearId) ||
      !UUID_RE.test(toClassId) ||
      !UUID_RE.test(requestId) ||
      !DATE_RE.test(effectiveDate) ||
      !newRollNumber ||
      newRollNumber.length > 40 ||
      reason.length > 500
    ) {
      return jsonNoStore({ error: "Invalid promotion details." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_promote_enrollment", {
      p_school_id: schoolId,
      p_from_enrollment_id: fromEnrollmentId,
      p_to_academic_year_id: toAcademicYearId,
      p_to_class_id: toClassId,
      p_new_roll_number: newRollNumber,
      p_effective_date: effectiveDate,
      p_request_id: requestId,
      p_reason: reason,
    });

    if (error || !data) {
      const mapped = mapPostgresError(error, "Could not promote pupil enrolment.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, enrollmentId: data });
  }

  if (action === "complete") {
    const fromEnrollmentId = typeof body.fromEnrollmentId === "string" ? body.fromEnrollmentId.trim() : "";
    const effectiveDate = typeof body.effectiveDate === "string" ? body.effectiveDate.trim() : "";
    const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
    const markGraduated = Boolean(body.markGraduated);
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    if (!UUID_RE.test(fromEnrollmentId) || !UUID_RE.test(requestId) || !DATE_RE.test(effectiveDate) || reason.length > 500) {
      return jsonNoStore({ error: "Invalid completion details." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_complete_enrollment", {
      p_school_id: schoolId,
      p_from_enrollment_id: fromEnrollmentId,
      p_effective_date: effectiveDate,
      p_mark_graduated: markGraduated,
      p_request_id: requestId,
      p_reason: reason,
    });

    if (error || data !== true) {
      const mapped = mapPostgresError(error, "Could not complete enrolment.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true });
  }

  if (action === "create_year") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const startDate = typeof body.startDate === "string" ? body.startDate.trim() : "";
    const endDate = typeof body.endDate === "string" ? body.endDate.trim() : "";
    const makeCurrent = Boolean(body.makeCurrent);

    if (!name || name.length > 80 || !DATE_RE.test(startDate) || !DATE_RE.test(endDate) || endDate <= startDate) {
      return jsonNoStore({ error: "Invalid academic year details." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_create_academic_year", {
      p_school_id: schoolId,
      p_name: name,
      p_start_date: startDate,
      p_end_date: endDate,
      p_make_current: makeCurrent,
    });

    if (error || !data) {
      const mapped = mapPostgresError(error, "Could not create academic year.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, academicYearId: data });
  }

  if (action === "set_current_year") {
    const academicYearId = typeof body.academicYearId === "string" ? body.academicYearId.trim() : "";
    if (!UUID_RE.test(academicYearId)) {
      return jsonNoStore({ error: "Valid academicYearId is required." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_set_current_academic_year", {
      p_school_id: schoolId,
      p_academic_year_id: academicYearId,
    });

    if (error || data !== true) {
      const mapped = mapPostgresError(error, "Could not switch current academic year.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, academicYearId });
  }

  if (action === "create_class") {
    const academicYearId = typeof body.academicYearId === "string" ? body.academicYearId.trim() : "";
    const gradeCode = typeof body.gradeCode === "string" ? body.gradeCode.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const subjectFocus = typeof body.subjectFocus === "string" ? body.subjectFocus.trim() : "";

    if (!UUID_RE.test(academicYearId) || !gradeCode || gradeCode.length > 40 || !name || name.length > 120 || subjectFocus.length > 200) {
      return jsonNoStore({ error: "Invalid class details." }, 400);
    }

    const { data, error } = await supabase.rpc("admin_create_class", {
      p_school_id: schoolId,
      p_academic_year_id: academicYearId,
      p_grade_code: gradeCode,
      p_name: name,
      p_subject_focus: subjectFocus,
    });

    if (error || !data) {
      const mapped = mapPostgresError(error, "Could not create class.");
      return jsonNoStore({ error: mapped.error }, mapped.status);
    }

    return jsonNoStore({ ok: true, classId: data });
  }

  return jsonNoStore({ error: "Unsupported enrolment action." }, 400);
}
