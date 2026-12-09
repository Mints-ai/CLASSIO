import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { transformSync } from "next/dist/build/swc/index.js";
import { schoolAttendanceDate } from "../lib/academics/attendance-date.ts";

const require = createRequire(import.meta.url);
const date = "2026-12-09";
const academics = { status: "ready", data: { year: { id: "year" }, classes: [
  { id: "own", name: "Class 4A", teachers: [{ primary: true }], pupils: [
    { enrollmentId: "pupil-enrollment", full_name: "Synthetic Pupil", rollNumber: "3" },
  ] },
  { id: "empty", name: "Class 4B", teachers: [], pupils: [] },
] } };
const operations = { status: "ready", today: date, attendance: { "pupil-enrollment": "present" } };

function load(path, mocks) {
  const { code } = transformSync(readFileSync(new URL(path, import.meta.url), "utf8"), {
    jsc: { parser: { syntax: "typescript", tsx: path.endsWith(".tsx") }, transform: { react: { runtime: "automatic" } } },
    module: { type: "commonjs" },
  });
  const exports = {};
  new Function("require", "exports", code)(name => mocks[name] ?? require(name), exports);
  return exports;
}

function registerFixture() {
  const state = [];
  const ref = { current: false };
  let cursor, refreshCount = 0, today = date, rpc;
  const { LiveTeacherRegister } = load("../app/components/shared/LiveTeacherRegister.tsx", {
    react: {
      useState(initial) {
        const slot = cursor++;
        if (!(slot in state)) state[slot] = initial;
        return [state[slot], value => { state[slot] = value; }];
      },
      useRef: () => ref,
      useTransition: () => [false, callback => callback()],
    },
    "../../../lib/academics/attendance-date": { schoolAttendanceDate: () => today },
    "../../../lib/supabase/client": { createSupabaseBrowserClient: () => ({ rpc: (...args) => rpc(...args) }) },
    "./TeacherRegister": { TeacherRegister: "shared-register" },
  });
  return {
    render(overrides = {}) {
      cursor = 0;
      return LiveTeacherRegister({
        academics, operations, schoolId: "school", signingOut: false,
        onRefresh: () => { refreshCount++; }, ...overrides,
      }).props;
    },
    refreshes: () => refreshCount,
    setRpc: value => { rpc = value; },
    setSchoolDay: value => { today = value; },
  };
}

const saveButton = view => view.actions.props.children[1].props;
const chooseDate = (view, value) => view.dateControl.props.children[1].props.onChange({ target: { value } });
const flushed = () => new Promise(resolve => setImmediate(resolve));

test("the existing loader reads school-day attendance and returns only scoped roster marks", async () => {
  const { loadLiveOperations } = load("../lib/academics/live-operations.ts", {
    "./attendance-date": { schoolAttendanceDate: () => date },
    "../supabase/server": { createSupabaseServerClient: () => assert.fail("Unexpected hosted connection") },
  });
  const seen = [];
  const result = await loadLiveOperations({ role: "teacher", schoolId: "school", staffId: "teacher" }, academics, {
    from(table) {
      const query = {
        select: () => query,
        eq: (field, value) => { seen.push([table, field, value]); return query; },
        order: () => query,
        range: async () => ({ error: null, data: table === "pupil_attendance" ? [
          { enrollment_id: "pupil-enrollment", status: "absent" },
          { enrollment_id: "unassigned-enrollment", status: "present" },
        ] : [] }),
      };
      return query;
    },
  });
  assert.equal(result.status, "ready");
  assert.equal(result.today, date);
  assert.deepEqual(result.attendance, { "pupil-enrollment": "absent" });
  assert.ok(seen.some(([table, field, value]) => table === "pupil_attendance" && field === "school_id" && value === "school"));
  assert.ok(seen.some(([table, field, value]) => table === "pupil_attendance" && field === "attendance_date" && value === date));
});

