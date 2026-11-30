"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { readAuthSession } from "../../lib/auth";
import LoginView from "../login-view";

export default function LoginPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (readAuthSession()) router.replace("/");
    else setReady(true);
  }, [router]);

  if (!ready) return <p className="login-loading" role="status">Loading Classio…</p>;
  return <LoginView onLogin={() => router.replace("/")} />;
}
