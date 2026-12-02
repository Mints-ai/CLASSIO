"use client";

import dynamic from "next/dynamic";
import type { AuthSession } from "../lib/auth";
import { DEMO_PUPILS } from "./components/shared/pupil-observations";

const DashboardFallback = () => (
  <div
    className="flex min-h-screen items-center justify-center text-xs font-medium text-[#64748B]"
    style={{
      background: "linear-gradient(135deg, #F4F1FF 0%, #ECE6FE 50%, #E3DCFE 100%)",
    }}
  >
    Loading workspace…
  </div>
);

const StudentDashboard = dynamic(
  () => import("./components/student-dashboard/StudentDashboard"),
  { loading: DashboardFallback }
);
const PupilDashboard = dynamic(
  () => import("./components/student-dashboard/PupilDashboard"),
  { loading: DashboardFallback }
);
const TeacherDashboard = dynamic(
  () => import("./components/teacher-dashboard/TeacherDashboard"),
  { loading: DashboardFallback }
);
const ManagementDashboard = dynamic(
  () => import("./components/management-dashboard/ManagementDashboard"),
  { loading: DashboardFallback }
);

export default function Portal({
  session,
  onLogout,
  onSwitchRole,
}: {
  session: AuthSession;
  onLogout: () => void;
  onSwitchRole?: (role: "student" | "teacher" | "management") => void;
}) {
  if (session.role === "student") {
    if (session.pupilId === "anaya") {
      return <StudentDashboard onLogout={onLogout} onSwitchRole={onSwitchRole} />;
    }
    const pupil = DEMO_PUPILS.find((item) => item.id === session.pupilId);
    return pupil ? <PupilDashboard key={pupil.id} pupil={pupil} onLogout={onLogout} onSwitchRole={onSwitchRole} /> : null;
  }
  if (session.role === "teacher") {
    return <TeacherDashboard onLogout={onLogout} onSwitchRole={onSwitchRole} />;
  }
  return <ManagementDashboard onLogout={onLogout} onSwitchRole={onSwitchRole} />;
}
