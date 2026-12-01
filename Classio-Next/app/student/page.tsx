"use client";

import { useRouter } from "next/navigation";
import { clearAuthSession } from "../../lib/auth";
import StudentDashboard from "../components/student-dashboard/StudentDashboard";

export default function StudentPage() {
  const router = useRouter();

  return (
    <StudentDashboard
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
