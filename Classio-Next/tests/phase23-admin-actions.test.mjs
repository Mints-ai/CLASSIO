import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server.js";
import { handleAdminStaffPost } from "../lib/academics/admin-staff-handler.ts";
import { handleAdminEnrollmentPost } from "../lib/academics/admin-enrollment-handler.ts";
import { loadAdminAcademicManagement } from "../lib/academics/live-academics.ts";

const SCHOOL_ID = "aaaaaaaa-0000-0000-0000-000000000001";
const OTHER_SCHOOL_ID = "bbbbbbbb-0000-0000-0000-000000000002";
const YEAR_ID = "aa202600-0000-0000-0000-000000000002";
const CLASS_ID = "ac202600-0000-0000-0000-000000000001";
const STAFF_ID = "a1111111-0000-0000-0000-000000000002";
const ENROLLMENT_ID = "e1111111-0000-0000-0000-000000000001";
const REQ_ID = "f1111111-0000-0000-0000-000000000099";

const ADMIN_STAFF = {
  userId: "10000000-0000-0000-0000-000000000001",
  email: "admin1@sunrise.example.edu",
  schoolId: SCHOOL_ID,
  schoolName: "Sunrise Public School",
  schoolCode: "SUNRISE-01",
  staffId: "a1111111-0000-0000-0000-000000000001",
  fullName: "Dr. Kavita Rao",
  title: "Principal",
  role: "school_admin",
  aal: "aal2",
};

