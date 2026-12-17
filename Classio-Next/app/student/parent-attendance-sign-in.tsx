"use client";

import { useStaffLogout } from "../../lib/auth/useStaffLogout";
import { useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "../../lib/supabase/client";

export default function ParentAttendanceSignIn({
  onboarding,
  denied,
}: {
  onboarding?: boolean;
  denied?: boolean;
}) {
  const { signOut, signingOut, logoutError } = useStaffLogout();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"idle" | "sent" | "failed" | "invalid">("idle");

  const [recipient, setRecipient] = useState("");

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const token = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    setBusy(true);
    try {
      const { data, error } = await createSupabaseBrowserClient().auth.verifyOtp({
        email: recipient,
        token,
        type: "email",
      });
      if (error || !data.session) throw Error();
      window.location.replace("/student");
    } catch {
      setStatus("invalid");
    } finally {
      setBusy(false);
    }
  }

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!email) return;
    setBusy(true);
    setStatus("idle");
    setRecipient(email);
    try {
      const { error } = await createSupabaseBrowserClient().auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: new URL("/auth/callback?next=/student", window.location.origin).href,
        },
      });
      // Use the same response for unprovisioned emails and successful sends.
      setStatus(error && (!error.status || error.status >= 500) ? "failed" : "sent");
    } catch {
      setStatus("failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-2xl font-semibold">Family sign-in</h1>
      {onboarding && (
        <a href="/family/invite" className="my-4 block underline">
          Activate a school invitation
        </a>
      )}
      {denied ? (
        <div>
          <p role="alert">
            {logoutError || "No verified pupil access. Contact your school to check your account."}
          </p>
          <button className="mt-4 underline" disabled={signingOut} onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      ) : (
        <form className="mt-4 space-y-3" onSubmit={sendLink}>
          <label className="block text-sm">
            School-verified email
            <input
              name="email"
              type="email"
              disabled={busy}
              onChange={() => {
                setRecipient("");
                setStatus("idle");
              }}
              required
              autoComplete="email"
              className="mt-1 block w-full rounded-xl border p-2"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-indigo-700 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {busy ? "Sending…" : "Send sign-in email"}
          </button>
          {status === "sent" && (
            <p role="status">
              If your account is enabled, open the email link in this browser or enter the emailed code below.
            </p>
          )}
          {status === "failed" && <p role="alert">Unable to send the sign-in email. Try again later.</p>}
        </form>
      )}
      {!denied && recipient && (status === "sent" || status === "invalid") && (
        <form className="mt-4 space-y-3" onSubmit={verifyCode}>
          <label className="block text-sm">
            Email verification code
            <input
              name="code"
              required
              autoComplete="one-time-code"
              className="mt-1 block w-full rounded-xl border p-2"
            />
          </label>
          {status === "invalid" && <p role="alert">Check the code or request a new email.</p>}
          <button disabled={busy} className="underline">
            Verify code
          </button>
        </form>
      )}
    </main>
  );
}
