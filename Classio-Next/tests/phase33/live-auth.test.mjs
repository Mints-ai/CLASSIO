import assert from "node:assert/strict";
import { test } from "node:test";
import { runChecks, validateProject } from "./live-auth.mjs";

const id = (suffix) => `aaaaaaaa-0000-0000-0000-${String(suffix).padStart(12, "0")}`;
const sunrise = { id: id(1), code: "SUNRISE-01" };
const oakridge = { id: id(2), code: "OAKRIDGE-02" };
const teacher = { id: id(3), user_id: id(4), school_id: sunrise.id, dev_role: "teacher" };
const oakPupil = { id: id(5), school_id: oakridge.id };

test("project guard requires the pinned development origin and a publishable key", () => {
  const origin = "https://exampledev.supabase.co";
  const env = {
    NEXT_PUBLIC_CLASSIO_AUTH_MODE: "supabase",
    NEXT_PUBLIC_SUPABASE_URL: origin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
  };
  assert.ok(validateProject(origin, env));
  assert.equal(validateProject("https://otherproject.supabase.co", env), null);
  assert.equal(validateProject(origin, { ...env, NEXT_PUBLIC_CLASSIO_AUTH_MODE: "demo" }), null);
  assert.equal(validateProject(origin, { ...env, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_fixture" }), null);
});

test("read checks distinguish a known filtered fixture, a returned foreign row, expired auth and missing fixtures", async () => {
  for (const [foreign, expected] of [
    [{ status: 200, count: 0 }, "PASS"],
    [{ status: 200, count: 1 }, "FAIL"],
    [{ status: 401, count: null, error: { code: "PGRST303" } }, "INCONCLUSIVE"],
    [{ status: 403, count: null, error: { code: "42501" } }, "FAIL"],
  ]) {
    const fixtures = {
      schools: [sunrise, oakridge], staff: [teacher], students: [oakPupil],
      families: [], years: [], classes: [], enrollments: [], assignments: [],
      invitations: [], devices: [],
    };
    const results = new Map();
    const client = {
      from(table) {
        const filters = {};
        return {
          select(_columns, options) {
            assert.deepEqual(options, { head: true, count: "exact" });
            return this;
          },
          eq(key, value) { filters[key] = value; return this; },
          then(resolve) {
            const ownIds = [sunrise.id, teacher.id, teacher.user_id];
            resolve(table === "students" ? foreign : { status: 200, count: Number(ownIds.includes(filters.id)) });
          },
        };
      },
      rpc(_name, _args, options) {
        assert.ok(options.get || options.head);
        return { status: 200, data: false, count: 0 };
      },
    };
    await runChecks(client, "teacher", fixtures, teacher, (label, result) => {
      results.set(label, result);
      return result === "PASS";
    });
    assert.equal(results.get("T03.students.id"), expected);
    assert.equal(results.get("T04.families"), "INCONCLUSIVE");
    assert.equal(results.get("T05.assigned.student"), "INCONCLUSIVE");
  }
});
