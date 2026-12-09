"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";
import type { TimetableResult } from "../../../lib/academics/live-timetable";
import type { AcademicResult } from "../../../lib/academics/live-academics";
import { TimetableEditor, type EditorPeriod } from "./TimetableEditor";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
  .map((label, index) => ({ label, dayShort: label.slice(0, 3), dayKey: String(index + 1) }));
const limits = { title: 180, subject: 100, room: 100, description: 1000 };
const panel = "rounded-[24px] border border-white/90 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#181A2A]";
const stale = "This period changed. Close this dialog and reopen the refreshed period.";

export const clock = (minute: number) =>
  String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");

function minutes(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export function LiveTimetableWorkspace({ result, academics, schoolId, staffId, isAdmin, onRefresh }: {
  result: TimetableResult;
  academics: AcademicResult;
  schoolId: string;
  staffId: string;
  isAdmin: boolean;
  onRefresh: () => void;
}) {
  const [success, setSuccess] = useState("");
  if (!isAdmin) return null;
  if (result.status !== "ready" || academics.status !== "ready") {
    return (
      <section className={panel}>
        <h2 className="font-medium">Timetable unavailable</h2>
        <p role="alert" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {result.status === "migration_required" ? "The timetable database migration is not installed." : "The live timetable could not be loaded."}
        </p>
        <button className="mt-3 rounded-full border px-4 py-2 text-sm" type="button" onClick={onRefresh}>Retry</button>
      </section>
    );
  }

  const { year, classes, staff } = academics.data;
  if (!year || !classes.length) {
    return <p role="status" className={panel}>{year ? "No classes in the current academic year." : "No current academic year is configured."}</p>;
  }
  const yearId = year.id;
  const classIds = new Set(classes.map((item) => item.id));
  const names = new Map(staff.map((item) => [item.id, item.full_name]));
  const activeTeachers = new Set(staff.filter((item) => item.is_active && item.staff_role === "teacher").map((item) => item.id));
  const teachersForClass = (id: string) => classes.find((item) => item.id === id)?.teachers
    .filter((teacher) => activeTeachers.has(teacher.id)) ?? [];
  const periods: EditorPeriod[] = result.periods.filter((period) =>
    period.school_id === schoolId && period.academic_year_id === yearId && classIds.has(period.class_id)
  ).map((period) => ({
    id: period.id, grade: period.class_id, dayKey: String(period.day_of_week),
    teacherId: period.teacher_id, updatedAt: period.updated_at,
    time: clock(period.start_minute), endTime: clock(period.end_minute),
    subject: period.subject, title: period.title, room: period.room, description: period.description,
  }));

  async function savePeriod(draft: EditorPeriod, original?: EditorPeriod) {
    const start = minutes(draft.time), end = minutes(draft.endTime);
    if (!teachersForClass(draft.grade).some((teacher) => teacher.id === draft.teacherId)
      || !Number.isInteger(start) || !Number.isInteger(end) || start < 480 || end > 1080 || end <= start) {
      return "Select an assigned teacher and a valid start and end time.";
    }
    if (original && !original.updatedAt) return stale;
    setSuccess("");
    const { data, error } = await createSupabaseBrowserClient().rpc("save_timetable_period", {
      p_school_id: schoolId, p_year_id: yearId, p_class_id: draft.grade, p_teacher_id: draft.teacherId,
      p_day: Number(draft.dayKey), p_start: start, p_end: end, p_subject: draft.subject,
      p_title: draft.title, p_room: draft.room, p_description: draft.description,
      ...(original ? { p_id: original.id, p_expected_updated_at: original.updatedAt } : {}),
    });
    if (error?.code === "23P01") return "Overlapping class, teacher or room booking. Choose another time.";
    if (error?.code === "40001") {
      onRefresh();
      return stale;
    }
    return error || !data ? "Could not save the timetable change." : null;
  }

  async function removePeriod(period: EditorPeriod) {
    if (!period.updatedAt) return stale;
    setSuccess("");
    const { data, error } = await createSupabaseBrowserClient().rpc("remove_timetable_period", {
      p_school_id: schoolId, p_id: period.id, p_expected_updated_at: period.updatedAt,
    });
    if (!error && data === false) {
      onRefresh();
      return stale;
    }
    return error || data !== true ? "Could not remove the timetable period." : null;
  }

  const today = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short" }).format(new Date());
  return (
    <>
      {success && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{success}</p>}
      <TimetableEditor
        key={JSON.stringify([schoolId, staffId, yearId])}
        initialGrade={classes[0].id}
        initialDay={days.find((day) => day.dayShort === today)?.dayKey ?? "1"}
        classes={classes}
        days={days}
        periods={periods}
        teachersForClass={teachersForClass}
        getTeacherName={(id) => names.get(id) ?? "Assigned teacher"}
        defaultTeacher={(id) => teachersForClass(id)[0]?.id ?? ""}
        savePeriod={savePeriod}
        removePeriod={removePeriod}
        onSaved={(message) => { setSuccess(message); onRefresh(); }}
        onRefresh={onRefresh}
        limits={limits}
      />
    </>
  );
}
