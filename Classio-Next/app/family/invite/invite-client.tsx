"use client";
import { useEffect, useState, type FormEvent } from "react";

import Link from "next/link";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";
import { getAuthMode } from "../../../lib/supabase/config";
import { useStaffLogout } from "../../../lib/auth/useStaffLogout";
class InvitationError extends Error {}
export default function FamilyInvitePage() {
  const [email, setEmail] = useState(""),
    [token, setToken] = useState(""),
    [otp, setOtp] = useState(""),
    [signedIn, setSignedIn] = useState(false),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  const { signOut, signingOut, logoutError } = useStaffLogout({
    onSuccess: () => {
      setSignedIn(false);
      setSent(false);
      setEmail("");
      setOtp("");
      setToken("");
      setError("");
    },
  });
  useEffect(() => {
    if (getAuthMode() !== "supabase") {
      setReady(true);
      return;
    }
    let ignore = false;
    void createSupabaseBrowserClient()
      .auth.getUser()
      .then((r) => {
        if (!ignore) {
          setSignedIn(!!r.data.user);
          setEmail(r.data.user?.email ?? "");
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
  const field = "mt-1 w-full rounded-xl border p-3",
    btn = "rounded-full bg-indigo-700 px-4 py-2 text-white disabled:opacity-50";
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(
        err instanceof InvitationError
          ? err.message
          : "Unable to complete this step. Confirm the invitation and email with the school.",
      );
    } finally {
      setBusy(false);
    }
  };
  const start = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      if (!/^[0-9a-f]{64}$/.test(token.trim()))
        throw new InvitationError("Enter the 64-character invitation code from your school.");
      const db = createSupabaseBrowserClient();
      const check = await db.rpc("check_family_invitation", {
        p_email: email.trim().toLowerCase(),
        p_token: token.trim(),
      });
      if (check.error)
        throw new InvitationError("Unable to check the invitation right now. Please try again.");
      if (!check.data)
        throw new InvitationError(
          "Unable to complete this step. Confirm the invitation and email with the school.",
        );
      const r = await db.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: {
          shouldCreateUser: false,
          emailRedirectTo: window.location.origin + "/auth/callback?next=/family/invite",
        },
      });
      if (r.error) {
        if (r.error.status === 429)
          throw new InvitationError(
            "Too many verification emails sent. Please wait a few minutes and try again.",
          );
        throw new InvitationError("Unable to send verification email.");
      }
      setSent(true);
    });
  };
  const verify = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await createSupabaseBrowserClient().auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: otp.trim(),
        type: "email",
      });
      if (r.error || !r.data.user)
        throw new InvitationError("Verification failed. Check your email code or request a new one.");
      setSignedIn(true);
      setOtp("");
    });
  };
  const redeem = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await createSupabaseBrowserClient().rpc("redeem_family_invitation", {
        p_token: token.trim(),
      });
      if (r.error || r.data?.status !== "active")
        throw new InvitationError(
          "Activation failed. Check the signed-in email and use the latest unexpired code. If already activated, open Family sign-in.",
        );
      setToken("");
      window.location.replace("/student");
    });
  };
  if (!ready) return <main className="p-6">Checking session…</main>;
  if (getAuthMode() !== "supabase")
    return (
      <main className="p-6">
        Family invitations are available in live Supabase mode only.{" "}
        <Link href="/student">Family sign-in</Link>
      </main>
    );
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <section className="w-full max-w-md space-y-4 rounded-3xl bg-white text-slate-900 p-6 shadow">
        <h1 className="text-2xl font-semibold">Activate family access</h1>
        <p className="text-sm text-slate-600">
          Use the email verified by your school and the one-time invitation code.
        </p>
        {!signedIn ? (
          <form onSubmit={start} className="space-y-3">
            <label className="block text-sm">
              Invitation code
              <input
                disabled={busy || signingOut}
                spellCheck={false}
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
              Invited email
              <input
                disabled={busy || signingOut}
                type="email"
                className={field}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setSent(false);
                  setOtp("");
                }}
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
            <p className="text-sm">Signed in as {email}</p>
            <label className="block text-sm">
              One-time school invitation code
              <input
                disabled={busy || signingOut}
                spellCheck={false}
                className={field}
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                minLength={64}
                maxLength={64}
                autoComplete="off"
              />
            </label>
            <button className={btn} disabled={busy || signingOut}>
              Activate family account
            </button>
            <button
              type="button"
              disabled={busy || signingOut}
              className="ml-2 text-sm underline disabled:opacity-50"
              onClick={() => void signOut()}
            >
              {signingOut ? "Signing out…" : "Use another account"}
            </button>
          </form>
        )}
        {sent && !signedIn && (
          <form onSubmit={verify} className="space-y-3 rounded-xl bg-slate-50 p-3">
            <p className="text-sm">
              Open the link in this browser and paste the school invitation code again. If the email contains
              a verification code instead, enter it here.
            </p>
            <label className="block text-sm">
              Email verification code
              <input
                disabled={busy || signingOut}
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
        <Link className="text-sm underline" href="/login">
          Return to sign in
        </Link>
      </section>
    </main>
  );
}
