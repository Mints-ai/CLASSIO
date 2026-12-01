"use client";

import { useRouter } from "next/navigation";
import { clearAuthSession } from "../../lib/auth";
import ManagementDashboard from "../components/management-dashboard/ManagementDashboard";

export default function ManagementPage() {
  const router = useRouter();

  return (
    <ManagementDashboard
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
