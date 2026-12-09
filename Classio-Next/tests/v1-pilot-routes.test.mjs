import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server.js";
import { handleV1RosterGet, handleV1RosterPost } from "../lib/academics/v1-roster-handler.ts";
import { handleV1AttendanceGet, handleV1AttendancePost } from "../lib/academics/v1-attendance-handler.ts";
import { handleV1RecapsGet, handleV1RecapsPost } from "../lib/academics/v1-recaps-handler.ts";

const SCHOOL_ID = "aaaaaaaa-0000-0000-0000-000000000001";
const OTHER_SCHOOL = "bbbbbbbb-0000-0000-0000-000000000002";
const YEAR_ID = "aa202600-0000-0000-0000-000000000002";
const CLASS_ID = "ac202600-0000-0000-0000-000000000001";
const OTHER_CLASS = "ac202600-0000-0000-0000-000000000002";
const STAFF_ID = "a1111111-0000-0000-0000-000000000002";
const ENR_ID = "e1111111-0000-0000-0000-000000000001";
const POST_ID = "d1111111-0000-0000-0000-000000000011";
const REQ_ID = "f1111111-0000-0000-0000-000000000099";
const INV_ID = "e2222222-0000-0000-0000-000000000001";

const ADMIN_AAL2 = {
  userId: "u-admin",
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

const TEACHER = {
  userId: "u-teacher",
  email: "teacher1@sunrise.example.edu",
  schoolId: SCHOOL_ID,
  schoolName: "Sunrise Public School",
  schoolCode: "SUNRISE-01",
  staffId: STAFF_ID,
  fullName: "Ms. Meera Joseph",
  title: "Class 4A Teacher",
  role: "teacher",
  aal: "aal1",
};

function makePost(path, body, origin = "https://classio.local") {
  return new NextRequest(`https://classio.local${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin, host: "classio.local" },
    body: JSON.stringify(body),
  });
}

function makeGet(path) {
  return new NextRequest(`https://classio.local${path}`, {
    method: "GET",
    headers: { host: "classio.local" },
  });
}

