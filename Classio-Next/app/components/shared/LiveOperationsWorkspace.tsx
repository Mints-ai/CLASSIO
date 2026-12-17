"use client";

import { useState, type FormEvent } from "react";
import type { AcademicResult } from "../../../lib/academics/live-academics";
import type { AdmissionRow, LiveOperations } from "../../../lib/academics/live-operations";
import type { AdmissionStatus, AttendanceStatus } from "../../../lib/types/database";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";
import { SharedModalBackdrop } from "./BentoShell";

const panel="rounded-[24px] border border-white/90 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#181A2A]";
const field="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-white/15 dark:bg-[#171725]";
const btn="rounded-full bg-indigo-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
const labels:Record<AdmissionStatus,string>={new:"New",under_review:"Under review",offered:"Offered",waitlisted:"Waitlisted",not_admitted:"Not admitted",withdrawn:"Withdrawn",enrolled:"Enrolled"};
type Draft={id?:string;updated_at?:string;class_id:string;application_reference:string;pupil_name:string;guardian_name:string;guardian_contact:string;received_on:string;status:Exclude<AdmissionStatus,"enrolled">};
function dbError(code?:string){return code==="23505"?"That admission reference, admission code or roll number is already in use.":code==="42501"?"You no longer have permission for this action.":code==="40001"?"Record changed. Refresh and try again.":"The database did not save the change. Refresh and try again.";}

