"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Building2,
  BusFront,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  IndianRupee,
  LayoutGrid,
  Maximize2,
  Megaphone,
  Plus,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import {
  BentoShell,
  SharedModalBackdrop,
  type NavTabItem,
  type NotificationItem,
  type RailNavItem,
} from "../shared/BentoShell";
import { DEMO_PUPIL_RECORDS, MANAGEMENT_STORAGE_KEY, formatINR, type PupilRecord } from "../shared/demo-pupil-records";
import { CircularRing, type CircularRingItem } from "../shared/CircularRing";
import { usePersistedDashboardState, useToastMessage } from "../shared/useDashboardMemory";
import { CLASS_STAFF } from "../shared/school-timetable";
import { TimetableManagement } from "./TimetableManagement";
import { StaffTransport } from "../transport/TransportWorkspace";
import { ProgressReports } from "./ProgressReports";
import { AdmissionsWorkspace } from "./AdmissionsWorkspace";
import { INITIAL_ADMISSIONS, enrolAdmission, newAdmission, saveAdmission, type Admission } from "./admissions-data";
import { saveSyncedEnrolment, useSyncedEnrolments } from "../shared/demo-enrolment-sync";
import { FeePaymentDialog } from "./FeePaymentDialog";

type ManagementView =
  | "today"
  | "approvals"
  | "classes"
  | "timetable"
  | "reports"
  | "transport"
  | "people"
  | "admissions"
  | "attendance"
  | "fees"
  | "events"
  | "notices";

interface ApprovalItem {
  id: string;
  grade: string;
  teacher: string;
  title: string;
  summary: string;
  status: "Pending" | "Approved" | "Changes requested";
  progress: number;
}

interface FeePayment {
  id: string;
  pupilName: string;
  grade: string;
  amount: number;
  recordedAt: string;
}

interface ManagementState {
  staff: { id: string; name: string; role: string }[];
  classTeachers: Record<string, string>;
  pupils: PupilRecord[];
  admissions: Admission[];
  approvals: ApprovalItem[];
  notices: { id: string; title: string; body: string; audience: string; date: string }[];
  activity: string[];
  feePayments: FeePayment[];
}


const TOP_TABS: NavTabItem<ManagementView>[] = [
  { id: "today", label: "Overview" },
  { id: "approvals", label: "Approvals" },
  { id: "classes", label: "Classes & Staff" },
  { id: "timetable", label: "Timetable" },
  { id: "reports", label: "Reports & Analytics" },
  { id: "people", label: "Pupils" },
  { id: "attendance", label: "Attendance" },
  { id: "fees", label: "Fees" },
];

const RAIL_ITEMS: RailNavItem<ManagementView>[] = [
  { id: "today", label: "Overview", icon: LayoutGrid },
  { id: "approvals", label: "Pending Approvals", icon: FileCheck2 },
  { id: "classes", label: "Classes & Staff", icon: Building2 },
  { id: "timetable", label: "Timetable", icon: CalendarDays },
  { id: "admissions", label: "Admissions", icon: UserPlus },
  { id: "people", label: "Pupils & Guardians", icon: Users },
  { id: "reports", label: "Reports & Analytics", icon: ChartColumn },
  { id: "transport", label: "Transport", icon: BusFront },
  { id: "attendance", label: "Attendance Audit", icon: CalendarCheck },
  { id: "fees", label: "Fee Ledger", icon: IndianRupee },
  { id: "notices", label: "School Notices", icon: Megaphone },
];

const CLASS_CARDS = [
  { grade: "1A", subject: "English · Beginning sounds", tone: "bg-[#DFD9FC] text-[#0F172A] dark:bg-[#2B264A] dark:text-indigo-50" },
  { grade: "2A", subject: "Maths · Place value", tone: "bg-[#D5ECFA] text-[#0F172A] dark:bg-[#1B3347] dark:text-sky-50" },
  { grade: "3A", subject: "EVS · Plants around us", tone: "bg-[#D6F3DF] text-[#0F172A] dark:bg-[#19382F] dark:text-emerald-50" },
  { grade: "4A", subject: "Maths · Comparing fractions", tone: "bg-[#FCEFC7] text-[#0F172A] dark:bg-[#3A2E1B] dark:text-amber-50" },
];

const STAGGER = ["stagger-1", "stagger-2", "stagger-3", "stagger-4"];

