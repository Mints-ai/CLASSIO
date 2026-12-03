import Link from "next/link";
import { AlertTriangle, BookOpen, RefreshCw } from "lucide-react";

export function ServiceUnavailableView({ retryHref }: { retryHref: string }) {
  return (
    <div
      className="flex min-h-screen w-full flex-col"
      style={{
        background:
          "radial-gradient(circle at 92% 20%, rgba(255,255,255,0.68) 0%, transparent 48%), radial-gradient(circle at 6% 82%, rgba(255,255,255,0.45) 0%, transparent 42%), linear-gradient(110deg, rgba(255,255,255,0.36) 0%, rgba(255,255,255,0.46) 72%, rgba(255,255,255,0.72) 100%), #DB9DE3",
      }}
    >
      <div className="flex w-full flex-1 flex-col px-5 py-5 sm:px-8 sm:py-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#18181B] text-white shadow-sm">
              <BookOpen className="h-4.5 w-4.5 stroke-[2]" />
            </span>
            <span className="text-[19px] font-semibold tracking-[-0.02em] text-[#0F172A]">
              classio<span className="text-indigo-500">.</span>
            </span>
          </div>
          <span className="rounded-full bg-white px-3.5 py-1.5 text-[11px] font-medium tracking-wider text-[#64748B] shadow-2xs">
            SCHOOL PORTAL
          </span>
        </header>

        <main className="flex flex-1 items-center justify-center py-8">
          <section className="w-full max-w-[440px] rounded-[28px] border border-white/95 bg-white p-6 sm:p-8 shadow-[0_20px_50px_-15px_rgba(30,27,75,0.1)]">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-[20px] font-medium leading-tight tracking-[-0.02em] text-[#0F172A]">
                  Service temporarily unavailable
                </h1>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Unable to verify your school account right now.
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-[#475569]">
              Your session has not been cleared. Please wait a moment and try again.
            </p>

            <div className="mt-5 flex items-center gap-3">
              <Link
                href={retryHref}
                className="inline-flex items-center gap-2 rounded-full bg-[#18181B] px-5 py-2.5 text-xs font-medium text-white shadow-sm transition hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Try Again</span>
              </Link>
              <Link
                href="/login"
                className="rounded-full border border-slate-200 px-4 py-2.5 text-xs font-medium text-[#334155] transition hover:bg-slate-50"
              >
                Sign In Page
              </Link>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
