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
