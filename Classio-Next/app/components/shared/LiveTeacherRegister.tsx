"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { AcademicResult } from "../../../lib/academics/live-academics";
import { schoolAttendanceDate } from "../../../lib/academics/attendance-date";
import type { LiveOperations } from "../../../lib/academics/live-operations";
import type { AttendanceCorrection, AttendanceStatus } from "../../../lib/types/database";
import { TeacherRegister, type PupilAttendance } from "./TeacherRegister";

const toDisplay: Record<AttendanceStatus, PupilAttendance> = {
  present: "Present",
  absent: "Absent",
  not_marked: "Not marked",
};
const toDatabase: Record<PupilAttendance, AttendanceStatus> = {
  Present: "present",
  Absent: "absent",
  "Not marked": "not_marked",
};
const button = "rounded-full border border-slate-200 px-4 py-2 text-sm disabled:opacity-50 dark:border-white/15";

type RegisterApiState = {
  version: number;
  conflict?: boolean;
  marks: Record<string, AttendanceStatus>;
  draft: {
    marks: { enrollment_id: string; status: AttendanceStatus }[];
    base_version: number;
    conflict?: boolean;
    updated_at: string;
  } | null;
  corrections: AttendanceCorrection[];
};

export function LiveTeacherRegister({
  operations,
  academics,
  schoolId,
  initialClassId = "",
  onRefresh,
  signingOut,
}: {
  operations: LiveOperations;
  academics: AcademicResult;
  schoolId: string;
  initialClassId?: string;
  onRefresh: () => void;
  signingOut: boolean;
}) {
  const [selectedClass, setSelectedClass] = useState(initialClassId);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [draftMarks, setDraftMarks] = useState<Record<string, PupilAttendance>>({});
  const [reason, setReason] = useState("");
  const [registerState, setRegisterState] = useState<RegisterApiState | null>(null);
  const [stateEpoch, setStateEpoch] = useState(0);
  const [reconcileRequired, setReconcileRequired] = useState(false);
  const [draftOriginVersion, setDraftOriginVersion] = useState<number | null>(null);
  const [requestId, setRequestId] = useState("");
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const hasLocalEditsRef = useRef(false);
  const loadedContextRef = useRef("");
  const localOriginVersionRef = useRef<number | null>(null);
  const [refreshing, startRefresh] = useTransition();

  const classes = academics.status === "ready" && academics.data.year ? academics.data.classes : [];
  const schoolDay = operations.status === "ready" ? operations.today : "";
  const date = selectedDate ?? schoolDay;
  const currentClass = classes.find((item) => item.id === selectedClass) ?? classes[0];
  const canRead = operations.status === "ready" && academics.status === "ready" && date === schoolDay;
  const currentClassId = currentClass?.id ?? "";
  const contextKey = canRead && currentClassId && date ? `${currentClassId}|${date}` : "";

  useEffect(() => {
    if (!contextKey) {
      loadedContextRef.current = "";
      hasLocalEditsRef.current = false;
      localOriginVersionRef.current = null;
      setRegisterState(null);
      setReconcileRequired(false);
      setDraftOriginVersion(null);
      return;
    }
    let ignore = false;
    void fetch(`/api/v1/attendance?classId=${encodeURIComponent(currentClassId)}&date=${encodeURIComponent(date)}`)
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as RegisterApiState;
      })
      .then((data) => {
        if (ignore || !data) return;
        const version = Number(data.version ?? 0);
        const contextChanged = loadedContextRef.current !== contextKey;
        loadedContextRef.current = contextKey;

        const serverDraftBase = data.draft ? Number(data.draft.base_version) : null;
        const keepNewerLocalEdits = !contextChanged && hasLocalEditsRef.current;

        let effectiveOrigin = serverDraftBase;
        if (keepNewerLocalEdits) {
          if (localOriginVersionRef.current !== null && effectiveOrigin !== null) {
            effectiveOrigin = Math.min(effectiveOrigin, localOriginVersionRef.current);
          } else {
            effectiveOrigin = effectiveOrigin ?? localOriginVersionRef.current;
          }
        } else {
          hasLocalEditsRef.current = false;
          effectiveOrigin = serverDraftBase;
          if (data.draft?.marks?.length) {
            const restored: Record<string, PupilAttendance> = {};
            for (const item of data.draft.marks) {
              restored[item.enrollment_id] = toDisplay[item.status] ?? "Not marked";
            }
            setDraftMarks(restored);
          } else {
            setDraftMarks({});
          }
        }

        localOriginVersionRef.current = effectiveOrigin;
        setDraftOriginVersion(effectiveOrigin);

        const draftConflict = Boolean(
          data.conflict ||
            data.draft?.conflict ||
            (data.draft && Number(data.draft.base_version) < version) ||
            (keepNewerLocalEdits && effectiveOrigin !== null && effectiveOrigin < version)
        );
        setRegisterState({
          version,
          conflict: draftConflict,
          marks: data.marks ?? {},
          draft: data.draft ? { ...data.draft, conflict: draftConflict } : null,
          corrections: Array.isArray(data.corrections) ? data.corrections : [],
        });
        setReconcileRequired(draftConflict);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [contextKey, currentClassId, date, operations, stateEpoch]);

  const savedMarksSource = registerState?.marks ?? (operations.status === "ready" ? operations.attendance : {});
  const pupils = canRead && currentClass
    ? currentClass.pupils.map((pupil) => ({
        id: pupil.enrollmentId,
        name: pupil.full_name,
        subtitle: `Roll no. ${pupil.rollNumber}`,
        status: toDisplay[savedMarksSource[pupil.enrollmentId] ?? "not_marked"],
      }))
    : [];

  const activeDraftEntries = Object.entries(draftMarks).filter(([id, status]) => {
    const pupil = pupils.find((p) => p.id === id);
    return pupil && pupil.status !== status;
  });
  const hasPendingChanges = activeDraftEntries.length > 0;
  const firstPending = activeDraftEntries[0] ? { id: activeDraftEntries[0][0], status: activeDraftEntries[0][1] } : null;
  const busy = saving || refreshing || signingOut;

  function refresh() {
    if (!signingOut && !refreshing && !savingRef.current) {
      setStateEpoch((v) => v + 1);
      startRefresh(onRefresh);
    }
  }

  function buildDraftMarksPayload() {
    return pupils.map((p) => ({
      enrollment_id: p.id,
      status: toDatabase[draftMarks[p.id] ?? p.status],
    }));
  }

  async function saveDraft() {
    if (!currentClass || !hasPendingChanges || busy || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setFeedback(null);
    try {
      const marks = buildDraftMarksPayload();
      const baseVersion =
        registerState?.draft?.base_version ?? localOriginVersionRef.current ?? registerState?.version ?? 0;
      const res = await fetch("/api/v1/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_draft",
          schoolId,
          classId: currentClass.id,
          date,
          baseVersion,
          marks,
        }),
      });
      if (!res.ok) {
        if (res.status === 409) {
          setReconcileRequired(true);
          setStateEpoch((v) => v + 1);
          setFeedback({
            error: true,
            text: "Register changed on the server; your newer edits stay on screen. Reconcile or discard before saving.",
          });
          return;
        }
        setFeedback({ error: true, text: "Draft could not be saved on the server. Your edits stay on screen." });
        return;
      }
      hasLocalEditsRef.current = false;
      localOriginVersionRef.current = baseVersion;
      setDraftOriginVersion(baseVersion);
      setStateEpoch((v) => v + 1);
      setFeedback({ error: false, text: "Draft retained on server. Save the full register to publish." });
    } catch {
      setFeedback({ error: true, text: "Draft could not be saved on the server. Your edits stay on screen." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function reconcileDraft() {
    if (!currentClass || busy || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setFeedback(null);
    try {
      const marks = buildDraftMarksPayload();
      const targetVersion = registerState?.version ?? 0;
      const res = await fetch("/api/v1/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reconcile_draft",
          schoolId,
          classId: currentClass.id,
          date,
          baseVersion: targetVersion,
          marks,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setStateEpoch((v) => v + 1);
        setFeedback({
          error: true,
          text: payload.error || "Register changed again while reconciling. Review the refreshed version and reconcile again.",
        });
        return;
      }
      hasLocalEditsRef.current = false;
      localOriginVersionRef.current = targetVersion;
      setDraftOriginVersion(targetVersion);
      setReconcileRequired(false);
      setRequestId(crypto.randomUUID());
      setStateEpoch((v) => v + 1);
      setFeedback({
        error: false,
        text: `Draft reconciled with register v${targetVersion}. Review marks and click Save attendance to publish.`,
      });
    } catch {
      setFeedback({ error: true, text: "Could not reconcile draft. Try refreshing." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function discardDraft() {
    if (!currentClass || busy || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "discard_draft",
          schoolId,
          classId: currentClass.id,
          date,
        }),
      });
      if (!res.ok) {
        setFeedback({ error: true, text: "Could not discard the retained draft." });
        return;
      }
      hasLocalEditsRef.current = false;
      localOriginVersionRef.current = null;
      setDraftOriginVersion(null);
      setDraftMarks({});
      setReason("");
      setRequestId("");
      setReconcileRequired(false);
      setStateEpoch((v) => v + 1);
      setFeedback({ error: false, text: "Draft discarded. Showing latest saved server register." });
      startRefresh(onRefresh);
    } catch {
      setFeedback({ error: true, text: "Could not discard the retained draft." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function save() {
    if (!currentClass || !hasPendingChanges || busy || savingRef.current) return;
    if (date !== schoolAttendanceDate()) {
      hasLocalEditsRef.current = false;
      localOriginVersionRef.current = null;
      setDraftOriginVersion(null);
      setDraftMarks({});
      setSelectedDate(null);
      setReconcileRequired(false);
      setFeedback({ error: true, text: "The school date changed. Check the refreshed register before saving." });
      refresh();
      return;
    }
    if (reconcileRequired) return;
    savingRef.current = true;
    setSaving(true);
    setFeedback(null);
    const activeReqId = requestId || crypto.randomUUID();
    if (!requestId) setRequestId(activeReqId);

    try {
      const entries = buildDraftMarksPayload();
      const expectedVersion = registerState?.version ?? 0;
      const res = await fetch("/api/v1/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_register",
          schoolId,
          classId: currentClass.id,
          date,
          expectedVersion,
          entries,
          requestId: activeReqId,
          reason: reason.trim(),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string; version?: number; correction_count?: number };
      if (!res.ok) {
        if (res.status === 409) {
          const originVer =
            registerState?.draft?.base_version ?? localOriginVersionRef.current ?? expectedVersion;
          localOriginVersionRef.current = originVer;
          setDraftOriginVersion(originVer);
          await fetch("/api/v1/attendance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "save_draft",
              schoolId,
              classId: currentClass.id,
              date,
              baseVersion: originVer,
              marks: entries,
            }),
          }).catch(() => {});
          setReconcileRequired(true);
          setStateEpoch((v) => v + 1);
        }
        const text =
          res.status === 409
            ? "Register changed by another update. Latest server marks were loaded and your draft was retained at its original version — reconcile or discard your draft before saving."
            : res.status === 403
            ? "Attendance access has changed. Refresh the register before trying again."
            : payload.error || "Attendance was not confirmed. Refresh to check the saved status, or try again.";
        setFeedback({ error: true, text });
        return;
      }
      hasLocalEditsRef.current = false;
      localOriginVersionRef.current = null;
      setDraftOriginVersion(null);
      setDraftMarks({});
      setReason("");
      setRequestId("");
      setReconcileRequired(false);
      setStateEpoch((v) => v + 1);
      setFeedback({
        error: false,
        text: `Full register saved atomically (v${payload.version ?? expectedVersion + 1}).`,
      });
      startRefresh(onRefresh);
    } catch {
      setFeedback({ error: true, text: "Attendance was not confirmed. Refresh to check the saved status, or try again." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const emptyMessage =
    operations.status !== "ready" || academics.status !== "ready"
      ? "The live register could not be loaded. Try Refresh."
      : !academics.data.year
      ? "No current academic year is configured."
      : !classes.length
      ? "You have no assigned classes in the current academic year."
      : !canRead
      ? "The live teacher register is available only for today in India time."
      : "No active enrolled pupils in this class.";

  const corrections = registerState?.corrections ?? [];

  return (
    <TeacherRegister
      dateLabel={`${date || "Live attendance"}${registerState ? ` · v${registerState.version}` : ""}`}
      classes={classes.map((item) => ({
        id: item.id,
        label: item.name,
        primary: item.teachers.some((teacher) => teacher.primary),
      }))}
      classId={currentClass?.id ?? ""}
      onClassChange={(id) => {
        hasLocalEditsRef.current = false;
        localOriginVersionRef.current = null;
        setDraftOriginVersion(null);
        setSelectedClass(id);
        setDraftMarks({});
        setReconcileRequired(false);
        setRequestId("");
        setFeedback(null);
      }}
      pupils={pupils}
      draft={firstPending}
      draftMarks={draftMarks}
      disabled={busy}
      emptyMessage={emptyMessage}
      onStatusChange={(id, status) => {
        if (!currentClass || busy) return;
        const pupil = pupils.find((item) => item.id === id);
        if (!pupil) return;
        hasLocalEditsRef.current = true;
        if (localOriginVersionRef.current === null) {
          const origin = registerState?.draft?.base_version ?? registerState?.version ?? 0;
          localOriginVersionRef.current = origin;
          setDraftOriginVersion(origin);
        }
        setFeedback(null);
        setRequestId(crypto.randomUUID());
        setDraftMarks((prev) => {
          const next = { ...prev };
          if (pupil.status === status) delete next[id];
          else next[id] = status;
          return next;
        });
      }}
      dateControl={
        <label className="text-xs text-slate-600 dark:text-slate-300">
          School date
          <input
            type="date"
            value={date}
            disabled={busy || !schoolDay}
            className="ml-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-white/15 dark:bg-[#181A2A]"
            onChange={(event) => {
              hasLocalEditsRef.current = false;
              localOriginVersionRef.current = null;
              setDraftOriginVersion(null);
              setSelectedDate(event.target.value);
              setDraftMarks({});
              setReconcileRequired(false);
              setRequestId("");
              setFeedback(null);
            }}
          />
          <span className="mt-1 block">Live marking is available for today (India time).</span>
        </label>
      }
      feedback={
        feedback && (
          <p
            className={`mt-3 text-sm ${
              feedback.error ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300"
            }`}
            role={feedback.error ? "alert" : "status"}
          >
            {feedback.text}
          </p>
        )
      }
      actions={
        <div className="mt-4 space-y-3">
          <>
            {reconcileRequired && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-100"
              >
                <p className="font-semibold">
                  Register conflict: draft started on v{registerState?.draft?.base_version ?? draftOriginVersion ?? 0}, server is now v
                  {registerState?.version ?? 0}.
                </p>
                <p className="mt-1">
                  Review the latest saved status badges above against your staged draft edits, then choose how to proceed before saving.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void reconcileDraft()}
                    className="rounded-full bg-amber-900 px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                  >
                    Reconcile &amp; keep my draft
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void discardDraft()}
                    className="rounded-full border border-amber-800/40 px-3.5 py-1.5 text-xs font-medium disabled:opacity-50"
                  >
                    Discard draft &amp; use server marks
                  </button>
                </div>
              </div>
            )}
            {hasPendingChanges && (
              <label className="block text-xs text-slate-600 dark:text-slate-300">
                Correction / change note (optional)
                <input
                  type="text"
                  maxLength={300}
                  value={reason}
                  disabled={busy}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Late arrival verified at gate"
                  className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-[#181A2A]"
                />
              </label>
            )}
          </>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={busy} onClick={refresh}>
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
            <button
              type="button"
              disabled={busy || !hasPendingChanges}
              onClick={() => void saveDraft()}
              className={button}
            >
              Save draft
            </button>
            <button
              type="button"
              disabled={busy || !hasPendingChanges || reconcileRequired}
              onClick={() => void save()}
              className="rounded-full bg-[#18181B] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-[#18181B]"
            >
              {saving ? "Saving…" : "Save attendance"}
            </button>
          </div>
        </div>
      }
      extraFooter={
        corrections.length > 0 ? (
          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-white/10">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Correction history</h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {corrections.slice(0, 10).map((c) => (
                <li key={c.id} className="flex flex-wrap justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
                  <span>
                    <strong>{c.pupil_name}</strong>: {c.previous_status ?? "unmarked"} → {c.new_status}
                    {c.reason ? ` (${c.reason})` : ""}
                  </span>
                  <span className="text-slate-500">
                    v{c.register_version} · {c.changed_by_name}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null
      }
    />
  );
}
