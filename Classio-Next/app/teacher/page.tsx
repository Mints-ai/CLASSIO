"use client";

import { useRouter } from "next/navigation";
import { clearAuthSession } from "../../lib/auth";
import TeacherDashboard from "../components/teacher-dashboard/TeacherDashboard";

export default function TeacherPage() {
  const router = useRouter();

  return (
    <TeacherDashboard
      onSwitchRole={(role) => router.push(`/${role}`)}
      onLogout={() => {
        try {
          window.sessionStorage.setItem("classio-signed-out", "1");
        } catch {}
        clearAuthSession();
        router.push("/login");
      }}
    />
  );
}
