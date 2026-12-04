"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "../../lib/supabase/client";
import type { AuthenticatedStaffContext } from "../../lib/auth/server-auth";
import { useStaffLogout } from "../../lib/auth/useStaffLogout";
import {
  classifyMfaVerifyError,
  isValidTotpCode,
  selectMfaAction,
} from "../../lib/auth/mfa-helpers";

type MfaState =
  | { kind: "loading" }
  | { kind: "enroll"; factorId: string; qrCode: string; secret: string }
  | { kind: "challenge"; factorId: string }
  | { kind: "factor_unavailable"; message: string }
  | { kind: "error"; message: string };

export default function MfaClient({ staff }: { staff: AuthenticatedStaffContext }) {
  const router = useRouter();
  const { signOut, signingOut, logoutError } = useStaffLogout();
  const initializedRef = useRef(false);
  const [mfaState, setMfaState] = useState<MfaState>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadOrEnrollMfa = useCallback(async () => {
    setMfaState({ kind: "loading" });
    setError("");
    setCode("");

    const supabase = createSupabaseBrowserClient();
    const { data: factorsData, error: listError } = await supabase.auth.mfa.listFactors();

    if (listError) {
      setMfaState({ kind: "error", message: "Unable to load MFA factors. Please sign in again." });
      return;
    }

    const action = selectMfaAction(factorsData?.totp ?? []);
    if (action.kind === "challenge") {
      setMfaState({ kind: "challenge", factorId: action.factorId });
      return;
    }

    // Clean up abandoned/unverified TOTP factors before enrolling to prevent duplicates on reload.
    for (const staleId of action.staleUnverifiedIds) {
      await supabase.auth.mfa.unenroll({ factorId: staleId });
    }

    const { data: enrollData, error: enrollError } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Classio Admin (${staff.schoolCode})`,
    });

    if (enrollError || !enrollData?.totp) {
      setMfaState({
        kind: "error",
        message: enrollError?.message ?? "Unable to start TOTP MFA enrollment.",
      });
      return;
    }

    setMfaState({
      kind: "enroll",
      factorId: enrollData.id,
      qrCode: enrollData.totp.qr_code,
      secret: enrollData.totp.secret,
    });
  }, [staff.schoolCode]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void loadOrEnrollMfa();
  }, [loadOrEnrollMfa]);

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signingOut || submitting) return;
    if (mfaState.kind !== "enroll" && mfaState.kind !== "challenge") return;

    const trimmed = code.replace(/\s+/g, "");
    if (!isValidTotpCode(trimmed)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setSubmitting(true);
    setError("");
    const supabase = createSupabaseBrowserClient();

    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
      factorId: mfaState.factorId,
      code: trimmed,
    });

    if (verifyError) {
      setSubmitting(false);
      const classified = classifyMfaVerifyError(verifyError);
      if (classified.kind === "factor_unavailable") {
        setMfaState({ kind: "factor_unavailable", message: classified.message });
      } else {
        setError(classified.message);
      }
      return;
    }

    await supabase.auth.refreshSession();
    router.replace("/management");
    router.refresh();
  }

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
          <button
            type="button"
            onClick={signOut}
            disabled={submitting || signingOut}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] font-medium tracking-wider text-[#64748B] shadow-2xs transition hover:text-[#0F172A]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{signingOut ? "SIGNING OUT…" : "SIGN OUT"}</span>
          </button>
        </header>

        <main className="flex flex-1 items-center justify-center py-8" id="main" tabIndex={-1}>
          <section className="animate-fade-up w-full max-w-[440px] rounded-[28px] border border-white/95 bg-white p-6 sm:p-8 shadow-[0_20px_50px_-15px_rgba(30,27,75,0.1)]">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#DFD9FC] text-[#4338CA]">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-[22px] font-medium leading-tight tracking-[-0.03em] text-[#0F172A]">
                  Administrator MFA
                </h1>
                <p className="mt-0.5 text-[12.5px] text-[#64748B]">
                  {staff.schoolName} · {staff.fullName}
                </p>
              </div>
            </div>

            {logoutError && (
              <p role="alert" className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                {logoutError}
              </p>
            )}

            {mfaState.kind === "loading" && (
              <p className="mt-6 text-xs font-medium text-[#64748B]">
                Checking authenticator status…
              </p>
            )}

            {mfaState.kind === "factor_unavailable" && (
              <div className="mt-6 space-y-4">
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800" role="alert">
                  {mfaState.message}
                </div>
                <button
                  type="button"
                  onClick={() => void loadOrEnrollMfa()}
                  disabled={submitting || signingOut}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#18181B] px-5 py-3 text-sm font-medium text-white"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Restart Enrollment</span>
                </button>
              </div>
            )}

            {mfaState.kind === "error" && (
              <div className="mt-6 space-y-4">
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700" role="alert">
                  {mfaState.message}
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  disabled={submitting || signingOut}
                  className="w-full rounded-full bg-[#18181B] px-5 py-3 text-sm font-medium text-white"
                >
                  Return to Sign In
                </button>
              </div>
            )}

            {(mfaState.kind === "enroll" || mfaState.kind === "challenge") && (
              <form onSubmit={handleVerify} className="mt-5 space-y-4" noValidate>
                {mfaState.kind === "enroll" && (
                  <div className="rounded-2xl border border-slate-200/90 bg-[#FAFBFD] p-4 text-center">
                    <p className="text-xs font-medium text-[#334155]">
                      Scan this QR code with your authenticator app (Google Authenticator, 1Password, or Authy).
                    </p>
                    <div className="mt-3 flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mfaState.qrCode}
                        alt="TOTP MFA QR Code"
                        className="h-44 w-44 rounded-xl border border-slate-200 bg-white p-2"
                      />
                    </div>
                    <p className="mt-3 break-all text-[11px] font-mono text-[#64748B]">
                      Manual key: {mfaState.secret}
                    </p>
                  </div>
                )}

                {mfaState.kind === "challenge" && (
                  <p className="text-xs text-[#64748B]">
                    Enter the 6-digit verification code from your authenticator app to unlock School Administration.
                  </p>
                )}

                {error && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700" role="alert">
                    {error}
                  </div>
                )}

                <div>
                  <label htmlFor="mfa-code" className="block text-xs font-medium text-[#64748B]">
                    6-digit verification code
                  </label>
                  <input
                    id="mfa-code"
                    name="totp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(event) => {
                      setCode(event.target.value);
                      setError("");
                    }}
                    placeholder="123456"
                    required
                    className="mt-1.5 w-full rounded-2xl border border-slate-200/90 bg-[#FAFBFD] px-3.5 py-2.5 text-sm tracking-widest text-[#0F172A] focus:border-[#18181B] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || signingOut}
                  className="flex w-full items-center justify-between rounded-full bg-[#18181B] px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
                >
                  <span>{submitting ? "Verifying…" : "Verify & Continue"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
