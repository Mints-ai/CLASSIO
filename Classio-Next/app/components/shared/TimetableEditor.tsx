"use client";

import { useRef, useState, type FormEvent } from "react";
import { CalendarDays, Plus } from "lucide-react";
import { SharedModalBackdrop } from "./BentoShell";
import type { SchoolPeriod } from "./school-timetable";

export type EditorPeriod = SchoolPeriod & { updatedAt?: string };
type Choice = { id: string; name: string };
type EditorResult = string | null | Promise<string | null>;
const defaultLimits = { title: 100, subject: 48, room: 48, description: 300 };

const inputClass = "mt-1 block w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-white/15 dark:bg-[#22253A] dark:text-white";
const secondaryButton = "rounded-full border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:border-white/15 dark:hover:bg-white/10";
const primaryButton = "inline-flex items-center gap-2 rounded-full bg-[#18181B] px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-white dark:text-[#18181B]";

export function TimetableEditor({
  initialGrade, initialDay, classes, days, periods, teachersForClass, getTeacherName,
  defaultTeacher, savePeriod, removePeriod, onSaved, onRefresh, limits = defaultLimits,
}: {
  initialGrade: string;
  initialDay: string;
  classes: Choice[];
  days: { dayKey: string; dayShort: string; label: string }[];
  periods: EditorPeriod[];
  teachersForClass: (classId: string) => Choice[];
  getTeacherName: (teacherId: string) => string;
  defaultTeacher: (classId: string) => string;
  savePeriod: (draft: EditorPeriod, original?: EditorPeriod) => EditorResult;
  removePeriod: (period: EditorPeriod) => EditorResult;
  onSaved: (message: string) => void;
  onRefresh?: () => void;
  limits?: typeof defaultLimits;
}) {
  const [selectedGrade, setGrade] = useState(initialGrade);
  const [dayKey, setDayKey] = useState(initialDay);
  const [editor, setEditor] = useState<{ draft: EditorPeriod; original?: EditorPeriod } | null>(null);
  const [removing, setRemoving] = useState<EditorPeriod | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const grade = classes.find((item) => item.id === selectedGrade)?.id ?? classes[0]?.id ?? "";
  const className = (id: string) => classes.find((item) => item.id === id)?.name ?? "Unavailable class";
  const day = days.find((item) => item.dayKey === dayKey);
  const lessons = periods.filter((item) => item.grade === grade && item.dayKey === dayKey)
    .sort((a, b) => a.time.localeCompare(b.time));

  function close() {
    if (saving.current) return;
    setEditor(null);
    setRemoving(null);
    setError("");
  }

  function addPeriod() {
    setError("");
    setEditor({ draft: {
      id: crypto.randomUUID(), grade, dayKey, subject: "", title: "",
      teacherId: defaultTeacher(grade),
      time: "", endTime: "", room: "", description: "",
    } });
  }

  async function submit(operation: () => EditorResult, message: string, destination?: EditorPeriod) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    let failure: string | null;
    try {
      failure = await operation();
    } catch {
      failure = "The timetable change could not be confirmed. Refresh before trying again.";
    } finally {
      saving.current = false;
      setBusy(false);
    }
    if (failure) {
      setError(failure);
      return;
    }
    if (destination) {
      setGrade(destination.grade);
      setDayKey(destination.dayKey);
    }
    close();
    onSaved(message);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || saving.current) return;
    const { draft, original } = editor;
    const fields = new FormData(event.currentTarget);
    const next = {
      ...draft,
      time: String(fields.get("startTime") ?? ""),
      endTime: String(fields.get("endTime") ?? ""),
      subject: draft.subject.trim(),
      title: draft.title.trim(),
      room: draft.room.trim(),
      description: draft.description.trim(),
    };
    void submit(() => savePeriod(next, original), original ? "Period updated." : "Period added.", next);
  }

  function remove() {
    if (removing) void submit(() => removePeriod(removing), "Period removed.");
  }

  function update(field: keyof SchoolPeriod, value: string) {
    setEditor((current) => {
      if (!current) return current;
      const draft = { ...current.draft, [field]: value };
      if (field === "grade" && !teachersForClass(value).some((item) => item.id === draft.teacherId)) {
        draft.teacherId = defaultTeacher(value);
      }
      return { ...current, draft };
    });
    setError("");
  }

  return (
    <section className="classio-scroll min-h-0 min-w-0 flex-1 overflow-y-auto rounded-[24px] bg-white p-5 text-slate-900 sm:p-6 dark:bg-[#181A2A] dark:text-white" onKeyDown={(event) => {
      if (event.key === "Escape" && (editor || removing)) close();
    }}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <label className="w-44 text-sm font-medium">Class
          <select className={inputClass} value={grade} onChange={(event) => setGrade(event.target.value)}>
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          {onRefresh && <button type="button" className={secondaryButton} disabled={busy} onClick={onRefresh}>Refresh</button>}
          <button type="button" className={primaryButton} disabled={busy} onClick={addPeriod}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add period
          </button>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2 border-b border-slate-100 pb-4 dark:border-white/10" aria-label="Timetable day" role="group">
        {days.map((item) => (
          <button key={item.dayKey} type="button" aria-label={item.label} aria-pressed={dayKey === item.dayKey}
            onClick={() => setDayKey(item.dayKey)}
            className={dayKey === item.dayKey ? primaryButton : secondaryButton}
          >{item.dayShort}</button>
        ))}
      </div>
      <h2 className="mb-3 mt-5 text-lg font-medium">{day?.label} · {className(grade)}</h2>
      {lessons.length ? (
        <ul className="divide-y divide-slate-100 dark:divide-white/10">
          {lessons.map((period) => (
            <li key={period.id} className="grid gap-2 py-4 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
              <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{period.time} – {period.endTime}</span>
              <div className="min-w-0 break-words">
                <p className="font-medium">{period.title}</p>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {[period.subject, getTeacherName(period.teacherId), period.room].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondaryButton} aria-label={`Edit ${period.title}`} onClick={() => { setError(""); setEditor({ draft: period, original: period }); }}>Edit</button>
                <button type="button" className={secondaryButton} aria-label={`Remove ${period.title}`} onClick={() => { setError(""); setRemoving(period); }}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-white/5 dark:text-slate-300">
          <CalendarDays className="h-5 w-5 shrink-0" aria-hidden="true" /> No periods scheduled for this day.
        </div>
      )}

      {editor && (
        <SharedModalBackdrop title={editor.original ? "Edit period" : "Add period"} protectEdits busy={busy} onClose={close}>
          <form onSubmit={save} className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <label>Class<select className={inputClass} value={editor.draft.grade} onChange={(event) => update("grade", event.target.value)}>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></label>
              <label>Day<select className={inputClass} value={editor.draft.dayKey} onChange={(event) => update("dayKey", event.target.value)}>
                {days.map((item) => <option key={item.dayKey} value={item.dayKey}>{item.label}</option>)}
              </select></label>
            </div>
            <label className="block">Lesson title<input autoFocus required maxLength={limits.title} className={inputClass} value={editor.draft.title} onChange={(event) => update("title", event.target.value)} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label>Subject<input required maxLength={limits.subject} className={inputClass} value={editor.draft.subject} onChange={(event) => update("subject", event.target.value)} /></label>
              <label>Teacher<select required className={inputClass} value={editor.draft.teacherId} onChange={(event) => update("teacherId", event.target.value)}>
                <option value="">Select teacher</option>
                {teachersForClass(editor.draft.grade).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select></label>
              <label>Start time<input type="time" required min="08:00" max="18:00" className={inputClass} name="startTime" defaultValue={editor.draft.time} onChange={() => setError("")} /></label>
              <label>End time<input type="time" required min="08:00" max="18:00" className={inputClass} name="endTime" defaultValue={editor.draft.endTime} onChange={() => setError("")} /></label>
            </div>
            <label className="block">Room (optional)<input maxLength={limits.room} className={inputClass} value={editor.draft.room} onChange={(event) => update("room", event.target.value)} /></label>
            <label className="block">Lesson notes (optional)<textarea rows={2} maxLength={limits.description} className={inputClass} value={editor.draft.description} onChange={(event) => update("description", event.target.value)} /></label>
            {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="reset" className={secondaryButton} disabled={busy}>Cancel</button>
              <button type="submit" className={primaryButton} disabled={busy}>Save period</button>
            </div>
          </form>
        </SharedModalBackdrop>
      )}
      {removing && (
        <SharedModalBackdrop title="Remove period?" onClose={close}>
          <p className="text-sm">{removing.title} · {className(removing.grade)} · {removing.time} – {removing.endTime}</p>
          {error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button autoFocus type="button" className={secondaryButton} disabled={busy} onClick={close}>Cancel</button>
            <button type="button" className="rounded-full bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800" onClick={remove} disabled={busy}>Remove period</button>
          </div>
        </SharedModalBackdrop>
      )}
    </section>
  );
}
