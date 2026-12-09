import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { transformSync } from "next/dist/build/swc/index.js";
import * as timetableData from "../app/components/shared/teacher-timetable-data.ts";

const { getLiveSchoolWeek, mapLiveTeacherTimetable, selectTeacherTimetableSlots } = timetableData;
const require = createRequire(import.meta.url);
const school = "synthetic-school";
const year = { id: "year-1" };
const teacher = "teacher-1";
const classes = [
  { id: "class-a", name: "Class 4A", grade_code: "4A" },
  { id: "class-b", name: "Class 4B", grade_code: "4B" },
];
const academics = { status: "ready", data: { year, classes, staff: [{ id: teacher, full_name: "Fixture Teacher" }] } };
const period = {
  id: "own", school_id: school, academic_year_id: year.id, class_id: classes[0].id, teacher_id: teacher,
  day_of_week: 7, start_minute: 545, end_minute: 590, subject: "Reading",
  title: "Live reading", room: "Room 1", description: "Live description",
};
const other = { ...period, id: "other", teacher_id: "other-teacher", title: "Class lesson" };
const result = { status: "ready", periods: [period, other] };

function loadComponent(file, mocks) {
  const { code } = transformSync(readFileSync(new URL(file, import.meta.url), "utf8"), {
    jsc: { parser: { syntax: "typescript", tsx: file.endsWith(".tsx") }, transform: { react: { runtime: "automatic" } } },
    module: { type: "commonjs" },
  });
  const exports = {};
  new Function("require", "exports", code)(name => mocks[name] ?? require(name), exports);
  return exports;
}

function elements(tree, match) {
  if (Array.isArray(tree)) return tree.flatMap(node => elements(node, match));
  if (!tree?.props) return [];
  return [...(match(tree) ? [tree] : []), ...elements(tree.props.children, match)];
}

test("maps current assigned rows only, with local school dates and distinct teaching/class views", () => {
  const model = mapLiveTeacherTimetable({ status: "ready", periods: [
    period, other,
    { ...period, id: "second-class", class_id: classes[1].id },
    { ...period, id: "other-school", school_id: "another-school" },
    { ...period, id: "old-year", academic_year_id: "old-year" },
    { ...period, id: "unassigned-class", class_id: "class-c" },
  ] }, academics, school, teacher);
  assert.equal(model.status, "ready");
  const teaching = selectTeacherTimetableSlots(model.periods, "teaching", classes[0].id);
  assert.deepEqual(teaching.map(row => row.id), ["own", "second-class"]);
  assert.deepEqual(teaching[0], {
    id: "own", grade: "4A", dayKey: "sun", dayShort: "Sun", teacherName: "Fixture Teacher",
    subject: "Reading", title: "Live reading", room: "Room 1", description: "Live description",
    time: "09:05", endTime: "09:50", startHour: 545 / 60, durationMin: 45, tone: "lavender",
  });
  const assignedClass = selectTeacherTimetableSlots(model.periods, "class", classes[0].id);
  assert.deepEqual(assignedClass.map(row => row.id), ["own", "other"]);
  assert.equal(assignedClass[1].teacherName, "Assigned teacher");
  const week = getLiveSchoolWeek(new Date("2026-01-04T19:00:00Z"));
  assert.equal(week.todayKey, "mon");
  assert.deepEqual(week.days.map(day => day.dayNum), ["5", "6", "7", "8", "9", "10", "11"]);
});

test("the loader keeps filtered empty, denied, missing schema and failed queries distinct", async () => {
  const { loadLiveTimetable } = loadComponent("../lib/academics/live-timetable.ts", {
    "../supabase/server": { createSupabaseServerClient: () => assert.fail("Unexpected live connection") },
  });
  for (const [error, status] of [
    [null, "ready"], [{ code: "42501" }, "denied"], [{ code: "PGRST205" }, "migration_required"], [{ code: "XX000" }, "unavailable"],
  ]) {
    const filters = [];
    const query = {
      select: () => query,
      eq(column, value) { filters.push([column, value]); return query; },
      order: () => query,
      range: async () => ({ error, data: error ? null : [] }),
    };
    const loaded = await loadLiveTimetable(school, year.id, { from: () => query });
    assert.deepEqual(filters, [["school_id", school], ["academic_year_id", year.id]]);
    assert.deepEqual(loaded, status === "ready" ? { status, periods: [] } : { status });
  }
  assert.equal(mapLiveTeacherTimetable(result, { ...academics, data: { ...academics.data, classes: [] } }, school, teacher).status, "unassigned");
  assert.equal(mapLiveTeacherTimetable(result, { ...academics, data: { ...academics.data, year: null } }, school, teacher).status, "no_year");
});

