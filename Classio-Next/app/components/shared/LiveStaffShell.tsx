"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { LiveFamilyManagement } from "./LiveFamilyManagement";
import { useRouter } from "next/navigation";
import {
  Building2,
  UserPlus,
  CalendarCheck,
  CalendarDays,
  Bus,
  Wallet,
  BarChart3,
  LayoutGrid,
  ShieldCheck,
  Users,
  BookOpen,
  MessageCircle,
} from "lucide-react";
import { SharedModalBackdrop, BentoShell, type NavTabItem, type RailNavItem } from "./BentoShell";
import type { AuthenticatedStaffContext } from "../../../lib/auth/server-auth";
import { useStaffLogout } from "../../../lib/auth/useStaffLogout";
import type { AcademicResult, AdminAcademicManagementResult } from "../../../lib/academics/live-academics";
import type { LiveEnrollmentNotice, LiveOperations } from "../../../lib/academics/live-operations";
import {LiveMessagesWorkspace, useMessageDrafts} from "./LiveMessagesWorkspace";
import {LiveLearningWorkspace} from "./LiveLearningWorkspace";
import { LiveExtendedWorkspace } from "./LiveExtendedWorkspace";
import { LiveTimetableWorkspace } from "./LiveTimetableWorkspace";
import { LiveTeacherTimetable } from "./LiveTeacherTimetable";
import type {TimetableResult} from "../../../lib/academics/live-timetable";
import { LiveOperationsWorkspace } from "./LiveOperationsWorkspace";
import { LiveTeacherRegister } from "./LiveTeacherRegister";
import { LiveTeacherOverview } from "./LiveTeacherOverview";
import { LiveAcademicWorkspace } from "./LiveAcademicWorkspace";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";

type LiveTab = "overview" | "classes" | "people" | "admissions" | "operations" | "timetable" | "fees" | "transport" | "reports" | "learning" | "messages" | "families";

