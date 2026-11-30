"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { readAuthSession } from "../../lib/auth";
import LoginView from "../login-view";

export default function LoginPage() {
  const router = useRouter();

  useEffect(() => {
    if (readAuthSession()) {
      router.replace("/");
    }
  }, [router]);

  return (
    <LoginView
      onLogin={() => {
        router.push("/");
      }}
    />
  );
}