function createInitialManagementState(): ManagementState {
  return {
    staff: CLASS_STAFF,
    classTeachers: { "1A": "m1", "2A": "m2", "3A": "m3", "4A": "m4" },
    pupils: DEMO_PUPIL_RECORDS.map((pupil) => ({ ...pupil })),
    admissions: INITIAL_ADMISSIONS.map((item) => ({ ...item, documents: [...item.documents] })),
    approvals: [
      {
        id: "ap-1",
        grade: "4A",
        teacher: "Ms. Meera Joseph",
        title: "Comparing fractions recap",
        summary: "Today in Class 4A Maths, pupils shaded halves & quarters and compared visual fraction bars.",
        status: "Pending",
        progress: 65,
      },
      {
        id: "ap-2",
        grade: "3A",
        teacher: "Ms. Nisha Das",
        title: "Plants around us field guide",
        summary: "Garden walk observation sheet and labelled plant diagram guide.",
        status: "Pending",
        progress: 50,
      },
      {
        id: "ap-3",
        grade: "4A",
        teacher: "Ms. Priya Sharma",
        title: "Book club reading circle",
        summary: "Weekly Class 4A reading picks and vocabulary checklist.",
        status: "Approved",
        progress: 100,
      },
      {
        id: "ap-4",
        grade: "2A",
        teacher: "Mr. Ravi Kumar",
        title: "Place value practice sheet",
        summary: "Grouping counters into tens and ones with home practice.",
        status: "Approved",
        progress: 100,
      },
    ],
    notices: [
      {
        id: "not-1",
        title: "Winter Showcase Schedule Posted",
        body: "Class 1–4 winter showcase rehearsal schedule is live for Friday, 11 Dec.",
        audience: "All Classes (1A–4A)",
        date: "Wed, 25 Nov",
      },
      {
        id: "not-2",
        title: "Term 2 Fee Reminder",
        body: "Kindly settle remaining Term 2 fee balances before 30 November.",
        audience: "Pending Families",
        date: "Tue, 24 Nov",
      },
    ],
    feePayments: [],
    activity: [
      "Class 4A submitted Comparing fractions recap for review",
      "Class 2A attendance register completed (2/2 marked)",
      "Winter Showcase notice published to Classes 1–4",
    ],
  };
}

