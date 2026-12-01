"use client";

import type { AuthSession } from "../lib/auth";
import ManagementDashboard from "./components/management-dashboard/ManagementDashboard";
import StudentDashboard from "./components/student-dashboard/StudentDashboard";
import TeacherDashboard from "./components/teacher-dashboard/TeacherDashboard";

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
    return <StudentDashboard onLogout={onLogout} onSwitchRole={onSwitchRole} />;
  }
  if (session.role === "teacher") {
    return <TeacherDashboard onLogout={onLogout} onSwitchRole={onSwitchRole} />;
  }
  return <ManagementDashboard onLogout={onLogout} onSwitchRole={onSwitchRole} />;
}
