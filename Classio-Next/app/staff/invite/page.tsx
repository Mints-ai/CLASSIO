"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStaffLogout } from "../../../lib/auth/useStaffLogout";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";
import { getAuthMode } from "../../../lib/supabase/config";

type Step = "loading" | "confirm" | "sign-in" | "password" | "activate" | "unavailable";
const invalid = "This invitation is unavailable. Check that you opened the latest email or contact your school administrator.";
const input = "mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm focus-visible:outline-2 focus-visible:outline-indigo-600";
const button = "w-full rounded-full bg-indigo-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

async function activationStep(ticket: string): Promise<Step> {
  const { data, error } = await createSupabaseBrowserClient().rpc("staff_invitation_activation_state", { p_token: ticket });
  if (error || !data) return "unavailable";
  return data === "password_required" ? "password" : "activate";
}

export default function StaffInvitePage() {
  const router = useRouter();
  const openedUrl = useRef<URL | null>(null);
  const [step, setStep] = useState<Step>("loading");
  const [ticket, setTicket] = useState("");
  const [proof, setProof] = useState("");
  const [type, setType] = useState<"invite" | "magiclink">("invite");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const live = getAuthMode() === "supabase";
  const { signOut, signingOut, logoutError } = useStaffLogout({
    onSuccess: () => {
      setSignedIn(false);
      setError("");
      setStep(proof ? "confirm" : "sign-in");
    },
  });

  useEffect(() => {
    let generation = 0;
    function readInvitation() {
      const current = ++generation;
      const visible = new URL(window.location.href);
      const url = visible.hash || visible.search ? visible : openedUrl.current ?? visible;
      openedUrl.current = url;
      const fragment = new URLSearchParams(url.hash.slice(1));
      const appToken = fragment.get("ticket") ?? url.searchParams.get("token") ?? "";
      const emailProof = fragment.get("proof") ?? "";
      setTicket(appToken);
      setProof(emailProof);
      setType(fragment.get("type") === "magiclink" ? "magiclink" : "invite");
      setEmail(url.searchParams.get("email") ?? "");
      setError("");
      if (visible.hash || visible.search) window.history.replaceState(null, "", visible.pathname);
      if (!live || !/^[0-9a-f]{64}$/.test(appToken)) {
        setStep("unavailable");
        return;
      }
      setStep("loading");
      void createSupabaseBrowserClient().auth.getUser().then(async ({ data }) => {
        const next = data.user ? await activationStep(appToken) : emailProof ? "confirm" : "sign-in";
        if (current === generation) {
          setSignedIn(Boolean(data.user));
          setStep(next);
        }
      }).catch(() => { if (current === generation) setStep("unavailable"); });
    }
    readInvitation();
    window.addEventListener("hashchange", readInvitation);
    return () => {
      generation++;
      window.removeEventListener("hashchange", readInvitation);
    };
  }, [live]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || signingOut) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const client = createSupabaseBrowserClient();
      if (step === "confirm") {
        const checked = await client.rpc("check_staff_invitation_confirmation", {
          p_token: ticket, p_proof: proof, p_type: type,
        });
        if (checked.error || !checked.data) {
          setError(invalid);
          return;
        }
        const result = await client.auth.verifyOtp({ token_hash: proof, type });
        if (result.error || !result.data.user) {
          setError(invalid);
          return;
        }
        setProof("");
        setSignedIn(true);
        setStep(await activationStep(ticket));
      } else if (step === "sign-in") {
        const result = await client.auth.signInWithPassword({ email: email.trim(), password: String(form.get("password") ?? "") });
        if (result.error || !result.data.user) {
          setError("Sign-in failed. Use the existing password for the invited email address.");
          return;
        }
        setSignedIn(true);
        setStep(await activationStep(ticket));
      } else if (step === "password") {
        const password = String(form.get("password") ?? "");
        if (password !== form.get("confirmation")) {
          setError("The two passwords must match.");
          return;
        }
        const current = await activationStep(ticket);
        if (current !== "password") {
          setStep(current);
          return;
        }
        const result = await client.auth.updateUser({ password });
        const next = await activationStep(ticket);
        if (result.error && next === "password") {
          setError(result.error.code === "weak_password"
            ? "That password does not meet the school's password requirements. Choose a stronger password."
            : "Could not save the password. Try again or reopen the invitation.");
          return;
        }
        setStep(next);
      } else if (step === "activate") {
        const result = await client.rpc("redeem_staff_invitation", { p_token: ticket });
        if (result.error || result.data?.status !== "active") {
          setError(invalid);
          return;
        }
        setTicket("");
        router.replace(result.data.staff_role === "school_admin" ? "/management" : "/teacher");
        router.refresh();
      }
    } catch {
      setError("Unable to complete this step right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900">
      <section aria-labelledby="invite-heading" className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow">
        <h1 id="invite-heading" className="text-2xl font-semibold">Activate your staff account</h1>
        {!live ? <p>Staff invitations are available in live mode.</p> : (
          <>
            {step === "loading" && <p role="status">Checking your invitation…</p>}
            {step === "unavailable" && <p role="status">{ticket ? invalid : "Open the invitation email from your school to get started."}</p>}
            {["confirm", "sign-in", "password", "activate"].includes(step) && (
              <form key={step} className="space-y-3" onSubmit={submit}>
                {step === "confirm" && <p className="text-sm">Confirm that you want to verify your invited school email address.</p>}
                {step === "sign-in" && (
                  <>
                    <p className="text-sm">Sign in with your existing account to accept this invitation.</p>
                    <label className="block text-sm">School email
                      <input className={input} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="username" />
                    </label>
                  </>
                )}
                {step === "password" && <p className="text-sm">Email verified. Create a password to use for future sign-ins.</p>}
                {(step === "password" || step === "sign-in") && (
                  <label className="block text-sm">{step === "password" ? "New password" : "Password"}
                    <input className={input} name="password" type="password" required maxLength={256} autoComplete={step === "password" ? "new-password" : "current-password"} />
                  </label>
                )}
                {step === "password" && (
                  <label className="block text-sm">Confirm password
                    <input className={input} name="confirmation" type="password" required maxLength={256} autoComplete="new-password" />
                  </label>
                )}
                {step === "activate" && <p className="text-sm">Accept the invitation to open your staff dashboard. Administrators complete MFA before accessing Management.</p>}
                <button className={button} disabled={busy || signingOut}>
                  {busy ? "Please wait…" : {
                    confirm: "Verify my email", "sign-in": "Sign in", password: "Save password", activate: "Accept invitation",
                  }[step as "confirm" | "sign-in" | "password" | "activate"]}
                </button>
              </form>
            )}
            {signedIn && (
              <button type="button" disabled={busy || signingOut} className="text-sm underline" onClick={() => void signOut()}>
                {signingOut ? "Signing out…" : "Use another account"}
              </button>
            )}
            {(logoutError || error) && <p role="alert" className="text-sm text-red-700">{logoutError ?? error}</p>}
          </>
        )}
        <Link className="block text-sm underline" href="/login">Return to sign in</Link>
      </section>
    </main>
  );
}
