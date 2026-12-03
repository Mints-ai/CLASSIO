"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen } from "lucide-react";
import { readAuthSession } from "../../lib/auth";
import LoginView from "../login-view";

export default function DemoLoginGate() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (readAuthSession()) router.replace("/");
    else setReady(true);
  }, [router]);

  if (!ready) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-3"
        role="status"
        style={{
          background: "linear-gradient(135deg, #F4F1FF 0%, #ECE6FE 50%, #E3DCFE 100%)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#18181B] text-white">
            <BookOpen className="h-4.5 w-4.5 stroke-[2]" />
          </span>
          <span className="text-[20px] font-semibold tracking-[-0.02em] text-[#0F172A]">
            classio<span className="text-indigo-500">.</span>
          </span>
        </div>
        <p className="text-xs font-medium text-[#64748B]">Loading Classio…</p>
      </div>
    );
  }

  return <LoginView authMode="demo" onLogin={() => router.replace("/")} />;
}
