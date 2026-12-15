export interface SharedChatMessage {
  id: string;
  threadId: string;
  teacherId: string;
  sender: "student" | "teacher";
  author: string;
  text: string;
  timestamp: string;
}

export const SHARED_MESSAGES_KEY = "classio-shared-messages-v1";
export const SHARED_MESSAGES_EVENT = "classio-messages-updated";

export const DEMO_TEACHER_IDENTITY = {
  id: "meera",
  name: "Ms. Meera Joseph",
} as const;

export function resolveTeacherReplyIdentity(teacherId: string = DEMO_TEACHER_IDENTITY.id) {
  if (teacherId === DEMO_TEACHER_IDENTITY.id) {
    return { teacherId: DEMO_TEACHER_IDENTITY.id, author: DEMO_TEACHER_IDENTITY.name };
  }
  return { teacherId: DEMO_TEACHER_IDENTITY.id, author: DEMO_TEACHER_IDENTITY.name };
}

export function readSharedMessages(): SharedChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SHARED_MESSAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SharedChatMessage[]) : [];
  } catch {
    return [];
  }
}

export function appendSharedMessage(message: SharedChatMessage): void {
  if (typeof window === "undefined") return;
  try {
    const existing = readSharedMessages();
    if (existing.some((item) => item.id === message.id)) return;
    const next = [...existing, message];
    window.localStorage.setItem(SHARED_MESSAGES_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SHARED_MESSAGES_EVENT));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function clearSharedMessages(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SHARED_MESSAGES_KEY);
    window.dispatchEvent(new CustomEvent(SHARED_MESSAGES_EVENT));
  } catch {
    // Ignore storage errors.
  }
}

export function reconcileStudentMessages<T extends { id: string }>(
  seedMessages: readonly T[],
  currentMessages: readonly T[],
  sharedMessages: readonly SharedChatMessage[],
  threadId: string,
  mapShared: (message: SharedChatMessage) => T,
): T[] {
  const seedIds = new Set(seedMessages.map((m) => m.id));
  const preservedLocal = currentMessages.filter(
    (m) => seedIds.has(m.id) || (!m.id.startsWith("msg-") && !m.id.startsWith("tm-")),
  );
  const existingIds = new Set(preservedLocal.map((m) => m.id));
  const synced = sharedMessages
    .filter((m) => m.threadId === threadId && !existingIds.has(m.id))
    .map(mapShared);
  return [...preservedLocal, ...synced];
}

export function reconcileTeacherThreadMessages<T extends { id: string }>(
  seedMessages: readonly T[],
  sharedMessages: readonly SharedChatMessage[],
  threadId: string,
  teacherId: string,
  mapShared: (message: SharedChatMessage) => T,
): T[] {
  const existingIds = new Set(seedMessages.map((m) => m.id));
  const synced = sharedMessages
    .filter(
      (m) =>
        m.threadId === threadId &&
        m.teacherId === teacherId &&
        !existingIds.has(m.id),
    )
    .map(mapShared);
  return [...seedMessages, ...synced];
}
