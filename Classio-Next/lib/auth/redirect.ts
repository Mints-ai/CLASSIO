import { enabledFamilyModules, familyOnboardingEnabled } from "../supabase/config";

const ALLOWED_INTERNAL_PREFIXES = ["/", "/login", "/mfa", "/management", "/teacher", "/staff/invite"] as const;

/**
 * Validates that a redirect target is a strict internal route from the allowlist.
 * Prevents open redirects, protocol-relative URLs (//evil.com), and backslash tricks.
 */
export function sanitizeInternalRedirect(
  target: string | null | undefined,
  fallback = "/"
): string {
  if (!target) return fallback;
  const trimmed = target.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "http://localhost");
  } catch {
    return fallback;
  }

  if (parsed.origin !== "http://localhost") {
    return fallback;
  }

  const isAllowed = ALLOWED_INTERNAL_PREFIXES.some(
    (prefix) =>
      parsed.pathname === prefix ||
      (prefix !== "/" && parsed.pathname.startsWith(`${prefix}/`))
  );

  if (trimmed === "/family/invite" && familyOnboardingEnabled()) return trimmed;
  if (!isAllowed && !(parsed.pathname === "/student" && enabledFamilyModules().length > 0)) {
    return fallback;
  }

  return `${parsed.pathname}${parsed.search}`;
}