export function LiveOperationsWorkspace({view,result,academics,schoolId,isAdmin,onRefresh}:{
  view:"admissions"|"operations";result:LiveOperations;academics:AcademicResult;schoolId:string;isAdmin:boolean;onRefresh:()=>void;
}){
  const [draft,setDraft]=useState<Draft|null>(null);
  const [draftDirty,setDraftDirty]=useState(false);
  const [confirm,setConfirm]=useState<AdmissionRow|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [classFilter,setClassFilter]=useState("all");
  const [search,setSearch]=useState("");
  if(result.status!=="ready"||academics.status!=="ready")return <section className={panel} role="status">
    <h2 className="font-semibold">{result.status==="migration_required"?"Database setup required":"Live operations unavailable"}</h2>
    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{result.status==="migration_required"?"The new admissions, notifications and attendance migration must be applied by the Supabase project owner. No demo data is displayed.":"The database could not be read. Please refresh or try again later."}</p>
    <button className={`mt-3 ${btn}`} onClick={onRefresh}>Refresh</button>
  </section>;
  const {year,classes}=academics.data;
  const today=result.today;
  const update=async(action:()=>PromiseLike<{error:{code?:string}|null;data?:unknown}>,message:string)=>{
    if(busy)return false;
    setBusy(true);setError("");setSuccess("");
    try{
      const response=await action();
      if(response.error||!response.data){setError(dbError(response.error?.code));return false;}
      setSuccess(message);onRefresh();return true;
    }catch{setError("Connection unavailable. The change could not be confirmed.");return false;}
    finally{setBusy(false);}
  };
  function startApplication(row?:AdmissionRow){
    setError("");setSuccess("");setDraftDirty(false);
    if(row&&row.status!=="enrolled"){setDraft({...row,status:row.status});return;}
    if(!classes.length)return;
    setDraft({class_id:classes[0].id,application_reference:"",pupil_name:"",guardian_name:"",guardian_contact:"",received_on:today,status:"new"});
  }
  function closeDraft(){
    if(busy)return;
    if(draftDirty&&typeof window!=="undefined"&&!window.confirm("Discard unsaved application changes?"))return;
    setDraft(null);setDraftDirty(false);
  }
  async function save(e:FormEvent){
    e.preventDefault();if(!draft||!year)return;
    const d=draft;
    const fields={class_id:d.class_id,pupil_name:d.pupil_name.trim(),guardian_name:d.guardian_name.trim(),guardian_contact:d.guardian_contact.trim(),received_on:d.received_on,status:d.status};
    if(!fields.pupil_name||!fields.guardian_name||!d.application_reference.trim()){setError("Complete the required fields.");return;}
    const ok=await update(async()=>{
      const db=createSupabaseBrowserClient();
      if(d.id){
        const res=await db.from("admission_applications").update({...fields,updated_at:new Date().toISOString()}).eq("school_id",schoolId).eq("id",d.id).eq("updated_at",d.updated_at??"").select("id").maybeSingle();
        if(!res.error&&!res.data)return {error:{code:"40001"},data:null};
        return res;
      }
      return db.from("admission_applications").insert({...fields,school_id:schoolId,academic_year_id:year.id,application_reference:d.application_reference.trim()}).select("id").single();
    },"Application saved to Supabase.");
    if(ok){setDraft(null);setDraftDirty(false);}
  }
  async function enrol(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!confirm||busy)return;const form=new FormData(e.currentTarget);
    const code=String(form.get("code")??"").trim(),roll=String(form.get("roll")??"").trim();
    if(!code||!roll){setError("Enter the admission code and roll number.");return;}
    if(confirm.status==="enrolled"){
      setSuccess("This application was already enrolled. Showing the latest roster.");
      setConfirm(null);
      onRefresh();
      return;
    }
    if(busy)return;
    setBusy(true);setError("");setSuccess("");
    try{
      const response=await createSupabaseBrowserClient().rpc("confirm_admission",{p_school_id:schoolId,p_application_id:confirm.id,p_admission_code:code,p_roll_number:roll});
      if(response.error||!response.data){
        const errCode=response.error?.code;
        if(errCode==="P0005"){
          setSuccess("This application was already enrolled. Showing the latest roster.");
          setConfirm(null);
          onRefresh();
          return;
        }
        setError(dbError(errCode));
        return;
      }
      setSuccess("Pupil enrolled, and assigned teacher notifications created.");
      setConfirm(null);
      onRefresh();
    }catch{setError("Connection unavailable. The change could not be confirmed.");}
    finally{setBusy(false);}
  }
  const feedback=<>{error&&<p className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</p>}{success&&<p className="mt-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{success}</p>}</>;
  if(view==="admissions"&&!isAdmin)return null;
  if (view === "admissions") {
    const query = search.trim().toLowerCase();
    const visibleApplications = result.admissions.filter((application) =>
      (classFilter === "all" || classFilter === application.class_id) &&
      [application.pupil_name, application.application_reference].some((value) =>
        value.toLowerCase().includes(query)
      )
    );

    return <div className="space-y-4">
    <section className={panel}>
      <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-lg font-semibold">Admissions</h2><p className="text-sm text-slate-500">Live applications · {year?.name??"No current academic year"}</p></div><button className={btn} disabled={!year||!classes.length||busy} onClick={()=>startApplication()}>New application</button></div>
      {feedback}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Applications",visibleApplications.length],["Awaiting review",visibleApplications.filter(a=>["new","under_review"].includes(a.status)).length],["Offered",visibleApplications.filter(a=>a.status==="offered").length],["Enrolled",visibleApplications.filter(a=>a.status==="enrolled").length]].map(([label,count])=><div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><p className="text-sm text-slate-500">{label}</p><p className="text-2xl font-semibold">{count}</p><p className="mt-0.5 text-[11px] text-slate-400">{year?.name??"Current year"}</p></div>)}
      </div>
      <div className="mt-4 flex flex-wrap gap-3"><label className="flex-1 text-sm">Class<select className={field} value={classFilter} onChange={e=>setClassFilter(e.target.value)}><option value="all">All classes</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="flex-1 text-sm">Search<input className={field} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Pupil or application reference"/></label></div>
      <div className="mt-4 divide-y divide-slate-100 dark:divide-white/10">
        {visibleApplications.map(a=><article key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-medium">{a.pupil_name}</p><p className="text-sm text-slate-500">{a.application_reference} · {classes.find(c=>c.id===a.class_id)?.name??"Class unavailable"}</p><p className="text-sm text-slate-500">{a.guardian_name} · {a.received_on}</p><span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-1 text-xs dark:bg-white/10">{labels[a.status]}</span></div><div className="flex flex-wrap gap-2">{a.status!=="enrolled"&&<button disabled={busy} className="rounded-full border border-slate-200 px-3 py-2 text-sm dark:border-white/15" onClick={()=>startApplication(a)}>Review</button>}{a.status==="offered"&&<button className={btn} disabled={busy} onClick={()=>{setError("");setConfirm(a);}}>Enrol pupil</button>}</div></article>)}
        {!visibleApplications.length&&<p className="py-4 text-sm text-slate-500">{classFilter !== "all" || query
          ? "No applications match your filters."
          : "No applications have been submitted."}</p>}
      </div>
    </section>
    {draft&&<SharedModalBackdrop title={draft.id?"Review application":"New application"} onClose={closeDraft}>
      <form className="space-y-3" onSubmit={save}>
        <label className="block text-sm">Application reference<input required maxLength={80} className={field} value={draft.application_reference} disabled={!!draft.id} onChange={e=>{setDraftDirty(true);setDraft({...draft,application_reference:e.target.value});}}/></label>
        <label className="block text-sm">Pupil name<input required maxLength={150} className={field} value={draft.pupil_name} onChange={e=>{setDraftDirty(true);setDraft({...draft,pupil_name:e.target.value});}}/></label>
        <label className="block text-sm">Class<select className={field} value={draft.class_id} onChange={e=>{setDraftDirty(true);setDraft({...draft,class_id:e.target.value});}}>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="block text-sm">Guardian name<input required maxLength={150} className={field} value={draft.guardian_name} onChange={e=>{setDraftDirty(true);setDraft({...draft,guardian_name:e.target.value});}}/></label>
        <label className="block text-sm">Guardian contact (optional)<input maxLength={180} className={field} value={draft.guardian_contact} onChange={e=>{setDraftDirty(true);setDraft({...draft,guardian_contact:e.target.value});}}/></label>
        <label className="block text-sm">Application date<input required type="date" className={field} value={draft.received_on} onChange={e=>{setDraftDirty(true);setDraft({...draft,received_on:e.target.value});}}/></label>
        <label className="block text-sm">Status<select className={field} value={draft.status} onChange={e=>{setDraftDirty(true);setDraft({...draft,status:e.target.value as Draft["status"]});}}>{Object.entries(labels).filter(([key])=>key!=="enrolled").map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
        {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}<button className={btn} disabled={busy}>{busy?"Saving…":"Save application"}</button>
      </form>
    </SharedModalBackdrop>}
    {confirm&&<SharedModalBackdrop title="Confirm enrolment" subtitle={confirm.pupil_name} onClose={()=>{if(!busy)setConfirm(null);}}><form className="space-y-3" onSubmit={enrol}>
      <p className="text-sm text-slate-600 dark:text-slate-300">This creates the permanent pupil and class enrolment records together, then alerts assigned teachers. Guardian login and fee setup are separate workflows.</p>
      <label className="block text-sm">Admission code<input required name="code" maxLength={80} className={field} defaultValue={confirm.application_reference}/></label>
      <label className="block text-sm">Roll number<input required name="roll" maxLength={40} className={field}/></label>
      {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}<button className={btn} disabled={busy}>{busy?"Enrolling…":"Confirm enrolment"}</button>
    </form></SharedModalBackdrop>}
    </div>;
  }
  const filtered=classes.filter(c=>classFilter==="all"||c.id===classFilter);
  const attendanceActions:[AttendanceStatus,string][]=[["absent","Absent"],["not_marked","Not marked"],["present","Present"]];
  const saveAdminAttendance=async(cls:NonNullable<typeof year> extends never?never:typeof classes[number],enrollmentId:string,nextStatus:AttendanceStatus)=>{
    await update(async()=>{
      const stateRes=await fetch(`/api/v1/attendance?classId=${encodeURIComponent(cls.id)}&date=${encodeURIComponent(today)}`);
      if(!stateRes.ok)return {error:{code:stateRes.status===403?"42501":"500"},data:false};
      const state=(await stateRes.json()) as {version:number;marks:Record<string,AttendanceStatus>};
      const entries=cls.pupils.map(pupil=>({
        enrollment_id:pupil.enrollmentId,
        status:pupil.enrollmentId===enrollmentId?nextStatus:(state.marks?.[pupil.enrollmentId]??result.attendance[pupil.enrollmentId]??"not_marked"),
      }));
      const saveRes=await fetch("/api/v1/attendance",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"save_register",schoolId,classId:cls.id,date:today,expectedVersion:state.version??0,entries,requestId:crypto.randomUUID(),reason:"Administrator register update"}),
      });
      if(!saveRes.ok)return {error:{code:saveRes.status===409?"40001":saveRes.status===403?"42501":"500"},data:false};
      return {error:null,data:true};
    },"Attendance saved via /api/v1/attendance.");
  };
  return <section className={panel}><div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-lg font-semibold">Live daily attendance</h2><p className="text-sm text-slate-500">{today} · India time</p></div><button onClick={onRefresh} className="rounded-full border border-slate-200 px-4 py-2 text-sm dark:border-white/10">Refresh</button></div>{feedback}
    <label className="mt-3 block text-sm">Class<select className={field} value={classFilter} onChange={e=>setClassFilter(e.target.value)}><option value="all">All accessible classes</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    {!filtered.length&&<p className="mt-4 text-sm text-slate-500">No accessible classes.</p>}
    {filtered.map(c=><article className="mt-5" key={c.id}><h3 className="rounded-xl bg-slate-100 px-3 py-2 font-medium dark:bg-white/10">{c.name}</h3>{!c.pupils.length&&<p className="p-3 text-sm text-slate-500">No active enrolled pupils.</p>}{c.pupils.map(p=><div key={p.enrollmentId} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 dark:border-white/10"><div><p className="font-medium">{p.full_name}</p><p className="text-xs text-slate-500">Roll no. {p.rollNumber}</p></div><div className="flex flex-wrap gap-1" role="group" aria-label={`Attendance for ${p.full_name}`}>{attendanceActions.map(([status,label])=>{const active=(result.attendance[p.enrollmentId]??"not_marked")===status;const tone=status==="present"?"bg-emerald-600 text-white":status==="absent"?"bg-red-600 text-white":"bg-slate-600 text-white";return <button key={status} aria-pressed={active} disabled={busy} className={`rounded-full border px-3 py-2 text-xs font-medium disabled:opacity-50 ${active?tone:"border-slate-200 dark:border-white/10"}`} onClick={()=>void saveAdminAttendance(c,p.enrollmentId,status)}>{label}</button>})}</div></div>)}</article>)}
  </section>;
}
