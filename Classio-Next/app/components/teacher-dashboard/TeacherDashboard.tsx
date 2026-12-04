"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Award,
  Bell,
  BookOpen,
  BusFront,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  Maximize2,
  Megaphone,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import {
  BentoShell,
  SharedModalBackdrop,
  type NavTabItem,
  type NotificationItem,
  type RailNavItem,
} from "../shared/BentoShell";
import { CircularRing, type CircularRingItem } from "../shared/CircularRing";
import { usePersistedDashboardState, useToastMessage } from "../shared/useDashboardMemory";

import { DEMO_DAY, DEMO_TEACHER_ID, SCHOOL_WEEK, getTimetableTeacher, toLesson, useSchoolPeriods } from "../shared/school-timetable";
import { TeacherTransport } from "../transport/TransportWorkspace";
import { ObservationWorkspace } from "./ObservationWorkspace";
import { REPORT_TEACHER, useReportReminders } from "../shared/report-reminders";
import { useEnrolmentNotices } from "../shared/useEnrolmentNotices";
import { readSchoolNotices } from "../shared/school-notices";
import {
  SHARED_MESSAGES_EVENT,
  SHARED_MESSAGES_KEY,
  appendSharedMessage,
  readSharedMessages,
} from "../shared/shared-messages";

const TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
});

type TeacherView =
  | "today"
  | "timetable"
  | "posts"
  | "materials"
  | "attendance"
  | "transport"
  | "messages"
  | "notices"
  | "growth";

type PupilAttendance = "Present" | "Absent" | "Not marked";

type ScheduleTone = "lavender" | "sky" | "mint" | "peach" | "pink" | "butter";

interface TeacherTask {
  id: string;
  title: string;
  subtitle: string;
  progress: number;
  done: boolean;
}

interface ParentThread {
  id: string;
  family: string;
  pupil: string;
  grade: string;
  initials: string;
  avatarBg: string;
  messages: { id: string; sender: "teacher" | "parent"; text: string; time: string }[];
}

const TEACHER_STORAGE_KEY = "classio-teacher-bento-v1";

const TOP_TABS: NavTabItem<TeacherView>[] = [
  { id: "today", label: "Today" },
  { id: "timetable", label: "Timetable" },
  { id: "posts", label: "Posts & Recap" },
  { id: "materials", label: "Materials" },
  { id: "attendance", label: "Attendance" },
  { id: "messages", label: "Messages" },
];

const RAIL_ITEMS: RailNavItem<TeacherView>[] = [
  { id: "today", label: "Today", icon: LayoutGrid },
  { id: "timetable", label: "Timetable", icon: Clock },
  { id: "posts", label: "Lesson & Recap", icon: Sparkles },
  { id: "materials", label: "Teaching Materials", icon: FolderOpen },
  { id: "attendance", label: "Register & Absences", icon: CalendarCheck },
  { id: "transport", label: "Transport", icon: BusFront },
  { id: "messages", label: "Parent Messages", icon: MessageSquare },
  { id: "notices", label: "School Notices", icon: Megaphone },
  { id: "growth", label: "Student Growth", icon: Award },
];

const TONE_CLASSES: Record<ScheduleTone, string> = {
  lavender: "bg-[#DFD9FC] text-[#0F172A] dark:bg-[#2B264A] dark:text-indigo-50",
  sky: "bg-[#D5ECFA] text-[#0F172A] dark:bg-[#1B3347] dark:text-sky-50",
  mint: "bg-[#D6F3DF] text-[#0F172A] dark:bg-[#19382F] dark:text-emerald-50",
  peach: "bg-[#FCEFC7] text-[#0F172A] dark:bg-[#3A2E1B] dark:text-amber-50",
  pink: "bg-pink-100 text-pink-950 dark:bg-pink-950 dark:text-pink-50",
  butter: "bg-yellow-100 text-yellow-950 dark:bg-yellow-950 dark:text-yellow-50",
};

const ACCENT_BAR: Record<ScheduleTone, string> = {
  lavender: "bg-[#A78BFA]",
  sky: "bg-[#7DD3FC]",
  mint: "bg-[#6EE7B7]",
  peach: "bg-[#FDBA74]",
  pink: "bg-[#F9A8D4]",
  butter: "bg-[#FDE047]",
};

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const HOUR_HEIGHT = 54;
const STAGGER = ["stagger-1", "stagger-2", "stagger-3", "stagger-4"];

interface TeacherState {
  online: boolean;
  recapNotes: string;
  homeworkText: string;
  recapDraft: string;
  recapStatus: "idle" | "draft" | "submitted";
  register: { id: string; name: string; grade: string; status: PupilAttendance }[];
  enrolledAttendance?: Record<string, PupilAttendance>;
  absenceReports: { id: string; pupil: string; date: string; reason: string; ack: boolean }[];
  tasks: TeacherTask[];
  threads: ParentThread[];
  materials: { id: string; title: string; grade: string; type: string; href?: string }[];
}

const CLASS_1A_MOCK_PUPILS: TeacherState["register"] = [
  { id: "p1", name: "Aarav Menon", grade: "1A", status: "Present" },
  { id: "p2", name: "Diya Verma", grade: "1A", status: "Not marked" },
  { id: "p1a-3", name: "Rohan Kulkarni", grade: "1A", status: "Present" },
  { id: "p1a-4", name: "Sana Sheikh", grade: "1A", status: "Not marked" },
  { id: "p1a-5", name: "Vivaan Joshi", grade: "1A", status: "Absent" },
];

const familyDisplayName = (name: string) => {
  const match = name.match(/\(([^)]+)\)\s*$/);
  return match ? match[1].trim() : name;
};

