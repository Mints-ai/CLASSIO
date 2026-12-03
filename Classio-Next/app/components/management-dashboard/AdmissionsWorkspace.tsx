"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { ClipboardList, Plus, Search, UserCheck, Users } from "lucide-react";
import type { EnrolmentSyncState } from "../shared/demo-enrolment-sync";
import { SharedModalBackdrop } from "../shared/BentoShell";
import {
  ADMISSION_CLASSES, ADMISSION_DOCUMENTS, ADMISSION_STATUSES, newAdmission,
  type Admission, type AdmissionStatus, type AdmissionResult,
} from "./admissions-data";

const panel = "min-w-0 rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]";
const field = "mt-1 block w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-[#22253A] dark:text-white";
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-[#18181B] px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-white dark:text-[#18181B]";
const secondary = "rounded-full border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:border-white/15 dark:hover:bg-white/10";
const muted = "text-slate-600 dark:text-slate-300";

const statusColors: Record<AdmissionStatus, string> = {
  New: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  "Under review": "bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200",
  Offered: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  Waitlisted: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  "Not admitted": "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
  Withdrawn: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
  Enrolled: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
};

function StatusBadge({ status }: { status: AdmissionStatus }) {
  return <span className={`inline-block rounded-full px-3 py-1 text-sm font-medium ${statusColors[status]}`}>{status}</span>;
}

function Metric({ label, value, icon }: { label: string; value: number; icon: ReactNode }) {
  return (
    <div className={panel}>
      <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">{icon}{label}</div>
      <p className="mt-2 text-3xl font-medium tabular-nums">{value}</p>
    </div>
  );
}

function AdmissionForm({ admission, editing, onSave, onClose }: {
  admission: Admission; editing: boolean;
  onSave: (draft: Admission, original?: Admission) => string | null; onClose: () => void;
}) {
  const [error, setError] = useState("");
  const readOnly = admission.status === "Enrolled";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly) return;
    const data = new FormData(event.currentTarget);
    const get = (key: string) => String(data.get(key) ?? "");
    const draft: Admission = {
      ...admission, name: get("name"), guardian: get("guardian"), grade: get("grade"),
      contact: get("contact"), received: get("received"), status: get("status") as AdmissionStatus,
      documents: ADMISSION_DOCUMENTS.filter(({ id }) => data.has(id)).map(({ id }) => id), notes: get("notes"),
    };
    const result = onSave(draft, editing ? admission : undefined);
    if (result) setError(result);
    else onClose();
  }

  return (
    <SharedModalBackdrop title={readOnly ? "Enrolled application" : editing ? "Review application" : "New admission application"} subtitle={admission.reference} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm text-slate-900 dark:text-white">
        <fieldset disabled={readOnly} className="space-y-4">
          <label className="block">Pupil name<input autoFocus className={field} name="name" required maxLength={80} defaultValue={admission.name} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Class<select name="grade" className={field} defaultValue={admission.grade}>
              {ADMISSION_CLASSES.map((grade) => <option key={grade} value={grade}>Class {grade}</option>)}
            </select></label>
            <label>Application date<input className={field} name="received" type="date" required defaultValue={admission.received} /></label>
          </div>
          <label className="block">Parent or guardian<input className={field} name="guardian" required maxLength={80} defaultValue={admission.guardian} /></label>
          <label className="block">Guardian contact (optional)<input className={field} name="contact" maxLength={120} defaultValue={admission.contact} placeholder="Phone or email" /></label>
          <label className="block">Application status<select className={field} name="status" defaultValue={admission.status}>
            {ADMISSION_STATUSES.filter((status) => status !== "Enrolled" || readOnly).map((status) => <option key={status}>{status}</option>)}
          </select></label>
          <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-white/10">
            <legend className="px-1 font-medium">Documents received</legend>
            {ADMISSION_DOCUMENTS.map(({ id, label }) => (
              <label key={id} className="flex items-start gap-2">
                <input className="mt-0.5 h-4 w-4 accent-indigo-600" type="checkbox" name={id} defaultChecked={admission.documents.includes(id)} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <label className="block">Review notes (optional)<textarea className={field} name="notes" rows={3} maxLength={800} defaultValue={admission.notes} /></label>
        </fieldset>
        {error && <p className="text-red-700 dark:text-red-300" role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={secondary} onClick={onClose}>{readOnly ? "Done" : "Cancel"}</button>
          {!readOnly && <button type="submit" className={primary}>Save application</button>}
        </div>
      </form>
    </SharedModalBackdrop>
  );
}

function EnrolmentForm({ admission, onEnrol, onClose }: {
  admission: Admission; onEnrol: (id: string, fee: number) => Promise<string | null>; onClose: () => void;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fee = new FormData(event.currentTarget).get("fee");
    if (fee === null || String(fee).trim() === "") {
      setError("Enter the annual fee.");
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const result = await onEnrol(admission.id, Number(fee));
      if (result) setError(result);
      else onClose();
    } finally { setSaving(false); }
  }

  return (
    <SharedModalBackdrop title="Confirm enrolment" subtitle={`${admission.name} · Class ${admission.grade}`} onClose={() => { if (!saving) onClose(); }}>
      <form onSubmit={submit} className="space-y-4 text-sm text-slate-900 dark:text-white">
        <p>Confirm the school’s decision to enrol this pupil. A pupil record will be created in the class directory, attendance and fee ledger, and the assigned class teacher will receive an enrolment notification.</p>
        <label className="block">Annual fee (₹)<input type="number" name="fee" className={field} required min={0} max={10000000} step={1} defaultValue={48000} /></label>
        <p className={muted}>The opening paid balance is ₹0. Payments can be recorded through the Fee Ledger.</p>
        {error && <p className="text-red-700 dark:text-red-300" role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={secondary} onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className={primary} disabled={saving}>{saving ? "Enrolling…" : "Enrol pupil"}</button>
        </div>
      </form>
    </SharedModalBackdrop>
  );
}

export function AdmissionsWorkspace({ admissions, onSave, onEnrol, onPupils, syncState }: {
  admissions: AdmissionResult["admissions"];
  syncState: EnrolmentSyncState;
  onSave: (draft: Admission, original?: Admission) => string | null;
  onEnrol: (id: string, annualFee: number) => Promise<string | null>;
  onPupils: () => void;
}) {
  const [grade, setGrade] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<{ admission: Admission; editing: boolean } | null>(null);
  const [enrolling, setEnrolling] = useState<Admission | null>(null);
  const search = query.trim().toLowerCase();
  const base = admissions.filter((item) => grade === "all" || item.grade === grade);
  const visible = base.filter((item) => (status === "all" || status === item.status) &&
    [item.reference, item.name, item.guardian].some((value) => value.toLowerCase().includes(search)));

  return (
    <div className="classio-scroll min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto pr-1 text-slate-900 dark:text-white">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Applications" value={base.length} icon={<ClipboardList aria-hidden="true" className="h-4 w-4" />} />
        <Metric label="Awaiting review" value={base.filter((item) => item.status === "New" || item.status === "Under review").length} icon={<Search aria-hidden="true" className="h-4 w-4" />} />
        <Metric label="Offers issued" value={base.filter((item) => item.status === "Offered").length} icon={<UserCheck aria-hidden="true" className="h-4 w-4" />} />
        <Metric label="Enrolled" value={base.filter((item) => item.status === "Enrolled").length} icon={<Users aria-hidden="true" className="h-4 w-4" />} />
      </div>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium">Admission applications</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} onClick={onPupils}>Pupil directory</button>
            <button type="button" className={primary} onClick={() => setEditor({ admission: newAdmission(), editing: false })}>
              <Plus aria-hidden="true" className="h-4 w-4" /> New application
            </button>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="text-sm font-medium">Class<select className={field} value={grade} onChange={(event) => setGrade(event.target.value)}>
            <option value="all">All classes</option>{ADMISSION_CLASSES.map((item) => <option key={item} value={item}>Class {item}</option>)}
          </select></label>
          <label className="text-sm font-medium">Status<select className={field} value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>{ADMISSION_STATUSES.map((item) => <option key={item}>{item}</option>)}
          </select></label>
          <label className="text-sm font-medium">Search applications<input className={field} type="search" value={query} placeholder="Name or reference" onChange={(event) => setQuery(event.target.value)} /></label>
        </div>
        <p className={`mt-4 text-sm ${muted}`}>{visible.length} {visible.length === 1 ? "application" : "applications"}</p>
        {visible.length ? (
          <div className="mt-3 space-y-4">
            {ADMISSION_CLASSES.map((item) => {
              const group = visible.filter((application) => application.grade === item);
              if (!group.length) return null;
              return (
                <section key={item} className="rounded-2xl border border-slate-200 dark:border-white/10">
                  <h3 className="rounded-t-2xl bg-indigo-50 px-4 py-2.5 font-medium text-indigo-950 dark:bg-indigo-950/55 dark:text-indigo-100">Class {item} · {group.length}</h3>
                  <ul className="divide-y divide-slate-100 dark:divide-white/10">
                    {group.map((application) => (
                      <li key={application.id} className="grid items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
                        <div className="min-w-0 break-words">
                          <p className="font-medium">{application.name}</p>
                          <p className={`text-sm ${muted}`}>{application.reference} · {application.guardian}</p>
                          <p className={`mt-1 text-sm ${muted}`}>Received {application.received}</p>
                        </div>
                        <div className="min-w-0">
                          <StatusBadge status={application.status} />
                          <p className={`mt-1 text-sm ${muted}`}>{application.documents.length}/{ADMISSION_DOCUMENTS.length} documents recorded</p>
                        </div>
                        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-1 xl:justify-end">
                          <button type="button" className={secondary} aria-label={`View application for ${application.name}`} onClick={() => setEditor({ admission: application, editing: true })}>View application</button>
                          {application.status === "Offered" && <button type="button" className={primary} aria-label={`Enrol ${application.name}`} onClick={() => setEnrolling(application)}>Enrol pupil</button>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        ) : <p className={`mt-5 text-sm ${muted}`}>No applications match these filters.</p>}
      </section>
      <p className={`px-1 text-sm ${muted}`}>
        {syncState === "connected" ? "New enrolment notifications sync across your signed-in demo sessions."
          : syncState === "unavailable" ? "Shared notification storage unavailable. Enrolments are saved locally."
          : syncState === "local_only" ? <>Enrolments are saved in this browser. <a className="font-medium text-indigo-700 underline dark:text-indigo-300" href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in with ChatGPT</a> to sync new enrolment notifications across your demo sessions.</>
          : "Checking notification sync…"} Use fictional pupil details.
      </p>
      {editor && <AdmissionForm admission={editor.admission} editing={editor.editing} onSave={onSave} onClose={() => setEditor(null)} />}
      {enrolling && <EnrolmentForm admission={enrolling} onEnrol={onEnrol} onClose={() => setEnrolling(null)} />}
    </div>
  );
}