export default function ManagementDashboard({
  onLogout,
  onSwitchRole,
}: {
  onLogout?: () => void;
  onSwitchRole?: (role: "student" | "teacher" | "management") => void;
}) {
  const [activeView, setActiveView] = useState<ManagementView>("today");
  const { state, setState, darkMode, setDarkMode } = usePersistedDashboardState<ManagementState>(
    MANAGEMENT_STORAGE_KEY,
    createInitialManagementState,
    0
  );
  const { toast, showToast } = useToastMessage();
  const { state: syncState } = useSyncedEnrolments();
  const [addingPupil, setAddingPupil] = useState(false);
  const [timetableGrade, setTimetableGrade] = useState("4A");
  const [query, setQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [feeFilter, setFeeFilter] = useState<"all" | "due" | "paid">("all");
  const [selectedMetricId, setSelectedMetricId] = useState("attendance");
  const [paymentPupilId, setPaymentPupilId] = useState<string | null>(null);
  const paymentPupil = state.pupils.find((pupil) => pupil.id === paymentPupilId);
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [pupilModalOpen, setPupilModalOpen] = useState(false);
  const [newPupilName, setNewPupilName] = useState("");
  const [newPupilGrade, setNewPupilGrade] = useState("4A");
  const [newPupilGuardian, setNewPupilGuardian] = useState("");
  const [newPupilContact, setNewPupilContact] = useState("");

  const {
    pendingApprovals,
    markedPupils,
    attendancePct,
    totalAnnual,
    totalPaid,
    feePct,
    approvedPct,
    healthMetrics,
  } = useMemo(() => {
    const pending = state.approvals.filter((a) => a.status === "Pending");
    const marked = state.pupils.filter((p) => p.attendance !== "Not marked").length;
    const attPct = Math.round((marked / state.pupils.length) * 100);
    const annual = state.pupils.reduce((s, p) => s + p.annualFee, 0);
    const paid = state.pupils.reduce((s, p) => s + p.paidFee, 0);
    const fPct = Math.round((paid / Math.max(1, annual)) * 100);
    const appPct = Math.round(
      (state.approvals.filter((a) => a.status === "Approved").length / state.approvals.length) * 100
    );
    const dueCount = state.pupils.filter((p) => p.annualFee > p.paidFee).length;
    const metrics: CircularRingItem[] = [
      {
        id: "attendance",
        label: "Attendance",
        subtitle: `${marked} of ${state.pupils.length} pupils`,
        percent: attPct,
        delta: `${state.pupils.length - marked} unmarked`,
        stroke: "#10B981",
        track: "#E2F7EC",
        badgeBg: "bg-[#D1F2DB]",
        badgeText: "text-[#065F46]",
      },
      {
        id: "approvals",
        label: "Approvals",
        subtitle: `${pending.length} waiting review`,
        percent: appPct,
        delta: pending.length ? `${pending.length} pending` : "All cleared",
        stroke: "#6366F1",
        track: "#EAE8FE",
        badgeBg: "bg-[#DCD6FC]",
        badgeText: "text-[#312E81]",
      },
      {
        id: "fees",
        label: "Fee Collection",
        subtitle: `${formatINR(paid)} collected`,
        percent: fPct,
        delta: `${dueCount} balances due`,
        stroke: "#38BDF8",
        track: "#E4F4FD",
        badgeBg: "bg-[#D1EBFB]",
        badgeText: "text-[#0C4A6E]",
      },
      {
        id: "homework",
        label: "Homework Rate",
        subtitle: "Classes 1–4 active",
        percent: 78,
        delta: "+6% this week",
        stroke: "#F472B6",
        track: "#FDE7F3",
        badgeBg: "bg-[#FCDCE9]",
        badgeText: "text-[#831843]",
      },
    ];
    return {
      pendingApprovals: pending,
      markedPupils: marked,
      attendancePct: attPct,
      totalAnnual: annual,
      totalPaid: paid,
      feePct: fPct,
      approvedPct: appPct,
      healthMetrics: metrics,
    };
  }, [state.approvals, state.pupils]);

  const filteredClasses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CLASS_CARDS.filter((c) => {
      const teacher =
        state.staff.find((s) => s.id === state.classTeachers[c.grade])?.name || "Unassigned";
      return (
        !q ||
        c.grade.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        teacher.toLowerCase().includes(q)
      );
    });
  }, [query, state.staff, state.classTeachers]);

  const handleApproval = (id: string, nextStatus: ApprovalItem["status"]) => {
    setState((prev) => {
      const target = prev.approvals.find((a) => a.id === id);
      return {
        ...prev,
        approvals: prev.approvals.map((a) =>
          a.id === id ? { ...a, status: nextStatus, progress: nextStatus === "Approved" ? 100 : 45 } : a
        ),
        activity: target
          ? [`${nextStatus}: ${target.title} (Class ${target.grade})`, ...prev.activity.slice(0, 7)]
          : prev.activity,
      };
    });
    showToast(`Post marked ${nextStatus}.`);
  };

  const recordFeePayment = (amountInPaise: number) => {
    if (!paymentPupil) return;
    const pupilId = paymentPupil.id;
    const id = crypto.randomUUID();
    const recordedAt = new Date().toISOString();
    const amount = amountInPaise / 100;

    setState((prev) => {
      const pupil = prev.pupils.find((item) => item.id === pupilId);
      if (!pupil || amountInPaise > Math.round((pupil.annualFee - pupil.paidFee) * 100)) return prev;

      const paidFee = (Math.round(pupil.paidFee * 100) + amountInPaise) / 100;
      return {
        ...prev,
        pupils: prev.pupils.map((item) => item.id === pupilId ? { ...item, paidFee } : item),
        feePayments: [{ id, pupilName: pupil.name, grade: pupil.grade, amount, recordedAt }, ...prev.feePayments],
        activity: [`Recorded ${formatINR(amount)} fee payment for ${pupil.name}`, ...prev.activity.slice(0, 7)],
      };
    });
    setPaymentPupilId(null);
    showToast(`Recorded ${formatINR(amount)} for ${paymentPupil.name}.`);
  };

  const assignTeacher = (grade: string, staffId: string) => {
    setState((prev) => ({
      ...prev,
      classTeachers: { ...prev.classTeachers, [grade]: staffId },
      activity: [`Updated Class ${grade} teacher assignment`, ...prev.activity.slice(0, 7)],
    }));
    showToast(`Updated Class ${grade} teacher.`);
  };

  const resetDemo = () => {
    setState(createInitialManagementState());
    setQuery("");
    setGradeFilter("all");
    setFeeFilter("all");
    setPaymentPupilId(null);
    setActiveView("today");
    showToast("School Management demo reset.");
  };

  function recordApplication(draft: Admission, original?: Admission) {
    const result = saveAdmission(state, draft, original);
    if (typeof result === "string") return result;
    setState((previous) => {
      const next = saveAdmission(previous, draft, original);
      return typeof next === "string" ? previous : { ...previous, ...next };
    });
    showToast("Admission application saved.");
    return null;
  }

  async function publishEnrolment(result: { admissions: Admission[]; pupils: PupilRecord[] }, id: string) {
    const admission = result.admissions.find((item) => item.id === id)!;
    const sync = await saveSyncedEnrolment(admission, syncState);
    if (sync === "connected") showToast("Pupil enrolled. Teacher notified across your demo sessions.");
    else if (sync === "unavailable") showToast("Pupil enrolled locally. Shared notification storage is unavailable.");
    else showToast("Pupil enrolled. Teacher notification recorded in this browser.");
  }

  async function enrolApplication(id: string, fee: number) {
    const enrolledAt = new Date().toISOString();
    const result = enrolAdmission(state, id, fee, enrolledAt);
    if (typeof result === "string") return result;
    setState((previous) => {
      const next = enrolAdmission(previous, id, fee, enrolledAt);
      return typeof next === "string" ? previous : { ...previous, ...next };
    });
    await publishEnrolment(result, id);
    return null;
  }

  const pageMeta: Record<ManagementView, { title: string; subtitle: string }> = {
    today: {
      title: "School overview",
      subtitle: "Wednesday, 25 November · Classes 1–4 · Sunrise Public School",
    },
    approvals: {
      title: "Pending Approvals",
      subtitle: "Review teacher lesson recaps and daily updates before families see them",
    },
    classes: {
      title: "Classes & Staff",
      subtitle: "Manage Class 1A–4A sections and teacher assignments",
    },
    timetable: {
      title: "Timetable Management",
      subtitle: "Manage weekly periods for Classes 1A–4A. Changes apply across demo views in this browser.",
    },
    admissions: { title: "Admissions", subtitle: "Manage applications and enrolment for Classes 1–4" },
    transport: { title: "Transport Management", subtitle: "Manage bus routes, pupil assignments, trip notices and boarding records" },
    reports: {
      title: "Reports & Analytics",
      subtitle: "Pupil progress, assessment comparisons, and teacher follow-ups",
    },
    people: {
      title: "Pupils & Guardians",
      subtitle: "Enrolment directory across Classes 1–4",
    },
    attendance: {
      title: "Attendance Audit",
      subtitle: "School-wide register overview for Wednesday, 25 November",
    },
    fees: {
      title: "Fee Ledger",
      subtitle: "Track annual tuition payments and balances",
    },
    events: {
      title: "Events & Clubs",
      subtitle: "Manage upcoming showcases and extracurricular clubs",
    },
    notices: {
      title: "School Notices",
      subtitle: "Publish announcements across Sunrise Public School",
    },
  };

  const headerActions = (
    <>
      <span
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-medium ${pendingApprovals.length > 0
          ? "border-amber-200/80 bg-[#FCEFC7] text-[#92400E]"
          : "border-emerald-200/80 bg-[#D1F2DB] text-[#065F46]"
          }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${pendingApprovals.length > 0 ? "bg-amber-500 animate-pulse" : "bg-emerald-500"
            }`}
        />
        <span>
          {pendingApprovals.length} approval{pendingApprovals.length === 1 ? "" : "s"} pending
        </span>
      </span>
      <button
        type="button"
        onClick={() => setNoticeModalOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-4 py-1.5 text-[12px] font-medium text-white shadow-xs transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800 active:scale-95 dark:bg-white dark:text-[#18181B]"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>Post school notice</span>
      </button>
    </>
  );

  const notifications: NotificationItem[] = [
    {
      id: "mn-1",
      title: `${pendingApprovals.length} teacher recaps awaiting review`,
      description: "Class 4A & 3A posts ready for Head Teacher approval.",
      toneClass: "bg-[#DFD9FC]/80 text-[#312E81] dark:bg-indigo-500/15 dark:text-indigo-200",
      onClick: () => setActiveView("approvals"),
    },
    {
      id: "mn-2",
      title: "Term 2 fee follow-up",
      description: `${state.pupils.filter((p) => p.annualFee > p.paidFee).length} families with balance due.`,
      toneClass: "bg-[#FCEFC7]/80 text-[#78350F] dark:bg-amber-500/15 dark:text-amber-200",
      onClick: () => setActiveView("fees"),
    },
  ];

  const visiblePupils = state.pupils.filter(
    (p) => gradeFilter === "all" || p.grade === gradeFilter
  );

  const visibleFeePupils = state.pupils.filter((p) => {
    const due = p.annualFee - p.paidFee;
    if (feeFilter === "due") return due > 0;
    if (feeFilter === "paid") return due <= 0;
    return true;
  });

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
        roleBadge="School Admin"
        avatarInitials="HT"
        avatarGradient="from-violet-600 via-indigo-600 to-sky-500"
        profileName="Head Teacher"
        profileSubtitle="Sunrise Public School · Classes 1–4"
        profileMeta="headteacher@sunrisepublic.edu"
        notifications={notifications}
        currentRole="management"
        onSwitchRole={onSwitchRole}
        toast={toast}
      >
        {activeView === "today" ? (
          <div className="classio-scroll flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1 pb-2">
            {/* TOP ROW: 4 Executive KPI Cards */}
            <div className="grid shrink-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-5 xl:grid-cols-4">
              {[
                {
                  id: "kpi-attendance",
                  label: "School Attendance",
                  value: `${attendancePct}%`,
                  sub: `${markedPupils} of ${state.pupils.length} pupils marked`,
                  badge: `${state.pupils.length - markedPupils} pending`,
                  badgeTone: "bg-[#D1F2DB] text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200",
                  iconBg: "bg-[#D1F2DB] text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200",
                  Icon: CalendarCheck,
                  target: "attendance" as ManagementView,
                },
                {
                  id: "kpi-approvals",
                  label: "Pending Approvals",
                  value: String(pendingApprovals.length),
                  sub: "Teacher recaps awaiting sign-off",
                  badge: pendingApprovals.length ? "Action needed" : "All clear",
                  badgeTone: "bg-[#DFD9FC] text-[#312E81] dark:bg-indigo-500/20 dark:text-indigo-200",
                  iconBg: "bg-[#DFD9FC] text-[#312E81] dark:bg-indigo-500/20 dark:text-indigo-200",
                  Icon: FileCheck2,
                  target: "approvals" as ManagementView,
                },
                {
                  id: "kpi-fees",
                  label: "Term Fee Revenue",
                  value: formatINR(totalPaid),
                  sub: `${feePct}% of ${formatINR(totalAnnual)}`,
                  badge: `${state.pupils.filter((p) => p.annualFee > p.paidFee).length} due`,
                  badgeTone: "bg-[#FCEFC7] text-[#92400E] dark:bg-amber-500/20 dark:text-amber-200",
                  iconBg: "bg-[#FCEFC7] text-[#92400E] dark:bg-amber-500/20 dark:text-amber-200",
                  Icon: IndianRupee,
                  target: "fees" as ManagementView,
                },
                {
                  id: "kpi-classes",
                  label: "Active Sections",
                  value: "4 Classes",
                  sub: `1A–4A · ${state.staff.length} class teachers`,
                  badge: `${state.pupils.length} pupils`,
                  badgeTone: "bg-[#D5ECFA] text-[#0C4A6E] dark:bg-sky-500/20 dark:text-sky-200",
                  iconBg: "bg-[#D5ECFA] text-[#0C4A6E] dark:bg-sky-500/20 dark:text-sky-200",
                  Icon: Building2,
                  target: "classes" as ManagementView,
                },
              ].map((kpi, idx) => {
                const Icon = kpi.Icon;
                return (
                  <button
                    key={kpi.id}
                    type="button"
                    onClick={() => setActiveView(kpi.target)}
                    className={`animate-fade-up ${STAGGER[idx] || ""} group flex min-w-0 flex-col justify-between rounded-[22px] border border-white/95 bg-white p-4 text-left shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99] dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 ${kpi.iconBg}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${kpi.badgeTone}`}>
                        {kpi.badge}
                      </span>
                    </div>
                    <div className="mt-3">
                      <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400">
                        {kpi.label}
                      </p>
                      <p className="mt-0.5 text-[24px] font-normal tracking-[-0.03em] tabular-nums text-[#0F172A] dark:text-white">
                        {kpi.value}
                      </p>
                      <p className="mt-0.5 break-words text-[11px] text-[#94A3B8]">{kpi.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* MIDDLE OPERATIONAL SPLIT: 5-Col Approval Deck + 7-Col Sections Matrix */}
            <div className="grid shrink-0 grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left: Inline Executive Approval Review Deck */}
              <section className="animate-fade-up stagger-2 flex min-h-0 min-w-0 flex-col lg:max-h-[360px] overflow-hidden rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-5 dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                <div className="flex shrink-0 items-center justify-between">
                  <div>
                    <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                      Approval Review Deck
                    </h2>
                    <p className="text-[12px] text-[#94A3B8]">
                      Sign off teacher recaps before families see them
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView("approvals")}
                    className="rounded-full border border-slate-100 bg-[#F8FAFC] px-3 py-1.5 text-[11.5px] font-medium text-[#334155] dark:border-white/10 dark:bg-white/5 dark:text-white"
                  >
                    Queue ({state.approvals.length})
                  </button>
                </div>

                <div className="classio-scroll mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
                  {state.approvals.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-[20px] border border-slate-100 bg-[#FAFBFD] p-4 transition hover:border-indigo-200/80 hover:bg-white dark:border-white/[0.07] dark:bg-white/[0.04] dark:hover:border-indigo-400/30 dark:hover:bg-white/[0.06]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#DFD9FC] px-2.5 py-0.5 text-[11px] font-medium text-[#312E81] dark:bg-indigo-500/20 dark:text-indigo-200">
                          Class {item.grade} · {item.teacher}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${item.status === "Approved"
                            ? "bg-[#D1F2DB] text-[#065F46] dark:bg-emerald-500/20 dark:text-emerald-200"
                            : item.status === "Changes requested"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200"
                              : "bg-[#FCEFC7] text-[#92400E] dark:bg-amber-500/20 dark:text-amber-200"
                            }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <h3 className="mt-2 text-[14px] font-medium text-[#0F172A] dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-[12px] text-[#64748B] dark:text-slate-400">
                        {item.summary}
                      </p>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleApproval(item.id, "Approved")}
                          className={`flex-1 rounded-full py-1.5 text-[11.5px] font-medium transition active:scale-95 ${item.status === "Approved"
                            ? "bg-[#D1F2DB] text-[#065F46]"
                            : "bg-[#18181B] text-white hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
                            }`}
                        >
                          {item.status === "Approved" ? "Approved" : "Approve & Publish"}
                        </button>
                        {item.status !== "Approved" && (
                          <button
                            type="button"
                            onClick={() => handleApproval(item.id, "Changes requested")}
                            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11.5px] font-medium text-[#334155] hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white"
                          >
                            Request edit
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Right: 2x2 Class Sections Matrix */}
              <section className="animate-fade-up stagger-3 flex flex-col rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-7 dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
                      Sections Matrix (1A–4A)
                    </h2>
                    <p className="text-[12px] text-[#94A3B8]">
                      Teacher assignments & daily class readiness
                    </p>
                  </div>
                  <div className="flex h-9 items-center gap-2 rounded-full bg-[#F5F6FA] pr-3 pl-3.5 dark:bg-white/5">
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter classes..."
                      className="w-28 bg-transparent text-[12px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none dark:text-white"
                    />
                    <Search className="h-3.5 w-3.5 text-[#64748B]" />
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {filteredClasses.map((cls) => {
                    const teacher =
                      state.staff.find((s) => s.id === state.classTeachers[cls.grade])?.name ||
                      "Unassigned";
                    const classPupils = state.pupils.filter((p) => p.grade === cls.grade);
                    const classMarked = classPupils.filter((p) => p.attendance !== "Not marked").length;
                    return (
                      <button
                        key={cls.grade}
                        type="button"
                        onClick={() => setActiveView("classes")}
                        className={`flex items-center justify-between gap-3 rounded-2xl p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-xs ${cls.tone}`}
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-medium">
                            Class {cls.grade} · {teacher}
                          </p>
                          <p className="mt-0.5 truncate text-[11.5px] opacity-80">{cls.subject}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] dark:bg-black/30 dark:text-white">
                          {classMarked}/{classPupils.length} marked
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* BOTTOM ROW: Separate Fee Follow-Ups & Recent Activity Cards */}
            <div className="grid shrink-0 grid-cols-1 gap-5 lg:grid-cols-12">
              <section className="animate-fade-up stagger-4 flex flex-col rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-5 dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                <div className="flex shrink-0 items-center justify-between">
                  <div>
                    <h3 className="text-[16px] font-medium text-[#0F172A] dark:text-white">
                      Fee Follow-Ups
                    </h3>
                    <p className="text-[11.5px] text-[#94A3B8]">Outstanding term fee balances</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView("fees")}
                    className="text-xs font-medium text-amber-700 hover:underline dark:text-amber-300"
                  >
                    Full ledger
                  </button>
                </div>
                <div className="mt-4 space-y-2.5">
                  {state.pupils
                    .filter((p) => p.annualFee > p.paidFee)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAFBFD] px-3.5 py-2.5 dark:bg-white/[0.03]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#0F172A] dark:text-white">
                            {p.name} ({p.grade})
                          </p>
                          <p className="text-[11.5px] text-[#94A3B8]">
                            Due {formatINR(p.annualFee - p.paidFee)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPaymentPupilId(p.id)}
                          aria-label={`Record payment for ${p.name}`}
                          className="shrink-0 rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-800 active:scale-95 dark:bg-white dark:text-[#18181B]"
                        >
                          Record payment
                        </button>
                      </div>
                    ))}
                </div>
              </section>

              <section className="animate-fade-up stagger-4 flex flex-col rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-7 dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
                <div className="flex shrink-0 items-center justify-between">
                  <div>
                    <h3 className="text-[16px] font-medium text-[#0F172A] dark:text-white">
                      Recent Activity
                    </h3>
                    <p className="text-[11.5px] text-[#94A3B8]">School-wide updates & register logs</p>
                  </div>
                  <span className="text-[11px] text-[#94A3B8]">Live audit</span>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {state.activity.map((act, i) => (
                    <li
                      key={`${act}-${i}`}
                      className="flex items-start gap-2.5 rounded-2xl bg-[#FAFBFD] px-3.5 py-2.5 text-[12.5px] text-[#334155] dark:bg-white/[0.03] dark:text-slate-300"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        ) : activeView === "approvals" ? (
          <div className="classio-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto pr-1 md:grid-cols-2">
            {state.approvals.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#DFD9FC] px-3 py-1 text-xs font-medium text-[#312E81]">
                      Class {item.grade} · {item.teacher}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${item.status === "Approved"
                        ? "bg-[#D1F2DB] text-[#065F46]"
                        : item.status === "Changes requested"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-[#FCEFC7] text-[#92400E]"
                        }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[17px] font-medium text-[#0F172A] dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-slate-300">
                    {item.summary}
                  </p>
                </div>

                <div className="mt-5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleApproval(item.id, "Approved")}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-emerald-700 active:scale-95"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Approve & Publish</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApproval(item.id, "Changes requested")}
                    className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-[#334155] transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white"
                  >
                    Request edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : activeView === "admissions" ? (
          <AdmissionsWorkspace syncState={syncState} admissions={state.admissions} onSave={recordApplication} onEnrol={enrolApplication} onPupils={() => setActiveView("people")} />
        ) : activeView === "transport" ? (
          <StaffTransport pupils={state.pupils} management />
        ) : activeView === "reports" ? (
          <ProgressReports pupils={state.pupils} approvals={state.approvals} />
        ) : activeView === "timetable" ? (
          <TimetableManagement initialGrade={timetableGrade} staff={state.staff} classTeachers={state.classTeachers} onSaved={showToast} />
        ) : activeView === "classes" ? (
          <div className="classio-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto pr-1 md:grid-cols-2">
            {CLASS_CARDS.map((cls) => (
              <div
                key={cls.grade}
                className="flex flex-col justify-between rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${cls.tone}`}>
                      Class {cls.grade}
                    </span>
                    <h3 className="mt-2.5 text-[17px] font-medium text-[#0F172A] dark:text-white">
                      {cls.subject}
                    </h3>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      {state.pupils.filter((p) => p.grade === cls.grade).length} enrolled pupils
                    </p>
                  </div>
                  <button type="button" className="shrink-0 rounded-full border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:border-white/15 dark:hover:bg-white/10"
                    onClick={() => { setTimetableGrade(cls.grade); setActiveView("timetable"); }}>
                    Timetable
                  </button>
                </div>
                <div className="mt-4">
                  <label className="block text-xs font-medium text-[#64748B]">Assigned class teacher</label>
                  <select
                    value={state.classTeachers[cls.grade]}
                    onChange={(e) => assignTeacher(cls.grade, e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-[#FAFBFD] px-3 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-[#22253A] dark:text-white"
                  >
                    {state.staff.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        ) : activeView === "people" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-5">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-[24px] border border-white/95 bg-white p-4 px-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
              <div className="flex flex-wrap gap-1.5">
                {["all", "1A", "2A", "3A", "4A"].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGradeFilter(g)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${gradeFilter === g
                      ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                      : "bg-[#F5F6FA] text-[#64748B] hover:text-[#0F172A] dark:bg-white/5 dark:text-slate-300"
                      }`}
                  >
                    {g === "all" ? "All classes" : `Class ${g}`}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPupilModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-4 py-2 text-xs font-medium text-white dark:bg-white dark:text-[#18181B]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add pupil</span>
              </button>
            </div>

            <div className="classio-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-4 overflow-y-auto pr-1 md:grid-cols-2 xl:grid-cols-4">
              {visiblePupils.map((pupil) => (
                <div
                  key={pupil.id}
                  className="rounded-[22px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]"
                >
                  <span className="rounded-full bg-[#F5F6FA] px-2.5 py-0.5 text-[11px] font-medium text-[#334155]">
                    Class {pupil.grade}
                  </span>
                  <h3 className="mt-2.5 text-[16px] font-medium text-[#0F172A] dark:text-white">
                    {pupil.name}
                  </h3>
                  <p className="mt-1 text-xs text-[#94A3B8]">Guardian: {pupil.guardian}</p>
                </div>
              ))}
            </div>
          </div>
        ) : activeView === "attendance" ? (
          <section className="classio-scroll min-h-0 flex-1 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
            <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">
              School-Wide Register · Wed, 25 Nov
            </h2>
            <div className="mt-4 space-y-2.5">
              {state.pupils.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAFBFD] p-3.5 dark:bg-white/5"
                >
                  <div>
                    <p className="text-sm font-medium text-[#0F172A] dark:text-white">{p.name}</p>
                    <p className="text-xs text-[#94A3B8]">
                      Class {p.grade} · Guardian: {p.guardian}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {(["Present", "Not marked", "Absent"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setState((prev) => ({
                            ...prev,
                            pupils: prev.pupils.map((x) =>
                              x.id === p.id ? { ...x, attendance: st } : x
                            ),
                          }));
                          showToast(`${p.name} marked ${st}.`);
                        }}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition ${p.attendance === st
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
        ) : activeView === "fees" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-5">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-[24px] border border-white/95 bg-white p-4 px-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
              <div className="flex gap-1.5">
                {(["all", "due", "paid"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFeeFilter(f)}
                    className={`rounded-full px-4 py-1.5 text-xs font-medium capitalize transition ${feeFilter === f
                      ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                      : "bg-[#F5F6FA] text-[#64748B]"
                      }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <span className="text-sm font-medium text-[#0F172A] dark:text-white">
                Collected: {formatINR(totalPaid)} / {formatINR(totalAnnual)}
              </span>
            </div>

            <div className="classio-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
              {visibleFeePupils.map((p) => {
                const balance = p.annualFee - p.paidFee;
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAFBFD] p-4 dark:bg-white/5"
                  >
                    <div>
                      <p className="text-sm font-medium text-[#0F172A] dark:text-white">
                        {p.name} · Class {p.grade}
                      </p>
                      <p className="text-xs text-[#94A3B8]">
                        Paid {formatINR(p.paidFee)} of {formatINR(p.annualFee)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${balance <= 0
                          ? "bg-[#D1F2DB] text-[#065F46]"
                          : "bg-[#FCEFC7] text-[#92400E]"
                          }`}
                      >
                        {balance <= 0 ? "Paid in full" : `${formatINR(balance)} due`}
                      </span>
                      {balance > 0 && (
                        <button
                          type="button"
                          onClick={() => setPaymentPupilId(p.id)}
                          aria-label={`Record payment for ${p.name}`}
                          className="rounded-full bg-[#18181B] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 active:scale-95 dark:bg-white dark:text-[#18181B]"
                        >
                          Record payment
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {visibleFeePupils.length === 0 && (
                <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-white/5 dark:text-slate-300">No pupils match this fee filter.</p>
              )}
              <section className="mt-5 border-t border-slate-200 pt-4 dark:border-white/10">
                <h2 className="text-base font-medium text-slate-900 dark:text-white">Payment history</h2>
                {state.feePayments.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">No payments recorded in this ledger yet.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 dark:divide-white/10">
                    {state.feePayments.map((payment) => (
                      <li key={payment.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm text-slate-900 dark:text-white">
                        <div>
                          <p>{payment.pupilName} · Class {payment.grade}</p>
                          <time dateTime={payment.recordedAt} className="text-xs text-slate-600 dark:text-slate-300">
                            {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(payment.recordedAt))}
                          </time>
                        </div>
                        <span className="font-medium tabular-nums">{formatINR(payment.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        ) : activeView === "notices" ? (
          <div className="classio-scroll min-h-0 flex-1 space-y-4 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">
                Published School Notices
              </h2>
              <button
                type="button"
                onClick={() => setNoticeModalOpen(true)}
                className="rounded-full bg-[#18181B] px-4 py-2 text-xs font-medium text-white"
              >
                New notice
              </button>
            </div>
            {state.notices.map((n) => (
              <div
                key={n.id}
                className="rounded-2xl border border-slate-100 bg-[#FAFBFD] p-4 dark:border-white/10 dark:bg-white/5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-[#0F172A] dark:text-white">{n.title}</h3>
                  <span className="text-xs text-[#94A3B8]">{n.date}</span>
                </div>
                <p className="mt-1.5 text-sm text-[#64748B] dark:text-slate-300">{n.body}</p>
                <span className="mt-2 inline-block rounded-full bg-[#DFD9FC] px-2.5 py-0.5 text-[11px] font-medium text-[#312E81]">
                  {n.audience}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="classio-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto pr-1 md:grid-cols-3">
            {[
              {
                title: "Winter Showcase & Art Exhibition",
                date: "Fri, 11 Dec · 04:00 PM",
                count: "14 families RSVP'd",
                tone: "bg-[#DFD9FC] text-[#312E81]",
              },
              {
                title: "Class 4A Cozy Book Swap",
                date: "Fri, 27 Nov · 02:15 PM",
                count: "11 pupils participating",
                tone: "bg-[#D5ECFA] text-[#0C4A6E]",
              },
              {
                title: "Green Sprouts Eco Club",
                date: "Thursdays · Garden Lab",
                count: "9 spots filled",
                tone: "bg-[#D6F3DF] text-[#064E3B]",
              },
            ].map((ev) => (
              <div
                key={ev.title}
                className="rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]"
              >
                <span className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${ev.tone}`}>
                  {ev.date}
                </span>
                <h3 className="mt-3 text-[16px] font-medium text-[#0F172A] dark:text-white">{ev.title}</h3>
                <p className="mt-1.5 text-sm text-[#64748B]">{ev.count}</p>
              </div>
            ))}
          </div>
        )}
      </BentoShell>

      {paymentPupil && (
        <FeePaymentDialog pupil={paymentPupil} onClose={() => setPaymentPupilId(null)} onRecord={recordFeePayment} />
      )}

      {noticeModalOpen && (
        <SharedModalBackdrop
          title="Post a school notice"
          subtitle="Broadcast an update to Classes 1–4 families and staff"
          onClose={() => setNoticeModalOpen(false)}
        >
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (!noticeTitle.trim() || !noticeBody.trim()) return;
              setState((prev) => ({
                ...prev,
                notices: [
                  {
                    id: `not-${Date.now()}`,
                    title: noticeTitle.trim(),
                    body: noticeBody.trim(),
                    audience: "All Classes (1A–4A)",
                    date: "Wed, 25 Nov",
                  },
                  ...prev.notices,
                ],
              }));
              setNoticeTitle("");
              setNoticeBody("");
              setNoticeModalOpen(false);
              showToast("School notice published.");
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-[#64748B]">Notice title</label>
              <input
                type="text"
                required
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="e.g., Library Book Week"
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#64748B]">Message</label>
              <textarea
                rows={3}
                required
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder="Write a clear update for families..."
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-white/5 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white"
            >
              Publish Notice
            </button>
          </form>
        </SharedModalBackdrop>
      )}

      {pupilModalOpen && (
        <SharedModalBackdrop
          title="Add Pupil"
          subtitle="Enrol a pupil and match their parent or guardian"
          onClose={() => { if (!addingPupil) setPupilModalOpen(false); }}
        >
          <form
            onSubmit={async (e: FormEvent) => {
              e.preventDefault();
              if (addingPupil || !newPupilName.trim() || !newPupilGuardian.trim()) return;
              const draft: Admission = {
                ...newAdmission(), name: newPupilName.trim(), grade: newPupilGrade,
                guardian: newPupilGuardian.trim(), contact: newPupilContact.trim(), status: "Offered",
              };
              const enrolledAt = new Date().toISOString();
              const saved = saveAdmission(state, draft);
              if (typeof saved === "string") { showToast(saved); return; }
              const enrolled = enrolAdmission({ ...state, ...saved }, draft.id, 48000, enrolledAt);
              if (typeof enrolled === "string") { showToast(enrolled); return; }
              setAddingPupil(true);
              setState((prev) => {
                const latest = saveAdmission(prev, draft);
                if (typeof latest === "string") return prev;
                const next = enrolAdmission({ ...prev, ...latest }, draft.id, 48000, enrolledAt);
                return typeof next === "string" ? prev : { ...prev, ...next };
              });
              try {
                await publishEnrolment(enrolled, draft.id);
                setNewPupilName("");
                setNewPupilGuardian("");
                setNewPupilContact("");
                setPupilModalOpen(false);
              } finally { setAddingPupil(false); }
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="new-pupil-name" className="block text-xs font-medium text-[#64748B]">Pupil name</label>
              <input id="new-pupil-name"
                type="text"
                required
                value={newPupilName}
                onChange={(e) => setNewPupilName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-pupil-class" className="block text-xs font-medium text-[#64748B]">Class</label>
                <select id="new-pupil-class"
                  value={newPupilGrade}
                  onChange={(e) => setNewPupilGrade(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="1A">Class 1A</option>
                  <option value="2A">Class 2A</option>
                  <option value="3A">Class 3A</option>
                  <option value="4A">Class 4A</option>
                </select>
              </div>
              <div>
                <label htmlFor="new-pupil-guardian" className="block text-xs font-medium text-[#64748B]">Guardian name</label>
                <input id="new-pupil-guardian"
                  type="text"
                  required
                  value={newPupilGuardian}
                  onChange={(e) => setNewPupilGuardian(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
            </div>
            <label className="block text-sm text-slate-600 dark:text-slate-300">
              Guardian contact (optional)
              <input type="text" value={newPupilContact} onChange={(e) => setNewPupilContact(e.target.value)}
                placeholder="Phone or email" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-white/5" />
            </label>
            <button
              type="submit"
              disabled={addingPupil}
              className="w-full rounded-full bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white disabled:opacity-50"
            >
              {addingPupil ? "Enrolling…" : "Add to Directory"}
            </button>
          </form>
        </SharedModalBackdrop>
      )}
    </>
  );
}
