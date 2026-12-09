"use client";

import { useRef, useState, useTransition } from "react";
import type { AcademicResult } from "../../../lib/academics/live-academics";
import { schoolAttendanceDate } from "../../../lib/academics/attendance-date";
import type { LiveOperations } from "../../../lib/academics/live-operations";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";
import type { AttendanceStatus } from "../../../lib/types/database";
import { TeacherRegister, type PupilAttendance } from "./TeacherRegister";

const toDisplay: Record<AttendanceStatus, PupilAttendance> = {
  present: "Present", absent: "Absent", not_marked: "Not marked",
};
const toDatabase: Record<PupilAttendance, AttendanceStatus> = {
  Present: "present", Absent: "absent", "Not marked": "not_marked",
};
const button = "rounded-full border border-slate-200 px-4 py-2 text-sm disabled:opacity-50 dark:border-white/15";

export function LiveTeacherRegister({ operations, academics, schoolId, onRefresh, signingOut }: {
  operations: LiveOperations;
  academics: AcademicResult;
  schoolId: string;
  onRefresh: () => void;
  signingOut: boolean;
}) {
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ id: string; status: PupilAttendance; classId: string; date: string } | null>(null);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [refreshing, startRefresh] = useTransition();
  const classes = academics.status === "ready" && academics.data.year ? academics.data.classes : [];
  const schoolDay = operations.status === "ready" ? operations.today : "";
  const date = selectedDate ?? schoolDay;
  const currentClass = classes.find((item) => item.id === selectedClass) ?? classes[0];
  const canRead = operations.status === "ready" && academics.status === "ready" && date === schoolDay;
  const pupils = canRead && currentClass ? currentClass.pupils.map((pupil) => ({
    id: pupil.enrollmentId,
    name: pupil.full_name,
    subtitle: `Roll no. ${pupil.rollNumber}`,
    status: toDisplay[operations.attendance[pupil.enrollmentId] ?? "not_marked"],
  })) : [];
  const pending = draft && draft.classId === currentClass?.id && draft.date === date
    && pupils.some((pupil) => pupil.id === draft.id && pupil.status !== draft.status) ? draft : null;
  // Retire a draft whose roster or school-day snapshot no longer permits it.
  if (draft && !pending) setDraft(null);
  const busy = saving || refreshing || signingOut;

  function refresh() {
    if (!signingOut && !refreshing && !savingRef.current) startRefresh(onRefresh);
  }

  async function save() {
    if (!pending || busy || savingRef.current) return;
    if (date !== schoolAttendanceDate()) {
      setDraft(null);
      setSelectedDate(null);
      setFeedback({ error: true, text: "The school date changed. Check the refreshed register before saving." });
      refresh();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setFeedback(null);
    try {
      const { data, error } = await createSupabaseBrowserClient().rpc("record_pupil_attendance", {
        p_school_id: schoolId,
        p_enrollment_id: pending.id,
        p_status: toDatabase[pending.status],
      });
      if (error || data !== true) {
        const text = error?.code === "42501"
          ? "Attendance access has changed. Refresh the register before trying again."
          : "Attendance was not confirmed. Refresh to check the saved status, or try again.";
        setFeedback({ error: true, text });
        return;
      }
      setDraft(null);
      setFeedback({ error: false, text: "Attendance saved. Check the status in the refreshed register." });
      startRefresh(onRefresh);
    } catch {
      setFeedback({ error: true, text: "Attendance was not confirmed. Refresh to check the saved status, or try again." });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const emptyMessage = operations.status !== "ready" || academics.status !== "ready"
    ? "The live register could not be loaded. Try Refresh."
    : !academics.data.year ? "No current academic year is configured."
    : !classes.length ? "You have no assigned classes in the current academic year."
    : !canRead ? "The live teacher register is available only for today in India time."
    : "No active enrolled pupils in this class.";

  return (
    <TeacherRegister
      dateLabel={date || "Live attendance"}
      classes={classes.map((item) => ({
        id: item.id, label: item.name, primary: item.teachers.some((teacher) => teacher.primary),
      }))}
      classId={currentClass?.id ?? ""}
      onClassChange={(id) => { setSelectedClass(id); setDraft(null); setFeedback(null); }}
      pupils={pupils}
      draft={pending}
      disabled={busy}
      emptyMessage={emptyMessage}
      onStatusChange={(id, status) => {
        if (!currentClass || busy) return;
        const pupil = pupils.find((item) => item.id === id);
        if (!pupil) return;
        setFeedback(null);
        setDraft(pupil.status === status ? null : { id, status, classId: currentClass.id, date });
      }}
      dateControl={<label className="text-xs text-slate-600 dark:text-slate-300">
        School date
        <input type="date" value={date} disabled={busy || !schoolDay}
          className="ml-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-white/15 dark:bg-[#181A2A]"
          onChange={(event) => { setSelectedDate(event.target.value); setDraft(null); setFeedback(null); }}
        />
        <span className="mt-1 block">Live marking is available for today (India time).</span>
      </label>}
      feedback={feedback && <p
        className={`mt-3 text-sm ${feedback.error ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300"}`}
        role={feedback.error ? "alert" : "status"}
      >{feedback.text}</p>}
      actions={<div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={button} disabled={busy} onClick={refresh}>{refreshing ? "Refreshing…" : "Refresh"}</button>
        <button type="button" disabled={busy || !pending} onClick={() => void save()}
          className="rounded-full bg-[#18181B] px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-[#18181B]">
          {saving ? "Saving…" : "Save attendance"}
        </button>
      </div>}
    />
  );
}
