"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Award,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  LayoutGrid,
  Maximize2,
  MessageSquare,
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

type TeacherView =
  | "today"
  | "timetable"
  | "posts"
  | "materials"
  | "attendance"
  | "messages"
  | "growth";

type PupilAttendance = "Present" | "Absent" | "Not marked";

interface TeachingSlot {
  id: string;
  grade: string;
  subject: string;
  title: string;
  description: string;
  time: string;
  endTime: string;
  startHour: number;
  durationMin: number;
  tone: "lavender" | "sky" | "mint" | "peach";
  dayKey: string;
  dayShort: string;
}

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
  { id: "today", label: "Class Overview", icon: LayoutGrid },
  { id: "timetable", label: "Teaching Schedule", icon: CalendarDays },
  { id: "posts", label: "Lesson & Recap", icon: Sparkles },
  { id: "materials", label: "Teaching Materials", icon: FolderOpen },
  { id: "attendance", label: "Register & Absences", icon: CalendarCheck },
  { id: "messages", label: "Parent Messages", icon: MessageSquare },
  { id: "growth", label: "Student Growth", icon: Award },
];

const TONE_CLASSES: Record<TeachingSlot["tone"], string> = {
  lavender: "bg-[#DFD9FC] text-[#0F172A] dark:bg-[#2B264A] dark:text-indigo-50",
  sky: "bg-[#D5ECFA] text-[#0F172A] dark:bg-[#1B3347] dark:text-sky-50",
  mint: "bg-[#D6F3DF] text-[#0F172A] dark:bg-[#19382F] dark:text-emerald-50",
  peach: "bg-[#FCEFC7] text-[#0F172A] dark:bg-[#3A2E1B] dark:text-amber-50",
};

const ACCENT_BAR: Record<TeachingSlot["tone"], string> = {
  lavender: "bg-[#A78BFA]",
  sky: "bg-[#7DD3FC]",
  mint: "bg-[#6EE7B7]",
  peach: "bg-[#FDBA74]",
};

const TEACHING_SLOTS: TeachingSlot[] = [
  {
    id: "t-wed-1",
    grade: "4A",
    subject: "English",
    title: "Class 4A · Reading & Vocabulary",
    description: "Chapter 4 comprehension and descriptive adjectives.",
    time: "09:00",
    endTime: "09:50",
    startHour: 9,
    durationMin: 50,
    tone: "lavender",
    dayKey: "wed",
    dayShort: "Wed",
  },
  {
    id: "t-wed-2",
    grade: "4A",
    subject: "Maths",
    title: "Class 4A · Comparing Fractions",
    description: "Shading halves and quarters using fraction bars.",
    time: "10:00",
    endTime: "11:00",
    startHour: 10,
    durationMin: 60,
    tone: "sky",
    dayKey: "wed",
    dayShort: "Wed",
  },
  {
    id: "t-wed-3",
    grade: "3A",
    subject: "EVS",
    title: "Class 3A · Plants Around Us",
    description: "Garden walk observation and parts of a plant.",
    time: "11:30",
    endTime: "12:30",
    startHour: 11.5,
    durationMin: 60,
    tone: "mint",
    dayKey: "wed",
    dayShort: "Wed",
  },
  {
    id: "t-wed-4",
    grade: "2A",
    subject: "Maths",
    title: "Class 2A · Two-Digit Addition",
    description: "Addition with regrouping using tens blocks.",
    time: "13:30",
    endTime: "14:30",
    startHour: 13.5,
    durationMin: 60,
    tone: "peach",
    dayKey: "wed",
    dayShort: "Wed",
  },
  {
    id: "t-mon-1",
    grade: "4A",
    subject: "Maths",
    title: "Class 4A · Fractions of a Whole",
    description: "Equal partitioning warm-up.",
    time: "10:00",
    endTime: "11:00",
    startHour: 10,
    durationMin: 60,
    tone: "sky",
    dayKey: "mon",
    dayShort: "Mon",
  },
  {
    id: "t-tue-1",
    grade: "2A",
    subject: "Maths",
    title: "Class 2A · Addition with Regrouping",
    description: "Hands-on counter practice.",
    time: "10:30",
    endTime: "11:30",
    startHour: 10.5,
    durationMin: 60,
    tone: "peach",
    dayKey: "tue",
    dayShort: "Tue",
  },
  {
    id: "t-thu-1",
    grade: "4A",
    subject: "Maths",
    title: "Class 4A · Equivalent Fractions",
    description: "Comparing 2/4 and 1/2 visually.",
    time: "11:30",
    endTime: "12:30",
    startHour: 11.5,
    durationMin: 60,
    tone: "sky",
    dayKey: "thu",
    dayShort: "Thu",
  },
  {
    id: "t-fri-1",
    grade: "4A",
    subject: "Maths",
    title: "Class 4A · Fraction Quiz & Relay",
    description: "Weekly group puzzle review.",
    time: "10:00",
    endTime: "11:00",
    startHour: 10,
    durationMin: 60,
    tone: "mint",
    dayKey: "fri",
    dayShort: "Fri",
  },
];

