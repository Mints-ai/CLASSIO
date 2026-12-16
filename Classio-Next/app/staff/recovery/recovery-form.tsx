"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

type Step = "loading" | "request" | "requested" | "mfa" | "password" | "signout" | "complete" | "uncertain";

const field = "mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm focus-visible:outline-2 focus-visible:outline-indigo-600";
const button = "w-full rounded-full bg-indigo-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
const invalid = "This recovery link is invalid, expired or already used. Request a new link and open it in the browser you used to request it.";

async function action(input: Record<string, string>) {
  const response = await fetch("/staff/recovery/action", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), cache: "no-store",
  });
  return (await response.json() as { status: string }).status;
}

export default function RecoveryForm({ invalidLink }: { invalidLink: boolean }) {
  const [step, setStep] = useState<Step>(invalidLink ? "request" : "loading");
  const [error, setError] = useState(invalidLink ? invalid : "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (invalidLink) return;
    let current = true;
    void action({ action: "status" }).then(status => {
      if (!current) return;
      if (status === "signout_uncertain") {
        setStep("signout");
        setError("The password change could not be confirmed. Retry sign-out before continuing.");
      } else setStep(status === "mfa" || status === "password" || status === "signout" || status === "complete" || status === "uncertain" ? status : "request");
    }).catch(() => {
      if (current) setStep("request");
    });
    return () => { current = false; };
  }, [invalidLink]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const value = (key: string) => String(values.get(key) ?? "");
    const password = value("password");
    const confirmation = value("confirmation");
    if (step === "password" && password !== confirmation) {
      setError("The two passwords must match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const status = await action(step === "request" ? { action: "request", email: value("email") }
        : step === "mfa" ? { action: "mfa", code: value("code").trim() }
        : step === "signout" ? { action: "signout" } : { action: "reset", password, confirmation });
      if (status === "requested" || status === "password" || status === "complete" || status === "uncertain") setStep(status);
      else if (status === "signout" || status === "signout_uncertain") {
        setStep("signout");
        setError(status === "signout" ? "Your password changed. Retry sign-out before signing in again."
          : "The password change could not be confirmed. Retry sign-out before continuing.");
      } else if (status === "mfa") setStep("mfa");
      else if (status === "invalid") {
        setStep("request");
        setError(invalid);
      } else if (status === "mfa_invalid") setError("That code could not be verified. Try the current code from your authenticator.");
      else if (status === "password_rejected") setError("That password does not meet the school's password requirements. Choose a different password.");
      else if (status === "provider_policy") setError("Your school's authentication policy requires further verification. Contact school support.");
      else setError("Unable to complete this step. Try again or contact school support.");
    } catch {
      setError("Unable to complete this step. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900">
      <section aria-labelledby="recovery-heading" className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow">
        <h1 id="recovery-heading" className="text-2xl font-semibold">Staff password recovery</h1>
        {step === "loading" && <p role="status">Checking your recovery session…</p>}
        {step === "requested" && (
          <p role="status" className="text-sm">If this account is eligible, we’ll send a recovery link. Open it in this browser.</p>
        )}
        {step === "complete" && <p role="status" className="text-sm">Password changed. Sign in again with your new password.</p>}
        {step === "uncertain" && <p role="status" className="text-sm">You’re signed out. We could not confirm the password change. Try signing in or request a new link.</p>}
        {(step === "request" || step === "mfa" || step === "password" || step === "signout") && (
          <form key={step} onSubmit={submit} className="space-y-3">
            {step === "request" && <label className="block text-sm">School email
              <input name="email" type="email" autoComplete="email" required maxLength={254} className={field} />
            </label>}
            {step === "mfa" && <>
              <p className="text-sm">Use the verified authenticator for your account. If you lost it, contact school support for assisted recovery.</p>
              <label className="block text-sm">Authenticator code
                <input name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} className={field} />
              </label>
            </>}
            {step === "password" && <>
              <label className="block text-sm">New password
                <input name="password" type="password" autoComplete="new-password" required maxLength={256} className={field} />
              </label>
              <label className="block text-sm">Confirm password
                <input name="confirmation" type="password" autoComplete="new-password" required maxLength={256} className={field} />
              </label>
            </>}
            <button type="submit" disabled={busy} className={button}>
              {busy ? "Please wait…" : { request: "Send recovery link", mfa: "Verify authenticator", password: "Reset password", signout: "Retry sign-out" }[step]}
            </button>
          </form>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {step !== "signout" && <Link href="/login" className="block text-sm underline">Return to sign in</Link>}
      </section>
    </main>
  );
}
