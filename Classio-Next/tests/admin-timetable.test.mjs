import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { transformSync } from "next/dist/build/swc/index.js";

const require = createRequire(import.meta.url);
function load(path, mocks) {
  const { code } = transformSync(readFileSync(new URL(path, import.meta.url), "utf8"), {
    jsc: { parser: { syntax: "typescript", tsx: true }, transform: { react: { runtime: "automatic" } } },
    module: { type: "commonjs" },
  });
  const exports = {};
  new Function("require", "exports", code)(name => mocks[name] ?? require(name), exports);
  return exports;
}

function find(node, predicate) {
  if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean);
  if (!node?.props) return undefined;
  return predicate(node) ? node : find(node.props.children, predicate);
}

const original = {
  id: "live-period", school_id: "school", academic_year_id: "year", class_id: "class-a",
  teacher_id: "teacher", day_of_week: 3, start_minute: 540, end_minute: 585,
  subject: "Reading", title: "Original", room: "Room A", description: "Notes", updated_at: "2026-12-09T05:00:00Z",
};
const academics = { status: "ready", data: {
  year: { id: "year" },
  classes: [
    { id: "class-a", name: "Class 4A", teachers: [{ id: "teacher", name: "Teacher" }, { id: "disabled", name: "Disabled" }] },
    { id: "class-b", name: "Class 4B", teachers: [{ id: "other", name: "Other" }] },
  ],
  staff: [
    { id: "teacher", full_name: "Teacher", staff_role: "teacher", is_active: true },
    { id: "other", full_name: "Other", staff_role: "teacher", is_active: true },
    { id: "disabled", full_name: "Disabled", staff_role: "teacher", is_active: false },
  ],
} };

function fixture() {
  let reply;
  let refreshes = 0;
  const calls = [];
  const { LiveTimetableWorkspace } = load("../app/components/shared/LiveTimetableWorkspace.tsx", {
    react: { useState: value => [value, () => {}] },
    "./TimetableEditor": { TimetableEditor: "shared-editor" },
    "../../../lib/supabase/client": { createSupabaseBrowserClient: () => ({ rpc(name, args) {
      calls.push({ name, args });
      return Promise.resolve(reply);
    } }) },
  });
  const props = {
    academics, schoolId: "school", staffId: "admin", isAdmin: true,
    onRefresh: () => { refreshes++; },
    result: { status: "ready", periods: [
      original, { ...original, id: "foreign", school_id: "other" },
      { ...original, id: "historical", academic_year_id: "expired" },
      { ...original, id: "unscoped", class_id: "unknown" },
    ] },
  };
  return {
    options: LiveTimetableWorkspace(props).props.children[1].props, calls,
    respond: value => { reply = value; },
    refreshes: () => refreshes,
    render: overrides => LiveTimetableWorkspace({ ...props, ...overrides }),
  };
}

test("both administrator modes use the same editor and only live supplies RPCs", () => {
  const { TimetableManagement } = load("../app/components/management-dashboard/TimetableManagement.tsx", {
    "../shared/TimetableEditor": { TimetableEditor: "shared-editor" },
    "../shared/school-timetable": {
      DEMO_DAY: "wed", SCHOOL_CLASSES: ["4A"], SCHOOL_WEEK: [],
      getTimetableTeacher: () => ({ name: "Demo Teacher" }),
      useSchoolPeriods: () => [{ id: "demo-period" }],
      saveSchoolPeriod: () => null, removeSchoolPeriod: () => null,
    },
    "../student-dashboard/data": { TEACHERS: {} },
  });
  const demo = TimetableManagement({ initialGrade: "4A", classTeachers: {}, staff: [] });
  assert.equal(demo.type, "shared-editor");
  assert.equal(demo.props.periods[0].id, "demo-period");
  const live = fixture();
  assert.equal(live.render({}).props.children[1].type, demo.type);
  assert.deepEqual(live.options.periods.map(period => period.id), ["live-period"]);
  assert.deepEqual(live.options.teachersForClass("class-a").map(teacher => teacher.id), ["teacher"]);
  assert.equal(live.render({ isAdmin: false }), null);
  assert.equal(live.render({ result: { status: "unavailable" } }).type, "section");
  assert.equal(live.calls.length, 0);
});

