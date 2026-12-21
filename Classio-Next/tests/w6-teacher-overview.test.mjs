import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { transformSync } from "next/dist/build/swc/index.js";
import * as timetableData from "../app/components/shared/teacher-timetable-data.ts";

const { getLiveSchoolWeek } = timetableData;

const require = createRequire(import.meta.url);

function loadTeacherOverview() {
  const { code } = transformSync(
    readFileSync(new URL("../app/components/shared/LiveTeacherOverview.tsx", import.meta.url), "utf8"),
    {
      filename: "../app/components/shared/LiveTeacherOverview.tsx",
      jsc: {
        parser: { syntax: "typescript", tsx: true },
        transform: { react: { runtime: "automatic" } },
      },
      module: { type: "commonjs" },
    },
  );
  const exports = {};
  const modules = {
    react: { useState: initial => [initial, () => {}] },
    "lucide-react": { CalendarCheck: "icon", CalendarDays: "icon" },
    "./CircularRing": {
      CircularRing: ({ item }) => ({
        type: "ring",
        props: { children: `${item.label}: ${item.subtitle}` },
      }),
    },
    "./teacher-timetable-data": timetableData,
  };
  new Function("require", "exports", code)(name => modules[name] ?? require(name), exports);
  return exports.LiveTeacherOverview;
}

function collectText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (typeof node.type === "function") return collectText(node.type(node.props));
  if (node.props) return collectText(node.props.children);
  return "";
}

function findElement(node, match) {
  if (Array.isArray(node)) return node.map(child => findElement(child, match)).find(Boolean);
  if (!node?.props) return undefined;
  return match(node) ? node : findElement(node.props.children, match);
}

const dayNumberFromKey = (dayKey) => ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].indexOf(dayKey) + 1;

test("LiveTeacherOverview shows honest unassigned state with no register button", () => {
  const LiveTeacherOverview = loadTeacherOverview();
  const tree = LiveTeacherOverview({
    schoolId: "s1",
    staffId: "t1",
    academics: { status: "ready", data: { year: { id: "y1", name: "2026-2027", start_date: "2026-06-01", end_date: "2027-04-30", is_current: true }, classes: [], staff: [] } },
    operations: { status: "ready", admissions: [], notices: [], attendance: {}, today: "2026-12-15" },
    timetable: { status: "ready", periods: [] },
    onOpenRegister: () => {},
    onOpenTimetable: () => {},
  });

  const text = collectText(tree);
  assert.match(text, /You have no class assignments in the current academic year/);
  assert.equal(findElement(tree, n => n.type === "button"), undefined);
});

test("LiveTeacherOverview renders today spotlight, marked counts, and navigation triggers", () => {
  const LiveTeacherOverview = loadTeacherOverview();
  const { todayKey } = getLiveSchoolWeek();
  let registerClicks = 0;
  let timetableClicks = 0;

  let registerClassId = null;
  let timetableClassId = null;

  const tree = LiveTeacherOverview({
    schoolId: "s1",
    staffId: "t1",
    academics: {
      status: "ready",
      data: {
        year: { id: "y1", name: "2026-2027", start_date: "2026-06-01", end_date: "2027-04-30", is_current: true },
        classes: [
          {
            id: "c1", name: "Class 4A", grade_code: "4A", subject_focus: "Maths", teacher_names: ["Ms. Meera"],
            pupils: [
              { enrollmentId: "e1", studentId: "st1", fullName: "Anaya Nair", rollNumber: "01", admissionCode: "C-1" },
              { enrollmentId: "e2", studentId: "st2", fullName: "Kabir Thomas", rollNumber: "02", admissionCode: "C-2" },
            ],
          },
          {
            id: "c2", name: "Class 3A", grade_code: "3A", subject_focus: "EVS", teacher_names: ["Ms. Meera"],
            pupils: [],
          },
        ],
        staff: [{ id: "t1", full_name: "Ms. Meera", title: "Class 4A Teacher", staff_role: "teacher", is_active: true }],
      },
    },
    operations: {
      status: "ready",
      admissions: [],
      notices: [],
      attendance: { e1: "present", e2: "not_marked" },
      today: "2026-12-15",
    },
    timetable: {
      status: "ready",
      periods: [{
        id: "p1", school_id: "s1", academic_year_id: "y1", class_id: "c1", teacher_id: "t1",
        day_of_week: dayNumberFromKey(todayKey), start_minute: 600, end_minute: 660,
        subject: "Maths", title: "Fractions", room: "Room 4A", description: "", updated_at: "2026-12-15T00:00:00Z",
      }],
    },
    onOpenRegister: (classId) => { registerClicks++; registerClassId = classId ?? null; },
    onOpenTimetable: (classId) => { timetableClicks++; timetableClassId = classId ?? null; },
  });

  const text = collectText(tree).replace(/\s+/g, " ");
  assert.match(text, /Maths · Fractions/);
  assert.match(text, /Class 4A/);
  assert.match(text, /1 of 2 marked/);
  assert.match(text, /Marked today: 1 \/ 2/);

  findElement(tree, n => n.type === "button" && collectText(n).includes("Open attendance register")).props.onClick();
  findElement(tree, n => n.type === "button" && collectText(n).includes("Open timetable")).props.onClick();
  assert.equal(registerClicks, 1);
  assert.equal(timetableClicks, 1);

  const class3Card = findElement(tree, n => n.type === "article" && collectText(n).includes("Class 3A"));
  findElement(class3Card, n => n.type === "button" && collectText(n).includes("Register")).props.onClick();
  assert.equal(registerClassId, "c2");
  findElement(class3Card, n => n.type === "button" && collectText(n).includes("Schedule")).props.onClick();
  assert.equal(timetableClassId, "c2");
});

