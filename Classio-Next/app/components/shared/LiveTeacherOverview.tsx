"use client";

import { BookOpen, CalendarCheck, CalendarDays, Users } from "lucide-react";
import type { AcademicResult } from "../../../lib/academics/live-academics";
import type { LiveOperations } from "../../../lib/academics/live-operations";
import type { TimetableResult } from "../../../lib/academics/live-timetable";
import {
  getLiveSchoolWeek,
  mapLiveTeacherTimetable,
  selectTeacherTimetableSlots,
  type ScheduleSlot,
} from "./teacher-timetable-data";

const card =
  "rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]";

export function LiveTeacherOverview({
  academics,
  operations,
  timetable,
  schoolId,
  staffId,
  onOpenRegister,
  onOpenTimetable,
  onRefresh,
}: {
  academics: AcademicResult;
  operations: LiveOperations;
  timetable: TimetableResult;
  schoolId: string;
  staffId: string;
  onOpenRegister: () => void;
  onOpenTimetable: () => void;
  onRefresh?: () => void;
}) {
  void onRefresh;
  if (academics.status !== "ready") {
    return (
      <section className={card}>
        <h2 className="text-lg font-medium text-[#0F172A] dark:text-white">Today’s teaching overview</h2>
        <p role="alert" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Your live academic assignments could not be loaded. No demo records are shown.
        </p>
      </section>
    );
  }

  const { year, classes } = academics.data;
  if (!year) {
    return (
      <section className={card}>
        <h2 className="text-lg font-medium text-[#0F172A] dark:text-white">Today’s teaching overview</h2>
        <p role="status" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          No current academic year is configured for this school.
        </p>
      </section>
    );
  }

  if (classes.length === 0) {
    return (
      <section className={card}>
        <h2 className="text-lg font-medium text-[#0F172A] dark:text-white">Today’s teaching overview</h2>
        <p role="status" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          You have no class assignments in the current academic year. Contact your school administrator if you expect a class roster.
        </p>
      </section>
    );
  }

  const schedule = mapLiveTeacherTimetable(timetable, academics, schoolId, staffId);
  const { todayKey } = getLiveSchoolWeek();
  const todaySlots: ScheduleSlot[] =
    schedule.status === "ready"
      ? selectTeacherTimetableSlots(schedule.periods, "teaching", classes[0].id).filter(
          (slot) => slot.dayKey === todayKey,
        )
      : [];
  const spotlight = todaySlots[0] ?? null;

  const totalPupils = classes.reduce((sum, cls) => sum + cls.pupils.length, 0);
  const attendanceMap = operations.status === "ready" ? operations.attendance : null;
  const markedCount = attendanceMap
    ? classes.reduce(
        (sum, cls) =>
          sum +
          cls.pupils.filter((pupil) => {
            const st = attendanceMap[pupil.enrollmentId];
            return st === "present" || st === "absent";
          }).length,
        0,
      )
    : 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        <section className={`${card} flex flex-col justify-between lg:col-span-7`}>
          {schedule.status !== "ready" ? (
            <div>
              <h2 className="text-lg font-medium text-[#0F172A] dark:text-white">Today’s timetable</h2>
              <p role="alert" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {schedule.status === "denied"
                  ? "You do not have access to this timetable."
                  : schedule.status === "migration_required"
                    ? "The timetable database migration is not installed."
                    : "Today’s live timetable could not be loaded."}
              </p>
            </div>
          ) : !spotlight ? (
            <div className="flex flex-col justify-between gap-3">
              <div>
                <h2 className="text-lg font-medium text-[#0F172A] dark:text-white">Today’s timetable</h2>
                <p role="status" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  No teaching periods scheduled for today.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={onOpenTimetable}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  View weekly timetable
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3 rounded-[20px] bg-gradient-to-r from-[#5B4CE6] via-[#6D5DF6] to-[#8B5CF6] p-4 text-white">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-100">
                    Today’s Lesson · {spotlight.time} – {spotlight.endTime}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">
                    {spotlight.subject} · {spotlight.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-indigo-100">
                    Class {spotlight.grade}
                    {spotlight.room ? ` · ${spotlight.room}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenTimetable}
                  className="rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur hover:bg-white/25"
                >
                  Open timetable
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {todaySlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="rounded-2xl border border-slate-100 bg-[#FAFBFD] px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-white/5"
                  >
                    <p className="font-medium text-indigo-700 dark:text-indigo-300">
                      {slot.time} – {slot.endTime} · Class {slot.grade}
                    </p>
                    <p className="mt-0.5 font-medium text-[#0F172A] dark:text-white">
                      {slot.subject} · {slot.title}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className={`${card} flex flex-col justify-between lg:col-span-5`}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-medium text-[#0F172A] dark:text-white">
                Class &amp; register summary
              </h2>
              <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
                {year.name}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl bg-[#FAFBFD] p-3 dark:bg-white/5">
                <p className="flex items-center gap-1.5 text-[#64748B] dark:text-slate-400">
                  <BookOpen className="h-3.5 w-3.5" /> Assigned classes
                </p>
                <p className="mt-1 text-xl font-semibold text-[#0F172A] dark:text-white">
                  {classes.length}
                </p>
              </div>
              <div className="rounded-2xl bg-[#FAFBFD] p-3 dark:bg-white/5">
                <p className="flex items-center gap-1.5 text-[#64748B] dark:text-slate-400">
                  <Users className="h-3.5 w-3.5" /> Enrolled pupils
                </p>
                <p className="mt-1 text-xl font-semibold text-[#0F172A] dark:text-white">
                  {totalPupils}
                </p>
              </div>
            </div>

            <div className="mt-3 rounded-2xl bg-[#FAFBFD] p-3 text-xs dark:bg-white/5">
              {operations.status === "ready" ? (
                <p className="text-[#0F172A] dark:text-slate-200">
                  Today’s register ({operations.today}):{" "}
                  <span className="font-semibold">
                    {markedCount} of {totalPupils}
                  </span>{" "}
                  marked
                </p>
              ) : (
                <p className="text-slate-600 dark:text-slate-300">
                  Today’s attendance counts are temporarily unavailable.
                </p>
              )}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenRegister}
              className="inline-flex items-center gap-2 rounded-full bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800"
            >
              <CalendarCheck className="h-3.5 w-3.5" />
              Open attendance register
            </button>
          </div>
        </section>
      </div>

      <section className={card}>
        <h3 className="text-base font-medium text-[#0F172A] dark:text-white">Your assigned classes</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => {
            const classMarked = attendanceMap
              ? cls.pupils.filter((p) => {
                  const st = attendanceMap[p.enrollmentId];
                  return st === "present" || st === "absent";
                }).length
              : null;
            return (
              <article
                key={cls.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-100 bg-[#FAFBFD] p-4 dark:border-white/10 dark:bg-white/5"
              >
                <div>
                  <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                    Grade {cls.grade_code}
                  </p>
                  <h4 className="mt-0.5 text-sm font-semibold text-[#0F172A] dark:text-white">
                    {cls.name}
                  </h4>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                    {cls.subject_focus || "Assigned class"} · {cls.pupils.length} pupils
                  </p>
                  {classMarked !== null && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Marked today: {classMarked} / {cls.pupils.length}
                    </p>
                  )}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={onOpenRegister}
                    className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-white dark:border-white/15 dark:text-slate-200"
                  >
                    Register
                  </button>
                  <button
                    type="button"
                    onClick={onOpenTimetable}
                    className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-white dark:border-white/15 dark:text-slate-200"
                  >
                    Schedule
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
