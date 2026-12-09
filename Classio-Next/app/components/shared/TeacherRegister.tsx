"use client";

import type { ReactNode } from "react";

export type PupilAttendance = "Present" | "Not marked" | "Absent";
const statuses: PupilAttendance[] = ["Present", "Not marked", "Absent"];
const statusTone: Record<PupilAttendance, string> = {
  Present: "bg-emerald-600 text-white",
  "Not marked": "bg-[#18181B] text-white",
  Absent: "bg-rose-600 text-white",
};

export function TeacherRegister({
  dateLabel, classes, classId, onClassChange, pupils, onStatusChange,
  dateControl, actions, feedback, draft, draftMarks, extraFooter, disabled = false,
  emptyMessage = "No pupils in this register.",
}: {
  dateLabel: string;
  classes: { id: string; label: string; primary?: boolean }[];
  classId: string;
  onClassChange: (id: string) => void;
  pupils: { id: string; name: string; subtitle: string; status: PupilAttendance }[];
  onStatusChange: (id: string, status: PupilAttendance) => void;
  dateControl?: ReactNode;
  actions?: ReactNode;
  feedback?: ReactNode;
  draft?: { id: string; status: PupilAttendance } | null;
  draftMarks?: Record<string, PupilAttendance>;
  extraFooter?: ReactNode;
  disabled?: boolean;
  emptyMessage?: string;
}) {
  const effectiveStatus = (pupil: { id: string; status: PupilAttendance }) =>
    draftMarks?.[pupil.id] ?? (draft?.id === pupil.id ? draft.status : pupil.status);
  const marked = pupils.filter((pupil) => effectiveStatus(pupil) !== "Not marked").length;
  return (
    <section className="classio-scroll min-h-0 overflow-y-auto rounded-[24px] border border-white/95 bg-white p-6 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] lg:col-span-7 dark:border-white/10 dark:bg-[#181A2A]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-medium text-[#0F172A] dark:text-white">Class Register · {dateLabel}</h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Choose a class to mark attendance · {marked}/{pupils.length} marked
          </p>
        </div>
        {dateControl}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Choose class for attendance">
        {classes.map((item) => {
          const active = classId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onClassChange(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? "bg-[#18181B] text-white shadow-xs dark:bg-white dark:text-[#18181B]"
                  : "border border-slate-200 bg-[#FAFBFD] text-[#475569] hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
              }`}
            >
              <span>{item.label}</span>
              {item.primary && (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  active
                    ? "bg-emerald-400/20 text-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-700"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                }`}>
                  My class
                </span>
              )}
            </button>
          );
        })}
      </div>

      {feedback}
      <div className="mt-4 space-y-2.5">
        {!pupils.length && <p className="text-sm text-slate-600 dark:text-slate-300">{emptyMessage}</p>}
        {pupils.map((pupil) => {
          const pending = draftMarks?.[pupil.id] !== undefined && draftMarks[pupil.id] !== pupil.status
            ? draftMarks[pupil.id]
            : draft?.id === pupil.id
            ? draft.status
            : null;
          return (
            <div key={pupil.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAFBFD] p-3.5 dark:bg-white/5">
              <div>
                <p className="text-sm font-medium text-[#0F172A] dark:text-white">{pupil.name}</p>
                <p className="text-xs text-[#94A3B8]">{pupil.subtitle}</p>
                {pending && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Saved: {pupil.status} · Pending: {pending}</p>}
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Attendance for ${pupil.name}`}>
                {statuses.map((status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={(pending ?? pupil.status) === status}
                    disabled={disabled}
                    onClick={() => onStatusChange(pupil.id, status)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      (pending ?? pupil.status) === status
                        ? statusTone[status]
                        : "bg-white text-[#64748B] hover:bg-slate-100 dark:bg-white/10 dark:text-slate-300"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {actions}
      {extraFooter}
    </section>
  );
}