const WEEK_DAYS = [
  { key: "mon", short: "Mon", num: "23" },
  { key: "tue", short: "Tue", num: "24" },
  { key: "wed", short: "Wed", num: "25" },
  { key: "thu", short: "Thu", num: "26" },
  { key: "fri", short: "Fri", num: "27" },
  { key: "sat", short: "Sat", num: "28" },
  { key: "sun", short: "Sun", num: "29" },
];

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
  absenceReports: { id: string; pupil: string; date: string; reason: string; ack: boolean }[];
  tasks: TeacherTask[];
  threads: ParentThread[];
  materials: { id: string; title: string; grade: string; type: string; href?: string }[];
}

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
        family: "Priya Nair (Anaya’s family)",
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
        family: "Leena Thomas (Kabir’s family)",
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
  const [darkMode, setDarkMode] = useState(false);
  const [state, setState] = useState<TeacherState>(createInitialTeacherState);
  const [hydrated, setHydrated] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedDay, setSelectedDay] = useState("wed");
  const [selectedThreadId, setSelectedThreadId] = useState("anaya");
  const [replyDraft, setReplyDraft] = useState("");
  const [selectedMetricId, setSelectedMetricId] = useState("attendance");
  const [recapModalOpen, setRecapModalOpen] = useState(false);
  const [newMaterialTitle, setNewMaterialTitle] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(TEACHER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<TeacherState>;
        setState((prev) => ({ ...prev, ...parsed }));
      }
      if (window.localStorage.getItem("classio-theme") === "dark") setDarkMode(true);
    } catch {}
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(TEACHER_STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }, [state, hydrated]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 3200);
  };

  const todayLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TEACHING_SLOTS.filter(
      (s) =>
        s.dayKey === "wed" &&
        (!q || s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q))
    );
  }, [query]);

  const markedCount = state.register.filter((r) => r.status !== "Not marked").length;
  const attendancePct = Math.round((markedCount / state.register.length) * 100);
  const recapPct = state.recapStatus === "submitted" ? 100 : state.recapStatus === "draft" ? 75 : 40;

  const pulseMetrics: CircularRingItem[] = [
    {
      id: "attendance",
      label: "Register Marked",
      subtitle: `${markedCount} of ${state.register.length} pupils`,
      percent: attendancePct,
      delta: markedCount === state.register.length ? "All marked" : "1 pending",
      stroke: "#10B981",
      track: "#E2F7EC",
      badgeBg: "bg-[#D1F2DB]",
      badgeText: "text-[#065F46]",
    },
    {
      id: "recap",
      label: "Lesson Recap",
      subtitle: "Class 4A · Fractions",
      percent: recapPct,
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

  const markPupil = (id: string, status: PupilAttendance) => {
    setState((prev) => ({
      ...prev,
      register: prev.register.map((p) => (p.id === id ? { ...p, status } : p)),
    }));
    const pupil = state.register.find((p) => p.id === id);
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
    const now = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit" }).format(
      new Date()
    );
    setState((prev) => ({
      ...prev,
      threads: prev.threads.map((th) =>
        th.id === threadId
          ? {
              ...th,
              messages: [
                ...th.messages,
                { id: `tm-${Date.now()}`, sender: "teacher", text, time: now },
              ],
            }
          : th
      ),
    }));
    showToast("Reply sent to parent.");
  };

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
      subtitle: `${TEACHING_SLOTS.length} lessons · Classes 2A, 3A & 4A · Week of 23–29 Nov`,
    },
    posts: {
      title: "Lesson & Daily Posts",
      subtitle: "Draft lesson recaps with Demo AI and submit updates for approval",
    },
    materials: {
      title: "Teaching Materials",
      subtitle: "Upload worksheets and share resources with Class 4A",
    },
    attendance: {
      title: "Register & Absences",
      subtitle: "Mark daily pupil attendance and acknowledge parent absence reports",
    },
    messages: {
      title: "Parent Messages",
      subtitle: "Direct family conversations for Class 4A",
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

  const notifications: NotificationItem[] = [
    {
      id: "tn-1",
      title: "Anaya Nair register pending",
      description: "Wed, 25 Nov morning mark is not recorded yet.",
      toneClass: "bg-[#FCEFC7]/80 text-[#78350F]",
      onClick: () => setActiveView("attendance"),
    },
    {
      id: "tn-2",
      title: "New message from Priya Nair",
      description: "Question about Comparing Fractions Q3.",
      toneClass: "bg-[#D5ECFA]/80 text-[#0C4A6E]",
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
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN: Today's Teaching */}
            <section className="animate-fade-up stagger-1 flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-4 dark:border-white/10 dark:bg-[#181A2A]">
              <div className="flex shrink-0 items-start justify-between gap-3">
                <div>
                  <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                    Today’s Teaching
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#94A3B8] dark:text-slate-400">
                    Wed, 25 Nov · {todayLessons.length} classes
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView("timetable")}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-100 bg-[#F8FAFC] text-[#475569] transition hover:scale-105 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                  title="Expand teaching schedule"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4 flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#F5F6FA] pr-1.5 pl-4 dark:bg-white/5">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search classes or lessons..."
                  className="w-full bg-transparent text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none dark:text-white"
                />
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]">
                  <Search className="h-3.5 w-3.5" />
                </span>
              </div>

              <div className="classio-scroll mt-4 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
                {todayLessons.map((slot, idx) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setActiveView("posts")}
                    className={`animate-fade-up ${STAGGER[idx] || ""} group flex w-full shrink-0 flex-col justify-between rounded-[20px] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] ${TONE_CLASSES[slot.tone]}`}
                  >
                    <div>
                      <h3 className="text-[16px] font-medium leading-snug tracking-[-0.02em]">
                        {slot.title}
                      </h3>
                      <p className="mt-1 text-[12px] leading-relaxed text-[#475569] dark:text-slate-300">
                        {slot.description}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#18181B] text-white">
                          <Clock className="h-3.5 w-3.5" />
                        </span>
                        <span className="text-[12px] font-medium text-[#1E293B] dark:text-slate-100">
                          {slot.time} – {slot.endTime}
                        </span>
                      </div>
                      <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-[#334155] dark:bg-black/30 dark:text-white">
                        Class {slot.grade}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* RIGHT COLUMN (8 Columns) */}
            <div className="flex min-h-0 flex-col gap-5 lg:col-span-8">
              {/* Top: Circular Progress Rings */}
              <section className="animate-fade-up stagger-2 shrink-0 rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                      Class 4A Pulse
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[#94A3B8] dark:text-slate-400">
                      Live register, lesson recap & mastery snapshot
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView("growth")}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-100 bg-[#F8FAFC] text-[#475569] transition hover:scale-105 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                    title="Expand student growth"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                  {pulseMetrics.map((metric, idx) => (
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

              {/* Bottom Row */}
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 md:grid-cols-2">
                {/* Lesson & Post Queue */}
                <section className="animate-fade-up stagger-3 flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
                  <div className="flex shrink-0 items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                        Lesson & Post Queue
                      </h2>
                      <p className="mt-0.5 text-[12px] text-[#94A3B8] dark:text-slate-400">
                        Prepare recaps and resources
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRecapModalOpen(true)}
                      className="rounded-full border border-slate-100 bg-[#F8FAFC] px-3 py-1.5 text-[12px] font-medium text-[#334155] transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white"
                    >
                      Draft AI
                    </button>
                  </div>

                  <div className="classio-scroll mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                    {state.tasks.map((task) => (
                      <div
                        key={task.id}
                        className="group flex items-center gap-3.5 rounded-2xl px-1 py-1 transition-all duration-200 hover:translate-x-0.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                      >
                        <button
                          type="button"
                          onClick={() => toggleTask(task.id)}
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] transition-all duration-200 active:scale-90 ${
                            task.done
                              ? "bg-emerald-600 text-white"
                              : "bg-[#18181B] text-white hover:bg-indigo-600 dark:bg-white dark:text-[#18181B]"
                          }`}
                        >
                          {task.done ? <Check className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveView("posts")}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <p
                              className={`truncate text-[13px] font-medium ${
                                task.done ? "text-[#94A3B8] line-through" : "text-[#1E293B] dark:text-white"
                              }`}
                            >
                              {task.title}
                            </p>
                            <div className="mt-2 h-[5px] w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-white/10">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  task.done ? "bg-emerald-500" : "bg-[#6366F1]"
                                }`}
                                style={{ width: `${task.progress}%` }}
                              />
                            </div>
                          </div>
                          <span className="w-14 shrink-0 text-right text-[22px] font-normal tabular-nums text-[#1E293B] dark:text-slate-100">
                            {task.progress}%
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Class Register & Parent Inbox */}
                <section className="animate-fade-up stagger-4 flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
                  <div className="flex shrink-0 items-start justify-between gap-2">
                    <div>
                      <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                        Register & Parent Inbox
                      </h2>
                      <p className="mt-0.5 text-[12px] text-[#94A3B8] dark:text-slate-400">
                        Quick marks and family messages
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView("attendance")}
                      className="rounded-full border border-slate-100 bg-[#F8FAFC] px-3 py-1.5 text-[12px] font-medium text-[#334155] transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white"
                    >
                      Register
                    </button>
                  </div>

                  <div className="classio-scroll mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                    {state.register.slice(0, 2).map((pupil) => (
                      <div
                        key={pupil.id}
                        className="flex items-center justify-between gap-3 rounded-2xl px-1 py-1 transition hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DFD9FC] text-xs font-semibold text-[#312E81]">
                            {pupil.name
                              .split(" ")
                              .map((p) => p[0])
                              .join("")}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-medium text-[#0F172A] dark:text-white">
                              {pupil.name}
                            </p>
                            <p className="truncate text-[11.5px] text-[#94A3B8]">
                              Class {pupil.grade} · {pupil.status}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            markPupil(pupil.id, pupil.status === "Present" ? "Not marked" : "Present")
                          }
                          className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium transition active:scale-95 ${
                            pupil.status === "Present"
                              ? "bg-[#D1F2DB] text-[#065F46]"
                              : "bg-[#18181B] text-white hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
                          }`}
                        >
                          {pupil.status === "Present" ? "Present" : "Mark Present"}
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() => setActiveView("messages")}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl px-1 py-1 text-left transition hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D5ECFA] text-[#0369A1]">
                          <MessageSquare className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-medium text-[#0F172A] dark:text-white">
                            Priya Nair (Parent)
                          </p>
                          <p className="truncate text-[11.5px] text-[#94A3B8]">
                            Question on Comparing Fractions Q3
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-slate-100 bg-[#F8FAFC] px-3 py-1 text-[11.5px] font-medium text-[#334155]">
                        Reply
                      </span>
                    </button>

                    {state.absenceReports[0] && (
                      <button
                        type="button"
                        onClick={() => ackAbsence(state.absenceReports[0].id)}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl px-1 py-1 text-left transition hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FCEFC7] text-[#92400E]">
                            <CalendarCheck className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-medium text-[#0F172A] dark:text-white">
                              {state.absenceReports[0].pupil}
                            </p>
                            <p className="truncate text-[11.5px] text-[#94A3B8]">
                              {state.absenceReports[0].reason}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full border border-slate-100 bg-[#F8FAFC] px-3 py-1 text-[11.5px] font-medium text-[#334155]">
                          {state.absenceReports[0].ack ? "Acknowledged" : "Acknowledge"}
                        </span>
                      </button>
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>
        ) : activeView === "timetable" ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 xl:grid-cols-12">
            <section className="flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] xl:col-span-9 dark:border-white/10 dark:bg-[#181A2A]">
              <div className="classio-scroll min-h-0 flex-1 overflow-auto pr-1">
                <div className="min-w-[740px]">
                  <div className="sticky top-0 z-20 grid grid-cols-[56px_repeat(7,minmax(0,1fr))] items-center bg-white pb-3 dark:bg-[#181A2A]">
                    <div />
                    {WEEK_DAYS.map((day) => {
                      const active = day.key === selectedDay;
                      return (
                        <button
                          key={day.key}
                          type="button"
                          onClick={() => setSelectedDay(day.key)}
                          className="flex flex-col items-center gap-1 py-1 text-center"
                        >
                          <span className="text-[11px] font-medium text-[#94A3B8]">{day.short}</span>
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-medium transition ${
                              active
                                ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                                : "text-[#0F172A] hover:bg-slate-100 dark:text-slate-200"
                            }`}
                          >
                            {day.num}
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
                    {WEEK_DAYS.map((day) => {
                      const active = day.key === selectedDay;
                      const daySlots = TEACHING_SLOTS.filter((s) => s.dayKey === day.key);
                      return (
                        <div
                          key={day.key}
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
                            const heightPx = Math.max(46, (slot.durationMin / 60) * HOUR_HEIGHT - 6);
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                onClick={() => setActiveView("posts")}
                                style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                                className={`absolute right-1.5 left-1.5 z-10 flex flex-col justify-start overflow-hidden rounded-[12px] px-2.5 py-2 text-left transition hover:-translate-y-0.5 hover:shadow-md ${TONE_CLASSES[slot.tone]}`}
                              >
                                <p className="truncate text-[11.5px] font-medium leading-tight">
                                  {slot.title}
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
                  Up next
                </h2>
                <p className="mt-0.5 text-[12px] text-[#94A3B8]">Your classes this week</p>
              </div>
              <div className="classio-scroll mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
                {TEACHING_SLOTS.map((slot) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setActiveView("posts")}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl py-1.5 pr-1 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={`h-9 w-[3px] shrink-0 rounded-full ${ACCENT_BAR[slot.tone]}`} />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[#0F172A] dark:text-white">
                          {slot.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                          {slot.dayShort} · {slot.time} · {slot.durationMin} min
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
                  className="min-w-[220px] flex-1 rounded-full border border-slate-200 bg-[#FAFBFD] px-4 py-2 text-sm text-[#0F172A] focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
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
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="classio-scroll min-h-0 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-7 dark:border-white/10 dark:bg-[#181A2A]">
              <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">
                Class Register · Wed, 25 Nov
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">Tap Present or Absent for each pupil</p>
              <div className="mt-4 space-y-2.5">
                {state.register.map((pupil) => (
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
                      <p className="truncate text-sm font-medium">{th.family}</p>
                      <p className="truncate text-xs opacity-75">Class {th.grade}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="flex min-h-0 flex-col justify-between overflow-hidden rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-8 dark:border-white/10 dark:bg-[#181A2A]">
              <div className="shrink-0 border-b border-slate-100 pb-3 dark:border-white/10">
                <h3 className="text-base font-medium text-[#0F172A] dark:text-white">
                  {activeThread.family}
                </h3>
                <p className="text-xs text-[#94A3B8]">Pupil: {activeThread.pupil}</p>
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
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  if (!replyDraft.trim()) return;
                  sendParentReply(activeThread.id, replyDraft.trim());
                  setReplyDraft("");
                }}
                className="flex shrink-0 gap-2"
              >
                <input
                  type="text"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={`Reply to ${activeThread.family}...`}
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

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {[
                { name: "Anaya Nair", grade: "4A", avg: "86%", note: "Excelling in fractions & reading circle." },
                { name: "Kabir Thomas", grade: "4A", avg: "83%", note: "Steady improvement in EVS field notes." },
              ].map((s) => (
                <div
                  key={s.name}
                  className="flex items-center justify-between rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DFD9FC] text-[#312E81]">
                      <Users className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-medium text-[#0F172A] dark:text-white">{s.name}</p>
                      <p className="text-xs text-[#94A3B8]">{s.note}</p>
                    </div>
                  </div>
                  <span className="text-[22px] font-normal tabular-nums text-[#0F172A] dark:text-white">
                    {s.avg}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </BentoShell>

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
