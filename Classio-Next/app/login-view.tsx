"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, Eye, EyeOff, Heart } from "lucide-react";
import {
  STAFF_DEMO_ACCOUNTS,
  STUDENT_DEMO_ACCOUNTS,
  writeAuthSession,
  type AuthSession,
} from "../lib/auth";
import { createSupabaseBrowserClient } from "../lib/supabase/client";
import type { ClassioAuthMode } from "../lib/supabase/config";

const ROLES = ["management", "teacher", "student"] as const;
type Role = (typeof ROLES)[number];
const ROLE_LABELS = {
  management: STAFF_DEMO_ACCOUNTS.management.label,
  teacher: STAFF_DEMO_ACCOUNTS.teacher.label,
  student: "Parents",
};

export default function LoginView({
  onLogin,
  authMode = "demo",
  initialError = "",
  clearExistingSession = false,
}: {
  onLogin?: () => void;
  authMode?: ClassioAuthMode;
  initialError?: string;
  clearExistingSession?: boolean;
}) {
  const router = useRouter();
  const isSupabaseMode = authMode === "supabase";

  const [role, setRole] = useState<Role>(isSupabaseMode ? "management" : "student");
  const [identifier, setIdentifier] = useState<string>(
    isSupabaseMode ? "" : STUDENT_DEMO_ACCOUNTS[0].id
  );
  const [password, setPassword] = useState<string>(
    isSupabaseMode ? "" : STUDENT_DEMO_ACCOUNTS[0].password
  );
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState(initialError);
  const [submitting, setSubmitting] = useState(false);
  const [notice,setNotice]=useState("");

  useEffect(() => {
    if (isSupabaseMode && clearExistingSession) {
      const supabase = createSupabaseBrowserClient();
      void supabase.auth.signOut();
    }
  }, [isSupabaseMode, clearExistingSession]);

  function selectStudent(student: (typeof STUDENT_DEMO_ACCOUNTS)[number]) {
    setIdentifier(student.id);
    setPassword(student.password);
    setError("");
    setShowPassword(false);
  }

  function selectRole(nextRole: Role) {
    if (nextRole === role) return;
    setRole(nextRole);
    setNotice("");
    setError("");
    setShowPassword(false);

    if (isSupabaseMode) {
      if (nextRole === "student") {
        setIdentifier("");
        setPassword("");
      }
      return;
    }

    if (nextRole === "student") {
      selectStudent(STUDENT_DEMO_ACCOUNTS[0]);
      return;
    }
    setIdentifier(STAFF_DEMO_ACCOUNTS[nextRole].email);
    setPassword(STAFF_DEMO_ACCOUNTS[nextRole].password);
  }

  function signInDemo(session: AuthSession) {
    try {
      window.sessionStorage.removeItem("classio-signed-out");
    } catch { }
    if (!writeAuthSession(session, remember)) {
      setError("Allow browser storage to sign in to the demo.");
      return;
    }
    setError("");
    onLogin?.();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSupabaseMode) {
      const trimmedEmail = identifier.trim().toLowerCase();
      if (!trimmedEmail || !trimmedEmail.includes("@")) {
        setError("Enter a valid school email address.");
        return;
      }
      if (role !== "student" && password.length < 12) {
        setError("Password must be at least 12 characters.");
        return;
      }

      setSubmitting(true);
      setError("");

      try {
        const supabase = createSupabaseBrowserClient();
        if(role==="student"){
          const {error:otpError}=await supabase.auth.signInWithOtp({email:trimmedEmail,options:{shouldCreateUser:false,emailRedirectTo: window.location.origin+"/auth/callback?next=/student"}});
          setSubmitting(false);
          if(otpError)setError("Unable to send the sign-in link. Check your verified family account or contact the school.");
          else setNotice("Check your email for the secure sign-in link. Only existing verified family accounts can use the portal.");
          return;
        }
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (signInError) {
          setSubmitting(false);
          setError("Invalid email or password.");
          return;
        }

        // Route via server-side identity & role resolution (never trust client tab).
        router.replace("/");
        router.refresh();
      } catch {
        setSubmitting(false);
        setError("Unable to reach authentication service.");
      }
      return;
    }

    if (role === "student") {
      const id = identifier.trim().toUpperCase();
      const student = STUDENT_DEMO_ACCOUNTS.find(
        (account) => account.id === id || account.label.toUpperCase() === id
      );
      if (!student || password !== student.password) {
        setError("Use a demo School ID and password, or choose a demo student.");
        return;
      }
      signInDemo({ role, pupilId: student.pupilId });
      return;
    }

    const trimmedEmail = identifier.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid school email address.");
      return;
    }
    if (password.trim().length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    signInDemo({ role });
  }

  const isStudent = role === "student";
  const selectedStudentId = identifier.trim().toUpperCase();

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
            {isSupabaseMode ? "SCHOOL PORTAL" : "DEMO PORTAL"}
          </span>
        </header>

        <main className="flex flex-1 items-center justify-center py-8" id="main" tabIndex={-1}>
          <section
            className="animate-fade-up w-full max-w-[440px] rounded-[28px] border border-white/95 bg-white p-6 sm:p-8 shadow-[0_20px_50px_-15px_rgba(30,27,75,0.1)]"
            aria-labelledby="login-heading"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#DFD9FC] text-[#4338CA]">
                <Heart className="h-5 w-5" />
              </span>
              <div>
                <h1
                  id="login-heading"
                  className="text-[24px] font-medium leading-tight tracking-[-0.03em] text-[#0F172A]"
                >
                  Welcome back.
                </h1>
                <p className="mt-0.5 text-[12.5px] text-[#64748B]">
                  {isSupabaseMode
                    ? "Sign in with your school staff account"
                    : "Sunrise Public School · Classes 1–4"}
                </p>
              </div>
            </div>

            <div
              className="mt-6 grid grid-cols-3 gap-1 rounded-full bg-[#F5F6FA] p-1"
              role="group"
              aria-label="Portal role"
            >
              {ROLES.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={role === item}
                  onClick={() => selectRole(item)}
                  className={`rounded-full py-2 text-[12.5px] font-medium transition-all duration-200 active:scale-95 ${role === item
                    ? "bg-[#18181B] text-white shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                    }`}
                >
                  {ROLE_LABELS[item]}
                </button>
              ))}
            </div>

            {notice&&<p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
            {error && (
              <div
                className="animate-pop-in mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
                role="alert"
              >
                {error}
              </div>
            )}

            {(
              <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
                {!isSupabaseMode && isStudent && (
                  <div>
                    <label htmlFor="demo-student" className="block text-xs font-medium text-[#64748B]">
                      Demo student
                    </label>
                    <select
                      id="demo-student"
                      value={
                        STUDENT_DEMO_ACCOUNTS.find(
                          (account) =>
                            account.id === selectedStudentId ||
                            account.label.toUpperCase() === selectedStudentId
                        )?.id ?? ""
                      }
                      onChange={(event) => {
                        const student = STUDENT_DEMO_ACCOUNTS.find(
                          (account) => account.id === event.target.value
                        );
                        if (student) selectStudent(student);
                      }}
                      className="mt-1.5 w-full rounded-2xl border border-slate-200/90 bg-[#FAFBFD] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#18181B] focus:outline-none"
                    >
                      <option value="" disabled>
                        Choose a demo student
                      </option>
                      {STUDENT_DEMO_ACCOUNTS.map((student) => (
                        <option key={student.id} value={student.id}>
                          {student.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="login-identifier" className="block text-xs font-medium text-[#64748B]">
                    {!isSupabaseMode && isStudent ? "School ID" : "Your email address"}
                  </label>
                  <input
                    id="login-identifier"
                    name={!isSupabaseMode && isStudent ? "school-id" : "email"}
                    type={!isSupabaseMode && isStudent ? "text" : "email"}
                    autoComplete="username"
                    value={identifier}
                    onChange={(event) => {
                      setIdentifier(event.target.value);
                      setError("");
                    }}
                    placeholder={!isSupabaseMode && isStudent ? "CLASS-401" : "name@school.edu"}
                    required
                    className="mt-1.5 w-full rounded-2xl border border-slate-200/90 bg-[#FAFBFD] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#18181B] focus:outline-none"
                  />
                </div>

                {!(isSupabaseMode&&isStudent)&&<div>
                  <label htmlFor="login-password" className="block text-xs font-medium text-[#64748B]">
                    Password
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setError("");
                      }}
                      placeholder="Enter your password"
                      required
                      className="min-w-0 flex-1 rounded-2xl border border-slate-200/90 bg-[#FAFBFD] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#18181B] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((previous) => !previous)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200/90 bg-[#FAFBFD] text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>}

                {!isSupabaseMode && (
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#64748B]">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(event) => setRemember(event.target.checked)}
                      className="h-4 w-4 rounded accent-[#18181B]"
                    />
                    <span>Keep me signed in on this browser</span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-between rounded-full bg-[#18181B] px-5 py-3 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-800 active:scale-[0.985] disabled:opacity-60"
                >
                  <span>{submitting ? "Signing in…" : isSupabaseMode&&isStudent?"Send secure sign-in link":`Sign in as ${ROLE_LABELS[role]}`}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                {isSupabaseMode&&isStudent&&<a href="/family/invite" className="block text-center text-sm font-medium text-indigo-700 underline">Activate a new family invitation</a>}
                {isSupabaseMode&&!isStudent&&<a href="/staff/invite" className="block text-center text-sm font-medium text-indigo-700 underline">Activate a verified staff invitation</a>}
              </form>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
