const DEMO_PASSWORD = "classio-demo";

export const STAFF_DEMO_ACCOUNTS = {
  management: { label: "School Admin", email: "headteacher@sunrisepublic.edu", password: DEMO_PASSWORD },
  teacher: { label: "Teacher", email: "teacher@sunrisepublic.edu", password: DEMO_PASSWORD },
};

export const STUDENT_DEMO_ACCOUNTS = [
  { id: "CLASS-401", pupilId: "anaya", label: "Anaya (CLASS-401)", password: DEMO_PASSWORD },
  { id: "CLASS-402", pupilId: "p8", label: "Kabir (CLASS-402)", password: DEMO_PASSWORD },
];

export type StaffRole = keyof typeof STAFF_DEMO_ACCOUNTS;
export type AuthSession = { role: StaffRole } | { role: "student"; pupilId: string };

const sessionKey = "classio-demo-login-v1";
const legacySessionKey = "classio-auth-session-v1";

export function readAuthSession(): AuthSession | null {
  for (const getStorage of [() => window.sessionStorage, () => window.localStorage]) {
    try {
      const storage = getStorage();
      const value = JSON.parse(storage.getItem(sessionKey) ?? "null");
      if (value?.role === "management" || value?.role === "teacher") return { role: value.role };
      if (value?.role === "student" && STUDENT_DEMO_ACCOUNTS.some(student => student.pupilId === value.pupilId)) {
        return { role: "student", pupilId: value.pupilId };
      }
      const legacy = JSON.parse(storage.getItem(legacySessionKey) ?? "null");
      if ((legacy?.role === "management" || legacy?.role === "teacher") &&
        legacy.email === STAFF_DEMO_ACCOUNTS[legacy.role as StaffRole].email) {
        return { role: legacy.role };
      }
    } catch {}
  }
  return null;
}

export function clearAuthSession() {
  for (const getStorage of [() => window.sessionStorage, () => window.localStorage]) {
    try {
      const storage = getStorage();
      storage.removeItem(sessionKey);
      storage.removeItem(legacySessionKey);
    } catch {}
  }
}

export function writeAuthSession(session: AuthSession, remember: boolean) {
  clearAuthSession();
  const value = JSON.stringify(session);
  try {
    (remember ? window.localStorage : window.sessionStorage).setItem(sessionKey, value);
    return true;
  } catch {
    if (!remember) return false;
    try {
      window.sessionStorage.setItem(sessionKey, value);
      return true;
    } catch { return false; }
  }
}