test("LiveTeacherOverview shows empty day message and unavailable academics alert", () => {
  const LiveTeacherOverview = loadTeacherOverview();
  const emptyDayTree = LiveTeacherOverview({
    schoolId: "s1",
    staffId: "t1",
    academics: {
      status: "ready",
      data: {
        year: { id: "y1", name: "2026-2027", start_date: "2026-06-01", end_date: "2027-04-30", is_current: true },
        classes: [{ id: "c1", name: "Class 4A", grade_code: "4A", subject_focus: "Maths", teacher_names: [], pupils: [] }],
        staff: [],
      },
    },
    operations: { status: "unavailable" },
    timetable: { status: "ready", periods: [] },
    onOpenRegister: () => {},
    onOpenTimetable: () => {},
  });
  assert.match(collectText(emptyDayTree), /No teaching periods scheduled for today/);

  const unavailableTree = LiveTeacherOverview({
    schoolId: "s1",
    staffId: "t1",
    academics: { status: "unavailable" },
    operations: { status: "unavailable" },
    timetable: { status: "unavailable" },
    onOpenRegister: () => {},
    onOpenTimetable: () => {},
  });
  assert.match(collectText(unavailableTree), /Your live academic assignments could not be loaded/);
});

function attendanceOverviewProps(pupils = [{ enrollmentId: "e1" }, { enrollmentId: "e2" }]) {
  return {
    schoolId: "s1",
    staffId: "t1",
    academics: { status: "ready", data: {
      year: { id: "y1", name: "2026-2027" },
      classes: [{ id: "c1", name: "Class 4A", pupils }],
      staff: [],
    } },
    timetable: { status: "ready", periods: [] },
    onOpenRegister: () => {},
    onOpenTimetable: () => {},
  };
}

const readyAttendance = (attendance) => ({ status: "ready", admissions: [], notices: [], attendance, today: "2026-12-15" });

test("teacher overview hides stale counts while refreshing and after failure, then displays recovered data", () => {
  const Overview = loadTeacherOverview();
  const props = attendanceOverviewProps();
  const previous = readyAttendance({ e1: "present", e2: "present" });
  assert.match(collectText(Overview({ ...props, operations: previous })), /Present Today: 2 of 2 pupils/);

  for (const status of ["unavailable", "migration_required"]) {
    const failed = collectText(Overview({ ...props, operations: { status } }));
    assert.match(failed, /Attendance unavailable/);
    assert.doesNotMatch(failed, /Present Today:|Register Marked:|Marked today:/);
  }

  const loading = collectText(Overview({ ...props, operations: previous, attendanceLoading: true }));
  assert.match(loading, /Loading attendance/);
  assert.doesNotMatch(loading, /Present Today:|Register Marked:|Marked today:/);

  const recovered = collectText(Overview({ ...props, operations: readyAttendance({ e1: "present", e2: "absent" }) }));
  assert.match(recovered, /Present Today: 1 of 2 pupils/);
  assert.match(recovered, /Marked today: 2 \/ 2/);
});

test("teacher overview distinguishes zero present, an unmarked register, and an empty roster", () => {
  const Overview = loadTeacherOverview();
  const props = attendanceOverviewProps();
  const zero = collectText(Overview({ ...props, operations: readyAttendance({ e1: "absent", e2: "absent" }) }));
  assert.match(zero, /Present Today: 0 of 2 pupils/);
  assert.match(zero, /Register Marked: 2 of 2 marked/);

  const unmarked = collectText(Overview({ ...props, operations: readyAttendance({ e1: "not_marked" }) }));
  assert.match(unmarked, /Attendance not yet marked/);
  assert.doesNotMatch(unmarked, /Present Today:|Marked today:/);

  const empty = collectText(Overview({ ...attendanceOverviewProps([]), operations: readyAttendance({}) }));
  assert.match(empty, /No enrolled pupils/);
  assert.doesNotMatch(empty, /Present Today:|Marked today:/);
});
