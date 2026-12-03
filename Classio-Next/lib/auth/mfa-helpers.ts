export interface MfaFactorSummary {
  id: string;
  status: string;
}

export type MfaInitAction =
  | { kind: "challenge"; factorId: string }
  | { kind: "enroll"; staleUnverifiedIds: string[] };

/**
 * Selects the next MFA action from existing TOTP factors.
 * Never unenrolls verified factors.
 */
export function selectMfaAction(totpFactors: MfaFactorSummary[]): MfaInitAction {
  const verified = totpFactors.find((factor) => factor.status === "verified");
  if (verified) {
    return { kind: "challenge", factorId: verified.id };
  }
  const staleUnverifiedIds = totpFactors
    .filter((factor) => factor.status !== "verified")
    .map((factor) => factor.id);
  return { kind: "enroll", staleUnverifiedIds };
}

export function isValidTotpCode(input: string): boolean {
  return /^\d{6}$/.test(input.replace(/\s+/g, ""));
}

export function classifyMfaVerifyError(error: {
  status?: number;
  code?: string;
  message?: string;
}): { kind: "factor_unavailable" | "invalid_code"; message: string } {
  const msg = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toLowerCase();
  if (
    error.status === 404 ||
    code.includes("mfa_factor_not_found") ||
    msg.includes("factor not found") ||
    msg.includes("factor") && msg.includes("not found")
  ) {
    return {
      kind: "factor_unavailable",
      message:
        "This enrollment factor is no longer available (it may have been replaced in another tab). Please restart enrollment.",
    };
  }
  return {
    kind: "invalid_code",
    message: "Invalid or expired verification code. Please try again.",
  };
}
