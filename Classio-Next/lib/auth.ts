export type ClassioRole = "management" | "teacher";

export interface AuthSession {
  role: ClassioRole;
  email: string;
  name: string;
}

export const DEMO_ACCOUNTS: Record<
  ClassioRole,
  { label: string; name: string; email: string; password: string }
> = {
  management: {
    label: "School management",
      name: "Head teacher",
        email: "headteacher@sunrisepublic.edu",
          password: "classio-demo",
  },
  teacher: {
    label: "Teacher",
      name: "Class 4A Teacher",
        email: "teacher@sunrisepublic.edu",
          password: "classio-demo",
  },
};

const AUTH_STORAGE_KEY = "classio-auth-session-v1";

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      parsed &&
      (parsed.role === "management" || parsed.role === "teacher") &&
      typeof parsed.email === "string" &&
      parsed.email.trim().length > 0
    ) {
      return {
        role: parsed.role,
        email: parsed.email,
        name:
          typeof parsed.name === "string" && parsed.name.trim()
            ? parsed.name
            : DEMO_ACCOUNTS[parsed.role].name,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function readAuthSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    return (
      parseSession(window.sessionStorage.getItem(AUTH_STORAGE_KEY)) ??
      parseSession(window.localStorage.getItem(AUTH_STORAGE_KEY))
    );
  } catch {
    return null;
  }
}

export function writeAuthSession(session: AuthSession, remember: boolean): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(session);
  try {
    window.sessionStorage.setItem(AUTH_STORAGE_KEY, serialized);
    if (remember) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, serialized);
    } else {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