test("live teacher timetable handles unavailable, empty, class navigation and refresh without fixtures", () => {
  let refreshing = false;
  let refreshes = 0;
  let view = "teaching";
  const { LiveTeacherTimetable } = loadComponent("../app/components/shared/LiveTeacherTimetable.tsx", {
    react: {
      useState: initial => initial === "teaching" ? [view, next => { view = next; }] : [initial, () => {}],
      useTransition: () => [refreshing, refresh => refresh()],
    },
    "./TeacherTimetable": { TeacherTimetable: "shared-timetable" },
    "./teacher-timetable-data": timetableData,
  });
  const props = { academics, schoolId: school, staffId: teacher, onRefresh: () => { refreshes++; }, refreshDisabled: false };
  for (const status of ["denied", "migration_required", "unavailable"]) {
    const tree = LiveTeacherTimetable({ ...props, result: { status } });
    assert.equal(elements(tree, node => node.type === "shared-timetable").length, 0);
    assert.equal(elements(tree, node => node.props.role === "alert").length, 1);
    elements(tree, node => node.type === "button")[0].props.onClick();
  }
  assert.equal(refreshes, 3);
  assert.deepEqual(LiveTeacherTimetable({ ...props, result: { status: "ready", periods: [] } }).props.timetableSlots, []);
  const teaching = LiveTeacherTimetable({ ...props, result });
  assert.equal(teaching.type, "shared-timetable");
  assert.deepEqual(teaching.props.timetableSlots.map(row => row.id), ["own"]);
  teaching.props.onViewChange("class");
  refreshing = true;
  const classView = LiveTeacherTimetable({ ...props, result });
  assert.deepEqual(classView.props.timetableSlots.map(row => row.id), ["own", "other"]);
  const button = elements(classView.props.controls, node => node.type === "button")[0];
  assert.equal(button.props.disabled, true);
  assert.equal(button.props.children, "Refreshing timetable…");
  refreshing = false;
  const signingOut = LiveTeacherTimetable({ ...props, result, refreshDisabled: true });
  assert.equal(elements(signingOut.props.controls, node => node.type === "button")[0].props.disabled, true);
});

test("shared calendar and list open the period dialog and retire removed details on refresh", () => {
  let selected = null;
  const { TeacherTimetable } = loadComponent("../app/components/shared/TeacherTimetable.tsx", {
    react: { useState: () => [selected, value => { selected = value; }] },
    "./BentoShell": { SharedModalBackdrop: "period-dialog" },
  });
  const mapped = mapLiveTeacherTimetable(result, academics, school, teacher);
  const slot = mapped.periods[0].slot;
  const modes = [
    { day: "sun", period: slot },
    { day: "wed", period: { ...slot, id: "demo", title: "Demo lesson", dayKey: "wed", dayShort: "Wed" } },
  ];
  for (const { day, period: displayPeriod } of modes) {
    let activeDay;
    let view;
    const props = {
      ...getLiveSchoolWeek(),
      selectedDay: day, onDayChange: value => { activeDay = value; },
      scheduleView: "teaching", onViewChange: value => { view = value; },
      classLabel: "My Class · 4A", classDescription: "All lessons for Class 4A", timetableSlots: [displayPeriod],
    };
    const tree = TeacherTimetable(props);
    const grid = elements(tree, node => node.props.role === "region")[0];
    const periodButton = elements(grid, node => node.props["aria-label"]?.includes(displayPeriod.title))[0];
    periodButton.props.onClick();
    const dialog = elements(TeacherTimetable(props), node => node.type === "period-dialog")[0];
    assert.equal(dialog.props.title, displayPeriod.title);
    assert.match(dialog.props.subtitle, /09:05 – 09:50/);
    dialog.props.onClose();
    assert.equal(selected, null);
    const list = elements(tree, node => node.type === "aside")[0];
    elements(list, node => node.type === "button")[0].props.onClick();
    const cleared = TeacherTimetable({ ...props, timetableSlots: [] });
    assert.equal(elements(cleared, node => node.type === "period-dialog").length, 0);
    assert.equal(selected, null);
    assert.equal(elements(TeacherTimetable(props), node => node.type === "period-dialog").length, 0);
    elements(grid, node => node.type === "button")[0].props.onClick();
    assert.equal(activeDay, "mon");
    elements(tree, node => node.props.children === "My Class · 4A")[0].props.onClick();
    assert.equal(view, "class");
  }
});

test("teacher route selects demo storage only in demo mode and fails closed without live staff", () => {
  const { default: TeacherClient } = loadComponent("../app/teacher/teacher-client.tsx", {
    "next/navigation": { useRouter: () => ({}) },
    "../../lib/auth": { clearAuthSession: () => {} },
    "../components/teacher-dashboard/TeacherDashboard": { __esModule: true, default: "demo-dashboard" },
    "../components/shared/LiveStaffShell": { LiveStaffShell: "live-shell" },
    "../components/shared/ServiceUnavailableView": { ServiceUnavailableView: "unavailable" },
  });
  assert.equal(TeacherClient({ authMode: "demo" }).type, "demo-dashboard");
  assert.equal(TeacherClient({ authMode: "supabase" }).type, "unavailable");
  assert.equal(TeacherClient({ authMode: "supabase", staff: {} }).type, "live-shell");
});
