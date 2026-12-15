"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  CalendarCheck,
  Check,
  ChevronDown,
  Clock,
  Leaf,
  Maximize2,
  Megaphone,
  MessageSquare,
  Palette,
  Plus,
  Search,
} from "lucide-react";
import { BentoShell, type NotificationItem } from "../shared/BentoShell";
import { usePersistedDashboardState, useToastMessage } from "../shared/useDashboardMemory";
import {
  SHARED_MESSAGES_EVENT,
  SHARED_MESSAGES_KEY,
  appendSharedMessage,
  clearSharedMessages,
  readSharedMessages,
  reconcileStudentMessages,
} from "../shared/shared-messages";
import { DEMO_DAY, getTimetableTeacher, useClassTimetable } from "../shared/school-timetable";
import { ParentTransport } from "../transport/TransportWorkspace";
import { TOP_TABS, RAIL_ITEMS } from "./navigation";
import { LearningProgressChart } from "./LearningProgressChart";
import {
  ANNOUNCEMENTS,
  STUDENT_PROFILE,
  TEACHERS,
  TODAY_LESSONS,
  createInitialDashboardState,
} from "./data";
import type {
  ActiveView,
  AnnouncementFilter,
  HomeworkFilter,
  HomeworkItem,
  LessonItem,
  ProgressRange,
  StudentDashboardState,
} from "./types";

const TimetableView = dynamic(() => import("./BentoViews").then((m) => m.TimetableView));
const LearningView = dynamic(() => import("./BentoViews").then((m) => m.LearningView));
const HomeworkFullView = dynamic(() => import("./BentoViews").then((m) => m.HomeworkFullView));
const ProgressFullView = dynamic(() => import("./BentoViews").then((m) => m.ProgressFullView));
const RailSectionView = dynamic(() => import("./BentoViews").then((m) => m.RailSectionView));

const LearningMaterialDrawer = dynamic(() =>
  import("./DrawersAndModals").then((m) => m.LearningMaterialDrawer)
);
const MessageTeacherDrawer = dynamic(() =>
  import("./DrawersAndModals").then((m) => m.MessageTeacherDrawer)
);
const AttendanceModal = dynamic(() => import("./DrawersAndModals").then((m) => m.AttendanceModal));
const ReadingGroupModal = dynamic(() =>
  import("./DrawersAndModals").then((m) => m.ReadingGroupModal)
);
const QuickSearchModal = dynamic(() => import("./DrawersAndModals").then((m) => m.QuickSearchModal));
const AddStudyBlockModal = dynamic(() =>
  import("./DrawersAndModals").then((m) => m.AddStudyBlockModal)
);

const STORAGE_KEY = "classio-student-bento-v1";
const TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
});

const LESSON_CARD_STYLES: Record<LessonItem["tone"], string> = {
  lavender: "bg-[#DFD9FC] text-[#0F172A] dark:bg-[#2B264A] dark:text-indigo-50",
  sky: "bg-[#D5ECFA] text-[#0F172A] dark:bg-[#1B3347] dark:text-sky-50",
  mint: "bg-[#D6F3DF] text-[#0F172A] dark:bg-[#19382F] dark:text-emerald-50",
  peach: "bg-[#FCEFC7] text-[#0F172A] dark:bg-[#3A2E1B] dark:text-amber-50",
  pink: "bg-[#FCDCE9] text-[#0F172A] dark:bg-[#422337] dark:text-pink-50",
  butter: "bg-[#F7EEB8] text-[#0F172A] dark:bg-[#3D361B] dark:text-yellow-50",
};

const STAGGER = ["stagger-1", "stagger-2", "stagger-3", "stagger-4"];

function HomeworkBadgeIcon({ iconKey }: { iconKey: HomeworkItem["iconKey"] }) {
  switch (iconKey) {
    case "math":
      return <Calculator className="h-4 w-4" />;
    case "english":
      return <BookOpen className="h-4 w-4" />;
    case "evs":
      return <Leaf className="h-4 w-4" />;
    case "art":
      return <Palette className="h-4 w-4" />;
  }
}

