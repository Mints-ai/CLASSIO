"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  FlaskConical,
  FolderOpen,
  Image as ImageIcon,
  IndianRupee,
  MapPin,
  Megaphone,
  MessageSquare,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import { PupilProgressUpdates } from "./PupilProgressUpdates";
import { LearningProgressChart } from "./LearningProgressChart";
import { readSchoolNotices } from "../shared/school-notices";
import { getTimetableTeacher, useClassTimetable } from "../shared/school-timetable";
import { STUDENT_PROFILE, TEACHERS, TERM_FEES, TODAY_LESSONS } from "./data";
import type {
  ActiveView,
  DaySchedule,
  HomeworkItem,
  LessonItem,
  ProgressRange,
  StudentDashboardState,
} from "./types";

const CARD_SHELL =
  "rounded-[24px] border border-white/95 bg-white p-5 sm:p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]";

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
  grade = "4A",
  customLessons = {},
  onSelectLesson,
}: {
  grade?: string;
  customLessons?: Record<string, LessonItem[]>;
  onSelectLesson: (lesson: LessonItem) => void;
}) {
  const [selectedDayKey, setSelectedDayKey] = useState("wed");

  const week = useClassTimetable(grade);
  const mergedWeek: DaySchedule[] = week.map((day) => ({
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
        <div className="classio-scroll min-h-0 min-w-0 flex-1 overflow-auto pr-1" role="region" aria-label="Weekly timetable, scroll to see all days" tabIndex={0}>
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
                      const heightPx = Math.max(1, (lesson.durationMin / 60) * HOUR_HEIGHT - 6);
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
            const teacher = getTimetableTeacher(lesson.teacherId);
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
      <PupilProgressUpdates pupilId="anaya" />
    </div>
  );
}

const ATTENDANCE_MONTHS = [
  {
    key: "2026-10",
    label: "October 2026",
    year: 2026,
    monthIndex: 9,
    daysInMonth: 31,
    startWeekday: 4, // Thu 1 Oct 2026
    presentDays: [1, 2, 5, 6, 7, 8, 9, 12, 13, 15, 16, 19, 20, 21, 22, 23, 26, 27, 28, 29, 30],
    absentDays: [14],
    holidayDays: [2],
  },
  {
    key: "2026-11",
    label: "November 2026",
    year: 2026,
    monthIndex: 10,
    daysInMonth: 30,
    startWeekday: 0, // Sun 1 Nov 2026
    presentDays: [2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 16, 17, 19, 20, 23, 24],
    absentDays: [18],
    holidayDays: [] as number[],
  },
  {
    key: "2026-12",
    label: "December 2026",
    year: 2026,
    monthIndex: 11,
    daysInMonth: 31,
    startWeekday: 2, // Tue 1 Dec 2026
    presentDays: [] as number[],
    absentDays: [] as number[],
    holidayDays: [25],
  },
];

export function RailSectionView({
  section,
  state,
  pupilName = STUDENT_PROFILE.name,
  onBackToday,
  onOpenAttendanceModal,
  onMarkPresent,
  onSendMessage,
  onToggleEventRsvp,
  onToggleClub,
  onRunSimulation,
  onResetDemo,
  onCallTeacher,
}: {
  section: Exclude<ActiveView, "today" | "timetable" | "learning" | "homework" | "progress" | "transport">;
  state: StudentDashboardState;
  pupilName?: string;
  onBackToday: () => void;
  onOpenAttendanceModal?: (defaultReason?: string) => void;
  onMarkPresent?: () => void;
  onSendMessage: (teacherId: string, text: string) => void;
  onToggleEventRsvp: (id: string) => void;
  onToggleClub: (id: string) => void;
  onRunSimulation: (preset: "normal" | "absent" | "completed" | "announcement") => void;
  onResetDemo: () => void;
  onCallTeacher?: (teacherName: string, subject: string) => void;
}) {
  const [selectedTeacher, setSelectedTeacher] = useState("rohan");
  const [messageDraft, setMessageDraft] = useState("");
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<
    { id: string; label: string; kind: "file" | "folder" | "photo" }[]
  >([]);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [monthIdx, setMonthIdx] = useState(1); // November 2026
  const [selectedCalDay, setSelectedCalDay] = useState(24);
  const [leaveReason, setLeaveReason] = useState("Medical appointment");

  if (section === "attendance") {
    const activeMonth = ATTENDANCE_MONTHS[monthIdx];
    const isOct = activeMonth.key === "2026-10";
    const isNov = activeMonth.key === "2026-11";
    const isDec = activeMonth.key === "2026-12";

    const getDayStatus = (day: number): "present" | "absent" | "pending" | "weekend" | "upcoming" => {
      const weekday = (activeMonth.startWeekday + day - 1) % 7;
      if (weekday === 0 || weekday === 6) return "weekend";
      if (isNov && day === 25) {
        if (state.attendance === "present") return "present";
        if (state.attendance === "absent") return "absent";
        return "pending";
      }
      if (activeMonth.presentDays.includes(day)) return "present";
      if (activeMonth.absentDays.includes(day)) return "absent";
      if (isDec || (isNov && day > 25)) return "upcoming";
      return "present";
    };

    const getAbsenceShortLabel = (day: number) => {
      if (isNov && day === 18) return "Medical";
      if (isOct && day === 14) return "Family";
      if (isNov && day === 25 && state.attendance === "absent") {
        const latest = state.absenceReports[0]?.reason || "Absent";
        return latest.split(" ")[0];
      }
      return "Absent";
    };

    const allDays = Array.from({ length: activeMonth.daysInMonth }, (_, i) => i + 1);
    const presentCount = allDays.filter((d) => getDayStatus(d) === "present").length;
    const absentCount = allDays.filter((d) => getDayStatus(d) === "absent").length;
    const totalMarked = presentCount + absentCount;
    const attendanceRate = totalMarked > 0 ? Math.round((presentCount / totalMarked) * 100) : 100;

    const selectedDayNum = Math.min(selectedCalDay, activeMonth.daysInMonth);
    const selectedStatus = getDayStatus(selectedDayNum);

    const selectedStatusMeta =
      selectedStatus === "present"
        ? {
            label: "Present",
            dotClass: "bg-emerald-500",
            textClass: "text-emerald-700 dark:text-emerald-300",
            detail:
              isNov && selectedDayNum === 25 && state.attendanceMarkedAt
                ? `Morning roll call · ${state.attendanceMarkedAt}`
                : "Morning roll call · 08:09 AM",
          }
        : selectedStatus === "absent"
        ? {
            label: "Absent",
            dotClass: "bg-rose-500",
            textClass: "text-rose-700 dark:text-rose-300",
            detail:
              isNov && selectedDayNum === 18
                ? "Medical appointment · Full day"
                : isOct && selectedDayNum === 14
                ? "Family travel · 1 day leave"
                : state.absenceReports[0]
                ? `${state.absenceReports[0].reason} · ${state.absenceReports[0].status}`
                : "Excused absence · Full day",
          }
        : selectedStatus === "pending"
        ? {
            label: "Today",
            dotClass: "bg-amber-500",
            textClass: "text-amber-700 dark:text-amber-300",
            detail: "Morning roll call · Not marked yet",
          }
        : selectedStatus === "weekend"
        ? {
            label: "Weekend",
            dotClass: "bg-slate-400",
            textClass: "text-slate-500 dark:text-slate-400",
            detail: "No classes scheduled",
          }
        : {
            label: "Upcoming",
            dotClass: "bg-slate-400",
            textClass: "text-slate-500 dark:text-slate-400",
            detail: "Upcoming school day",
          };

    const historicalLeaves = [
      ...state.absenceReports.map((rep) => ({
        id: rep.id,
        date: rep.date,
        summary: rep.note ? `${rep.reason} · ${rep.note}` : `${rep.reason} · Full day`,
        status: rep.status === "Acknowledged" ? "Approved" : rep.status,
      })),
      {
        id: "hist-nov-18",
        date: "18 Nov 2026",
        summary: "Medical appointment · Full day",
        status: "Approved",
      },
      {
        id: "hist-oct-14",
        date: "14 Oct 2026",
        summary: "Family travel · 1 day leave",
        status: "Approved",
      },
    ];

    const quickReasons = [
      { label: "Medical", value: "Medical appointment" },
      { label: "Family event", value: "Family travel" },
      { label: "Unwell", value: "Feeling unwell" },
    ];

  return (
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Monthly Attendance Calendar */}
        <section className={`${CARD_SHELL} flex min-h-0 flex-col overflow-hidden lg:col-span-8`}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#0F172A] dark:text-white">
                {activeMonth.label}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={monthIdx === 0}
                  onClick={() => {
                    setMonthIdx((i) => Math.max(0, i - 1));
                    setSelectedCalDay(1);
                  }}
                  aria-label="Previous month"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200/90 bg-white text-[#475569] transition hover:bg-slate-50 disabled:opacity-35 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={monthIdx === ATTENDANCE_MONTHS.length - 1}
                  onClick={() => {
                    setMonthIdx((i) => Math.min(ATTENDANCE_MONTHS.length - 1, i + 1));
                    setSelectedCalDay(1);
                  }}
                  aria-label="Next month"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200/90 bg-white text-[#475569] transition hover:bg-slate-50 disabled:opacity-35 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569] dark:text-slate-300">
              <span className="font-semibold text-[#5B4CE2] dark:text-indigo-300">
                {attendanceRate}% rate
              </span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                <span>{presentCount} present</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose-600 dark:bg-rose-400" />
                <span>{absentCount} absent</span>
              </span>
            </div>
          </div>

          {/* 7-Column Calendar Grid */}
          <div className="classio-scroll mt-4 flex min-h-0 flex-1 flex-col justify-center overflow-y-auto">
            <div className="grid grid-cols-7 gap-2.5">
              {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((d) => (
                <div
                  key={d}
                  className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-[#64748B] dark:text-slate-400"
                >
                  {d}
                </div>
              ))}

              {Array.from({ length: activeMonth.startWeekday }).map((_, idx) => (
                <div key={`empty-${idx}`} />
              ))}

              {allDays.map((day) => {
                const status = getDayStatus(day);
                const isToday = isNov && day === 25;
                const isSelected = selectedDayNum === day;

                const statusStyles =
                  status === "present"
                    ? "bg-[#DCFCE7]/85 text-[#166534] hover:bg-[#BBF7D0]/80 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30"
                    : status === "absent"
                    ? "bg-[#FEE2E2]/90 text-[#991B1B] hover:bg-rose-200/80 dark:bg-rose-500/20 dark:text-rose-200 dark:hover:bg-rose-500/30"
                    : status === "pending"
                    ? "bg-[#FEF3C7]/90 text-[#92400E] hover:bg-amber-200/75 dark:bg-amber-500/20 dark:text-amber-200"
                    : status === "weekend"
                    ? "bg-transparent text-[#334155] hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/[0.04]"
                    : "bg-[#F8FAFC] text-[#334155] hover:bg-slate-100 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08]";

  return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedCalDay(day)}
                    className={`relative flex h-[62px] sm:h-[68px] select-none flex-col items-start justify-between rounded-2xl border-[1.5px] p-2.5 text-left transition-all duration-150 active:scale-[0.98] ${statusStyles} ${
                      isSelected
                        ? "border-[#18181B] dark:border-indigo-400"
                        : "border-transparent"
                    }`}
                  >
                    <span className="text-[12.5px] font-medium tabular-nums leading-none">
                      {day}
                    </span>

                    {status === "present" && (
                      <div className="flex w-full items-center justify-between">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-300" />
                        {isToday && (
                          <span className="text-[10px] font-medium opacity-80">Today</span>
                        )}
                      </div>
                    )}

                    {status === "absent" && (
                      <span className="text-[10.5px] font-medium text-[#B91C1C] dark:text-rose-300">
                        {getAbsenceShortLabel(day)}
                      </span>
                    )}

                    {status === "pending" && (
                      <span className="text-[10.5px] font-medium text-[#B45309] dark:text-amber-300">
                        Today
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right: 3 Stacked Cards */}
        <div className="flex min-h-0 flex-col gap-5 lg:col-span-4">
          {/* 1. Selected Day Card */}
          <section className={`${CARD_SHELL} shrink-0`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Selected Day
              </span>
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${selectedStatusMeta.textClass}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${selectedStatusMeta.dotClass}`} />
                {selectedStatusMeta.label}
              </span>
            </div>

            <h3 className="mt-1.5 text-[18px] font-semibold tracking-[-0.02em] text-[#0F172A] dark:text-white">
              {selectedDayNum} {activeMonth.label}
            </h3>

            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {selectedStatusMeta.detail}
              </p>
              {isNov && selectedDayNum === 25 && selectedStatus === "pending" && onMarkPresent && (
                <button
                  type="button"
                  onClick={onMarkPresent}
                  className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-medium text-white transition hover:bg-emerald-700"
                >
                  Mark Present
                </button>
              )}
            </div>
          </section>

          {/* 2. Absence & Leave History Card */}
          <section className={`${CARD_SHELL} flex min-h-0 flex-1 flex-col overflow-hidden`}>
            <div className="flex shrink-0 items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F172A] dark:text-white">
                Absence &amp; Leave History
              </h3>
              <span className="text-xs text-[#94A3B8] dark:text-slate-400">Term 1</span>
            </div>

            <div className="classio-scroll mt-3 min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto pr-1 dark:divide-white/10">
              {historicalLeaves.map((item) => (
                <div key={item.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#0F172A] dark:text-white">
                      {item.date}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                    {item.summary}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 3. Planning an absence? Card */}
          <section className={`${CARD_SHELL} shrink-0`}>
            <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0F172A] dark:text-white">
              Planning an absence?
            </h3>
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              Notify {TEACHERS.rohan.name} before morning roll call.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {quickReasons.map((item) => {
                const active = leaveReason === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setLeaveReason(item.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? "border-[#18181B] bg-[#18181B] text-white dark:border-white dark:bg-white dark:text-[#18181B]"
                        : "border-slate-200/90 bg-white text-[#334155] hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onOpenAttendanceModal?.(leaveReason)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-slate-800 active:scale-[0.99] dark:bg-white dark:text-[#18181B] dark:hover:bg-slate-100"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Request Leave</span>
            </button>
          </section>
        </div>
      </div>
    );
  }

  if (section === "messages") {
    const teacher = TEACHERS[selectedTeacher] || TEACHERS.rohan;
    const thread = state.messages.filter((m) => m.teacherId === teacher.id);

    const handleSend = (e: FormEvent) => {
      e.preventDefault();
      const trimmed = messageDraft.trim();
      if (!trimmed && pendingAttachments.length === 0) return;
      const attachmentNote = pendingAttachments.length
        ? `📎 ${pendingAttachments.map((a) => a.label).join(", ")}`
        : "";
      const combined = [trimmed, attachmentNote].filter(Boolean).join("\n");
      onSendMessage(teacher.id, combined);
      setMessageDraft("");
      setPendingAttachments([]);
      setAttachMenuOpen(false);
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
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onCallTeacher?.(teacher.name, teacher.subject)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0F172A] shadow-2xs transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-emerald-500/20"
                title={`Call ${teacher.name}`}
                aria-label={`Call ${teacher.name}`}
              >
                <Phone className="h-3.5 w-3.5" />
              </button>
              <span className="rounded-full bg-[#D1F2DB] px-3 py-1 text-xs font-medium text-[#065F46]">
                {teacher.online ? "Online" : "Offline"}
              </span>
            </div>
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

          {pendingAttachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {pendingAttachments.map((att) => (
                <span
                  key={att.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#FAFBFD] px-3 py-1 text-xs font-medium text-[#0F172A] dark:border-white/15 dark:bg-white/10 dark:text-white"
                >
                  {att.kind === "folder" ? (
                    <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
                  ) : att.kind === "photo" ? (
                    <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-indigo-600" />
                  )}
                  <span className="max-w-[180px] truncate">{att.label}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((item) => item.id !== att.id))
                    }
                    className="ml-0.5 text-[#64748B] hover:text-rose-600"
                    aria-label={`Remove ${att.label}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          <form onSubmit={handleSend} className="relative flex shrink-0 items-center gap-2">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                if (files.length > 0) {
                  setPendingAttachments((prev) => [
                    ...prev,
                    ...files.map((f, idx) => ({
                      id: `photo-${Date.now()}-${idx}`,
                      label: f.name,
                      kind: "photo" as const,
                    })),
                  ]);
                }
                e.target.value = "";
                setAttachMenuOpen(false);
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                if (files.length > 0) {
                  setPendingAttachments((prev) => [
                    ...prev,
                    ...files.map((f, idx) => ({
                      id: `file-${Date.now()}-${idx}`,
                      label: f.name,
                      kind: "file" as const,
                    })),
                  ]);
                }
                e.target.value = "";
                setAttachMenuOpen(false);
              }}
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                if (files.length > 0) {
                  const firstPath = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath;
                  const folderName = firstPath?.split("/")[0] || "Selected folder";
                  setPendingAttachments((prev) => [
                    ...prev,
                    {
                      id: `folder-${Date.now()}`,
                      label: `${folderName} (${files.length} file${files.length > 1 ? "s" : ""})`,
                      kind: "folder",
                    },
                  ]);
                }
                e.target.value = "";
                setAttachMenuOpen(false);
              }}
            />

            <div className="relative">
              <button
                type="button"
                onClick={() => setAttachMenuOpen((open) => !open)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0F172A] shadow-2xs transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                title="Add photos, files or folders"
                aria-label="Add photos, files or folders"
                aria-expanded={attachMenuOpen}
              >
                <Plus className="h-4 w-4" />
              </button>

              {attachMenuOpen && (
                <div className="absolute bottom-12 left-0 z-30 w-44 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-white/15 dark:bg-[#1E2033]">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition hover:bg-slate-100 dark:text-white dark:hover:bg-white/10"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Add photos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition hover:bg-slate-100 dark:text-white dark:hover:bg-white/10"
                  >
                    <FileText className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Add files</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition hover:bg-slate-100 dark:text-white dark:hover:bg-white/10"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
                    <span>Add folder</span>
                  </button>
                </div>
              )}
            </div>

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

  if (section === "notices") {
    const schoolNotices = readSchoolNotices();
    return (
      <div className={`${CARD_SHELL} classio-scroll min-h-0 flex-1 overflow-y-auto`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[18px] font-medium text-[#0F172A] dark:text-white">
              <Megaphone className="h-5 w-5 text-indigo-500" />
              <span>Published School Notices</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8] dark:text-slate-400">
              Latest updates and circulars for {STUDENT_PROFILE.school}
            </p>
          </div>
          <span className="rounded-full bg-[#DFD9FC] px-3 py-1 text-xs font-medium text-[#312E81]">
            {schoolNotices.length} {schoolNotices.length === 1 ? "notice" : "notices"}
          </span>
        </div>

        <div className="mt-4 space-y-3">
          {schoolNotices.map((notice) => (
            <article
              key={notice.id}
              className="rounded-2xl border border-slate-100 bg-[#FAFBFD] p-4 dark:border-white/10 dark:bg-white/[0.04]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-[#0F172A] dark:text-white">
                  {notice.title}
                </h3>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#64748B] shadow-2xs dark:bg-white/10 dark:text-slate-300">
                  {notice.date}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                {notice.body}
              </p>
              <p className="mt-2 text-[11px] font-medium text-[#94A3B8]">
                Audience: {notice.audience}
              </p>
            </article>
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
            Preview different school-day states for {pupilName} without leaving the dashboard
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
            desc: `Marks ${pupilName.split(" ")[0]} present and resets homework progress.`,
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
            desc: pupilName === STUDENT_PROFILE.name
              ? "Simulates a family medical absence submission for Wed, 25 Nov."
              : "Shows an absent status for Wed, 25 Nov.",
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
