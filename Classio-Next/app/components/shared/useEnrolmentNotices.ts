"use client";

import { useMemo, useSyncExternalStore } from "react";
import { MANAGEMENT_STORAGE_KEY } from "./demo-pupil-records";
import { useSyncedEnrolments } from "./demo-enrolment-sync";
import { teacherEnrolmentNotices } from "../management-dashboard/admissions-data";

function read() {
  try {
    return window.localStorage.getItem(MANAGEMENT_STORAGE_KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === MANAGEMENT_STORAGE_KEY || event.key === null) notify();
  };
  const onDashboardChanged = (event: Event) => {
    if ((event as CustomEvent).detail === MANAGEMENT_STORAGE_KEY) notify();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("classio-dashboard-changed", onDashboardChanged);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("classio-dashboard-changed", onDashboardChanged);
  };
}

export function useEnrolmentNotices(teacherId: string) {
  const raw = useSyncExternalStore(subscribe, read, () => "{}");
  const { state, records } = useSyncedEnrolments();
  const notices = useMemo(() => {
    let local: ReturnType<typeof teacherEnrolmentNotices> = [];
    try { local = teacherEnrolmentNotices(JSON.parse(raw), teacherId); } catch {}
    const remote = teacherEnrolmentNotices({ admissions: records.map((r) => r.admission) }, teacherId);
    const map = new Map([...local, ...remote].map((item) => [item.id, item]));
    return [...map.values()].sort((a, b) => (b.enrolledAt ?? b.received).localeCompare(a.enrolledAt ?? a.received));
  }, [raw, teacherId, records]);
  return { notices, syncState: state };
}
