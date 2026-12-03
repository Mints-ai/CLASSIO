"use client";

import { useEffect, useState } from "react";
import type { Admission } from "../management-dashboard/admissions-data";

export type SyncedEnrolment = { admission: Admission };
export type EnrolmentSyncState = "checking" | "connected" | "local_only" | "unavailable";
const endpoint = "/api/demo/enrolments";
const changed = "classio-enrolment-sync";

export async function saveSyncedEnrolment(admission: Admission, syncState: EnrolmentSyncState): Promise<EnrolmentSyncState> {
  if (syncState !== "connected") return syncState === "local_only" ? "local_only" : "unavailable";
  const { id, reference, name, grade, guardian, contact, received, status, pupilId, enrolmentTeacherId } = admission;
  try {
    const response = await fetch(endpoint, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ admission: { id, reference, name, grade, guardian, contact, received, status, pupilId, enrolmentTeacherId } }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401 || response.status === 404) return "local_only";
    if (!response.ok) return "unavailable";
    window.dispatchEvent(new Event(changed));
    return "connected";
  } catch {
    return "unavailable";
  }
}

// Revalidate when a role is opened, when a tab regains focus, and periodically
// while it is visible. A signed-in demo account shares its own completed
// enrolments; anonymous visitors remain browser-local.
export function useSyncedEnrolments() {
  const [state, setState] = useState<EnrolmentSyncState>("checking");
  const [records, setRecords] = useState<SyncedEnrolment[]>([]);
  useEffect(() => {
    let disposed = false;
    let loading = false;
    const load = async () => {
      if (disposed || loading) return;
      loading = true;
      try {
        const response = await fetch(endpoint, { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (disposed) return;
        if (response.status === 401 || response.status === 404) {
          setState("local_only"); setRecords([]); return;
        }
        if (!response.ok) { setState("unavailable"); return; }
        const result = await response.json();
        if (!disposed) {
          if (!Array.isArray(result.records)) { setState("unavailable"); return; }
          setState("connected");
          setRecords((prev) => JSON.stringify(prev) === JSON.stringify(result.records) ? prev : result.records);
        }
      } catch {
        if (!disposed) setState("unavailable");
      } finally { loading = false; }
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 5000);
    window.addEventListener("focus", load);
    window.addEventListener(changed, load);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener(changed, load);
    };
  }, []);
  return { state, records };
}
