"use client";

import { useState, type FormEvent } from "react";
import {
  BookOpen,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FlaskConical,
  IndianRupee,
  MapPin,
  MessageSquare,
  Palette,
  RotateCcw,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import { LearningProgressChart } from "./LearningProgressChart";
import { STUDENT_PROFILE, TEACHERS, TERM_FEES, TODAY_LESSONS, WEEKLY_TIMETABLE } from "./data";
import type {
  ActiveView,
  DaySchedule,
  HomeworkItem,
  LessonItem,
  ProgressRange,
  StudentDashboardState,
} from "./types";

const CARD_SHELL =
  "rounded-[24px] border border-white/95 bg-white p-5 sm:p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A] dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.45)]";

const PASTEL_TONE: Record<LessonItem["tone"], string> = {
  lavender: "bg-[#DCD6FC] text-[#1E1B4B] dark:bg-[#2E294E] dark:text-indigo-100",
  sky: "bg-[#D1EBFB] text-[#0C4A6E] dark:bg-[#1E3548] dark:text-sky-100",
  mint: "bg-[#D1F2DB] text-[#064E3B] dark:bg-[#1D3B32] dark:text-emerald-100",
  peach: "bg-[#FDE2CA] text-[#78350F] dark:bg-[#3F321D] dark:text-amber-100",
  pink: "bg-[#FCDCE9] text-[#831843] dark:bg-[#422337] dark:text-pink-100",
  butter: "bg-[#F7EEB8] text-[#713F12] dark:bg-[#3D361B] dark:text-yellow-100",
};

const ACCENT_BAR: Record<LessonItem["tone"], string> = {
  lavender: "bg-[#A78BFA]",
  sky: "bg-[#7DD3FC]",
  mint: "bg-[#6EE7B7]",
  peach: "bg-[#FDBA74]",
  pink: "bg-[#F9A8D4]",
  butter: "bg-[#FDE047]",
};

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const HOUR_HEIGHT = 54;

export function TimetableView({
  customLessons = {},
  onSelectLesson,
}: {
  customLessons?: Record<string, LessonItem[]>;
  onSelectLesson: (lesson: LessonItem) => void;
}) {
  const [selectedDayKey, setSelectedDayKey] = useState("wed");

  const mergedWeek: DaySchedule[] = WEEKLY_TIMETABLE.map((day) => ({
    ...day,
    lessons: [...day.lessons, ...(customLessons[day.dayKey] || [])].sort(
      (a, b) => a.startHour - b.startHour
    ),
  }));

  const upNextItems = mergedWeek.flatMap((day) =>
    day.lessons.map((lesson) => ({ dayShort: day.dayShort, lesson }))
  );

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left: 7-Day Hourly Schedule Grid (fixed height card, internal scroll) */}
      <section className="flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] xl:col-span-9 dark:border-white/10 dark:bg-[#181A2A]">
        <div className="classio-scroll min-h-0 flex-1 overflow-auto pr-1">
          <div className="min-w-[740px]">
            {/* Day Column Headers */}
            <div className="sticky top-0 z-20 grid grid-cols-[56px_repeat(7,minmax(0,1fr))] items-center bg-white pb-3 dark:bg-[#181A2A]">
              <div />
              {mergedWeek.map((day) => {
                const isActive = day.dayKey === selectedDayKey;
                return (
                  <button
                    key={day.dayKey}
                    type="button"
                    onClick={() => setSelectedDayKey(day.dayKey)}
                    className="flex flex-col items-center gap-1 py-1 text-center transition"
                  >
                    <span className="text-[11px] font-medium text-[#94A3B8] dark:text-slate-400">
                      {day.dayShort}
                    </span>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-medium transition ${
                        isActive
                          ? "bg-[#18181B] text-white shadow-xs dark:bg-white dark:text-[#18181B]"
                          : "text-[#0F172A] hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                      }`}
                    >
                      {day.dayNum}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Hourly Time Grid */}
            <div className="relative grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-t border-slate-100 dark:border-white/10">
              {/* Time Labels Column */}
              <div className="relative">
                {HOURS.map((hr) => (
                  <div
                    key={hr}
                    style={{ height: `${HOUR_HEIGHT}px` }}
                    className="relative pr-3 text-right"
                  >
                    <span className="relative -top-2 text-[11px] font-normal text-[#94A3B8] tabular-nums dark:text-slate-500">
                      {hr}:00
                    </span>
                  </div>
                ))}
              </div>

              {/* 7 Day Columns */}
              {mergedWeek.map((day) => {
                const isActive = day.dayKey === selectedDayKey;
                return (
                  <div
                    key={day.dayKey}
                    className={`relative border-l border-slate-100 transition-colors dark:border-white/10 ${
                      isActive ? "bg-[#F8FAFC]/85 dark:bg-white/[0.03]" : ""
                    }`}
                    style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
                  >
                    {HOURS.map((hr) => (
                      <div
                        key={hr}
                        style={{ height: `${HOUR_HEIGHT}px` }}
                        className="border-b border-slate-100/80 dark:border-white/5"
                      />
                    ))}

                    {day.lessons.map((lesson) => {
                      const topPx = (lesson.startHour - 8) * HOUR_HEIGHT + 3;
                      const heightPx = Math.max(46, (lesson.durationMin / 60) * HOUR_HEIGHT - 6);
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => onSelectLesson(lesson)}
                          style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                          className={`absolute right-1.5 left-1.5 z-10 flex flex-col justify-start overflow-hidden rounded-[12px] px-2.5 py-2 text-left transition duration-150 hover:-translate-y-0.5 hover:shadow-md ${PASTEL_TONE[lesson.tone]}`}
                        >
                          <p className="truncate text-[11.5px] font-medium leading-tight">
                            {lesson.shortTitle || lesson.title}
                          </p>
                          <p className="mt-0.5 truncate text-[10.5px] opacity-75 tabular-nums">
                            {lesson.time} – {lesson.endTime}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Right: Up next list (same locked height, scrolls internally) */}
      <aside className="flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] xl:col-span-3 dark:border-white/10 dark:bg-[#181A2A]">
        <div className="shrink-0">
          <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
            Up next
          </h2>
          <p className="mt-0.5 text-[12px] text-[#94A3B8] dark:text-slate-400">
            Your teachers this week
          </p>
        </div>

        <div className="classio-scroll mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {upNextItems.map(({ dayShort, lesson }) => {
            const teacher = TEACHERS[lesson.teacherId] || TEACHERS.rohan;
            return (
              <button
                key={`${dayShort}-${lesson.id}`}
                type="button"
                onClick={() => onSelectLesson(lesson)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl py-1.5 pr-1 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.04]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`h-9 w-[3px] shrink-0 rounded-full ${ACCENT_BAR[lesson.tone]}`} />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[#0F172A] dark:text-white">
                      {lesson.shortTitle || lesson.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#94A3B8] dark:text-slate-400">
                      {dayShort} · {lesson.time} · {lesson.durationMin} min
                    </p>
                  </div>
                </div>

                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ring-2 ring-white shadow-2xs dark:ring-[#181A2A] ${teacher.avatarBg} ${teacher.avatarText}`}
                  title={teacher.name}
                >
                  {teacher.initials}
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

export function LearningView({
  onSelectLesson,
  onMessageTeacher,
}: {
  onSelectLesson: (lesson: LessonItem) => void;
  onMessageTeacher: (teacherId: string) => void;
}) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
      <section className={`${CARD_SHELL} flex min-h-0 flex-col overflow-hidden lg:col-span-8`}>
        <div className="shrink-0">
          <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
            Learning Materials & Recaps
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#94A3B8] dark:text-slate-400">
            Teacher notes, worksheets, and study guides for Class 4A
          </p>
        </div>

        <div className="classio-scroll mt-5 grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto pr-1 sm:grid-cols-2">
          {TODAY_LESSONS.map((lesson) => {
            const teacher = TEACHERS[lesson.teacherId];
            return (
              <div
                key={lesson.id}
                className={`flex flex-col justify-between rounded-[22px] p-5 ${PASTEL_TONE[lesson.tone]}`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-[#18181B] px-2.5 py-0.5 text-[11px] font-medium text-white">
                      {lesson.subject}
                    </span>
                    <span className="text-xs font-medium opacity-80">{teacher.name}</span>
                  </div>
                  <h3 className="mt-3 text-[16px] font-medium">{lesson.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed opacity-85">{lesson.recap}</p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectLesson(lesson)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>View learning materials</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onMessageTeacher(teacher.id)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:bg-white"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Ask {teacher.initials}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <aside className={`${CARD_SHELL} flex min-h-0 flex-col overflow-hidden lg:col-span-4`}>
        <div className="classio-scroll min-h-0 flex-1 overflow-y-auto pr-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECE9FE] px-3 py-1 text-xs font-medium text-[#4338CA] dark:bg-indigo-500/20 dark:text-indigo-200">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Featured Worksheet</span>
          </span>
          <h3 className="mt-3 text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
            Comparing Fractions
          </h3>
          <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">
            Practice halves and quarters with visual fraction bars prepared by Mr. Rohan Verma.
          </p>
          <div className="mt-5 space-y-2.5">
            <a
              href="/worksheet.html"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-2xl border border-slate-100 bg-[#F8FAFC] px-4 py-3 text-sm font-medium text-[#0F172A] transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white"
            >
              <span className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-sky-600" />
                Interactive HTML Worksheet
              </span>
              <ExternalLink className="h-4 w-4 text-[#64748B]" />
            </a>
            <a
              href="/sample-fractions.pdf"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-2xl border border-slate-100 bg-[#F8FAFC] px-4 py-3 text-sm font-medium text-[#0F172A] transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white"
            >
              <span className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-indigo-600" />
                Fractions Visual Guide PDF
              </span>
              <ExternalLink className="h-4 w-4 text-[#64748B]" />
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}

export function HomeworkFullView({
  homework,
  onToggleHomework,
  onInspectHomework,
}: {
  homework: HomeworkItem[];
  onToggleHomework: (id: string) => void;
  onInspectHomework: (item: HomeworkItem) => void;
}) {
  const completedCount = homework.filter((h) => h.completed).length;
  const averageProgress = Math.round(homework.reduce((acc, h) => acc + h.progress, 0) / homework.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <div className={`${CARD_SHELL} flex shrink-0 flex-wrap items-center justify-between gap-4`}>
        <div>
          <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
            Daily Homework Tracker
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#94A3B8] dark:text-slate-400">
            {completedCount} of {homework.length} tasks finished · {averageProgress}% overall completion
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-2 w-40 overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-white/10">
            <div
              className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
              style={{ width: `${averageProgress}%` }}
            />
          </div>
          <span className="text-[22px] font-normal tabular-nums text-[#0F172A] dark:text-white">
            {averageProgress}%
          </span>
        </div>
      </div>

      <div className="classio-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto pr-1 md:grid-cols-2">
        {homework.map((item) => (
          <div key={item.id} className={CARD_SHELL}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-full bg-[#F5F6FA] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B] dark:bg-white/10 dark:text-slate-300">
                  {item.subject} · {item.dueLabel}
                </span>
                <h3 className="mt-2 text-[16px] font-medium text-[#0F172A] dark:text-white">{item.title}</h3>
                <p className="mt-1 text-[13px] text-[#64748B] dark:text-slate-400">{item.description}</p>
              </div>
              <span className="text-[24px] font-normal tabular-nums text-[#1E293B] dark:text-white">
                {item.progress}%
              </span>
            </div>

            <div className="mt-4 h-[5px] w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  item.completed ? "bg-emerald-500" : "bg-[#38BDF8]"
                }`}
                style={{ width: `${item.progress}%` }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleHomework(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition ${
                  item.completed
                    ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "bg-[#18181B] text-white hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
                }`}
              >
                <Check className="h-3.5 w-3.5" />
                <span>{item.completed ? "Completed" : "Mark complete"}</span>
              </button>
              <button
                type="button"
                onClick={() => onInspectHomework(item)}
                className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-[#0F172A] transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white"
              >
                {item.worksheetTitle ? "Open worksheet" : "View details"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProgressFullView({
  range,
  onRangeChange,
}: {
  range: ProgressRange;
  onRangeChange: (next: ProgressRange) => void;
}) {
  return (
    <div className="classio-scroll flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1">
      <LearningProgressChart range={range} onRangeChange={onRangeChange} expanded />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {[
          {
            subject: "Mathematics",
            score: "84%",
            note: "Strong mastery of halves, quarters & shaded fraction grids.",
            tone: "bg-[#D1EBFB] text-[#0C4A6E]",
          },
          {
            subject: "English Literature",
            score: "86%",
            note: "Consistent reading logs and expressive vocabulary in discussions.",
            tone: "bg-[#DCD6FC] text-[#312E81]",
          },
          {
            subject: "Environmental Studies",
            score: "76%",
            note: "Thoughtful field observations during the Garden Lab walk.",
            tone: "bg-[#D1F2DB] text-[#064E3B]",
          },
        ].map((card) => (
          <div key={card.subject} className={CARD_SHELL}>
            <div className="flex items-center justify-between">
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${card.tone}`}>{card.subject}</span>
              <span className="text-[24px] font-normal tabular-nums text-[#0F172A] dark:text-white">
                {card.score}
              </span>
            </div>
            <p className="mt-3 text-sm text-[#64748B] dark:text-slate-400">{card.note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RailSectionView({
  section,
  state,
  onBackToday,
  onOpenAttendanceModal,
  onMarkPresent,
  onSendMessage,
  onToggleEventRsvp,
  onToggleClub,
  onRunSimulation,
  onResetDemo,
}: {
  section: Exclude<ActiveView, "today" | "timetable" | "learning" | "homework" | "progress">;
  state: StudentDashboardState;
  onBackToday: () => void;
  onOpenAttendanceModal: () => void;
  onMarkPresent: () => void;
  onSendMessage: (teacherId: string, text: string) => void;
  onToggleEventRsvp: (id: string) => void;
  onToggleClub: (id: string) => void;
  onRunSimulation: (preset: "normal" | "absent" | "completed" | "announcement") => void;
  onResetDemo: () => void;
}) {
  const [selectedTeacher, setSelectedTeacher] = useState("rohan");
  const [messageDraft, setMessageDraft] = useState("");

  if (section === "attendance") {
    const weekDays = [
      { day: "Mon 23 Nov", status: "Present" },
      { day: "Tue 24 Nov", status: "Present" },
      {
        day: "Wed 25 Nov",
        status:
          state.attendance === "present"
            ? "Present"
            : state.attendance === "absent"
            ? "Absence reported"
            : "Not marked",
      },
      { day: "Thu 26 Nov", status: "Upcoming" },
      { day: "Fri 27 Nov", status: "Upcoming" },
    ];
    return (
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`${CARD_SHELL} classio-scroll min-h-0 overflow-y-auto lg:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">
                {STUDENT_PROFILE.firstName}&apos;s Weekly Register
              </h2>
              <p className="text-xs text-[#94A3B8] dark:text-slate-400">
                Week of 23–27 November · Class 4A
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onMarkPresent}
                className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-emerald-700"
              >
                Mark Present
              </button>
              <button
                type="button"
                onClick={onOpenAttendanceModal}
                className="rounded-full bg-[#18181B] px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
              >
                Report Absence
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-5">
            {weekDays.map((item) => (
              <div
                key={item.day}
                className="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3.5 dark:border-white/10 dark:bg-white/5"
              >
                <p className="text-xs font-medium text-[#0F172A] dark:text-white">{item.day}</p>
                <span
                  className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    item.status === "Present"
                      ? "bg-[#D1F2DB] text-[#065F46]"
                      : item.status === "Absence reported"
                      ? "bg-rose-100 text-rose-700"
                      : item.status === "Not marked"
                      ? "bg-[#FCEFC7] text-[#92400E]"
                      : "bg-slate-200/70 text-slate-600"
                  }`}
                >
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className={`${CARD_SHELL} classio-scroll min-h-0 overflow-y-auto lg:col-span-5`}>
          <h3 className="text-[16px] font-medium text-[#0F172A] dark:text-white">Absence Reports</h3>
          <p className="mt-0.5 text-xs text-[#94A3B8] dark:text-slate-400">
            Submitted notes appear directly in Mr. Rohan Verma&apos;s register
          </p>
          <div className="mt-4 space-y-2.5">
            {state.absenceReports.length === 0 ? (
              <p className="rounded-2xl bg-slate-50 p-4 text-sm text-[#64748B] dark:bg-white/5 dark:text-slate-400">
                No absences reported this week.
              </p>
            ) : (
              state.absenceReports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-2xl border border-slate-100 bg-[#FFF7F7] p-3.5 dark:border-white/10 dark:bg-rose-950/20"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#0F172A] dark:text-white">{rep.reason}</span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                      {rep.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">{rep.date}</p>
                  {rep.note && <p className="mt-1.5 text-xs text-[#0F172A] dark:text-slate-200">{rep.note}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  if (section === "messages") {
    const teacher = TEACHERS[selectedTeacher] || TEACHERS.rohan;
    const thread = state.messages.filter((m) => m.teacherId === teacher.id);

    const handleSend = (e: FormEvent) => {
      e.preventDefault();
      if (!messageDraft.trim()) return;
      onSendMessage(teacher.id, messageDraft.trim());
      setMessageDraft("");
    };

    return (
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
        <div className={`${CARD_SHELL} classio-scroll min-h-0 overflow-y-auto lg:col-span-4`}>
          <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">Class 4A Teachers</h2>
          <p className="mt-0.5 text-xs text-[#94A3B8] dark:text-slate-400">
            Select a teacher to read updates or send a message
          </p>
          <div className="mt-4 space-y-2">
            {Object.values(TEACHERS).map((item) => {
              const active = item.id === teacher.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedTeacher(item.id)}
                  className={`flex w-full items-center justify-between rounded-2xl p-3 text-left transition ${
                    active
                      ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                      : "bg-slate-50 text-[#0F172A] hover:bg-slate-100 dark:bg-white/5 dark:text-white"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ${item.avatarBg} ${item.avatarText}`}
                    >
                      {item.initials}
                    </span>
                    <div>
                      <p className="text-sm font-medium">{item.name}</p>
                      <p className={`text-xs ${active ? "text-slate-300 dark:text-slate-600" : "text-[#64748B]"}`}>
                        {item.subject}
                      </p>
                    </div>
                  </div>
                  <span className={`h-2.5 w-2.5 rounded-full ${item.online ? "bg-emerald-400" : "bg-slate-300"}`} />
                </button>
              );
            })}
          </div>
        </div>

        <div className={`${CARD_SHELL} flex min-h-0 flex-col justify-between overflow-hidden lg:col-span-8`}>
          <div className="flex shrink-0 items-center justify-between border-b border-slate-100 pb-4 dark:border-white/10">
            <div>
              <h3 className="text-base font-medium text-[#0F172A] dark:text-white">{teacher.name}</h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">{teacher.role}</p>
            </div>
            <span className="rounded-full bg-[#D1F2DB] px-3 py-1 text-xs font-medium text-[#065F46]">
              {teacher.online ? "Online" : "Offline"}
            </span>
          </div>

          <div className="classio-scroll my-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            {thread.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#64748B]">
                Start a conversation with {teacher.name}.
              </p>
            ) : (
              thread.map((msg) => (
                <div key={msg.id} className={`flex flex-col ${msg.sender === "student" ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                      msg.sender === "student"
                        ? "bg-[#18181B] text-white dark:bg-indigo-500"
                        : "bg-[#F5F6FB] text-[#0F172A] dark:bg-white/10 dark:text-white"
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="mt-1 text-[11px] text-[#64748B]">
                    {msg.author} · {msg.timestamp}
                  </span>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSend} className="flex shrink-0 gap-2">
            <input
              type="text"
              value={messageDraft}
              onChange={(e) => setMessageDraft(e.target.value)}
              placeholder={`Message ${teacher.name}...`}
              className="flex-1 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-[#0F172A] focus:border-[#18181B] focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (section === "events") {
    return (
      <div className="classio-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto pr-1 md:grid-cols-3">
        {state.events.map((evt) => (
          <div key={evt.id} className={`${CARD_SHELL} flex flex-col justify-between`}>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCD6FC] px-3 py-1 text-xs font-medium text-[#312E81]">
                <Calendar className="h-3.5 w-3.5" />
                <span>{evt.category}</span>
              </span>
              <h3 className="mt-3 text-[16px] font-medium text-[#0F172A] dark:text-white">{evt.title}</h3>
              <p className="mt-1.5 text-sm text-[#64748B] dark:text-slate-400">{evt.description}</p>
              <div className="mt-4 space-y-1 text-xs text-[#64748B] dark:text-slate-400">
                <p className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> {evt.date} · {evt.time}
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> {evt.venue}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleEventRsvp(evt.id)}
              className={`mt-5 flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-medium transition ${
                evt.rsvp
                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "bg-[#18181B] text-white hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
              }`}
            >
              {evt.rsvp ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CalendarCheck className="h-3.5 w-3.5" />}
              <span>{evt.rsvp ? "Attending · RSVP Confirmed" : "RSVP to attend"}</span>
            </button>
          </div>
        ))}
      </div>
    );
  }

  if (section === "extracurriculars") {
    return (
      <div className="classio-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto pr-1 md:grid-cols-2">
        {state.clubs.map((club) => (
          <div key={club.id} className={`${CARD_SHELL} flex items-center justify-between gap-4`}>
            <div className="flex items-start gap-3.5">
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${PASTEL_TONE[club.tone]}`}>
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-[16px] font-medium text-[#0F172A] dark:text-white">{club.name}</h3>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  {club.schedule} · {club.mentor}
                </p>
                <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#64748B] dark:text-slate-400">
                  <Users className="h-3.5 w-3.5" /> {club.spotsLeft} spots left
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleClub(club.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-medium transition ${
                club.enrolled
                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "bg-[#18181B] text-white hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
              }`}
            >
              {club.enrolled ? "Enrolled" : "Join club"}
            </button>
          </div>
        ))}
      </div>
    );
  }

  if (section === "fees") {
    return (
      <div className={`${CARD_SHELL} classio-scroll min-h-0 flex-1 overflow-y-auto`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">Term Fees & Receipts</h2>
            <p className="text-xs text-[#94A3B8] dark:text-slate-400">
              Sunrise Public School · Student ID {STUDENT_PROFILE.schoolId}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D1F2DB] px-3.5 py-1.5 text-xs font-medium text-[#065F46]">
            <Check className="h-3.5 w-3.5" />
            <span>Term 2 Paid in Full</span>
          </span>
        </div>

        <div className="mt-5 space-y-3">
          {TERM_FEES.map((fee) => (
            <div
              key={fee.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#F8FAFC] p-4 dark:border-white/10 dark:bg-white/5"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]">
                  <IndianRupee className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[#0F172A] dark:text-white">{fee.title}</p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    {fee.term} · {fee.dueDate}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-lg font-normal tabular-nums text-[#0F172A] dark:text-white">{fee.amount}</span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    fee.status === "Paid"
                      ? "bg-[#D1F2DB] text-[#065F46]"
                      : "bg-[#FCEFC7] text-[#92400E]"
                  }`}
                >
                  {fee.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`${CARD_SHELL} classio-scroll min-h-0 flex-1 overflow-y-auto`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[18px] font-medium text-[#0F172A] dark:text-white">
            <FlaskConical className="h-5 w-5 text-indigo-500" />
            <span>Demo Simulations</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8] dark:text-slate-400">
            Preview different school-day states for Anaya Nair without leaving the dashboard
          </p>
        </div>
        <button
          type="button"
          onClick={onResetDemo}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-[#0F172A] transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset demo data</span>
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            id: "normal" as const,
            title: "Morning Arrival",
            desc: "Marks Anaya present and resets daily tasks to morning baseline.",
            tone: "bg-[#D1F2DB] text-[#064E3B]",
          },
          {
            id: "completed" as const,
            title: "All Homework Done",
            desc: "Sets every Class 4A homework task to 100% completed.",
            tone: "bg-[#D1EBFB] text-[#0C4A6E]",
          },
          {
            id: "absent" as const,
            title: "Reported Absence",
            desc: "Simulates a family medical absence submission for Wed, 25 Nov.",
            tone: "bg-[#FDE2CA] text-[#78350F]",
          },
          {
            id: "announcement" as const,
            title: "Teacher Reply",
            desc: "Adds a fresh encouragement note from Mr. Rohan Verma.",
            tone: "bg-[#DCD6FC] text-[#312E81]",
          },
        ].map((sim) => (
          <button
            key={sim.id}
            type="button"
            onClick={() => {
              onRunSimulation(sim.id);
              onBackToday();
            }}
            className={`rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${sim.tone}`}
          >
            <p className="text-sm font-medium">{sim.title}</p>
            <p className="mt-1 text-xs opacity-85">{sim.desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