function AnnouncementBadgeIcon({
  iconKey,
}: {
  iconKey: "book" | "attendance" | "message" | "notice";
}) {
  switch (iconKey) {
    case "book":
      return <BookOpen className="h-4 w-4" />;
    case "attendance":
      return <CalendarCheck className="h-4 w-4" />;
    case "message":
      return <MessageSquare className="h-4 w-4" />;
    case "notice":
      return <Megaphone className="h-4 w-4" />;
  }
}

export default function StudentDashboard({
  onLogout,
  onSwitchRole,
}: {
  onLogout?: () => void;
  onSwitchRole?: (role: "student" | "teacher" | "management") => void;
}) {
  const [activeView, setActiveView] = useState<ActiveView>("today");
  const { state, setState, darkMode, setDarkMode } = usePersistedDashboardState<StudentDashboardState>(
    STORAGE_KEY,
    createInitialDashboardState
  );
  const { toast, showToast } = useToastMessage();

  const [timetableQuery, setTimetableQuery] = useState("");
  const [progressRange, setProgressRange] = useState<ProgressRange>("weekly");
  const [homeworkFilter, setHomeworkFilter] = useState<HomeworkFilter>("today");
  const [homeworkMenuOpen, setHomeworkMenuOpen] = useState(false);
  const [announcementFilter, setAnnouncementFilter] = useState<AnnouncementFilter>("all");
  const [announcementMenuOpen, setAnnouncementMenuOpen] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [attendanceDefaultReason, setAttendanceDefaultReason] = useState<string | undefined>(undefined);
  const [readingGroupOpen, setReadingGroupOpen] = useState(false);
  const [addStudyOpen, setAddStudyOpen] = useState(false);
  const [customLessons, setCustomLessons] = useState<Record<string, LessonItem[]>>({});
  const [activeLesson, setActiveLesson] = useState<LessonItem | null>(null);
  const [activeHomework, setActiveHomework] = useState<HomeworkItem | null>(null);
  const [messageDrawer, setMessageDrawer] = useState<{ open: boolean; teacherId: string }>({
    open: false,
    teacherId: "rohan",
  });

  const week = useClassTimetable("4A");
  const todayLessons = week.find((day) => day.dayKey === DEMO_DAY)?.lessons;
  const filteredLessons = useMemo(() => {
    const q = timetableQuery.trim().toLowerCase();
    const lessons = todayLessons ?? [];
    if (!q) return lessons;
    return lessons.filter(
      (lesson) =>
        lesson.title.toLowerCase().includes(q) ||
        lesson.subject.toLowerCase().includes(q) ||
        lesson.description.toLowerCase().includes(q) ||
        getTimetableTeacher(lesson.teacherId).name.toLowerCase().includes(q)
    );
  }, [timetableQuery, todayLessons]);

  const filteredHomework = useMemo(() => {
    if (homeworkFilter === "pending") return state.homework.filter((h) => !h.completed);
    if (homeworkFilter === "completed") return state.homework.filter((h) => h.completed);
    return state.homework;
  }, [state.homework, homeworkFilter]);

  const filteredAnnouncements = useMemo(() => {
    if (announcementFilter === "all") return ANNOUNCEMENTS;
    return ANNOUNCEMENTS.filter((a) => a.category === announcementFilter);
  }, [announcementFilter]);

  const toggleHomework = (id: string) => {
    setState((prev) => {
      const nextHomework = prev.homework.map((item) => {
        if (item.id !== id) return item;
        const nextCompleted = !item.completed;
        const nextProgress = nextCompleted
          ? 100
          : item.baseProgress === 100
          ? 50
          : item.baseProgress;
        return { ...item, completed: nextCompleted, progress: nextProgress };
      });
      const updated = nextHomework.find((h) => h.id === id);
      if (activeHomework?.id === id && updated) {
        setActiveHomework(updated);
      }
      if (updated) {
        showToast(
          updated.completed
            ? `Completed: ${updated.title}`
            : `Reopened: ${updated.title} (${updated.progress}%)`
        );
      }
      return { ...prev, homework: nextHomework };
    });
  };

  const markPresent = () => {
    setState((prev) => ({
      ...prev,
      attendance: "present",
      attendanceMarkedAt: "Wed, 25 Nov · 08:52 AM",
    }));
    showToast("Attendance marked Present for Wed, 25 Nov.");
  };

  const reportAbsence = (reason: string, note: string) => {
    setState((prev) => ({
      ...prev,
      attendance: "absent",
      absenceReports: [
        {
          id: `abs-${Date.now()}`,
          date: "Wed, 25 Nov 2026",
          reason,
          note,
          status: "Submitted",
        },
        ...prev.absenceReports,
      ],
    }));
    showToast("Absence report sent to Class 4A teacher.");
  };

  const sendMessage = (teacherId: string, text: string) => {
    const teacher = TEACHERS[teacherId] || TEACHERS.rohan;
    const nowLabel = TIME_FORMATTER.format(new Date());
    const id = `msg-${Date.now()}`;

    setState((prev) => ({
      ...prev,
      messages: [
        ...prev.messages,
        {
          id,
          teacherId,
          sender: "student",
          author: STUDENT_PROFILE.name,
          text,
          timestamp: nowLabel,
        },
      ],
    }));
    appendSharedMessage({
      id,
      threadId: "anaya",
      teacherId,
      sender: "student",
      author: STUDENT_PROFILE.name,
      text,
      timestamp: nowLabel,
    });
    showToast(`Message sent to ${teacher.name}.`);
  };

  useEffect(() => {
    const seedMessages = createInitialDashboardState().messages;
    const syncShared = () => {
      const shared = readSharedMessages();
      setState((prev) => {
        const nextMessages = reconcileStudentMessages(
          seedMessages,
          prev.messages,
          shared,
          "anaya",
          (m) => ({
            id: m.id,
            teacherId: m.teacherId,
            sender: m.sender,
            author: m.author,
            text: m.text,
            timestamp: m.timestamp,
          }),
        );
        if (
          nextMessages.length === prev.messages.length &&
          nextMessages.every((m, idx) => m.id === prev.messages[idx]?.id)
        ) {
          return prev;
        }
        return { ...prev, messages: nextMessages };
      });
    };

    syncShared();
    const onStorage = (e: StorageEvent) => {
      if (e.key === SHARED_MESSAGES_KEY) syncShared();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(SHARED_MESSAGES_EVENT, syncShared);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SHARED_MESSAGES_EVENT, syncShared);
    };
  }, [setState]);

  const toggleEventRsvp = (id: string) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.id === id ? { ...e, rsvp: !e.rsvp } : e)),
    }));
    showToast("Event RSVP updated.");
  };

  const toggleClub = (id: string) => {
    setState((prev) => ({
      ...prev,
      clubs: prev.clubs.map((c) => (c.id === id ? { ...c, enrolled: !c.enrolled } : c)),
    }));
    showToast("Extracurricular club selection updated.");
  };

  const addReadingPost = (book: string, note: string) => {
    setState((prev) => ({
      ...prev,
      readingGroupPosts: [
        { id: `rg-${Date.now()}`, author: STUDENT_PROFILE.name, book, note, time: "Just now" },
        ...prev.readingGroupPosts,
      ],
    }));
    showToast("Shared your book note with Class 4A!");
  };

  const runSimulation = (preset: "normal" | "absent" | "completed" | "announcement") => {
    if (preset === "normal") {
      const fresh = createInitialDashboardState();
      setState({ ...fresh, attendance: "present", attendanceMarkedAt: "Wed, 25 Nov · 08:50 AM" });
      showToast("Simulated: Morning arrival (Marked Present).");
      return;
    }
    if (preset === "completed") {
      setState((prev) => ({
        ...prev,
        attendance: "present",
        homework: prev.homework.map((h) => ({ ...h, completed: true, progress: 100 })),
      }));
      showToast("Simulated: All Class 4A homework completed!");
      return;
    }
    if (preset === "absent") {
      reportAbsence("Medical appointment", "Dentist check-up; completing fraction sheet at home.");
      return;
    }
    setState((prev) => ({
      ...prev,
      messages: [
        ...prev.messages,
        {
          id: `sim-${Date.now()}`,
          teacherId: "rohan",
          sender: "teacher",
          author: "Mr. Rohan Verma",
          text: "Hi Anaya! Loved how cleanly you shaded 3/4 in today's Maths activity.",
          timestamp: "Just now",
        },
      ],
    }));
    showToast("Simulated: New message from Mr. Rohan Verma.");
  };

  const resetDemo = () => {
    clearSharedMessages();
    const fresh = createInitialDashboardState();
    setState(fresh);
    setCustomLessons({});
    setTimetableQuery("");
    setHomeworkFilter("today");
    setAnnouncementFilter("all");
    setProgressRange("weekly");
    setActiveView("today");
    showToast("Demo data reset to Wed, 25 Nov defaults.");
  };

  const pageMeta: Record<ActiveView, { title: string; subtitle: string }> = {
    today: {
      title: "Anaya’s school day",
      subtitle: `${STUDENT_PROFILE.dateLabel} · ${STUDENT_PROFILE.school}`,
    },
    timetable: {
      title: "Timetable",
      subtitle: `${11 + Object.values(customLessons).flat().length} lessons · Class 4A · Week of 23–29 Nov`,
    },
    learning: {
      title: "Learning",
      subtitle: "Lesson recaps, teacher notes, and Class 4A worksheets",
    },
    homework: {
      title: "Homework",
      subtitle: "Check and complete daily Class 4A tasks",
    },
    progress: {
      title: "Progress",
      subtitle: "Subject mastery across Maths, English, and EVS",
    },
    attendance: {
      title: "Attendance",
      subtitle: `${STUDENT_PROFILE.name} · ${STUDENT_PROFILE.grade} · ${TEACHERS.rohan.name}`,
    },
    messages: {
      title: "Messages",
      subtitle: "Direct messages with Class 4A teachers",
    },
    notices: {
      title: "School Notices",
      subtitle: "Official circulars and announcements from Sunrise Public School",
    },
    events: {
      title: "School Events",
      subtitle: `${STUDENT_PROFILE.school} · Upcoming showcases & activities`,
    },
    extracurriculars: {
      title: "Extracurriculars",
      subtitle: "After-school clubs & creative studios for Class 4A",
    },
    transport: { title: "Transport", subtitle: "Bus route, boarding updates and travel changes" },
    fees: {
      title: "Term Fees",
      subtitle: `Receipts and fee schedule · ${STUDENT_PROFILE.schoolId}`,
    },
    simulations: {
      title: "Demo Simulations",
      subtitle: "Test school-day scenarios interactively",
    },
  };

  const handleAnnouncementClick = (actionType: (typeof ANNOUNCEMENTS)[number]["actionType"]) => {
    if (actionType === "reading_group") setReadingGroupOpen(true);
    else if (actionType === "mark_attendance") setAttendanceOpen(true);
    else if (actionType === "message_teacher") setMessageDrawer({ open: true, teacherId: "rohan" });
    else if (actionType === "events_notice") setActiveView("events");
  };

  const attendancePill =
    state.attendance === "present"
      ? {
          label: "Attendance: Present",
          dot: "bg-emerald-500",
          chip: "border-emerald-200/80 bg-[#DCF4E6] text-[#065F46] dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-200",
        }
      : state.attendance === "absent"
      ? {
          label: "Attendance: Absence reported",
          dot: "bg-rose-500",
          chip: "border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200",
        }
      : {
          label: "Attendance: Not marked",
          dot: "bg-amber-500",
          chip: "border-amber-200/80 bg-[#FEF3C7]/90 text-[#92400E] dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-200",
        };

  const headerActions =
    activeView === "today" ? (
      <>
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-all duration-300 ${attendancePill.chip}`}
        >
          <span className={`h-2 w-2 rounded-full ${attendancePill.dot}`} />
          <span>{attendancePill.label}</span>
        </div>
        {state.attendance !== "present" && (
          <button
            type="button"
            onClick={markPresent}
            className="rounded-full bg-[#18181B] px-4 py-1.5 text-[12px] font-medium text-white shadow-xs transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800 active:scale-95 dark:bg-white dark:text-[#18181B]"
          >
            Mark Present
          </button>
        )}
        <button
          type="button"
          onClick={() => setAttendanceOpen(true)}
          className="rounded-full border border-white bg-white/90 px-3.5 py-1.5 text-[12px] font-medium text-[#334155] shadow-xs transition duration-200 hover:-translate-y-0.5 hover:bg-white active:scale-95 dark:border-white/10 dark:bg-[#181A2A] dark:text-white"
        >
          {state.attendance === "absent" ? "Update absence" : "Report absence"}
        </button>
      </>
    ) : activeView === "timetable" ? (
      <button
        type="button"
        onClick={() => setAddStudyOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-4 py-2 text-[12.5px] font-medium text-white shadow-xs transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800 active:scale-95 dark:bg-white dark:text-[#18181B]"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>Add study block</span>
      </button>
    ) : activeView === "learning" ? (
      <button
        type="button"
        onClick={() => setMessageDrawer({ open: true, teacherId: "rohan" })}
        className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-4 py-2 text-[12.5px] font-medium text-white shadow-xs transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800 active:scale-95 dark:bg-white dark:text-[#18181B]"
      >
        <MessageSquare className="h-3.5 w-3.5" />
        <span>Message a teacher</span>
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setActiveView("today")}
        className="inline-flex items-center gap-1.5 rounded-full border border-white bg-white/90 px-4 py-2 text-[12px] font-medium text-[#334155] shadow-xs transition duration-200 hover:-translate-y-0.5 hover:bg-white active:scale-95 dark:border-white/10 dark:bg-[#181A2A] dark:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Today</span>
      </button>
    );

  const notifications: NotificationItem[] = [
    {
      id: "n-att",
      title: "Attendance reminder",
      description: "Mark Wed, 25 Nov status for Class 4A.",
      toneClass: "bg-[#FEF3C7]/75 text-[#78350F] dark:bg-amber-500/15 dark:text-amber-200",
      onClick: () => setAttendanceOpen(true),
    },
    {
      id: "n-math",
      title: "Maths worksheet uploaded",
      description: "Comparing fractions practice ready.",
      toneClass: "bg-[#DCF0FA]/85 text-[#0C4A6E] dark:bg-sky-500/15 dark:text-sky-200",
      onClick: () => setActiveLesson(TODAY_LESSONS[1]),
    },
  ];

  return (
    <>
      <BentoShell
        activeView={activeView}
        onSelectView={setActiveView}
        topTabs={TOP_TABS}
        railItems={RAIL_ITEMS}
        pageTitle={pageMeta[activeView].title}
        pageSubtitle={pageMeta[activeView].subtitle}
        headerActions={headerActions}
        darkMode={darkMode}
        onToggleDarkMode={setDarkMode}
        onResetDemo={resetDemo}
        onLogout={onLogout}
        onOpenSearch={() => setSearchOpen(true)}
        roleBadge={`Parents · ${STUDENT_PROFILE.grade}`}
        avatarInitials={STUDENT_PROFILE.initials}
        profileName={STUDENT_PROFILE.name}
        profileSubtitle={`${STUDENT_PROFILE.school} · Parent & Student Portal`}
        profileMeta={`Student ID: ${STUDENT_PROFILE.schoolId}`}
        notifications={notifications}
        currentRole="student"
        onSwitchRole={onSwitchRole}
        toast={toast}
      >
        {activeView === "today" ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 xl:grid-cols-12">
            {/* LEFT COLUMN (4 Columns): Today's Timetable */}
            <section className="animate-fade-up stagger-1 flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] xl:col-span-4 dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
              <div className="flex shrink-0 items-start justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                    Today’s Timetable
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#94A3B8] dark:text-slate-400">
                    {STUDENT_PROFILE.shortDateLabel} · {filteredLessons.length} lesson
                    {filteredLessons.length === 1 ? "" : "s"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView("timetable")}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-100 bg-[#F8FAFC] text-[#475569] transition duration-200 hover:scale-105 hover:bg-slate-100 hover:text-[#0F172A] active:scale-95 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                  title="Expand weekly timetable"
                  aria-label="Expand weekly timetable"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4 flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#F5F6FA] pr-1.5 pl-4 dark:bg-white/5">
                <input
                  type="text"
                  value={timetableQuery}
                  onChange={(e) => setTimetableQuery(e.target.value)}
                  placeholder="Search lessons or subjects..."
                  className="w-full bg-transparent text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none dark:text-white dark:placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (timetableQuery) setTimetableQuery("");
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#18181B] text-white transition duration-200 hover:scale-105 hover:bg-slate-800 active:scale-95 dark:bg-white dark:text-[#18181B]"
                  aria-label="Search timetable"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="classio-scroll mt-4 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
                {filteredLessons.length === 0 ? (
                  <div className="rounded-[20px] bg-slate-50 p-6 text-center text-sm text-[#64748B] dark:bg-white/5 dark:text-slate-400">
                    {timetableQuery.trim() ? `No lessons match “${timetableQuery}”.` : "No lessons scheduled for this day."}
                  </div>
                ) : (
                  filteredLessons.map((lesson, idx) => {
                    const teacher = getTimetableTeacher(lesson.teacherId);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => {
                          setActiveHomework(null);
                          setActiveLesson(lesson);
                        }}
                        className={`animate-fade-up ${STAGGER[idx] || ""} group flex w-full shrink-0 flex-col justify-between rounded-[20px] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] ${LESSON_CARD_STYLES[lesson.tone]}`}
                      >
                        <div>
                          <h3 className="text-[16px] font-medium leading-snug tracking-[-0.02em]">
                            {lesson.title}
                          </h3>
                          <p className="mt-1 text-[12px] leading-relaxed text-[#475569] dark:text-slate-300">
                            {lesson.description}
                          </p>
                        </div>

                        <div className="mt-4 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#18181B] text-white transition-transform duration-200 group-hover:scale-105">
                              <Clock className="h-3.5 w-3.5" />
                            </span>
                            <span className="text-[12px] font-medium text-[#1E293B] dark:text-slate-100">
                              {lesson.time}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 rounded-full bg-white/90 py-0.5 pr-2 pl-0.5 shadow-2xs dark:bg-black/30">
                            <span
                              className={`flex h-6.5 w-6.5 items-center justify-center rounded-full text-[10px] font-semibold ${teacher.avatarBg} ${teacher.avatarText}`}
                            >
                              {teacher.initials}
                            </span>
                            <span className="text-[11px] font-medium text-[#334155] dark:text-slate-200">
                              {teacher.name}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* RIGHT COLUMN (8 Columns): Learning Progress + (Homework + Announcements) */}
            <div className="flex min-h-0 min-w-0 flex-col gap-5 xl:col-span-8">
              <div className="shrink-0">
                <LearningProgressChart
                  range={progressRange}
                  onRangeChange={setProgressRange}
                  onExpand={() => setActiveView("progress")}
                />
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 md:grid-cols-2">
                {/* Homework */}
                <section className="animate-fade-up stagger-3 flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                  <div className="flex shrink-0 items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                        Homework
                      </h2>
                      <p className="mt-0.5 text-[12px] text-[#94A3B8] dark:text-slate-400">
                        Check and complete daily tasks
                      </p>
                    </div>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setHomeworkMenuOpen((open) => !open)}
                        className="flex h-9 items-center gap-2 rounded-full border border-slate-100 bg-[#F8FAFC] px-3.5 text-[12px] font-medium text-[#334155] transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white"
                      >
                        <span className="capitalize">{homeworkFilter}</span>
                        <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
                      </button>
                      {homeworkMenuOpen && (
                        <div className="animate-pop-in absolute right-0 z-20 mt-1.5 w-28 rounded-2xl border border-slate-100 bg-white p-1 shadow-lg dark:border-white/10 dark:bg-[#22253A]">
                          {(["today", "pending", "completed"] as HomeworkFilter[]).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                setHomeworkFilter(opt);
                                setHomeworkMenuOpen(false);
                              }}
                              className={`flex w-full rounded-xl px-3 py-1.5 text-left text-[12px] font-medium capitalize transition ${
                                homeworkFilter === opt
                                  ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                                  : "text-[#0F172A] hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="classio-scroll mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                    {filteredHomework.map((item) => (
                      <div
                        key={item.id}
                        className="group flex items-center gap-3.5 rounded-2xl px-1 py-1 transition-all duration-200 hover:translate-x-0.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                      >
                        <button
                          type="button"
                          onClick={() => toggleHomework(item.id)}
                          aria-label={`Toggle completion for ${item.title}`}
                          title={item.completed ? "Mark incomplete" : "Mark complete"}
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] transition-all duration-200 active:scale-90 ${
                            item.completed
                              ? "bg-emerald-600 text-white"
                              : "bg-[#18181B] text-white hover:bg-indigo-600 dark:bg-white dark:text-[#18181B]"
                          }`}
                        >
                          {item.completed ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            <HomeworkBadgeIcon iconKey={item.iconKey} />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveLesson(null);
                            setActiveHomework(item);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <p
                              className={`truncate text-[13px] font-medium transition-colors ${
                                item.completed
                                  ? "text-[#94A3B8] line-through"
                                  : "text-[#1E293B] dark:text-white"
                              }`}
                            >
                              {item.title}
                            </p>
                            <div className="mt-2 h-[5px] w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-white/10">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ease-out ${
                                  item.completed ? "bg-emerald-500" : "bg-[#38BDF8]"
                                }`}
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                          </div>

                          <span className="w-14 shrink-0 text-right text-[22px] font-normal tracking-[-0.02em] tabular-nums text-[#1E293B] dark:text-slate-100">
                            {item.progress}%
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

                {/* School Announcements */}
                <section className="animate-fade-up stagger-4 flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                  <div className="flex shrink-0 items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                        School Announcements
                      </h2>
                      <p className="mt-0.5 text-[12px] text-[#94A3B8] dark:text-slate-400">
                        Updates and messages from Class 4A
                      </p>
                    </div>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setAnnouncementMenuOpen((open) => !open)}
                        className="flex h-9 items-center gap-1.5 rounded-full border border-slate-100 bg-[#F8FAFC] px-3.5 text-[12px] font-medium text-[#334155] transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white"
                      >
                        <span className="capitalize">{announcementFilter}</span>
                        <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
                      </button>
                      {announcementMenuOpen && (
                        <div className="animate-pop-in absolute right-0 z-20 mt-1.5 w-28 rounded-2xl border border-slate-100 bg-white p-1 shadow-lg dark:border-white/10 dark:bg-[#22253A]">
                          {(["all", "discussion", "action", "notice"] as AnnouncementFilter[]).map(
                            (opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setAnnouncementFilter(opt);
                                  setAnnouncementMenuOpen(false);
                                }}
                                className={`flex w-full rounded-xl px-3 py-1.5 text-left text-[12px] font-medium capitalize transition ${
                                  announcementFilter === opt
                                    ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                                    : "text-[#0F172A] hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                                }`}
                              >
                                {opt}
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="classio-scroll mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                    {filteredAnnouncements.map((item) => {
                      const dynamicPreview =
                        item.actionType === "mark_attendance" && state.attendance === "present"
                          ? "Wed, 25 Nov marked Present"
                          : item.actionType === "mark_attendance" && state.attendance === "absent"
                          ? "Wed, 25 Nov absence submitted"
                          : item.preview;

                      const dynamicTag =
                        item.actionType === "mark_attendance" && state.attendance !== "not_marked"
                          ? "Updated"
                          : item.tag;

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleAnnouncementClick(item.actionType)}
                          className="group flex w-full items-center justify-between gap-3 rounded-2xl px-1 py-1 text-left transition-all duration-200 hover:translate-x-0.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-105 ${item.iconBg} ${item.iconColor}`}
                            >
                              <AnnouncementBadgeIcon iconKey={item.iconKey} />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[13.5px] font-medium text-[#0F172A] dark:text-white">
                                {item.title}
                              </p>
                              <p className="truncate text-[11.5px] text-[#94A3B8] dark:text-slate-400">
                                {dynamicPreview}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full border border-slate-100 bg-[#F8FAFC] px-3 py-1 text-[11.5px] font-medium text-[#334155] transition group-hover:bg-[#18181B] group-hover:text-white dark:border-white/10 dark:bg-white/10 dark:text-white">
                            {dynamicTag}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>
          </div>
        ) : activeView === "timetable" ? (
          <TimetableView
            customLessons={customLessons}
            onSelectLesson={(lesson) => {
              setActiveHomework(null);
              setActiveLesson(lesson);
            }}
          />
        ) : activeView === "learning" ? (
          <LearningView
            onSelectLesson={(lesson) => {
              setActiveHomework(null);
              setActiveLesson(lesson);
            }}
            onMessageTeacher={(teacherId) => setMessageDrawer({ open: true, teacherId })}
          />
        ) : activeView === "homework" ? (
          <HomeworkFullView
            homework={state.homework}
            onToggleHomework={toggleHomework}
            onInspectHomework={(hw) => {
              setActiveLesson(null);
              setActiveHomework(hw);
            }}
          />
        ) : activeView === "transport" ? (
          <ParentTransport pupilId="anaya" pupilName={STUDENT_PROFILE.name} />
        ) : activeView === "progress" ? (
          <ProgressFullView range={progressRange} onRangeChange={setProgressRange} />
        ) : (
          <RailSectionView
            section={activeView}
            state={state}
            onBackToday={() => setActiveView("today")}
            onOpenAttendanceModal={(defaultReason) => {
              setAttendanceDefaultReason(defaultReason);
              setAttendanceOpen(true);
            }}
            onMarkPresent={markPresent}
            onSendMessage={sendMessage}
            onToggleEventRsvp={toggleEventRsvp}
            onToggleClub={toggleClub}
            onRunSimulation={runSimulation}
            onResetDemo={resetDemo}
            onCallTeacher={(name, subject) => showToast(`Calling ${name} (${subject})…`)}
          />
        )}
      </BentoShell>

      {(activeLesson || activeHomework) && (
        <LearningMaterialDrawer
          lesson={activeLesson}
          homework={activeHomework}
          onClose={() => {
            setActiveLesson(null);
            setActiveHomework(null);
          }}
          onToggleHomework={toggleHomework}
          onMessageTeacher={(teacherId) => setMessageDrawer({ open: true, teacherId })}
        />
      )}

      {messageDrawer.open && (
        <MessageTeacherDrawer
          open={messageDrawer.open}
          initialTeacherId={messageDrawer.teacherId}
          messages={state.messages}
          onClose={() => setMessageDrawer((prev) => ({ ...prev, open: false }))}
          onSendMessage={sendMessage}
        />
      )}

      {attendanceOpen && (
        <AttendanceModal
          open={attendanceOpen}
          status={state.attendance}
          initialReason={attendanceDefaultReason}
          onClose={() => {
            setAttendanceOpen(false);
            setAttendanceDefaultReason(undefined);
          }}
          onMarkPresent={markPresent}
          onReportAbsence={reportAbsence}
        />
      )}

      {readingGroupOpen && (
        <ReadingGroupModal
          open={readingGroupOpen}
          posts={state.readingGroupPosts}
          onClose={() => setReadingGroupOpen(false)}
          onAddPost={addReadingPost}
        />
      )}

      {searchOpen && (
        <QuickSearchModal
          open={searchOpen}
          homework={state.homework}
          onClose={() => setSearchOpen(false)}
          onSelectLesson={(lesson) => {
            setActiveHomework(null);
            setActiveLesson(lesson);
          }}
          onSelectHomework={(hw) => {
            setActiveLesson(null);
            setActiveHomework(hw);
          }}
          onMessageTeacher={(teacherId) => setMessageDrawer({ open: true, teacherId })}
        />
      )}

      {addStudyOpen && (
        <AddStudyBlockModal
          open={addStudyOpen}
          onClose={() => setAddStudyOpen(false)}
          onAdd={(dayKey, lesson) => {
            setCustomLessons((prev) => ({
              ...prev,
              [dayKey]: [...(prev[dayKey] || []), lesson],
            }));
            showToast(`Added "${lesson.title}" to your weekly timetable.`);
          }}
        />
      )}
    </>
  );
}