function createInitialTeacherState(): TeacherState {
  return {
    online: true,
    recapNotes:
      "We compared fractions using pictures. We shaded halves and quarters and explained which fraction was larger.",
    homeworkText: "Comparing fractions worksheet (Questions 1–5)",
    recapDraft: "",
    recapStatus: "idle",
    register: [
      { id: "anaya", name: "Anaya Nair", grade: "4A", status: "Not marked" },
      { id: "p8", name: "Kabir Thomas", grade: "4A", status: "Present" },
      { id: "p5", name: "Arjun Iyer", grade: "3A", status: "Present" },
      { id: "p6", name: "Mira Patel", grade: "3A", status: "Present" },
      { id: "p3", name: "Tara Singh", grade: "2A", status: "Present" },
      { id: "p4", name: "Dev Sharma", grade: "2A", status: "Absent" },
      ...CLASS_1A_MOCK_PUPILS,
    ],
    absenceReports: [
      {
        id: "abs-1",
        pupil: "Dev Sharma (2A)",
        date: "Wed, 25 Nov",
        reason: "Seasonal cold · Resting at home",
        ack: false,
      },
    ],
    tasks: [
      {
        id: "tt-1",
        title: "Comparing fractions recap",
        subtitle: "Class 4A · Awaiting approval",
        progress: 50,
        done: false,
      },
      {
        id: "tt-2",
        title: "Upload Class 4A worksheet",
        subtitle: "Comparing fractions PDF & HTML",
        progress: 100,
        done: true,
      },
      {
        id: "tt-3",
        title: "Mark morning register",
        subtitle: "5 of 6 pupils marked",
        progress: 83,
        done: false,
      },
      {
        id: "tt-4",
        title: "EVS plant diagram checklist",
        subtitle: "Class 3A Garden Lab prep",
        progress: 70,
        done: false,
      },
    ],
    threads: [
      {
        id: "anaya",
        family: "Anaya’s family",
        pupil: "Anaya Nair",
        grade: "4A",
        initials: "PN",
        avatarBg: "bg-[#6366F1]",
        messages: [
          {
            id: "m1",
            sender: "parent",
            text: "Good morning Ms. Meera! Should Anaya colour both halves in question 3?",
            time: "09:15 AM",
          },
        ],
      },
      {
        id: "p8",
        family: "Kabir’s family",
        pupil: "Kabir Thomas",
        grade: "4A",
        initials: "LT",
        avatarBg: "bg-[#0EA5E9]",
        messages: [
          {
            id: "m2",
            sender: "teacher",
            text: "Kabir did wonderfully on today's fraction shading warm-up!",
            time: "10:25 AM",
          },
        ],
      },
    ],
    materials: [
      {
        id: "mat-1",
        title: "Comparing Fractions Worksheet",
        grade: "Class 4A · Maths",
        type: "Interactive HTML",
        href: "/worksheet.html",
      },
      {
        id: "mat-2",
        title: "Fractions Visual Guide",
        grade: "Class 4A · Maths",
        type: "PDF Guide",
        href: "/sample-fractions.pdf",
      },
      {
        id: "mat-3",
        title: "Plants Around Us Field Notes",
        grade: "Class 3A · EVS",
        type: "Lesson Sheet",
      },
    ],
  };
}

