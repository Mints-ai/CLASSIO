"use client";

import { useState } from "react";
import type { AttendanceStatus } from "../../lib/types/database";

export type FamilyAttendanceRow = {
  attendance_date: string;
  status: AttendanceStatus;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function currentIndiaMonthKey(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).format(now);
}

export function resolveInitialMonthKey(rows: readonly FamilyAttendanceRow[], now = new Date()): string {
  const sorted = [...rows]
    .map((r) => r.attendance_date)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const latest = sorted[sorted.length - 1];
  return latest ? latest.slice(0, 7) : currentIndiaMonthKey(now);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const date = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const date = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, 1));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function buildMonthGrid(monthKey: string) {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  const startWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return { year, monthKey, startWeekday, daysInMonth };
}

export function summarizeAttendanceMonth(
  rows: readonly FamilyAttendanceRow[],
  monthKey: string,
) {
  let presentCount = 0;
  let absentCount = 0;
  let notMarkedCount = 0;
  for (const row of rows) {
    if (!row.attendance_date.startsWith(monthKey + "-")) continue;
    if (row.status === "present") presentCount++;
    else if (row.status === "absent") absentCount++;
    else notMarkedCount++;
  }
  return { presentCount, absentCount, notMarkedCount };
}

export function LiveFamilyAttendance({ rows }: { rows: FamilyAttendanceRow[] }) {
  const [monthKey, setMonthKey] = useState(() => resolveInitialMonthKey(rows));
  const [selectedDate, setSelectedDate] = useState(() => {
    const sorted = [...rows]
      .map((r) => r.attendance_date)
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();
    return sorted[sorted.length - 1] ?? `${resolveInitialMonthKey(rows)}-01`;
  });

  const byDate = new Map(rows.map((r) => [r.attendance_date, r.status] as const));
  const { startWeekday, daysInMonth } = buildMonthGrid(monthKey);
  const summary = summarizeAttendanceMonth(rows, monthKey);
  const selectedStatus = byDate.get(selectedDate);

  const navigateMonth = (delta: number) => {
    const nextMonth = shiftMonthKey(monthKey, delta);
    setMonthKey(nextMonth);
    setSelectedDate(`${nextMonth}-01`);
  };

  const cells: (number | null)[] = [
    ...Array.from({ length: startWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="mt-4 space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900">
          <p className="text-xs text-emerald-700">Present ({formatMonthLabel(monthKey)})</p>
          <p className="mt-1 text-xl font-semibold">{summary.presentCount}</p>
        </div>
        <div className="rounded-2xl bg-rose-50 p-3 text-sm text-rose-900">
          <p className="text-xs text-rose-700">Absent ({formatMonthLabel(monthKey)})</p>
          <p className="mt-1 text-xl font-semibold">{summary.absentCount}</p>
        </div>
        <div className="col-span-2 rounded-2xl bg-slate-50 dark:bg-white/5 p-3 text-xs text-slate-600 dark:text-slate-300 sm:col-span-1">
          <p className="font-medium text-slate-800 dark:text-white">Read-only record</p>
          <p className="mt-1">Days with no recorded mark are never counted as absences.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 dark:bg-white/5 px-3 py-2">
        <button
          type="button"
          onClick={() => navigateMonth(-1)}
          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 dark:bg-[#24243c] hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          Previous
        </button>
        <p aria-live="polite" className="text-sm font-semibold text-slate-900 dark:text-white">{formatMonthLabel(monthKey)}</p>
        <button
          type="button"
          onClick={() => navigateMonth(1)}
          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 dark:bg-[#24243c] hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          Next
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-1 font-medium text-slate-600 dark:text-slate-300">
            {day}
          </div>
        ))}
        {cells.map((day, idx) => {
          if (day === null) {
            return <div key={`blank-${idx}`} className="h-14 rounded-xl bg-slate-50/50 dark:bg-white/5" />;
          }
          const iso = `${monthKey}-${String(day).padStart(2, "0")}`;
          const status = byDate.get(iso);
          const isSelected = selectedDate === iso;
          const tone =
            status === "present"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : status === "absent"
                ? "border-rose-200 bg-rose-50 text-rose-900"
                : status === "not_marked"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-slate-100 bg-white text-slate-700 dark:text-slate-200 dark:bg-[#24243c]";
          const label =
            status === "present"
              ? "Present"
              : status === "absent"
                ? "Absent"
                : status === "not_marked"
                  ? "Not marked"
                  : "";
          return (
            <button
              key={iso}
              type="button"
              onClick={() => setSelectedDate(iso)}
              aria-pressed={isSelected}
              aria-label={`${iso}, ${label || "No mark recorded"}`}
              className={`flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-0.5 py-1 transition ${tone} ${
                isSelected ? "ring-2 ring-indigo-600 ring-offset-1 dark:ring-indigo-300 dark:ring-offset-[#181A2A]" : ""
              }`}
            >
              <span className="text-xs font-semibold">{day}</span>
              <span aria-hidden="true" className="hidden text-[10px] font-medium sm:inline">{label || "—"}</span>
              <span aria-hidden="true" className="text-xs font-semibold sm:hidden">{status==="present"?"P":status==="absent"?"A":status==="not_marked"?"?":"—"}</span>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-300 sm:hidden">P = Present · A = Absent · ? = Not marked · — = No record</p>
      <div aria-live="polite" aria-atomic="true" className="rounded-2xl border border-slate-200 bg-slate-50 dark:bg-white/5 p-4 text-sm">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Selected day</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <time dateTime={selectedDate} className="font-semibold text-slate-900 dark:text-white">
            {selectedDate}
          </time>
          {selectedStatus === "present" ? (
            <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-medium text-emerald-800">
              Present
            </span>
          ) : selectedStatus === "absent" ? (
            <span className="rounded-full bg-rose-100 px-3 py-0.5 text-xs font-medium text-rose-800">
              Absent
            </span>
          ) : selectedStatus === "not_marked" ? (
            <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-medium text-amber-800">
              Not marked
            </span>
          ) : (
            <span className="text-xs text-slate-600 dark:text-slate-300">No attendance mark recorded for this date.</span>
          )}
        </div>
      </div>

      {rows.length === 0 && (
        <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
          No attendance records for this enrolment yet.
        </p>
      )}
    </div>
  );
}