describe("/api/v1 Two-Role Pilot Routes", () => {
  it("enforces MFA and school scope on /api/v1/roster invite and mutation actions", async () => {
    const rpcCalls = [];
    const baseDeps = {
      checkOrigin: () => true,
      getMode: () => "supabase",
      getAuthAdminBridge: () => null,
      createClient: async () => ({
        rpc: async (fn, args) => {
          rpcCalls.push({ fn, args });
          if (fn === "admin_issue_staff_invitation") return { data: INV_ID, error: null };
          if (fn === "admin_revoke_staff_invitation") return { data: true, error: null };
          return { data: true, error: null };
        },
      }),
    };

    const aal1Res = await handleV1RosterPost(
      makePost("/api/v1/roster", { action: "issue_staff_invite", staffId: STAFF_ID, tokenHash: "a".repeat(64) }),
      { ...baseDeps, resolveStaff: async () => ({ status: "mfa_required", staff: { ...ADMIN_AAL2, aal: "aal1" } }) }
    );
    assert.equal(aal1Res.status, 403);

    const teacherRes = await handleV1RosterPost(
      makePost("/api/v1/roster", { action: "issue_staff_invite", staffId: STAFF_ID, tokenHash: "a".repeat(64) }),
      { ...baseDeps, resolveStaff: async () => ({ status: "authorized", staff: TEACHER }) }
    );
    assert.equal(teacherRes.status, 403);

    const crossSchoolRes = await handleV1RosterPost(
      makePost("/api/v1/roster", { action: "issue_staff_invite", schoolId: OTHER_SCHOOL, staffId: STAFF_ID, tokenHash: "a".repeat(64) }),
      { ...baseDeps, resolveStaff: async () => ({ status: "authorized", staff: ADMIN_AAL2 }) }
    );
    assert.equal(crossSchoolRes.status, 403);
    assert.equal(rpcCalls.length, 0);

    const okIssue = await handleV1RosterPost(
      makePost("/api/v1/roster", { action: "issue_staff_invite", staffId: STAFF_ID, tokenHash: "a".repeat(64) }),
      { ...baseDeps, resolveStaff: async () => ({ status: "authorized", staff: ADMIN_AAL2 }) }
    );
    assert.equal(okIssue.status, 200);
    assert.equal(rpcCalls[0].fn, "admin_issue_staff_invitation");
    assert.equal(rpcCalls[0].args.p_school_id, SCHOOL_ID);
  });

  it("enforces class assignment, atomic version check, and retained draft on /api/v1/attendance", async () => {
    const rpcCalls = [];
    let simulateConflict = false;
    const deps = {
      checkOrigin: () => true,
      getMode: () => "supabase",
      getSchoolToday: () => "2026-12-09",
      resolveStaff: async () => ({ status: "authorized", staff: TEACHER }),
      verifyClass: async (_db, _staff, cid) =>
        cid === CLASS_ID ? { ok: true, academicYearId: YEAR_ID } : { ok: false, status: 403, error: "Not assigned" },
      createClient: async () => ({
        rpc: async (fn, args) => {
          rpcCalls.push({ fn, args });
          if (fn === "get_class_attendance_state") {
            return { data: { version: 2, last_saved_at: null, draft: null, marks: {}, corrections: [] }, error: null };
          }
          if (fn === "save_class_attendance_draft") return { data: "2026-12-09T10:00:00Z", error: null };
          if (fn === "discard_class_attendance_draft") return { data: true, error: null };
          if (fn === "save_class_attendance_register") {
            if (simulateConflict) return { data: null, error: { code: "40001", message: "Version mismatch" } };
            return { data: { version: 3, saved_count: 1, correction_count: 1, idempotent: false }, error: null };
          }
          return { data: null, error: null };
        },
      }),
    };

    const unassignedGet = await handleV1AttendanceGet(makeGet(`/api/v1/attendance?classId=${OTHER_CLASS}&date=2026-12-09`), deps);
    assert.equal(unassignedGet.status, 403);

    const pastDateGet = await handleV1AttendanceGet(makeGet(`/api/v1/attendance?classId=${CLASS_ID}&date=2026-12-08`), deps);
    assert.equal(pastDateGet.status, 403);

    const okGet = await handleV1AttendanceGet(makeGet(`/api/v1/attendance?classId=${CLASS_ID}&date=2026-12-09`), deps);
    assert.equal(okGet.status, 200);

    const unassignedPost = await handleV1AttendancePost(
      makePost("/api/v1/attendance", {
        action: "save_register",
        classId: OTHER_CLASS,
        date: "2026-12-09",
        expectedVersion: 0,
        entries: [{ enrollment_id: ENR_ID, status: "present" }],
        requestId: REQ_ID,
      }),
      deps
    );
    assert.equal(unassignedPost.status, 403);

    const okDraft = await handleV1AttendancePost(
      makePost("/api/v1/attendance", {
        action: "save_draft",
        classId: CLASS_ID,
        date: "2026-12-09",
        baseVersion: 2,
        marks: [{ enrollment_id: ENR_ID, status: "absent" }],
      }),
      deps
    );
    assert.equal(okDraft.status, 200);
    assert.equal(rpcCalls.at(-1).args.p_reconcile, false);

    const okReconcile = await handleV1AttendancePost(
      makePost("/api/v1/attendance", {
        action: "reconcile_draft",
        classId: CLASS_ID,
        date: "2026-12-09",
        baseVersion: 2,
        marks: [{ enrollment_id: ENR_ID, status: "absent" }],
      }),
      deps
    );
    assert.equal(okReconcile.status, 200);
    assert.equal(rpcCalls.at(-1).args.p_reconcile, true);

    const okDiscard = await handleV1AttendancePost(
      makePost("/api/v1/attendance", {
        action: "discard_draft",
        classId: CLASS_ID,
        date: "2026-12-09",
      }),
      deps
    );
    assert.equal(okDiscard.status, 200);
    assert.equal(rpcCalls.at(-1).fn, "discard_class_attendance_draft");

    simulateConflict = true;
    const conflictRes = await handleV1AttendancePost(
      makePost("/api/v1/attendance", {
        action: "save_register",
        classId: CLASS_ID,
        date: "2026-12-09",
        expectedVersion: 1,
        entries: [{ enrollment_id: ENR_ID, status: "absent" }],
        requestId: REQ_ID,
      }),
      deps
    );
    assert.equal(conflictRes.status, 409);

    simulateConflict = false;
    const okRegister = await handleV1AttendancePost(
      makePost("/api/v1/attendance", {
        action: "save_register",
        classId: CLASS_ID,
        date: "2026-12-09",
        expectedVersion: 2,
        entries: [{ enrollment_id: ENR_ID, status: "absent" }],
        requestId: REQ_ID,
        reason: "Gate check",
      }),
      deps
    );
    assert.equal(okRegister.status, 200);
    const body = await okRegister.json();
    assert.equal(body.version, 3);
  });

  it("enforces teacher class authorization and management AAL2 approval on /api/v1/recaps", async () => {
    const rpcCalls = [];
    const queriedTables = [];
    const makeClient = () => ({
      rpc: async (fn, args) => {
        rpcCalls.push({ fn, args });
        if (fn === "save_learning_post_idempotent") return { data: POST_ID, error: null };
        return { data: true, error: null };
      },
      from(table) {
        queriedTables.push(table);
        const q = {
          select: () => q,
          eq: () => q,
          order: () => q,
          limit: async () => ({ data: [], error: null }),
          maybeSingle: async () => ({ data: { id: YEAR_ID }, error: null }),
        };
        return q;
      },
    });

    const teacherDeps = {
      checkOrigin: () => true,
      getMode: () => "supabase",
      resolveStaff: async () => ({ status: "authorized", staff: TEACHER }),
      verifyClass: async (_db, _staff, cid) =>
        cid === CLASS_ID ? { ok: true, academicYearId: YEAR_ID } : { ok: false, status: 403, error: "Not assigned" },
      createClient: async () => makeClient(),
    };

    const schoolWideDenied = await handleV1RecapsPost(
      makePost("/api/v1/recaps", {
        action: "save_draft",
        yearId: YEAR_ID,
        classId: null,
        kind: "lesson_recap",
        title: "Recap",
        body: "Body",
        requestId: REQ_ID,
      }),
      teacherDeps
    );
    assert.equal(schoolWideDenied.status, 403);

    const selfApproveDenied = await handleV1RecapsPost(
      makePost("/api/v1/recaps", {
        action: "review",
        postId: POST_ID,
        decision: "approved",
        expectedUpdatedAt: "2026-12-09T10:00:00Z",
      }),
      teacherDeps
    );
    assert.equal(selfApproveDenied.status, 403);

    const teacherDraft = await handleV1RecapsPost(
      makePost("/api/v1/recaps", {
        action: "save_draft",
        yearId: YEAR_ID,
        classId: CLASS_ID,
        kind: "lesson_recap",
        title: "Maths Fractions Recap",
        body: "Covered equivalent fractions",
        requestId: REQ_ID,
      }),
      teacherDeps
    );
    assert.equal(teacherDraft.status, 200);

    const adminDeps = {
      ...teacherDeps,
      resolveStaff: async () => ({ status: "authorized", staff: ADMIN_AAL2 }),
    };
    const adminApprove = await handleV1RecapsPost(
      makePost("/api/v1/recaps", {
        action: "review",
        postId: POST_ID,
        decision: "approved",
        note: "Looks great",
        expectedUpdatedAt: "2026-12-09T10:00:00Z",
      }),
      adminDeps
    );
    assert.equal(adminApprove.status, 200);
    assert.equal(rpcCalls.at(-1).fn, "transition_learning_post");
    assert.equal(rpcCalls.at(-1).args.p_status, "approved");

    const teacherReplacement = await handleV1RecapsPost(
      makePost("/api/v1/recaps", {
        action: "save_draft",
        yearId: YEAR_ID,
        classId: CLASS_ID,
        kind: "lesson_recap",
        title: "Maths Fractions Recap v2",
        body: "Updated fractions recap",
        requestId: REQ_ID,
        replacesPostId: POST_ID,
      }),
      teacherDeps
    );
    assert.equal(teacherReplacement.status, 200);
    assert.equal(rpcCalls.at(-1).args.p_replaces_post_id, POST_ID);

    const recapsGet = await handleV1RecapsGet(makeGet("/api/v1/recaps"), adminDeps);
    assert.equal(recapsGet.status, 200);
    const recapsPayload = await recapsGet.json();
    assert.deepEqual(recapsPayload.responses, []);
    assert.equal(queriedTables.includes("family_learning_responses"), false);
  });
});
