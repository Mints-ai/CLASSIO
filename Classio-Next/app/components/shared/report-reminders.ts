"use client";

import { useMemo, useSyncExternalStore } from "react";

export const REPORT_TEACHER = "Ms. Meera Joseph";

type ReportReminder = { id: string; teacher: string; title: string };
const KEY = "classio-report-reminders-v1";
const EVENT = "classio-report-reminders-changed";

function read() {
  try {
    return window.localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function parse(raw: string): ReportReminder[] {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function subscribe(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === KEY || event.key === null) notify();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(EVENT, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(EVENT, notify);
  };
}

export function useReportReminders() {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  return useMemo(() => parse(raw), [raw]);
}

export function sendReportReminder(reminder: ReportReminder) {
  try {
    const items = parse(read());
    if (!items.some((item) => item.id === reminder.id)) {
      window.localStorage.setItem(KEY, JSON.stringify([reminder, ...items]));
    }
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(EVENT));
  return true;
}