export function LiveStaffShell({ onboarding = false, messagingEnabled = false, staff, academics, operations, timetable, adminManagement }: { onboarding?: boolean; messagingEnabled?: boolean; staff: AuthenticatedStaffContext; academics: AcademicResult; operations: LiveOperations; timetable: TimetableResult; adminManagement?: AdminAcademicManagementResult }) {
  const router = useRouter();
  const { signOut, signingOut, logoutError } = useStaffLogout();
  const messageDrafts = useMessageDrafts(signingOut);
  const logoutInProgress = useRef(false);
  const [activeView, setActiveView] = useState<LiveTab>("overview");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [darkMode, setDarkMode] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  // A refresh that leaves the same server result in place cannot make it current.
  const [operationsAtRefresh, setOperationsAtRefresh] = useState<LiveOperations | null>(null);

  const isAdmin = staff.role === "school_admin";
  const [selectedNoticeId,setSelectedNoticeId]=useState<string|null>(null);
  const [notificationError,setNotificationError]=useState("");
  const notices=operations.status==="ready"?operations.notices:[];
  const unread=notices.filter(n=>!n.readAt);
  const selectedNotice=notices.find(n=>n.id===selectedNoticeId);

  const refreshWorkspace = useCallback(() => {
    if (logoutInProgress.current || signingOut) return;
    setOperationsAtRefresh(operations);
    startRefresh(() => router.refresh());
  }, [operations, router, signingOut, startRefresh]);

  async function handleSignOut() {
    if (logoutInProgress.current || signingOut) return;
    logoutInProgress.current = true;
    if (!(await signOut())) {
      logoutInProgress.current = false;
    }
  }

  async function openNotice(notice:LiveEnrollmentNotice){
    setSelectedNoticeId(notice.id);setNotificationError("");
    if(notice.readAt)return;
    try{
      const {data,error}=await createSupabaseBrowserClient().rpc("mark_enrollment_notification_read",{p_notification_id:notice.id});
      if(error||!data)setNotificationError("Could not mark this alert as read.");
      else refreshWorkspace();
    }catch{setNotificationError("Could not mark this alert as read.");}
  }
  useEffect(() => {
    if (isAdmin || signingOut) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) refreshWorkspace();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [isAdmin, refreshWorkspace, signingOut]);

  const showFamilies = onboarding && staff.role === "school_admin" && staff.aal === "aal2";
  const showMessages = messagingEnabled && staff.role === "teacher";
  const topTabs: NavTabItem<LiveTab>[] = [
    { id: "overview", label: "Overview" },
    { id: "classes", label: isAdmin ? "Classes & Staff" : "Assigned Classes" },
    { id: "people", label: isAdmin ? "Students" : "Class Roster" },
    ...(isAdmin?[{id:"admissions" as const,label:"Admissions"}]:[]),
    { id: "operations", label: "Attendance" },
    {id:"timetable",label:"Timetable"},
    ...(isAdmin?[{id:"fees" as const,label:"Fees"}]:[]),
    {id:"transport",label:"Transport"},
    {id:"reports",label:"Reports"},
    {id:"learning",label:"Learning & Notices"},
    ...(showFamilies ? [{id:"families" as const,label:"Families"}] : []),
    ...(showMessages ? [{id:"messages" as const,label:"Messages"}] : []),
  ];

  const railItems: RailNavItem<LiveTab>[] = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    { id: "classes", label: isAdmin ? "Classes & Staff" : "My Classes", icon: Building2 },
    { id: "people", label: isAdmin ? "Students & Roster" : "Students", icon: Users },
    ...(isAdmin?[{id:"admissions" as const,label:"Admissions",icon:UserPlus}]:[]),
    {id:"operations",label:"Attendance",icon:CalendarCheck},
    {id:"timetable",label:"Timetable",icon:CalendarDays},
    ...(isAdmin?[{id:"fees" as const,label:"Fees",icon:Wallet}]:[]),
    {id:"transport",label:"Transport",icon:Bus},
    {id:"reports",label:"Reports",icon:BarChart3},
    {id:"learning",label:"Learning & Notices",icon:BookOpen},
    ...(showFamilies ? [{id:"families" as const,label:"Families",icon:UserPlus}] : []),
    ...(showMessages ? [{id:"messages" as const,label:"Messages",icon:MessageCircle}] : []),
  ];

  const initials = staff.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "CL";

  return (
    <BentoShell<LiveTab>
      activeView={activeView}
      onSelectView={setActiveView}
      topTabs={topTabs}
      railItems={railItems}
      pageTitle={
        isAdmin
          ? `${staff.schoolName} · Administration`
          : `${staff.schoolName} · Teacher Workspace`
      }
      pageSubtitle={`${staff.fullName}${staff.title ? ` · ${staff.title}` : ""} (${staff.email ?? ""})`}
      darkMode={darkMode}
      onToggleDarkMode={setDarkMode}
      onLogout={handleSignOut}
      signingOut={signingOut}
      roleBadge={isAdmin ? `School Admin · ${staff.schoolCode}` : `Teacher · ${staff.schoolCode}`}
      avatarInitials={initials}
      profileName={staff.fullName}
      profileSubtitle={staff.title || (isAdmin ? "School Administrator" : "Teacher")}
      profileMeta={`${staff.schoolName} · ${staff.aal.toUpperCase()}`}
      notifications={unread.map(n=>({id:n.id,title:"New pupil enrolled",description:`${n.pupilName} · ${n.className}`,toneClass:"bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",onClick:()=>void openNotice(n)}))}
      currentRole={isAdmin ? "management" : "teacher"}
      toast={null}
    >
      <div className="classio-scroll grid min-h-0 min-w-0 flex-1 text-slate-900 dark:text-slate-100 grid-cols-1 content-start gap-5 overflow-y-auto pr-1">
        {logoutError && (
          <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
            {logoutError}
          </p>
        )}
        <section className="rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D6F3DF] text-[#065F46]">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-[17px] font-medium text-[#0F172A] dark:text-white">
                Verified Live Session
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Supabase Authentication &amp; Role Authorization Active
              </p>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-[#FAFBFD] p-3 dark:bg-white/5">
              <dt className="text-[#64748B] dark:text-slate-400">School</dt>
              <dd className="mt-1 font-medium text-[#0F172A] dark:text-white">
                {staff.schoolName} ({staff.schoolCode})
              </dd>
            </div>
            <div className="rounded-2xl bg-[#FAFBFD] p-3 dark:bg-white/5">
              <dt className="text-[#64748B] dark:text-slate-400">Authorized Role</dt>
              <dd className="mt-1 font-medium text-[#0F172A] dark:text-white">
                {isAdmin ? "School Administrator" : "Teacher"}
              </dd>
            </div>
            <div className="rounded-2xl bg-[#FAFBFD] p-3 dark:bg-white/5">
              <dt className="text-[#64748B] dark:text-slate-400">Assurance Level</dt>
              <dd className="mt-1 font-medium text-[#0F172A] dark:text-white uppercase">
                {staff.aal}
              </dd>
            </div>
            <div className="rounded-2xl bg-[#FAFBFD] p-3 dark:bg-white/5">
              <dt className="text-[#64748B] dark:text-slate-400">Demo Data Isolation</dt>
              <dd className="mt-1 font-medium text-emerald-700 dark:text-emerald-300">
                Active (No prototype data)
              </dd>
            </div>
          </dl>
        </section>

        {!isAdmin&&activeView==="overview"&&unread.length>0&&<section className="rounded-[20px] border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950">
          <h2 className="font-semibold">New pupil enrolled</h2><p className="text-sm">{unread[0].pupilName} · {unread[0].className}</p><button className="mt-2 rounded-full bg-emerald-700 px-4 py-2 text-sm text-white" onClick={()=>void openNotice(unread[0])}>View enrolment details</button>
        </section>}
        {activeView === "families" ? (
          showFamilies && <LiveFamilyManagement key={staff.schoolId} schoolId={staff.schoolId} academics={academics} />
        ) : activeView === "messages" ? (
          showMessages ? <LiveMessagesWorkspace draftState={messageDrafts} key={staff.staffId} pollingPaused={signingOut} /> : <p>Messaging unavailable.</p>
        ) : activeView === "learning" ? (
          <LiveLearningWorkspace schoolId={staff.schoolId} staffId={staff.staffId} isAdmin={isAdmin} academics={academics} />
        ) : activeView === "fees" || activeView === "transport" || activeView === "reports" ? (
          <LiveExtendedWorkspace key={activeView} view={activeView} academics={academics} schoolId={staff.schoolId} isAdmin={isAdmin} adminManagement={adminManagement} />
        ) : activeView === "timetable" ? (
          isAdmin ? (
            <LiveTimetableWorkspace result={timetable} academics={academics} schoolId={staff.schoolId} staffId={staff.staffId} isAdmin onRefresh={refreshWorkspace} />
          ) : (
            <LiveTeacherTimetable
              key={JSON.stringify([staff.schoolId, staff.staffId, academics.status === "ready" ? academics.data.year?.id : null, selectedClassId])}
              result={timetable}
              academics={academics}
              schoolId={staff.schoolId}
              staffId={staff.staffId}
              initialClassId={selectedClassId}
              onRefresh={refreshWorkspace}
              refreshDisabled={signingOut}
            />
          )
        ) : activeView === "operations" && !isAdmin ? (
          <LiveTeacherRegister
            key={JSON.stringify([staff.schoolId, staff.staffId, academics.status === "ready" ? academics.data.year?.id : null, selectedClassId])}
            operations={operations}
            academics={academics}
            schoolId={staff.schoolId}
            initialClassId={selectedClassId}
            onRefresh={refreshWorkspace}
            signingOut={signingOut}
          />
        ) : !isAdmin && activeView === "overview" ? (
          <LiveTeacherOverview
            academics={academics}
            operations={operations === operationsAtRefresh ? { status: "unavailable" } : operations}
            attendanceLoading={refreshing}
            timetable={timetable}
            schoolId={staff.schoolId}
            staffId={staff.staffId}
            onOpenRegister={(classId) => {
              setSelectedClassId(classId ?? "");
              setActiveView("operations");
            }}
            onOpenTimetable={(classId) => {
              setSelectedClassId(classId ?? "");
              setActiveView("timetable");
            }}
            onRefresh={refreshWorkspace}
          />
        ) : activeView === "admissions" || activeView === "operations" ? (
          <LiveOperationsWorkspace view={activeView} result={operations} academics={academics} schoolId={staff.schoolId} isAdmin={isAdmin} onRefresh={refreshWorkspace} />
        ) : (
          <LiveAcademicWorkspace result={academics} view={activeView} isAdmin={isAdmin} onRefresh={refreshWorkspace} staffId={staff.staffId} adminManagement={adminManagement} />
        )}
        {!isAdmin&&activeView==="overview"&&notices.length>0&&<section className="rounded-[24px] border border-white/90 bg-white p-5 dark:border-white/10 dark:bg-[#181A2A]"><h2 className="font-semibold">Enrolment notifications</h2>{notices.slice(0,20).map(n=><button key={n.id} onClick={()=>void openNotice(n)} className="mt-2 flex w-full justify-between gap-3 rounded-xl bg-slate-50 p-3 text-left text-sm dark:bg-white/5"><span>{n.pupilName} · {n.className}</span><span>{n.readAt?"Read":"New"}</span></button>)}</section>}
        {selectedNotice&&<SharedModalBackdrop title="New pupil enrolled" subtitle={selectedNotice.className} onClose={()=>setSelectedNoticeId(null)}>
          <dl className="space-y-3 text-sm"><div><dt className="text-slate-500">Pupil name</dt><dd className="font-medium">{selectedNotice.pupilName}</dd></div><div><dt className="text-slate-500">Assigned class</dt><dd>{selectedNotice.className}</dd></div><div><dt className="text-slate-500">Roll number</dt><dd>{selectedNotice.rollNumber}</dd></div><div><dt className="text-slate-500">Notification received</dt><dd>{new Date(selectedNotice.createdAt).toLocaleString("en-IN")}</dd></div></dl>
          {notificationError&&<p role="alert" className="mt-3 text-sm text-red-600">{notificationError}</p>}<button className="mt-4 rounded-full bg-indigo-700 px-4 py-2 text-sm text-white" onClick={()=>setSelectedNoticeId(null)}>Done</button>
        </SharedModalBackdrop>}
      </div>
    </BentoShell>
  );
}
