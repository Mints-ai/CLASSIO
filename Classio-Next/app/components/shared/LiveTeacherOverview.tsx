"use client";

import { useState } from "react";
import { CalendarCheck, CalendarDays } from "lucide-react";
import type { AcademicResult } from "../../../lib/academics/live-academics";
import type { LiveOperations } from "../../../lib/academics/live-operations";
import type { TimetableResult } from "../../../lib/academics/live-timetable";
import { CircularRing, type CircularRingItem } from "./CircularRing";
import {
  getLiveSchoolWeek,
  mapLiveTeacherTimetable,
  selectTeacherTimetableSlots,
  type ScheduleSlot,
} from "./teacher-timetable-data";

const card =
  "rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]";

export function LiveTeacherOverview({
  academics,
  operations,
  attendanceLoading = false,
  timetable,
  schoolId,
  staffId,
  onOpenRegister,
  onOpenTimetable,
  onRefresh,
}: {
  academics: AcademicResult;
  operations: LiveOperations;
  attendanceLoading?: boolean;
  timetable: TimetableResult;
  schoolId: string;
  staffId: string;
  onOpenRegister: (classId?: string) => void;
  onOpenTimetable: (classId?: string) => void;
  onRefresh?: () => void;
}) {
  const [spotlightId, setSpotlightId] = useState("");
  const [selectedMetricId, setSelectedMetricId] = useState("marked");

  if (academics.status !== "ready") {
    return (
      <section className={card}>
        <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
          Today’s teaching overview
        </h2>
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
        <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
          Today’s teaching overview
        </h2>
        <p role="status" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          No current academic year is configured for this school.
        </p>
      </section>
    );
  }

  if (classes.length === 0) {
    return (
      <section className={card}>
        <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
          Today’s teaching overview
        </h2>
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
  const activeSlot = todaySlots.find((slot) => slot.id === spotlightId) ?? todaySlots[0] ?? null;

  const totalPupils = classes.reduce((sum, cls) => sum + cls.pupils.length, 0);
  const attendance = !attendanceLoading && operations.status === "ready" ? operations : null;
  const classCounts = attendance && classes.map(({ pupils }) => {
    let marked = 0;
    let present = 0;
    for (const { enrollmentId } of pupils) {
      const status = attendance.attendance[enrollmentId];
      if (status === "present" || status === "absent") marked++;
      if (status === "present") present++;
    }
    return { marked, present };
  });
  const totals = classCounts && classCounts.reduce(
    (sum, counts) => ({ marked: sum.marked + counts.marked, present: sum.present + counts.present }),
    { marked: 0, present: 0 },
  );

  const pulseMetrics: CircularRingItem[] = attendance && totals && totals.marked > 0 ? [
    {
      id: "marked",
      label: "Register Marked",
      subtitle: `${totals.marked} of ${totalPupils} marked`,
      percent: Math.round((totals.marked / totalPupils) * 100),
      delta: attendance.today,
      stroke: "#6366F1",
      track: "#E0E7FF",
      badgeBg: "bg-indigo-50 dark:bg-indigo-500/15",
      badgeText: "text-indigo-700 dark:text-indigo-200",
    },
    {
      id: "present",
      label: "Present Today",
      subtitle: `${totals.present} of ${totalPupils} pupils`,
      percent: Math.round((totals.present / totalPupils) * 100),
      delta: `${classes.length} ${classes.length === 1 ? "class" : "classes"}`,
      stroke: "#10B981",
      track: "#D1FAE5",
      badgeBg: "bg-emerald-50 dark:bg-emerald-500/15",
      badgeText: "text-emerald-700 dark:text-emerald-200",
    },
  ] : [];

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        <section className={`${card} flex flex-col justify-between lg:col-span-7`}>
          {schedule.status !== "ready" ? (
            <div>
              <h2 className="text-[17px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                Today’s timetable
              </h2>
              <p role="alert" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {schedule.status === "denied"
                  ? "You do not have access to this timetable."
                  : schedule.status === "migration_required"
                    ? "The timetable database migration is not installed."
                    : "Today’s live timetable could not be loaded."}
              </p>
            </div>
          ) : !activeSlot ? (
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <h2 className="text-[17px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                  Today’s timetable
                </h2>
                <p role="status" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  No teaching periods scheduled for today.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onOpenTimetable()}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  View weekly timetable
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 rounded-[20px] bg-gradient-to-r from-[#5B4CE6] via-[#6D5DF6] to-[#8B5CF6] p-4 text-white">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-indigo-100">
                    <span className="h-2 w-2 rounded-full bg-violet-200" />
                    <span>
                      Active Lesson · {activeSlot.time} – {activeSlot.endTime}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-[20px] font-medium tracking-[-0.02em]">
                    Class {activeSlot.grade} · {activeSlot.subject} · {activeSlot.title}
                  </h2>
                  {activeSlot.room && (
                    <p className="mt-0.5 text-[12.5px] text-indigo-50/90">{activeSlot.room}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenTimetable()}
                  className="rounded-full bg-white/15 px-3.5 py-2 text-[12px] font-medium text-white backdrop-blur-xs transition hover:bg-white/25"
                >
                  Open timetable
                </button>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {todaySlots.map((slot) => {
                  const isCurrent = slot.id === activeSlot.id;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setSpotlightId(slot.id)}
                      className={`rounded-2xl border p-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                        isCurrent
                          ? "border-indigo-400/50 bg-[#EDE9FE] shadow-xs dark:border-indigo-400/40 dark:bg-indigo-950/40"
                          : "border-slate-100 bg-[#FAFBFD] hover:bg-white dark:border-white/10 dark:bg-white/[0.03]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                        <span>{slot.time}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0F172A] dark:bg-white/10 dark:text-white">
                          {slot.grade}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[12.5px] font-medium text-[#0F172A] dark:text-white">
                        {slot.subject}
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <section className={`${card} flex flex-col justify-between lg:col-span-5`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[17px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                Teaching Pulse
              </h2>
              <p className="text-[11.5px] text-[#94A3B8]">
                {year.name} · Register &amp; class readiness
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenRegister()}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-700 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-800"
            >
              <CalendarCheck className="h-3.5 w-3.5" />
              Open attendance register
            </button>
          </div>

          {pulseMetrics.length > 0 ? <div className="mt-3 grid grid-cols-2 gap-3">
            {pulseMetrics.map((metric) => (
              <CircularRing
                key={metric.id}
                item={metric}
                selected={selectedMetricId === metric.id}
                onSelect={() => setSelectedMetricId(metric.id)}
              />
            ))}
          </div> : (
            <div className="mt-3 rounded-[20px] border border-slate-100 bg-[#FAFBFD] p-4 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200">
              <p role={totalPupils > 0 && !attendanceLoading && !attendance ? "alert" : "status"}>
                {totalPupils === 0 ? "No enrolled pupils in your assigned classes."
                  : attendanceLoading ? "Loading attendance…"
                  : !attendance ? "Attendance unavailable. Today’s marks could not be loaded."
                  : "Attendance not yet marked today."}
              </p>
              {totalPupils > 0 && !attendanceLoading && !attendance && onRefresh && (
                <button type="button" onClick={onRefresh} className="mt-2 font-medium text-indigo-700 underline dark:text-indigo-300">
                  Retry attendance
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      <section className={card}>
        <h3 className="text-[17px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
          Your assigned classes
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls, index) => {
            const counts = classCounts?.[index];
            return (
              <article
                key={cls.id}
                className="flex flex-col justify-between rounded-[20px] border border-slate-100 bg-[#FAFBFD] p-4 dark:border-white/10 dark:bg-white/[0.03]"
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
                  {counts && cls.pupils.length > 0 && (
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {counts.marked > 0 ? `Marked today: ${counts.marked} / ${cls.pupils.length}` : "Attendance not yet marked today."}
                    </p>
                  )}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenRegister(cls.id)}
                    className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-white dark:border-white/15 dark:text-slate-200"
                  >
                    Register
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTimetable(cls.id)}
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
