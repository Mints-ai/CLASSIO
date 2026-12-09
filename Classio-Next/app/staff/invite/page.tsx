"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";
import { getAuthMode } from "../../../lib/supabase/config";
import { useStaffLogout } from "../../../lib/auth/useStaffLogout";

export default function StaffInvitePage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [otp, setOtp] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const { signOut, signingOut, logoutError } = useStaffLogout({
    onSuccess: () => {
      setSignedIn(false);
      setSent(false);
      setEmail("");
      setOtp("");
    },
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qEmail = params.get("email")?.trim() ?? "";
      const qToken = params.get("token")?.trim() ?? "";
      if (qEmail) setEmail(qEmail);
      if (qToken) setToken(qToken);
    }
    if (getAuthMode() !== "supabase") {
      setReady(true);
      return;
    }
    let ignore = false;
    void createSupabaseBrowserClient()
      .auth.getUser()
      .then((r) => {
        if (!ignore) {
          setSignedIn(Boolean(r.data.user));
          if (r.data.user?.email) setEmail(r.data.user.email);
          setReady(true);
        }
      })
      .catch(() => {
        if (!ignore) setReady(true);
      });
    return () => {
      ignore = true;
    };
  }, []);

  const field = "mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm";
  const btn = "rounded-full bg-indigo-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Unable to complete this step. Confirm the verified invitation and email with your school administrator."
      );
    } finally {
      setBusy(false);
    }
  };

  const start = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (!/^[0-9a-f]{64}$/i.test(token.trim())) {
        throw new Error("Enter the 64-character verified invitation code from your school.");
      }
      const normalizedEmail = email.trim().toLowerCase();
      const db = createSupabaseBrowserClient();
      const check = await db.rpc("check_staff_invitation", {
        p_email: normalizedEmail,
        p_token: token.trim().toLowerCase(),
      });
      if (check.error) {
        throw new Error("Unable to verify the staff invitation right now. Please try again.");
      }
      if (!check.data) {
        throw new Error("Invitation not found, expired, or email does not match.");
      }
      const res = await db.auth.signInWithOtp({
        email: normalizedEmail,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/staff/invite`,
        },
      });
      if (res.error) {
        if (res.error.status === 429) {
          throw new Error("Too many verification emails sent. Wait a few minutes and try again.");
        }
        throw new Error(res.error.message || "Unable to send verification email.");
      }
      setSent(true);
    });
  };

  const verify = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const res = await createSupabaseBrowserClient().auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: otp.trim(),
        type: "email",
      });
      if (res.error || !res.data.user) {
        throw new Error("Verification code was invalid or expired.");
      }
      setSignedIn(true);
    });
  };

  const redeem = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const res = await createSupabaseBrowserClient().rpc("redeem_staff_invitation", {
        p_token: token.trim().toLowerCase(),
      });
      if (res.error || !res.data || res.data.status !== "active") {
        throw new Error(res.error?.message || "Could not activate staff invitation.");
      }
      setToken("");
      router.replace(res.data.staff_role === "school_admin" ? "/management" : "/teacher");
      router.refresh();
    });
  };

  if (!ready) return <main className="p-6">Checking session…</main>;
  if (getAuthMode() !== "supabase") {
    return (
      <main className="p-6">
        Staff invitations are available in live Supabase mode only. <Link href="/login">Return to sign in</Link>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900">
      <section className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow">
        <h1 className="text-2xl font-semibold">Activate verified staff account</h1>
        <p className="text-sm text-slate-600">
          Use your invited school email and one-time invitation code. School administrators will also enroll MFA before accessing Management.
        </p>
        {!signedIn ? (
          <form onSubmit={start} className="space-y-3">
            <label className="block text-sm">
              Invitation code
              <input
                className={field}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
                minLength={64}
                maxLength={64}
                autoComplete="off"
              />
            </label>
            <label className="block text-sm">
              Invited school email
              <input
                type="email"
                className={field}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </label>
            <button disabled={busy} className={btn}>
              Send verification email
            </button>
          </form>
        ) : (
          <form className="space-y-3" onSubmit={redeem}>
            <p className="text-sm">Verified email: {email}</p>
            <label className="block text-sm">
              One-time staff invitation code
              <input
                className={field}
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                minLength={64}
                maxLength={64}
                autoComplete="off"
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <button className={btn} disabled={busy || signingOut}>
                Activate staff account
              </button>
              <button
                type="button"
                disabled={busy || signingOut}
                className="text-sm underline disabled:opacity-50"
                onClick={() => void signOut()}
              >
                {signingOut ? "Signing out…" : "Use another account"}
              </button>
            </div>
          </form>
        )}
        {sent && !signedIn && (
          <form onSubmit={verify} className="space-y-3 rounded-xl bg-slate-50 p-3">
            <p className="text-sm">
              Check your email for the verification link or enter the 6-digit verification code below.
            </p>
            <label className="block text-sm">
              Email verification code
              <input
                className={field}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                required
                autoComplete="one-time-code"
              />
            </label>
            <button className={btn} disabled={busy}>
              Verify code
            </button>
          </form>
        )}
        {(logoutError || error) && (
          <p role="alert" className="text-sm text-red-700">
            {logoutError ?? error}
          </p>
        )}
        <Link className="block text-sm underline" href="/login">
          Return to sign in
        </Link>
      </section>
    </main>
  );
}
