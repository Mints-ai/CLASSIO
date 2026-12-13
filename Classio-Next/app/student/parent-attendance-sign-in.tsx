"use client";

import { useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "../../lib/supabase/client";

export default function ParentAttendanceSignIn() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"idle" | "sent" | "failed">("idle");

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!email) return;
    setBusy(true);
    setStatus("idle");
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

  return <main className="mx-auto max-w-md p-6">
    <h1 className="text-2xl font-semibold">Parent attendance</h1>
    <form className="mt-4 space-y-3" onSubmit={sendLink}>
      <label className="block text-sm">School-verified email
        <input name="email" type="email" required autoComplete="email" className="mt-1 block w-full rounded-xl border p-2" />
      </label>
      <button type="submit" disabled={busy} className="rounded-full bg-indigo-700 px-4 py-2 text-sm text-white disabled:opacity-50">
        {busy ? "Sending…" : "Send sign-in link"}
      </button>
      {status === "sent" && <p role="status">If your account is enabled, check your email for a sign-in link.</p>}
      {status === "failed" && <p role="alert">Unable to send the sign-in link. Try again later.</p>}
    </form>
  </main>;
}
