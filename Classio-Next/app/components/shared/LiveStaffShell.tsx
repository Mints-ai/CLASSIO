"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CalendarCheck,
  FileCheck2,
  FolderOpen,
  LayoutGrid,
  Megaphone,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import { BentoShell, type NavTabItem, type RailNavItem } from "./BentoShell";
import type { AuthenticatedStaffContext } from "../../../lib/auth/server-auth";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";

type LiveTab = "overview" | "classes" | "people" | "operations";

export function LiveStaffShell({ staff }: { staff: AuthenticatedStaffContext }) {
  const router = useRouter();
  const [activeView, setActiveView] = useState<LiveTab>("overview");
  const [darkMode, setDarkMode] = useState(false);

  const isAdmin = staff.role === "school_admin";

  const topTabs: NavTabItem<LiveTab>[] = [
    { id: "overview", label: "Overview" },
    { id: "classes", label: isAdmin ? "Classes & Staff" : "Assigned Classes" },
    { id: "people", label: isAdmin ? "Students & Families" : "Class Roster" },
    { id: "operations", label: isAdmin ? "Approvals & Notices" : "Attendance & Posts" },
  ];

  const railItems: RailNavItem<LiveTab>[] = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    { id: "classes", label: isAdmin ? "Classes & Staff" : "My Classes", icon: Building2 },
    { id: "people", label: isAdmin ? "Students & Families" : "Students", icon: Users },
    {
      id: "operations",
      label: isAdmin ? "Approvals" : "Attendance",
      icon: isAdmin ? FileCheck2 : CalendarCheck,
    },
  ];

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Proceed to client signOut fallback.
    }
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if already signed out.
    }
    router.replace("/login");
    router.refresh();
  }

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
      onResetDemo={() => {}}
      onLogout={handleLogout}
      roleBadge={isAdmin ? `School Admin · ${staff.schoolCode}` : `Teacher · ${staff.schoolCode}`}
      avatarInitials={initials}
      profileName={staff.fullName}
      profileSubtitle={staff.title || (isAdmin ? "School Administrator" : "Teacher")}
      profileMeta={`${staff.schoolName} · ${staff.aal.toUpperCase()}`}
      notifications={[]}
      currentRole={isAdmin ? "management" : "teacher"}
      toast={null}
    >
      <div className="classio-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto pr-1 md:grid-cols-2">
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

        <section className="rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#DFD9FC] text-[#4338CA]">
              {activeView === "classes" ? (
                <Building2 className="h-5 w-5" />
              ) : activeView === "people" ? (
                <Users className="h-5 w-5" />
              ) : activeView === "operations" ? (
                <Megaphone className="h-5 w-5" />
              ) : (
                <FolderOpen className="h-5 w-5" />
              )}
            </span>
            <div>
              <h2 className="text-[17px] font-medium text-[#0F172A] dark:text-white">
                {topTabs.find((tab) => tab.id === activeView)?.label}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Operational module pending Phase 4–8 integration
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-[#FAFBFD] p-5 text-xs leading-relaxed text-[#475569] dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <p className="font-medium text-[#0F172A] dark:text-white">
              No live records loaded in Phase 3
            </p>
            <p className="mt-1.5">
              School, academic year, class, student registration, family linking, and classroom
              operational modules will be connected in Phases 4–8. Prototype demo records are
              intentionally excluded in Supabase mode.
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 dark:bg-white/10">
                <MessageSquare className="h-3 w-3" /> Messaging: Phase 8
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 dark:bg-white/10">
                <Users className="h-3 w-3" /> Student &amp; Family CRUD: Phase 5–6
              </span>
            </div>
          </div>
        </section>
      </div>
    </BentoShell>
  );
}
