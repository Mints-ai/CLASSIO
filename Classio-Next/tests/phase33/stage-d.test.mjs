import assert from "node:assert/strict";
import { test } from "node:test";
import { runLifecycle, runT08 } from "./stage-d.mjs";

const actor = { id: "mock-staff", user_id: "mock-user", school_id: "mock-school" };
const assignment = {
  id: "2f6c0722-667d-41c4-9f77-21572dc74026",
  school_id: actor.school_id, staff_id: actor.id, class_id: "mock-class", academic_year_id: "mock-year",
};
const enrollment = {
  ...assignment, id: "mock-enrollment", student_id: "51111111-0000-0000-0000-000000000001",
  current_candidate: true, teacher_assigned: true,
};

test("staff disable and restore preserves the session and distinguishes metadata from operational rows", async () => {
  let denied = false;
  const results = new Map();
  const client = {
    auth: {
      async getSession() { return { data: { session: { access_token: "mock-session" } } }; },
      async getUser() { return { data: { user: { id: actor.user_id } } }; },
    },
    from(table) {
      return {
        select() { return this; },
        eq() { return this; },
        then(resolve) {
          const metadata = ["user_profiles", "school_staff", "schools", "academic_years"].includes(table);
          resolve({ status: 200, count: Number(!denied || metadata) });
        },
      };
    },
    async rpc() { return { status: 200, data: !denied }; },
  };
  await runLifecycle(client, "teacher", { assignments: [assignment], enrollments: [enrollment], families: [] },
    actor, "staff", async (message) => {
      denied = message.includes("APPLIED");
      return denied ? "APPLIED" : "RESTORED";
    }, (label, result, _status, _code, count) => {
      results.set(label, [result, count]);
      return result === "PASS";
    });
  assert.deepEqual(results.get("D.baseline.student"), ["PASS", 1]);
  assert.deepEqual(results.get("D.denied.student"), ["PASS", 0]);
  assert.deepEqual(results.get("D.denied.own_staff"), ["PASS", 1]);
  assert.deepEqual(results.get("D.restored.student"), ["PASS", 1]);
  assert.ok([...results.values()].every(([result]) => result === "PASS"));
});

test("T08 distinguishes a permission error from a missing pending fixture", async () => {
  for (const [code, status, expected] of [
    ["42501", 403, "PASS"],
    ["P0002", 404, "INCONCLUSIVE"],
    ["P0005", 500, "INCONCLUSIVE"],
  ]) {
    let attempted = false;
    await runT08({
      async rpc(name, args) {
        if (name === "is_school_admin") return { status: 200, data: false };
        assert.equal(name, "admin_set_family_status");
        assert.deepEqual(args, { p_family_id: "22a0eb39-446b-443f-8334-1c0fd706317d", p_status: "active" });
        attempted = true;
        return { status, error: { code } };
      },
    }, "teacher", "aaaaaaaa-0000-0000-0000-000000000001", async () => "T08",
    (label, result) => {
      if (label === "T08.teacher") assert.equal(result, expected);
      return result === "PASS";
    });
    assert.ok(attempted);
  }
});

test("T08 accepts HTTP 500 only with P0005 on the authorized lifecycle probe", async () => {
  const sunriseFamily = "22a0eb39-446b-443f-8334-1c0fd706317d";
  const oakridgeFamily = "b3f5fcab-a365-44e0-9d19-6430b87cab06";
  for (const [code, status, expected] of [
    ["P0005", 500, "PASS"],
    ["P0005", 400, "FAIL"],
    ["XX000", 500, "INCONCLUSIVE"],
  ]) {
    const results = new Map();
    await runT08({
      from(table) {
        assert.equal(table, "families");
        return {
          select() { return this; },
          eq(field, value) {
            assert.equal(value, field === "id" ? sunriseFamily : "pending");
            return this;
          },
          then(resolve) { resolve({ status: 200, count: 1 }); },
        };
      },
      async rpc(name, args) {
        if (name === "is_school_admin") return { status: 200, data: true };
        assert.equal(name, "admin_set_family_status");
        assert.equal(args.p_status, "active");
        if (args.p_family_id === sunriseFamily) return { status, error: { code } };
        assert.equal(args.p_family_id, oakridgeFamily);
        return { status: 403, error: { code: "42501" } };
      },
    }, "admin-aal2", "aaaaaaaa-0000-0000-0000-000000000001", async () => "T08",
    (label, result) => {
      results.set(label, result);
      return result === "PASS";
    });
    assert.equal(results.get("T08.own_lifecycle_guard"), expected);
    assert.equal(results.get("T08.foreign_admin"), "PASS");
    assert.equal(results.get("T08.sunrise_pending_before"), "PASS");
    assert.equal(results.get("T08.sunrise_pending_after"), "PASS");
  }
});
