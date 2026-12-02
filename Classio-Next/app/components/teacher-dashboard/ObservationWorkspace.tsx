"use client";

import { useState, type FormEvent } from "react";
import { SharedModalBackdrop } from "../shared/BentoShell";
import {
  DEMO_PUPILS, SUPPORT_STATUSES, updateObservations, useObservations,
  type DemoPupil, type Observation,
} from "../shared/pupil-observations";

const panel = "min-w-0 rounded-[24px] border border-white/95 bg-white p-5 dark:border-white/10 dark:bg-[#181A2A]";
const field = "mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 dark:border-white/20 dark:bg-white/5";
const primary = "rounded-full bg-[#18181B] px-4 py-2 text-sm font-medium text-white dark:bg-indigo-600";

function NewObservation({ pupil, onClose }: { pupil: DemoPupil; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [error, setError] = useState("");

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || !description.trim()) {
      setError("Enter a title and describe what you observed.");
      return;
    }
    const fields = new FormData(event.currentTarget);
    const record: Observation = {
      id: crypto.randomUUID(),
      title: title.trim(),
      description: description.trim(),
      nextStep: nextStep.trim(),
      subject: String(fields.get("subject") ?? "").trim(),
      date: String(fields.get("date") ?? ""),
      shared: false,
      supportStatus: fields.has("support") ? "In progress" : null,
    };
    if (updateObservations(pupil.id, (current) => [record, ...current])) onClose();
    else setError("The draft could not be saved in this browser.");
  }

  return (
    <SharedModalBackdrop title="Add observation" subtitle={pupil.name} onClose={onClose}>
      <form onSubmit={save} className="space-y-4 text-sm text-slate-900 dark:text-white">
        <label className="block">Title
          <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">Subject (optional)<input className={field} name="subject" maxLength={60} /></label>
          <label className="block">Date<input className={field} type="date" name="date" required defaultValue={new Date().toLocaleDateString("en-CA")} /></label>
        </div>
        <label className="block">What did you see?
          <textarea className={field} value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={800} rows={3} />
        </label>
        <label className="block">Next step
          <textarea className={field} value={nextStep} onChange={(e) => setNextStep(e.target.value)} maxLength={400} rows={2} />
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" name="support" /> Add to the support tracker</label>
        <section className="rounded-xl bg-[#F0EBFC] p-4 text-[#302549]">
          <h4 className="font-semibold">Family preview</h4>
          <p className="mt-2 break-words font-medium">{title.trim() || "Observation title"}</p>
          <p className="whitespace-pre-wrap break-words">{description.trim() || "What you observed will appear here."}</p>
          {nextStep.trim() && <p className="mt-2 break-words"><strong>Next step:</strong> {nextStep.trim()}</p>}
        </section>
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <button className={primary} type="submit">Save draft</button>
      </form>
    </SharedModalBackdrop>
  );
}

export function ObservationWorkspace() {
  const [pupil, setPupil] = useState<DemoPupil>(DEMO_PUPILS[0]);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");
  const observations = useObservations(pupil.id);

  function change(id: string, fields: Partial<Pick<Observation, "shared" | "supportStatus">>, success: string) {
    const saved = updateObservations(pupil.id, (current) =>
      current.map((record) => record.id === id ? { ...record, ...fields } : record)
    );
    setMessage(saved ? success : "This browser couldn’t save the change.");
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {DEMO_PUPILS.map((item) => (
          <div className={panel} key={item.id}>
            <p className="font-semibold">{item.name} <span className="ml-2 text-sm text-slate-600 dark:text-slate-300">{item.average}</span></p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{item.note}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="rounded-full border border-slate-300 px-3 py-2 text-sm" type="button"
                aria-pressed={pupil.id === item.id} onClick={() => { setPupil(item); setMessage(""); }}>
                View observations
              </button>
              <button className={primary} type="button" onClick={() => { setPupil(item); setMessage(""); setAdding(true); }}>
                Add observation
              </button>
            </div>
          </div>
        ))}
      </div>
      <section className={panel}>
        <h2 className="text-lg font-medium">{pupil.name} · Observations</h2>
        {message && <p className="mt-2 text-sm" role="status">{message}</p>}
        {observations.length === 0 && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">No observations recorded yet.</p>}
        <ul className="divide-y divide-slate-200 dark:divide-white/10">
          {observations.map((record) => (
            <li className="space-y-2 py-4" key={record.id}>
              <p className="break-words font-medium">{record.title}</p>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{record.shared ? "Shared with parents" : "Staff-only draft"} · {record.date}{record.subject && ` · ${record.subject}`}</p>
              <p className="whitespace-pre-wrap break-words text-sm">{record.description}</p>
              {record.nextStep && <p className="break-words text-sm"><strong>Next step:</strong> {record.nextStep}</p>}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button type="button" className={primary} onClick={() => change(record.id, { shared: !record.shared }, record.shared ? "Sharing removed." : "Shared with parents.")}>
                  {record.shared ? "Remove from parent view" : "Share with parents"}
                </button>
                {record.supportStatus && <label className="text-sm">Support status
                  <select className="ml-2 rounded-lg border border-slate-300 bg-transparent p-1" value={record.supportStatus}
                    onChange={(event) => change(record.id, { supportStatus: event.target.value as Observation["supportStatus"] }, "Support status updated.")}>
                    {SUPPORT_STATUSES.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </label>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {adding && <NewObservation pupil={pupil} onClose={() => setAdding(false)} />}
    </div>
  );
}
