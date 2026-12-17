import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { transformSync } from "next/dist/build/swc/index.js";

const require = createRequire(import.meta.url);

function loadAttendanceModule() {
  const { code } = transformSync(
    readFileSync(new URL("../app/student/LiveFamilyAttendance.tsx", import.meta.url), "utf8"),
    {
      filename: "../app/student/LiveFamilyAttendance.tsx",
      jsc: {
        parser: { syntax: "typescript", tsx: true },
        transform: { react: { runtime: "automatic" } },
      },
      module: { type: "commonjs" },
    },
  );
  const exports = {};
  const modules = {
    react: {
      useState: initial => [typeof initial === "function" ? initial() : initial, () => {}],
    },
  };
  new Function("require", "exports", code)(name => modules[name] ?? require(name), exports);
  return exports;
}

function collectText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(" ");
  if (node.props) return collectText(node.props.children);
  return "";
}

test("buildMonthGrid aligns December 2026 Sunday-to-Saturday, shifts across year boundaries, and summarizeAttendanceMonth never counts missing marks as absences", () => {
  const { buildMonthGrid, shiftMonthKey, summarizeAttendanceMonth } = loadAttendanceModule();
  assert.equal(shiftMonthKey("2026-12", 1), "2027-01");
  assert.equal(shiftMonthKey("2027-01", -1), "2026-12");
  const grid = buildMonthGrid("2026-12");
  // Dec 1, 2026 is Tuesday (0=Sun, 1=Mon, 2=Tue) and has 31 days
  assert.equal(grid.startWeekday, 2);
  assert.equal(grid.daysInMonth, 31);

  const summary = summarizeAttendanceMonth([
    { attendance_date: "2026-12-01", status: "present" },
    { attendance_date: "2026-12-02", status: "present" },
    { attendance_date: "2026-12-03", status: "absent" },
    { attendance_date: "2026-12-04", status: "not_marked" },
    { attendance_date: "2026-11-30", status: "absent" },
  ], "2026-12");

  assert.deepEqual(summary, { presentCount: 2, absentCount: 1, notMarkedCount: 1 });
});

test("each calendar button announces its full date and mark even when phone labels are abbreviated", () => {
  const { LiveFamilyAttendance } = loadAttendanceModule();
  const calendar = LiveFamilyAttendance({ rows: [
    { attendance_date: "2026-12-01", status: "present" },
    { attendance_date: "2026-12-02", status: "absent" },
    { attendance_date: "2026-12-03", status: "not_marked" },
  ] });
  const dates = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node?.props) return;
    if (node.type === "button" && "aria-pressed" in node.props) dates.push(node.props);
    visit(node.props.children);
  }
  visit(calendar);
  assert.equal(dates.length, 31);
  assert.deepEqual(dates.slice(0, 4).map(day => day["aria-label"]), [
    "2026-12-01, Present", "2026-12-02, Absent", "2026-12-03, Not marked", "2026-12-04, No mark recorded",
  ]);
  assert.equal(dates.filter(day => day["aria-pressed"]).length, 1);
});

test("LiveFamilyAttendance renders Sunday-to-Saturday headers, summary, and empty-record message", () => {
  const { LiveFamilyAttendance } = loadAttendanceModule();
  const populated = LiveFamilyAttendance({
    rows: [
      { attendance_date: "2026-12-15", status: "present" },
      { attendance_date: "2026-12-14", status: "absent" },
    ],
  });
  const text = collectText(populated).replace(/\s+/g, " ");
  assert.match(text, /Sun Mon Tue Wed Thu Fri Sat/);
  assert.match(text, /Present \(\s*December 2026\s*\) 1/);
  assert.match(text, /Absent \(\s*December 2026\s*\) 1/);
  assert.match(text, /Selected day 2026-12-15 Present/);

  const empty = LiveFamilyAttendance({ rows: [] });
  const emptyText = collectText(empty).replace(/\s+/g, " ");
  assert.match(emptyText, /No attendance mark recorded for this date/);
  assert.match(emptyText, /No attendance records for this enrolment yet/);
});
