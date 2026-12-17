export type ClassioAuthMode = "demo" | "supabase";

export function isParentAttendanceEnabled() {
  return process.env.CLASSIO_PARENT_ATTENDANCE_ENABLED === "true";
}

export class AuthConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthConfigurationError";
  }
}

/**
 * Returns the explicitly configured authentication mode.
 * Fails closed if NEXT_PUBLIC_CLASSIO_AUTH_MODE is missing or invalid.
 */
export function getAuthMode(): ClassioAuthMode {
  const raw = process.env.NEXT_PUBLIC_CLASSIO_AUTH_MODE?.trim();
  if (raw === "demo" || raw === "supabase") {
    return raw;
  }
  throw new AuthConfigurationError(
    'NEXT_PUBLIC_CLASSIO_AUTH_MODE must be explicitly set to "demo" or "supabase".'
  );
}

export function isExplicitDemoMode(): boolean {
  try {
    return getAuthMode() === "demo";
  } catch {
    return false;
  }
}

export function getSupabasePublicConfig(): { url: string; publishableKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    throw new AuthConfigurationError(
      "Supabase configuration is incomplete. Both NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY are required."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new AuthConfigurationError("NEXT_PUBLIC_SUPABASE_URL must be a valid URL.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new AuthConfigurationError("NEXT_PUBLIC_SUPABASE_URL must use http or https.");
  }

  return { url, publishableKey };
}

export type FamilyModule = "attendance" | "learning" | "messages";

export function enabledFamilyModules(): FamilyModule[] {
  const modules: FamilyModule[] = [];
  if (isParentAttendanceEnabled()) modules.push("attendance");
  if (process.env.CLASSIO_FAMILY_LEARNING_ENABLED === "true") modules.push("learning");
  if (process.env.CLASSIO_FAMILY_MESSAGING_ENABLED === "true") modules.push("messages");
  return modules;
}

export function familyOnboardingEnabled() {
  return process.env.CLASSIO_FAMILY_ONBOARDING_ENABLED === "true" && enabledFamilyModules().length > 0;
}