export default function TeacherDashboard({
  onLogout,
  onSwitchRole,
}: {
  onLogout?: () => void;
  onSwitchRole?: (role: "student" | "teacher" | "management") => void;
}) {
  const [activeView, setActiveView] = useState<TeacherView>("today");
  const { state, setState, darkMode, setDarkMode } = usePersistedDashboardState<TeacherState>(
    TEACHER_STORAGE_KEY,
    createInitialTeacherState
  );
  const { toast, showToast } = useToastMessage();
  const [query, setQuery] = useState("");
  const [selectedDay, setSelectedDay] = useState(DEMO_DAY);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null);
  const [scheduleView, setScheduleView] = useState<"teaching" | "class">("teaching");
  const [selectedThreadId, setSelectedThreadId] = useState("anaya");
  const [replyDraft, setReplyDraft] = useState("");
  const [inlineReply, setInlineReply] = useState("");
  const [spotlightId, setSpotlightId] = useState("wed-maths");
  const [selectedMetricId, setSelectedMetricId] = useState("attendance");
  const [recapModalOpen, setRecapModalOpen] = useState(false);
  const [newMaterialTitle, setNewMaterialTitle] = useState("");
  const [attendanceClass, setAttendanceClass] = useState<string>("4A");
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<
    { id: string; label: string; kind: "file" | "folder" | "photo" }[]
  >([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const periods = useSchoolPeriods();
  const week = useMemo(() => SCHOOL_WEEK.flatMap((day) => periods
    .filter((period) => period.dayKey === day.dayKey)
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((period) => ({ ...toLesson(period), grade: period.grade, dayKey: day.dayKey, dayShort: day.dayShort }))
  ), [periods]);
  const selectedPeriod = week.find((period) => period.id === selectedPeriodId);
  const teachingSlots = week.filter((period) => period.teacherId === DEMO_TEACHER_ID);
  const timetableSlots = scheduleView === "teaching" ? teachingSlots : week.filter((period) => period.grade === "4A");
  const todaySlots = teachingSlots.filter((period) => period.dayKey === DEMO_DAY);
  const search = query.trim().toLowerCase();
  const todayLessons = todaySlots.filter((period) =>
    !search || [period.title, period.subject, period.description, period.grade].some((text) => text.toLowerCase().includes(search))
  );

  const { notices: enrolments, syncState } = useEnrolmentNotices(DEMO_TEACHER_ID);
  const register = useMemo(() => {
    const activeIds = new Set(enrolments.map((item) => item.pupilId));
    const base = state.register.filter((pupil) =>
      !/^(p-adm-|p-[0-9]{13}$)/.test(pupil.id) || activeIds.has(pupil.id));
    const existing = new Set(base.map((pupil) => pupil.id));
    return [...base, ...enrolments.flatMap((item) =>
      item.pupilId && !existing.has(item.pupilId)
        ? [{ id: item.pupilId, name: item.name, grade: item.grade, status: state.enrolledAttendance?.[item.pupilId] ?? "Not marked" as const }]
        : [])];
  }, [state.register, state.enrolledAttendance, enrolments]);

  const { markedCount, attendancePct, recapPct, pulseMetrics } = useMemo(() => {
    const marked = register.filter((r) => r.status !== "Not marked").length;
    const attPct = Math.round((marked / register.length) * 100);
    const recPct = state.recapStatus === "submitted" ? 100 : state.recapStatus === "draft" ? 75 : 40;
    const metrics: CircularRingItem[] = [
      {
        id: "attendance",
        label: "Register Marked",
        subtitle: `${marked} of ${register.length} pupils`,
        percent: attPct,
        delta: marked === register.length ? "All marked" : "1 pending",
        stroke: "#10B981",
        track: "#E2F7EC",
        badgeBg: "bg-[#D1F2DB]",
        badgeText: "text-[#065F46]",
      },
      {
        id: "recap",
        label: "Lesson Recap",
        subtitle: "Class 4A · Fractions",
        percent: recPct,
        delta:
          state.recapStatus === "submitted"
            ? "Sent for approval"
            : state.recapStatus === "draft"
            ? "Draft ready"
            : "Ready to draft",
        stroke: "#6366F1",
        track: "#EAE8FE",
        badgeBg: "bg-[#DCD6FC]",
        badgeText: "text-[#312E81]",
      },
      {
        id: "homework",
        label: "Homework Rate",
        subtitle: "Class 4A submissions",
        percent: 78,
        delta: "Worksheet active",
        stroke: "#38BDF8",
        track: "#E4F4FD",
        badgeBg: "bg-[#D1EBFB]",
        badgeText: "text-[#0C4A6E]",
      },
      {
        id: "mastery",
        label: "Class Mastery",
        subtitle: "Term 2 average",
        percent: 86,
        delta: "+5% this week",
        stroke: "#F472B6",
        track: "#FDE7F3",
        badgeBg: "bg-[#FCDCE9]",
        badgeText: "text-[#831843]",
      },
    ];
    return { markedCount: marked, attendancePct: attPct, recapPct: recPct, pulseMetrics: metrics };
  }, [register, state.recapStatus]);

  const markPupil = (id: string, status: PupilAttendance) => {
    const baseRegister = register.some((p) => p.grade === "1A")
      ? register
      : [...register, ...CLASS_1A_MOCK_PUPILS];
    setState((prev) => {
      if (enrolments.some((item) => item.pupilId === id)) {
        return { ...prev, enrolledAttendance: { ...prev.enrolledAttendance, [id]: status } };
      }
      const prevBase = prev.register.some((p) => p.grade === "1A")
        ? prev.register : [...prev.register, ...CLASS_1A_MOCK_PUPILS];
      return { ...prev, register: prevBase.map((p) => p.id === id ? { ...p, status } : p) };
    });
    const pupil = baseRegister.find((p) => p.id === id);
    if (pupil) showToast(`${pupil.name} marked ${status}.`);
  };

  const toggleTask = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, done: !t.done, progress: !t.done ? 100 : 65 } : t
      ),
    }));
  };

  const draftWithAI = () => {
    const generated = `Today in Class 4A Maths, we explored ${state.recapNotes} Homework: ${state.homeworkText}.`;
    setState((prev) => ({
      ...prev,
      recapDraft: generated,
      recapStatus: "draft",
      tasks: prev.tasks.map((t) => (t.id === "tt-1" ? { ...t, progress: 75 } : t)),
    }));
    showToast("AI recap draft generated — review before submitting.");
  };

  const submitRecap = () => {
    setState((prev) => ({
      ...prev,
      recapStatus: "submitted",
      tasks: prev.tasks.map((t) =>
        t.id === "tt-1"
          ? { ...t, done: true, progress: 100, subtitle: "Submitted to management" }
          : t
      ),
    }));
    setRecapModalOpen(false);
    showToast("Lesson recap submitted to School Management for approval.");
  };

  const sendParentReply = (threadId: string, text: string) => {
    const now = TIME_FORMATTER.format(new Date());
    const id = `tm-${Date.now()}`;
    const sharedForThread = readSharedMessages().filter((m) => m.threadId === threadId);
    const latestParentMsg = [...sharedForThread].reverse().find((m) => m.sender === "student");
    const targetTeacherId = latestParentMsg?.teacherId || "rohan";

    setState((prev) => ({
      ...prev,
      threads: prev.threads.map((th) =>
        th.id === threadId
          ? {
              ...th,
              messages: [
                ...th.messages,
                { id, sender: "teacher", text, time: now },
              ],
            }
          : th
      ),
    }));
    appendSharedMessage({
      id,
      threadId,
      teacherId: targetTeacherId,
      sender: "teacher",
      author: "Ms. Meera Joseph",
      text,
      timestamp: now,
    });
    showToast("Reply sent to parent.");
  };

  useEffect(() => {
    const syncShared = () => {
      const shared = readSharedMessages();
      if (shared.length === 0) return;
      setState((prev) => {
        let changed = false;
        const nextThreads = prev.threads.map((th) => {
          const existingIds = new Set(th.messages.map((m) => m.id));
          const incoming = shared
            .filter((m) => m.threadId === th.id && !existingIds.has(m.id))
            .map((m) => ({
              id: m.id,
              sender: (m.sender === "teacher" ? "teacher" : "parent") as "teacher" | "parent",
              text: m.text,
              time: m.timestamp,
            }));
          if (incoming.length === 0) return th;
          changed = true;
          return { ...th, messages: [...th.messages, ...incoming] };
        });
        return changed ? { ...prev, threads: nextThreads } : prev;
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

  const ackAbsence = (id: string) => {
    setState((prev) => ({
      ...prev,
      absenceReports: prev.absenceReports.map((a) => (a.id === id ? { ...a, ack: true } : a)),
    }));
    showToast("Absence report acknowledged.");
  };

  const resetDemo = () => {
    setState(createInitialTeacherState());
    setQuery("");
    setActiveView("today");
    showToast("Teacher demo reset to Wed, 25 Nov defaults.");
  };

  const pageMeta: Record<TeacherView, { title: string; subtitle: string }> = {
    today: {
      title: "Good morning, Meera",
      subtitle: "Wednesday, 25 November · Class 4A Teacher · Sunrise Public School",
    },
    timetable: {
      title: "Teaching Schedule",
      subtitle: "Weekly teaching schedule and Class 4A timetable",
    },
    posts: {
      title: "Lesson & Daily Posts",
      subtitle: "Draft lesson recaps with Demo AI and submit updates for approval",
    },
    materials: {
      title: "Teaching Materials",
      subtitle: "Upload worksheets and share resources with Class 4A",
    },
    transport: { title: "Transport Register", subtitle: "Class 4A boarding records and parent travel updates" },
    attendance: {
      title: "Register & Absences",
      subtitle: "Mark daily pupil attendance and acknowledge parent absence reports",
    },
    messages: {
      title: "Parent Messages",
      subtitle: "Direct family conversations for Class 4A",
    },
    notices: {
      title: "School Notices",
      subtitle: "Official circulars and announcements from Sunrise Public School",
    },
    growth: {
      title: "Student Growth",
      subtitle: "Track term mastery across your teaching groups",
    },
  };

  const headerActions = (
    <>
      <button
        type="button"
        onClick={() => {
          setState((prev) => ({ ...prev, online: !prev.online }));
          showToast(`Teacher availability set to ${state.online ? "Offline" : "Online"}.`);
        }}
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-all duration-200 hover:-translate-y-0.5 active:scale-95 ${
          state.online
            ? "border-emerald-200/80 bg-[#D1F2DB] text-[#065F46]"
            : "border-slate-200 bg-white text-[#64748B]"
        }`}
      >
        <span className={`h-2 w-2 rounded-full ${state.online ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
        <span>Status: {state.online ? "Online" : "Offline"}</span>
      </button>
      <button
        type="button"
        onClick={() => setRecapModalOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-4 py-1.5 text-[12px] font-medium text-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-800 active:scale-95 dark:bg-white dark:text-[#18181B]"
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>Draft lesson recap</span>
      </button>
    </>
  );

  const reminders = useReportReminders();
  const latestEnrolment = enrolments[0];
  const [selectedEnrolmentId, setSelectedEnrolmentId] = useState<string | null>(null);
  const selectedEnrolment = enrolments.find((item) => item.id === selectedEnrolmentId);
  const notifications: NotificationItem[] = [
    ...enrolments.map((item) => ({
      id: `enrolment-${item.id}`,
      title: "New pupil enrolled",
      description: `${item.name} · Class ${item.grade} — View pupil and guardian details`,
      toneClass: "bg-[#D1F2DB]/80 text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-200",
      onClick: () => setSelectedEnrolmentId(item.id),
    })),
    ...reminders.filter((item) => item.teacher === REPORT_TEACHER).map((item) => ({
      id: `report-${item.id}`,
      title: "School follow-up requested",
      description: item.title,
      toneClass: "bg-[#FCEFC7]/80 text-[#78350F] dark:bg-amber-500/15 dark:text-amber-200",
      onClick: () => setActiveView("posts"),
    })),
    {
      id: "tn-1",
      title: "Anaya Nair register pending",
      description: "Wed, 25 Nov morning mark is not recorded yet.",
      toneClass: "bg-[#FCEFC7]/80 text-[#78350F] dark:bg-amber-500/15 dark:text-amber-200",
      onClick: () => setActiveView("attendance"),
    },
    {
      id: "tn-2",
      title: "New message from Priya Nair",
      description: "Question about Comparing Fractions Q3.",
      toneClass: "bg-[#D5ECFA]/80 text-[#0C4A6E] dark:bg-sky-500/15 dark:text-sky-200",
      onClick: () => setActiveView("messages"),
    },
  ];

  const activeThread = state.threads.find((t) => t.id === selectedThreadId) || state.threads[0];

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
        roleBadge="Teacher · 4A"
        avatarInitials="MJ"
        avatarGradient="from-sky-500 via-indigo-500 to-purple-500"
        profileName="Ms. Meera Joseph"
        profileSubtitle="Sunrise Public School · Class 4A"
        profileMeta="teacher@sunrisepublic.edu"
        notifications={notifications}
        currentRole="teacher"
        onSwitchRole={onSwitchRole}
        toast={toast}
      >
        {activeView === "today" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-5">
            {syncState === "local_only" && (
              <p className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
                Enrolments are currently stored in this browser. <a className="font-medium text-indigo-700 underline dark:text-indigo-300" href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in with ChatGPT</a> to sync new enrolments across your demo sessions.
              </p>
            )}
            {syncState === "unavailable" && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">Shared enrolment storage is temporarily unavailable. Local enrolments are still visible.</p>
            )}
            {latestEnrolment && (
              <section className="flex flex-wrap items-center gap-3 rounded-[20px] border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-700/50 dark:bg-emerald-950/40">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-800 dark:text-emerald-100">
                  <Bell className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
                    New pupil enrolled
                  </p>
                  <p className="mt-0.5 text-sm text-emerald-800 dark:text-emerald-200">
                    {latestEnrolment.name} · Class {latestEnrolment.grade} · School Management
                  </p>
                </div>
                <button type="button" onClick={() => setSelectedEnrolmentId(latestEnrolment.id)}
                  className="rounded-full bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800">
                  View enrolment details
                </button>
              </section>
            )}
            {/* TOP ROW: Classroom Spotlight + Twin Gauges */}
            <div className="grid shrink-0 grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
              {/* Active Lesson Spotlight + Horizontal Timeline */}
              <section className="animate-fade-up stagger-1 flex h-full flex-col justify-between rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-7 dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                {(() => {
                  const activeSlot =
                    todayLessons.find((l) => l.id === spotlightId) || todayLessons[0];
                  if (!activeSlot) return <p className="text-sm text-slate-600 dark:text-slate-300">
                    {todaySlots.length ? "No lessons match your search." : "No teaching periods scheduled for this day."}
                  </p>;
                  return (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3 rounded-[20px] bg-gradient-to-r from-[#5B4CE6] via-[#6D5DF6] to-[#8B5CF6] p-4 text-white">
                        <div>
                          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-indigo-100">
                            <span className="h-2 w-2 rounded-full bg-violet-200 animate-pulse" />
                            <span>
                              Active Lesson · {activeSlot.time} – {activeSlot.endTime}
                            </span>
                          </div>
                          <h2 className="mt-1.5 text-[20px] font-medium tracking-[-0.02em]">
                            Class {activeSlot.grade} · {activeSlot.title}
                          </h2>
                          <p className="mt-0.5 text-[12.5px] text-indigo-50/90">
                            {activeSlot.description}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setRecapModalOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[12px] font-medium text-[#0F172A] shadow-xs transition hover:-translate-y-0.5 active:scale-95"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                            <span>Draft AI recap</span>
                          </button>
                          <a
                            href="/worksheet.html"
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full bg-white/15 px-3.5 py-2 text-[12px] font-medium text-white backdrop-blur-xs transition hover:bg-white/25"
                          >
                            Preview sheet
                          </a>
                        </div>
                      </div>

                      {/* Horizontal 4-slot classroom timeline */}
                      <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {todayLessons.map((slot) => {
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
                  );
                })()}
              </section>

              {/* Right: Twin Classroom Gauges + Quick Tasks */}
              <section className="animate-fade-up stagger-2 flex h-full flex-col justify-between rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-5 dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-[17px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                      Teaching Pulse
                    </h2>
                    <p className="text-[11.5px] text-[#94A3B8]">Register & recap readiness</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView("growth")}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-100 bg-[#F8FAFC] text-[#475569] transition hover:scale-105 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                    title="View student growth"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  {pulseMetrics.slice(0, 2).map((metric, idx) => (
                    <CircularRing
                      key={metric.id}
                      item={metric}
                      selected={selectedMetricId === metric.id}
                      onSelect={() => setSelectedMetricId(metric.id)}
                      delayClass={STAGGER[idx] || ""}
                    />
                  ))}
                </div>
              </section>
            </div>

            {/* BOTTOM ROW: 7-Col Quick Register Board + 5-Col Inline Parent Inbox */}
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Interactive Class Register Board */}
              <section className="animate-fade-up stagger-3 flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-7 dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                      Quick Attendance Register
                    </h2>
                    <p className="text-[12px] text-[#94A3B8]">
                      {markedCount} of {register.length} pupils marked today · Filter or tap to mark
                    </p>
                  </div>
                  <div className="flex h-9 items-center gap-2 rounded-full bg-[#F5F6FA] pr-1.5 pl-3.5 dark:bg-white/5">
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter pupils..."
                      className="w-32 bg-transparent text-[12px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none dark:text-white"
                    />
                    <Search className="h-3.5 w-3.5 text-[#64748B]" />
                  </div>
                </div>

                <div className="classio-scroll mt-4 grid min-h-0 flex-1 grid-cols-1 content-start gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {register
                    .filter(
                      (p) =>
                        !query.trim() ||
                        p.name.toLowerCase().includes(query.trim().toLowerCase()) ||
                        p.grade.toLowerCase().includes(query.trim().toLowerCase())
                    )
                    .map((pupil) => (
                      <div
                        key={pupil.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-[#FAFBFD] p-3 transition hover:border-indigo-200 hover:bg-white dark:border-white/[0.07] dark:bg-white/[0.04] dark:hover:border-indigo-400/30 dark:hover:bg-white/[0.06]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D1F2DB] text-[11px] font-semibold text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200">
                            {pupil.name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[#0F172A] dark:text-white">
                              {pupil.name}
                            </p>
                            <p className="text-[11px] text-[#94A3B8]">Class {pupil.grade}</p>
                          </div>
                        </div>

                        <div className="flex shrink-0 gap-1">
                          {(["Present", "Absent"] as PupilAttendance[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => markPupil(pupil.id, st)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition active:scale-95 ${
                                pupil.status === st
                                  ? st === "Present"
                                    ? "bg-emerald-600 text-white"
                                    : "bg-rose-600 text-white"
                                  : "bg-white text-[#64748B] hover:bg-slate-100 dark:bg-white/10 dark:text-slate-300"
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              </section>

              {/* Right: Parent Quick Reply + Absence Queue */}
              <section className="animate-fade-up stagger-4 flex min-h-0 flex-col justify-between overflow-hidden rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-5 dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                <div className="flex shrink-0 items-center justify-between">
                  <div>
                    <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                      Parent Inbox & Alerts
                    </h2>
                    <p className="text-[12px] text-[#94A3B8]">Reply directly from overview</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView("messages")}
                    className="rounded-full border border-slate-100 bg-[#F8FAFC] px-3 py-1 text-[11.5px] font-medium text-[#334155] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  >
                    Open inbox
                  </button>
                </div>

                <div className="classio-scroll mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                  <div className="rounded-2xl border border-slate-100 bg-[#F6F4FF] p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0F172A] dark:text-white">
                        {familyDisplayName(state.threads[0].family)}
                      </span>
                      <span className="text-[#94A3B8]">
                        {state.threads[0].messages.at(-1)?.time}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12.5px] text-[#334155] dark:text-slate-300">
                      {state.threads[0].messages.at(-1)?.text}
                    </p>
                    <form
                      onSubmit={(e: FormEvent) => {
                        e.preventDefault();
                        if (!inlineReply.trim()) return;
                        sendParentReply(state.threads[0].id, inlineReply.trim());
                        setInlineReply("");
                      }}
                      className="mt-2.5 flex gap-2"
                    >
                      <input
                        type="text"
                        value={inlineReply}
                        onChange={(e) => setInlineReply(e.target.value)}
                        placeholder="Write a quick reply..."
                        className="flex-1 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-[#0F172A] focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="rounded-full bg-[#5B4CE6] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 active:scale-95"
                      >
                        Send
                      </button>
                    </form>
                  </div>

                  {state.absenceReports.map((rep) => (
                    <div
                      key={rep.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#FFFBEB] p-3.5 dark:border-amber-400/25 dark:bg-amber-500/12"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[#0F172A] dark:text-white">
                          {rep.pupil}
                        </p>
                        <p className="truncate text-[11.5px] text-[#78350F] dark:text-amber-200">
                          {rep.date} · {rep.reason}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => ackAbsence(rep.id)}
                        className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition active:scale-95 ${
                          rep.ack
                            ? "bg-[#D1F2DB] text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200"
                            : "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                        }`}
                      >
                        {rep.ack ? "Acknowledged" : "Acknowledge"}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        ) : activeView === "transport" ? (
          <TeacherTransport />
        ) : activeView === "timetable" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Schedule view">
              {([{ id: "teaching", label: "My teaching schedule" }, { id: "class", label: "My Class · 4A" }] as const).map((item) => (
                <button key={item.id} type="button" aria-pressed={scheduleView === item.id}
                  onClick={() => setScheduleView(item.id)}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${scheduleView === item.id ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]" : "bg-white text-slate-700 dark:bg-white/10 dark:text-white"}`}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 xl:grid-cols-12">
              <section className="flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] xl:col-span-9 dark:border-white/10 dark:bg-[#181A2A]">
                <div className="classio-scroll min-h-0 min-w-0 flex-1 overflow-auto pr-1" role="region" aria-label="Weekly timetable, scroll to see all days" tabIndex={0}>
                  <div className="min-w-[740px]">
                    <div className="sticky top-0 z-20 grid grid-cols-[56px_repeat(7,minmax(0,1fr))] items-center bg-white pb-3 dark:bg-[#181A2A]">
                      <div />
                      {SCHOOL_WEEK.map((day) => {
                        const active = day.dayKey === selectedDay;
                        return (
                          <button
                            key={day.dayKey}
                            type="button"
                            onClick={() => setSelectedDay(day.dayKey)}
                            className="flex flex-col items-center gap-1 py-1 text-center"
                          >
                            <span className="text-[11px] font-medium text-[#94A3B8]">{day.dayShort}</span>
                            <span
                              className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-medium transition ${
                                active
                                  ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                                  : "text-[#0F172A] hover:bg-slate-100 dark:text-slate-200"
                              }`}
                            >
                              {day.dayNum}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="relative grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-t border-slate-100 dark:border-white/10">
                      <div>
                        {HOURS.map((hr) => (
                          <div key={hr} style={{ height: `${HOUR_HEIGHT}px` }} className="pr-3 text-right">
                            <span className="relative -top-2 text-[11px] text-[#94A3B8]">{hr}:00</span>
                          </div>
                        ))}
                      </div>
                      {SCHOOL_WEEK.map((day) => {
                        const active = day.dayKey === selectedDay;
                        const daySlots = timetableSlots.filter((s) => s.dayKey === day.dayKey);
                        return (
                          <div
                            key={day.dayKey}
                            className={`relative border-l border-slate-100 dark:border-white/10 ${
                              active ? "bg-[#F8FAFC]/85 dark:bg-white/[0.03]" : ""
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
                            {daySlots.map((slot) => {
                              const topPx = (slot.startHour - 8) * HOUR_HEIGHT + 3;
                              const heightPx = Math.max(1, (slot.durationMin / 60) * HOUR_HEIGHT - 6);
                              return (
                                <button
                                  key={slot.id}
                                  type="button"
                                  onClick={() => setSelectedPeriodId(slot.id)}
                                  aria-label={`Class ${slot.grade} · ${slot.title}, ${slot.time} to ${slot.endTime}`}
                                  style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                                  className={`absolute right-1.5 left-1.5 z-10 flex flex-col justify-start overflow-hidden rounded-[12px] px-2.5 py-2 text-left transition hover:-translate-y-0.5 hover:shadow-md ${TONE_CLASSES[slot.tone]}`}
                                >
                                  <p className="truncate text-[11.5px] font-medium leading-tight">
                                    {scheduleView === "teaching" ? `Class ${slot.grade} · ${slot.title}` : slot.title}
                                  </p>
                                  <p className="mt-0.5 truncate text-[10.5px] opacity-75">
                                    {slot.time} – {slot.endTime}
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

              <aside className="flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] xl:col-span-3 dark:border-white/10 dark:bg-[#181A2A]">
                <div className="shrink-0">
                  <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                    Weekly periods
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#94A3B8]">{scheduleView === "teaching" ? "Your lessons this week" : "All lessons for Class 4A"}</p>
                </div>
                <div className="classio-scroll mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
                  {!timetableSlots.length && <p className="text-sm text-slate-600 dark:text-slate-300">No periods scheduled this week.</p>}
                  {timetableSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setSelectedPeriodId(slot.id)}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl py-1.5 pr-1 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`h-9 w-[3px] shrink-0 rounded-full ${ACCENT_BAR[slot.tone]}`} />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#0F172A] dark:text-white">
                            {slot.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                            {slot.dayShort} · {slot.time} – {slot.endTime} {scheduleView === "class" && `· ${getTimetableTeacher(slot.teacherId).name}`}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full bg-[#F5F6FA] px-2.5 py-1 text-[11px] font-medium text-[#334155]">
                        {slot.grade}
                      </span>
                    </button>
                  ))}
                </div>
              </aside>
            </div>
          </div>
        ) : activeView === "posts" ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="classio-scroll flex min-h-0 flex-col gap-4 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-6 dark:border-white/10 dark:bg-[#181A2A]">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">
                    Lesson Workspace · Comparing Fractions
                  </h2>
                  <p className="text-xs text-[#94A3B8]">Class 4A Maths · 10:00 – 11:00</p>
                </div>
                <span className="rounded-full bg-[#D5ECFA] px-3 py-1 text-xs font-medium text-[#0C4A6E]">
                  {state.recapStatus === "submitted"
                    ? "Submitted"
                    : state.recapStatus === "draft"
                    ? "Draft ready"
                    : "In progress"}
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B]">What did you teach?</label>
                <textarea
                  rows={4}
                  value={state.recapNotes}
                  onChange={(e) => setState((p) => ({ ...p, recapNotes: e.target.value }))}
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-[#FAFBFD] p-3.5 text-sm text-[#0F172A] focus:border-[#18181B] focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#64748B]">Homework assignment</label>
                <input
                  type="text"
                  value={state.homeworkText}
                  onChange={(e) => setState((p) => ({ ...p, homeworkText: e.target.value }))}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#FAFBFD] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#18181B] focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
                />
              </div>

              <button
                type="button"
                onClick={draftWithAI}
                className="inline-flex w-fit items-center gap-2 rounded-full bg-[#18181B] px-5 py-2.5 text-xs font-medium text-white transition hover:-translate-y-0.5 hover:bg-slate-800 active:scale-95 dark:bg-white dark:text-[#18181B]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Draft recap with AI</span>
              </button>
            </section>

            <section className="classio-scroll flex min-h-0 flex-col justify-between gap-4 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-6 dark:border-white/10 dark:bg-[#181A2A]">
              <div className="space-y-4">
                <div>
                  <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">
                    Student Preview & Approval Queue
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Review the family-friendly update before sending to School Management
                  </p>
                </div>

                {state.recapDraft ? (
                  <textarea
                    rows={6}
                    value={state.recapDraft}
                    onChange={(e) => setState((p) => ({ ...p, recapDraft: e.target.value }))}
                    className="w-full rounded-2xl border border-indigo-100 bg-[#F8F7FF] p-4 text-sm leading-relaxed text-[#0F172A] focus:outline-none dark:border-indigo-500/30 dark:bg-indigo-950/25 dark:text-white"
                  />
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-[#94A3B8]">
                    Click &ldquo;Draft recap with AI&rdquo; on the left to generate a student preview.
                  </div>
                )}
              </div>

              {state.recapDraft && (
                <button
                  type="button"
                  onClick={submitRecap}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 py-3 text-xs font-medium text-white transition hover:bg-emerald-700 active:scale-95"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {state.recapStatus === "submitted"
                      ? "Submitted for Management Approval"
                      : "Submit for approval"}
                  </span>
                </button>
              )}
            </section>
          </div>
        ) : activeView === "materials" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-5">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newMaterialTitle.trim()) return;
                  setState((p) => ({
                    ...p,
                    materials: [
                      {
                        id: `mat-${Date.now()}`,
                        title: newMaterialTitle.trim(),
                        grade: "Class 4A",
                        type: "Uploaded Resource",
                      },
                      ...p.materials,
                    ],
                  }));
                  setNewMaterialTitle("");
                  showToast("Material added to Class 4A library.");
                }}
                className="flex w-full flex-wrap items-center gap-2.5"
              >
                <input
                  type="text"
                  value={newMaterialTitle}
                  onChange={(e) => setNewMaterialTitle(e.target.value)}
                  placeholder="Add new teaching worksheet or guide title..."
                  className="w-full min-w-0 rounded-full sm:w-auto sm:flex-1 border border-slate-200 bg-[#FAFBFD] px-4 py-2 text-sm text-[#0F172A] focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Publish resource</span>
                </button>
              </form>
            </div>

            <div className="classio-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto pr-1 md:grid-cols-3">
              {state.materials.map((mat) => (
                <div
                  key={mat.id}
                  className="flex flex-col justify-between rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] transition hover:-translate-y-0.5 dark:border-white/10 dark:bg-[#181A2A]"
                >
                  <div>
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DFD9FC] text-[#312E81]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3 text-[16px] font-medium text-[#0F172A] dark:text-white">
                      {mat.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      {mat.grade} · {mat.type}
                    </p>
                  </div>
                  {mat.href && (
                    <a
                      href={mat.href}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-medium text-white"
                    >
                      <span>Open file</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : activeView === "attendance" ? (
          (() => {
            const HOME_CLASS = "4A";
            const classOptions = [HOME_CLASS, "3A", "2A", "1A"];
            const registerWith1A = register.some((p) => p.grade === "1A")
              ? register
              : [...register, ...CLASS_1A_MOCK_PUPILS];
            const visibleRegister = registerWith1A.filter((p) => p.grade === attendanceClass);
            const visibleMarked = visibleRegister.filter((p) => p.status !== "Not marked").length;

            return (
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
                <section className="classio-scroll min-h-0 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-7 dark:border-white/10 dark:bg-[#181A2A]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">
                        Class Register · Wed, 25 Nov
                      </h2>
                      <p className="mt-0.5 text-xs text-[#94A3B8]">
                        Choose a class to mark attendance · {visibleMarked}/{visibleRegister.length} marked
                      </p>
                    </div>
                  </div>

                  <div
                    className="mt-4 flex flex-wrap items-center gap-2"
                    role="tablist"
                    aria-label="Choose class for attendance"
                  >
                    {classOptions.map((grade) => {
                      const active = attendanceClass === grade;
                      const isOwn = grade === HOME_CLASS;
                      return (
                        <button
                          key={grade}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setAttendanceClass(grade)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "bg-[#18181B] text-white shadow-xs dark:bg-white dark:text-[#18181B]"
                              : "border border-slate-200 bg-[#FAFBFD] text-[#475569] hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                          }`}
                        >
                          <span>Class {grade}</span>
                          {isOwn && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                active
                                  ? "bg-emerald-400/20 text-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-700"
                                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                              }`}
                            >
                              My class
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 space-y-2.5">
                    {visibleRegister.map((pupil) => (
                      <div
                        key={pupil.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAFBFD] p-3.5 dark:bg-white/5"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#0F172A] dark:text-white">{pupil.name}</p>
                          <p className="text-xs text-[#94A3B8]">Class {pupil.grade}</p>
                        </div>
                        <div className="flex gap-1.5">
                          {(["Present", "Not marked", "Absent"] as PupilAttendance[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => markPupil(pupil.id, st)}
                              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                                pupil.status === st
                                  ? st === "Present"
                                    ? "bg-emerald-600 text-white"
                                    : st === "Absent"
                                    ? "bg-rose-600 text-white"
                                    : "bg-[#18181B] text-white"
                                  : "bg-white text-[#64748B] hover:bg-slate-100 dark:bg-white/10 dark:text-slate-300"
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

            <section className="classio-scroll min-h-0 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-5 dark:border-white/10 dark:bg-[#181A2A]">
              <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">
                Parent Absence Reports
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">Acknowledge notes from families</p>
              <div className="mt-4 space-y-3">
                {state.absenceReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-2xl border border-slate-100 bg-[#FAFBFD] p-4 dark:border-white/10 dark:bg-white/5"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-[#0F172A] dark:text-white">{rep.pupil}</p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          rep.ack ? "bg-[#D1F2DB] text-[#065F46]" : "bg-[#FCEFC7] text-[#92400E]"
                        }`}
                      >
                        {rep.ack ? "Acknowledged" : "Pending"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">{rep.date} · {rep.reason}</p>
                    {!rep.ack && (
                      <button
                        type="button"
                        onClick={() => ackAbsence(rep.id)}
                        className="mt-3 rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-medium text-white"
                      >
                        Acknowledge report
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
            );
          })()
        ) : activeView === "messages" ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="classio-scroll min-h-0 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-4 dark:border-white/10 dark:bg-[#181A2A]">
              <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">Family Inboxes</h2>
              <div className="mt-4 space-y-2">
                {state.threads.map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => setSelectedThreadId(th.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                      th.id === activeThread.id
                        ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                        : "bg-[#FAFBFD] text-[#0F172A] hover:bg-slate-100 dark:bg-white/5 dark:text-white"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-white ${th.avatarBg}`}
                    >
                      {th.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{familyDisplayName(th.family)}</p>
                      <p className="truncate text-xs opacity-75">Class {th.grade}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="flex min-h-0 flex-col justify-between overflow-hidden rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-8 dark:border-white/10 dark:bg-[#181A2A]">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 pb-3 dark:border-white/10">
                <div>
                  <h3 className="text-base font-medium text-[#0F172A] dark:text-white">
                    {familyDisplayName(activeThread.family)}
                  </h3>
                  <p className="text-xs text-[#94A3B8]">Pupil: {activeThread.pupil}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => showToast(`Calling ${familyDisplayName(activeThread.family)}…`)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0F172A] shadow-2xs transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:bg-emerald-500/20"
                    title={`Call ${familyDisplayName(activeThread.family)}`}
                    aria-label={`Call ${familyDisplayName(activeThread.family)}`}
                  >
                    <Phone className="h-3.5 w-3.5" />
                  </button>
                  <span className="rounded-full bg-[#D1F2DB] px-3 py-1 text-xs font-medium text-[#065F46]">
                    {state.online ? "Online" : "Offline"}
                  </span>
                </div>
              </div>
              <div className="classio-scroll my-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                {activeThread.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.sender === "teacher" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                        m.sender === "teacher"
                          ? "bg-[#18181B] text-white dark:bg-indigo-500"
                          : "bg-[#F5F6FB] text-[#0F172A] dark:bg-white/10 dark:text-white"
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="mt-1 text-[11px] text-[#94A3B8]">{m.time}</span>
                  </div>
                ))}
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

              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  const trimmed = replyDraft.trim();
                  if (!trimmed && pendingAttachments.length === 0) return;
                  const attachmentNote = pendingAttachments.length
                    ? `📎 ${pendingAttachments.map((a) => a.label).join(", ")}`
                    : "";
                  const combined = [trimmed, attachmentNote].filter(Boolean).join("\n");
                  sendParentReply(activeThread.id, combined);
                  setReplyDraft("");
                  setPendingAttachments([]);
                  setAttachMenuOpen(false);
                }}
                className="relative flex shrink-0 items-center gap-2"
              >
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
                      showToast(`Attached ${files.length} file${files.length > 1 ? "s" : ""}.`);
                    }
                    e.target.value = "";
                    setAttachMenuOpen(false);
                  }}
                />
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
                      showToast(`Attached ${files.length} photo${files.length > 1 ? "s" : ""}.`);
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
                      showToast(`Attached folder "${folderName}".`);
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
                    title="Add files or folders"
                    aria-label="Add files or folders"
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
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={`Reply to ${familyDisplayName(activeThread.family)}...`}
                  className="flex-1 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-[#0F172A] focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-5 py-2.5 text-xs font-medium text-white"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </section>
          </div>
        ) : activeView === "notices" ? (
          (() => {
            const schoolNotices = readSchoolNotices();
            return (
              <section className="classio-scroll min-h-0 flex-1 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-[18px] font-medium text-[#0F172A] dark:text-white">
                      <Megaphone className="h-5 w-5 text-indigo-500" />
                      <span>Published School Notices</span>
                    </h2>
                    <p className="mt-0.5 text-xs text-[#94A3B8]">
                      Latest updates from School Management · Sunrise Public School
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
                      className="rounded-2xl border border-slate-100 bg-[#FAFBFD] p-4 dark:border-white/10 dark:bg-white/5"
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
              </section>
            );
          })()
        ) : (
          <div className="classio-scroll flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1">
            <section className="rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
              <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">
                Class 4A Student Growth
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">Subject averages across term assessments</p>
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {pulseMetrics.map((m, idx) => (
                  <CircularRing
                    key={m.id}
                    item={m}
                    selected={selectedMetricId === m.id}
                    onSelect={() => setSelectedMetricId(m.id)}
                    large
                    delayClass={STAGGER[idx] || ""}
                  />
                ))}
              </div>
            </section>

            <ObservationWorkspace />
          </div>
        )}
      </BentoShell>

      {selectedEnrolment && (
        <SharedModalBackdrop
          title="New pupil enrolled"
          subtitle={`Class ${selectedEnrolment.grade} · ${selectedEnrolment.reference}`}
          onClose={() => setSelectedEnrolmentId(null)}
        >
          <div className="mb-4 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200">
            <CheckCircle2 className="mr-2 inline h-4 w-4" /> Admission confirmed by School Management.
          </div>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              ["Pupil name", selectedEnrolment.name],
              ["Assigned class", selectedEnrolment.grade],
              ["Guardian name", selectedEnrolment.guardian],
              ["Guardian contact", selectedEnrolment.contact || "Not provided"],
              ["Admission reference", selectedEnrolment.reference],
              ["Application received", selectedEnrolment.received || "Not recorded"],
              ["Enrolment date", selectedEnrolment.enrolledAt ? new Date(selectedEnrolment.enrolledAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "Not recorded"],
              ["Status", "Enrolled"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-slate-200 p-3 dark:border-white/10">
                <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="mt-1 break-words text-sm font-medium text-slate-900 dark:text-white">{value}</dd>
              </div>
            ))}
          </dl>
          <button type="button" onClick={() => setSelectedEnrolmentId(null)} className="mt-4 w-full rounded-full bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white">Done</button>
        </SharedModalBackdrop>
      )}

      {activeView === "timetable" && selectedPeriod && (
        <SharedModalBackdrop
          title={selectedPeriod.title}
          subtitle={`Class ${selectedPeriod.grade} · ${selectedPeriod.dayShort} · ${selectedPeriod.time} – ${selectedPeriod.endTime}`}
          onClose={() => setSelectedPeriodId(null)}
        >
          <p className="text-sm text-slate-700 dark:text-slate-200">
            {[selectedPeriod.subject, getTimetableTeacher(selectedPeriod.teacherId).name, selectedPeriod.room].filter(Boolean).join(" · ")}
          </p>
          {selectedPeriod.description && <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">{selectedPeriod.description}</p>}
        </SharedModalBackdrop>
      )}

      {recapModalOpen && (
        <SharedModalBackdrop
          title="Quick AI Recap Drafter"
          subtitle="Generate and submit today's Class 4A Maths recap"
          onClose={() => setRecapModalOpen(false)}
        >
          <div className="space-y-4">
            <textarea
              rows={3}
              value={state.recapNotes}
              onChange={(e) => setState((p) => ({ ...p, recapNotes: e.target.value }))}
              className="w-full rounded-2xl border border-slate-200 p-3 text-sm text-[#0F172A] dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={draftWithAI}
                className="flex-1 rounded-full bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white"
              >
                Generate Draft
              </button>
              <button
                type="button"
                onClick={submitRecap}
                className="flex-1 rounded-full bg-emerald-600 px-4 py-2.5 text-xs font-medium text-white"
              >
                Submit for Approval
              </button>
            </div>
            {state.recapDraft && (
              <p className="rounded-2xl bg-[#F8F7FF] p-3.5 text-xs leading-relaxed text-[#312E81]">
                {state.recapDraft}
              </p>
            )}
          </div>
        </SharedModalBackdrop>
      )}
    </>
  );
}