test("today's assigned roster is shown, with no rows for unsupported dates, empty rosters or load failures", () => {
  const fixture = registerFixture();
  const first = fixture.render();
  assert.deepEqual(first.classes.map(item => item.id), ["own", "empty"]);
  assert.deepEqual(first.pupils.map(({ id, status }) => [id, status]), [["pupil-enrollment", "Present"]]);
  first.onStatusChange("unassigned-enrollment", "Absent");
  assert.equal(saveButton(fixture.render()).disabled, true);
  first.onStatusChange("pupil-enrollment", "Absent");
  assert.equal(saveButton(fixture.render()).disabled, false);
  first.onClassChange("empty");
  assert.deepEqual(fixture.render().pupils, []);
  assert.match(fixture.render().emptyMessage, /No active enrolled pupils/);
  first.onClassChange("own");
  chooseDate(fixture.render(), "2026-12-08");
  assert.deepEqual(fixture.render().pupils, []);
  assert.match(fixture.render().emptyMessage, /only for today/);
  assert.equal(saveButton(fixture.render()).disabled, true);
  const failed = fixture.render({ operations: { status: "unavailable" } });
  assert.deepEqual(failed.pupils, []);
  assert.match(failed.emptyMessage, /could not be loaded/);
  const unassigned = fixture.render({ academics: { status: "ready", data: { year: { id: "year" }, classes: [] } } });
  assert.match(unassigned.emptyMessage, /no assigned classes/);
});

test("save rejects duplicate clicks and waits for refreshed data to display the confirmed mark", async () => {
  const fixture = registerFixture();
  let resolveSave;
  const calls = [];
  fixture.setRpc((...args) => { calls.push(args); return new Promise(resolve => { resolveSave = resolve; }); });
  fixture.render().onStatusChange("pupil-enrollment", "Absent");
  const before = fixture.render();
  assert.equal(before.pupils[0].status, "Present");
  assert.equal(before.draft.status, "Absent");
  saveButton(before).onClick();
  saveButton(before).onClick();
  assert.deepEqual(calls, [["record_pupil_attendance", {
    p_school_id: "school", p_enrollment_id: "pupil-enrollment", p_status: "absent",
  }]]);
  assert.equal(saveButton(fixture.render()).disabled, true);
  resolveSave({ data: true, error: null });
  await flushed();
  assert.equal(fixture.refreshes(), 1);
  assert.equal(fixture.render().feedback.props.role, "status");
  assert.equal(fixture.render().pupils[0].status, "Present");
  const refreshed = fixture.render({ operations: { ...operations, attendance: { "pupil-enrollment": "absent" } } });
  assert.equal(refreshed.pupils[0].status, "Absent");
  assert.equal(refreshed.draft, null);
});

test("denial, unconfirmed saves and school-date rollover never update the saved mark", async () => {
  const fixture = registerFixture();
  fixture.render().onStatusChange("pupil-enrollment", "Absent");
  for (const rpc of [
    async () => ({ data: null, error: { code: "42501" } }),
    async () => ({ data: false, error: null }),
    async () => { throw Error("offline"); },
  ]) {
    fixture.setRpc(rpc);
    saveButton(fixture.render()).onClick();
    await flushed();
    const after = fixture.render();
    assert.equal(after.feedback.props.role, "alert");
    assert.equal(after.pupils[0].status, "Present");
    assert.equal(after.draft.status, "Absent");
    assert.equal(fixture.refreshes(), 0);
  }
  fixture.setSchoolDay("2026-12-10");
  fixture.setRpc(() => assert.fail("A stale date reached the write contract"));
  saveButton(fixture.render()).onClick();
  assert.equal(fixture.render().draft, null);
  assert.match(fixture.render().feedback.props.children, /school date changed/);
  assert.equal(fixture.refreshes(), 1);
  assert.equal(schoolAttendanceDate(new Date("2026-12-09T18:30:00Z")), "2026-12-10");
});