function makeReq(path, body, { origin = "https://classio.local", host = "classio.local" } = {}) {
  return new NextRequest(`https://${host}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      host,
    },
    body: JSON.stringify(body),
  });
}

describe("Phase 2 Admin Staff API Handler", () => {
  it("rejects cross-origin, demo mode, unauthenticated, AAL1 admin, teacher, and foreign schoolId", async () => {
    let rpcCalls = 0;
    const baseDeps = {
      createClient: async () => ({
        rpc: async () => {
          rpcCalls += 1;
          return { data: null, error: null };
        },
      }),
      getMode: () => "supabase",
      getAuthAdminBridge: () => null,
    };

    const crossOrigin = await handleAdminStaffPost(
      makeReq("/api/admin/staff", { action: "provision" }, { origin: "https://evil.example" }),
      { ...baseDeps, checkOrigin: () => false, resolveStaff: async () => ({ status: "authorized", staff: ADMIN_STAFF }) }
    );
    assert.equal(crossOrigin.status, 403);
    assert.match(crossOrigin.headers.get("cache-control") ?? "", /no-store/);

    const demoRes = await handleAdminStaffPost(makeReq("/api/admin/staff", { action: "provision" }), {
      ...baseDeps,
      checkOrigin: () => true,
      getMode: () => "demo",
      resolveStaff: async () => ({ status: "demo" }),
    });
    assert.equal(demoRes.status, 403);

    const unauthRes = await handleAdminStaffPost(makeReq("/api/admin/staff", { action: "provision" }), {
      ...baseDeps,
      checkOrigin: () => true,
      resolveStaff: async () => ({ status: "unauthenticated" }),
    });
    assert.equal(unauthRes.status, 401);

    const mfaRes = await handleAdminStaffPost(makeReq("/api/admin/staff", { action: "provision" }), {
      ...baseDeps,
      checkOrigin: () => true,
      resolveStaff: async () => ({ status: "mfa_required", staff: { ...ADMIN_STAFF, aal: "aal1" } }),
    });
    assert.equal(mfaRes.status, 403);

    const teacherRes = await handleAdminStaffPost(makeReq("/api/admin/staff", { action: "provision" }), {
      ...baseDeps,
      checkOrigin: () => true,
      resolveStaff: async () => ({ status: "authorized", staff: { ...ADMIN_STAFF, role: "teacher", aal: "aal1" } }),
    });
    assert.equal(teacherRes.status, 403);

    const foreignRes = await handleAdminStaffPost(
      makeReq("/api/admin/staff", { action: "set_active", schoolId: OTHER_SCHOOL_ID, staffId: STAFF_ID, isActive: false }),
      {
        ...baseDeps,
        checkOrigin: () => true,
        resolveStaff: async () => ({ status: "authorized", staff: ADMIN_STAFF }),
      }
    );
    assert.equal(foreignRes.status, 403);
    assert.equal(rpcCalls, 0);
  });

  it("enforces invite-only staff provisioning (rejecting direct linking) and maps assignment conflict", async () => {
    const calls = [];
    const deps = {
      checkOrigin: () => true,
      getMode: () => "supabase",
      resolveStaff: async () => ({ status: "authorized", staff: ADMIN_STAFF }),
      createClient: async () => ({
        rpc: async (fn, args) => {
          calls.push({ fn, args });
          if (fn === "admin_provision_staff") {
            return {
              data: [
                {
                  staff_id: STAFF_ID,
                  user_id: null,
                  staff_role: args.p_staff_role,
                  full_name: args.p_full_name,
                  email: args.p_email,
                  title: args.p_title,
                  is_active: true,
                  linked: false,
                },
              ],
              error: null,
            };
          }
          if (fn === "admin_issue_staff_invitation") {
            return { data: "inv-1", error: null };
          }
          if (fn === "admin_assign_teacher_class") {
            return { data: "assign-1", error: null };
          }
          if (fn === "admin_remove_teacher_class") {
            return { data: null, error: { code: "23503", message: "Timetable period exists" } };
          }
          return { data: true, error: null };
        },
      }),
    };

    const directLinkRejected = await handleAdminStaffPost(
      makeReq("/api/admin/staff", {
        action: "provision",
        email: "New.Teacher@Sunrise.Example.Edu",
        fullName: "Ms. Sunita Das",
        staffRole: "teacher",
        userId: "10000000-0000-0000-0000-000000000099",
      }),
      deps
    );
    assert.equal(directLinkRejected.status, 400);
    assert.equal(calls.length, 0);

    const tempPasswordRejected = await handleAdminStaffPost(
      makeReq("/api/admin/staff", {
        action: "provision",
        email: "New.Teacher@Sunrise.Example.Edu",
        fullName: "Ms. Sunita Das",
        staffRole: "teacher",
        temporaryPassword: "password1234",
      }),
      deps
    );
    assert.equal(tempPasswordRejected.status, 400);
    assert.equal(calls.length, 0);

    const provRes = await handleAdminStaffPost(
      makeReq("/api/admin/staff", {
        action: "provision",
        email: "New.Teacher@Sunrise.Example.Edu",
        fullName: "Ms. Sunita Das",
        staffRole: "teacher",
        title: "Class 4B",
        tokenHash: "a".repeat(64),
      }),
      deps
    );
    assert.equal(provRes.status, 200);
    const provBody = await provRes.json();
    assert.equal(provBody.ok, true);
    assert.equal(provBody.authStatus, "invited");
    assert.equal(provBody.invitationId, "inv-1");
    assert.equal(calls[0].fn, "admin_provision_staff");
    assert.equal(calls[0].args.p_school_id, SCHOOL_ID);
    assert.equal(calls[0].args.p_email, "new.teacher@sunrise.example.edu");
    assert.equal(calls[0].args.p_user_id, null);
    assert.equal(calls[1].fn, "admin_issue_staff_invitation");

    const assignRes = await handleAdminStaffPost(
      makeReq("/api/admin/staff", {
        action: "assign_class",
        academicYearId: YEAR_ID,
        classId: CLASS_ID,
        staffId: STAFF_ID,
        isPrimary: true,
      }),
      deps
    );
    assert.equal(assignRes.status, 200);

    const removeConflict = await handleAdminStaffPost(
      makeReq("/api/admin/staff", {
        action: "remove_assignment",
        academicYearId: YEAR_ID,
        classId: CLASS_ID,
        staffId: STAFF_ID,
      }),
      deps
    );
    assert.equal(removeConflict.status, 409);
  });
});

describe("Phase 3 Admin Enrolment API Handler & Loader", () => {
  it("validates payload, passes server schoolId, and maps stale 40001 transitions to 409", async () => {
    const calls = [];
    let failStale = false;
    const deps = {
      checkOrigin: () => true,
      getMode: () => "supabase",
      resolveStaff: async () => ({ status: "authorized", staff: ADMIN_STAFF }),
      createClient: async () => ({
        rpc: async (fn, args) => {
          calls.push({ fn, args });
          if (failStale) return { data: null, error: { code: "40001", message: "Source enrolment is no longer active" } };
          return { data: "new-enr-id", error: null };
        },
      }),
    };

    const badDate = await handleAdminEnrollmentPost(
      makeReq("/api/admin/enrollments", {
        action: "transfer",
        fromEnrollmentId: ENROLLMENT_ID,
        toClassId: CLASS_ID,
        newRollNumber: "10",
        effectiveDate: "invalid-date",
        requestId: REQ_ID,
      }),
      deps
    );
    assert.equal(badDate.status, 400);

    const okTransfer = await handleAdminEnrollmentPost(
      makeReq("/api/admin/enrollments", {
        action: "transfer",
        fromEnrollmentId: ENROLLMENT_ID,
        toClassId: CLASS_ID,
        newRollNumber: "10",
        effectiveDate: "2026-12-09",
        requestId: REQ_ID,
        carryTransport: true,
      }),
      deps
    );
    assert.equal(okTransfer.status, 200);
    assert.equal(calls[0].fn, "admin_transfer_enrollment");
    assert.equal(calls[0].args.p_school_id, SCHOOL_ID);
    assert.equal(calls[0].args.p_request_id, REQ_ID);

    failStale = true;
    const staleRes = await handleAdminEnrollmentPost(
      makeReq("/api/admin/enrollments", {
        action: "promote",
        fromEnrollmentId: ENROLLMENT_ID,
        toAcademicYearId: YEAR_ID,
        toClassId: CLASS_ID,
        newRollNumber: "02",
        effectiveDate: "2026-12-09",
        requestId: REQ_ID,
      }),
      deps
    );
    assert.equal(staleRes.status, 409);
  });

  it("loadAdminAcademicManagement blocks AAL1/teachers and loads school-scoped multi-year data for AAL2 admin", async () => {
    const blockedTeacher = await loadAdminAcademicManagement({ ...ADMIN_STAFF, role: "teacher", aal: "aal1" });
    assert.deepEqual(blockedTeacher, { status: "unavailable" });
    const blockedAal1 = await loadAdminAcademicManagement({ ...ADMIN_STAFF, aal: "aal1" });
    assert.deepEqual(blockedAal1, { status: "unavailable" });

    const tables = {
      academic_years: [{ id: YEAR_ID, school_id: SCHOOL_ID, name: "2026-2027", start_date: "2026-06-01", end_date: "2027-04-30", is_current: true }],
      classes: [{ id: CLASS_ID, school_id: SCHOOL_ID, academic_year_id: YEAR_ID, grade_code: "4A", name: "Class 4A", subject_focus: "Maths" }],
      teacher_class_assignments: [{ id: "a1", school_id: SCHOOL_ID, academic_year_id: YEAR_ID, class_id: CLASS_ID, staff_id: STAFF_ID, is_primary: true }],
      school_staff: [{ id: STAFF_ID, school_id: SCHOOL_ID, user_id: null, staff_role: "teacher", full_name: "Ms. Meera", email: "m@sunrise.edu", title: "4A", is_active: true }],
      student_enrollments: [{ id: ENROLLMENT_ID, school_id: SCHOOL_ID, student_id: "st-1", academic_year_id: YEAR_ID, class_id: CLASS_ID, roll_number: "04", status: "active", enrolled_at: "2026-06-01", ended_at: null }],
      students: [{ id: "st-1", school_id: SCHOOL_ID, full_name: "Anaya Nair", admission_code: "CLASS-401", status: "active" }],
      enrollment_transitions: [],
    };
    const mockDb = {
      from(name) {
        let rows = [...(tables[name] ?? [])];
        const chain = {
          select() { return chain; },
          eq(k, v) { rows = rows.filter((r) => r[k] === v); return chain; },
          order() { return chain; },
          range(s, e) { rows = rows.slice(s, e + 1); return chain; },
          then(resolve) { return Promise.resolve({ data: rows, error: null }).then(resolve); },
        };
        return chain;
      },
    };
    const res = await loadAdminAcademicManagement(ADMIN_STAFF, mockDb);
    assert.equal(res.status, "ready");
    assert.equal(res.data.years.length, 1);
    assert.equal(res.data.staff.length, 1);
    assert.equal(res.data.enrollments.length, 1);
  });
});