test("live add, edit and delete preserve identifiers and the original revision", async () => {
  const live = fixture();
  const ui = live.options;
  const period = ui.periods[0];
  live.respond({ data: "confirmed-id", error: null });
  assert.equal(await ui.savePeriod(period), null);
  const add = live.calls[0];
  assert.equal(add.name, "save_timetable_period");
  assert.equal(add.args.p_school_id, "school");
  assert.equal(add.args.p_year_id, "year");
  assert.equal(add.args.p_teacher_id, "teacher");
  assert.equal(add.args.p_day, 3);
  assert.equal(add.args.p_start, 540);
  assert.equal(add.args.p_end, 585);
  assert.equal("p_id" in add.args, false);
  assert.equal(await ui.savePeriod({ ...period, title: "Changed", updatedAt: "newer" }, period), null);
  assert.equal(live.calls[1].args.p_title, "Changed");
  assert.equal(live.calls[1].args.p_id, "live-period");
  assert.equal(live.calls[1].args.p_expected_updated_at, original.updated_at);
  live.respond({ data: true, error: null });
  assert.equal(await ui.removePeriod(period), null);
  assert.deepEqual(live.calls[2], {
    name: "remove_timetable_period",
    args: { p_school_id: "school", p_id: "live-period", p_expected_updated_at: original.updated_at },
  });
  ui.onSaved("Period removed.");
  assert.equal(live.refreshes(), 1);
});

test("overlap, stale edit and stale removal give distinct retryable feedback", async () => {
  const live = fixture();
  const ui = live.options;
  const period = ui.periods[0];
  assert.match(await ui.savePeriod({ ...period, teacherId: "other" }), /assigned teacher/);
  assert.match(await ui.savePeriod({ ...period, time: "07:00" }), /valid start and end time/);
  assert.equal(live.calls.length, 0);
  live.respond({ data: null, error: { code: "23P01" } });
  assert.match(await ui.savePeriod(period), /Overlapping class, teacher or room/);
  assert.equal(live.refreshes(), 0);
  live.respond({ data: null, error: { code: "40001" } });
  assert.match(await ui.savePeriod(period, period), /reopen the refreshed period/);
  live.respond({ data: false, error: null });
  assert.match(await ui.removePeriod(period), /reopen the refreshed period/);
  assert.equal(live.refreshes(), 2);
  live.respond({ data: null, error: { code: "42501" } });
  assert.match(await ui.removePeriod(period), /Could not remove/);
});

test("shared editor keeps the dialog on failure and prevents duplicate submission", async () => {
  const values = [];
  const guard = { current: false };
  let hook = 0;
  const { TimetableEditor } = load("../app/components/shared/TimetableEditor.tsx", {
    react: {
      useRef: () => guard,
      useState(initial) {
        const index = hook++;
        if (!(index in values)) values[index] = initial;
        return [values[index], next => { values[index] = typeof next === "function" ? next(values[index]) : next; }];
      },
    },
    "./BentoShell": { SharedModalBackdrop: "dialog" },
  });
  const period = fixture().options.periods[0];
  let writes = 0;
  let release;
  const messages = [];
  const props = {
    initialGrade: period.grade, initialDay: period.dayKey,
    classes: [{ id: period.grade, name: "Class 4A" }],
    days: [{ dayKey: period.dayKey, dayShort: "Wed", label: "Wednesday" }],
    periods: [period], teachersForClass: () => [], getTeacherName: () => "Teacher", defaultTeacher: () => "",
    savePeriod: assert.fail,
    removePeriod: () => { writes++; return new Promise(resolve => { release = resolve; }); },
    onSaved: message => messages.push(message),
  };
  const render = () => { hook = 0; return TimetableEditor(props); };
  find(render(), node => node.props["aria-label"] === "Remove Original").props.onClick();
  const confirm = () => find(render(), node => node.type === "button" && node.props.children === "Remove period");
  const initial = confirm();
  initial.props.onClick();
  initial.props.onClick();
  assert.equal(writes, 1);
  assert.equal(confirm().props.disabled, true);
  release("This period changed. Close this dialog and reopen the refreshed period.");
  await Promise.resolve();
  assert.match(find(render(), node => node.props.role === "alert").props.children, /period changed/);
  assert.equal(confirm().props.disabled, false);
  assert.deepEqual(messages, []);
  confirm().props.onClick();
  release(null);
  await Promise.resolve();
  assert.equal(find(render(), node => node.type === "dialog"), undefined);
  assert.deepEqual(messages, ["Period removed."]);
});
