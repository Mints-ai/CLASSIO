"use client";

import { useState } from "react";
import type { AcademicResult } from "../../../lib/academics/live-academics";

const panel = "rounded-[24px] border border-white/95 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#181A2A]";
const muted = "text-sm text-slate-600 dark:text-slate-300";

export function LiveAcademicWorkspace({ result, view, isAdmin, onRefresh }: {
  result: AcademicResult;
  view: "overview" | "classes" | "people" | "operations";
  isAdmin: boolean;
  onRefresh: () => void;
}) {
  const [selectedClass, setSelectedClass] = useState("all");
  const [search, setSearch] = useState("");
  if (view === "operations") return <section className={panel}>
    <h2 className="font-medium">Operational modules</h2>
    <p className={`mt-2 ${muted}`}>Attendance, notices and classroom operations are not yet connected to Supabase. No demo records are shown here.</p>
  </section>;
  if (result.status !== "ready") return <section className={panel} role="alert">
    <h2 className="font-semibold">Academic records unavailable</h2>
    <p className={`mt-2 ${muted}`}>The live database could not be read. No sample records have been substituted.</p>
    <button type="button" onClick={onRefresh} className="mt-3 rounded-full bg-indigo-600 px-4 py-2 text-sm text-white">Retry</button>
  </section>;
  const {year,classes,staff}=result.data;
  const count=classes.reduce((total,cls)=>total+cls.pupils.length,0);
  const title=view==="overview"?"Academic overview":view==="classes"?(isAdmin?"Classes & staff":"My classes"):"Class roster";
  const filtered=classes.filter(cls=>selectedClass==="all"||cls.id===selectedClass);
  return <div className="space-y-4">
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Live Supabase records · Read only</p>
          <h2 className="mt-1 text-lg font-semibold">{title}</h2>
          <p className={muted}>{year?year.name:"No current academic year configured"}</p>
        </div>
        <button type="button" onClick={onRefresh} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-medium dark:border-white/15">Refresh records</button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[["Classes",classes.length],["Enrolled pupils",count],...(isAdmin?[["Active staff",staff.filter(row=>row.is_active).length]]:[])].map(([label,value])=>
          <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5"><p className={muted}>{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></div>)}
      </div>
    </section>
    {view==="classes"&&<>
      <section className={panel}>
        <h3 className="font-medium">{isAdmin?"Current classes":"Assigned classes"}</h3>
        {classes.length===0?<p className={`mt-3 ${muted}`}>{isAdmin?"No classes in the current year.":"No assigned classes in the current year."}</p>:
          <div className="mt-3 grid gap-3 sm:grid-cols-2">{classes.map(cls=><article key={cls.id} className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
            <div className="flex flex-wrap justify-between gap-2"><h4 className="font-semibold">{cls.name}</h4><span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">{cls.grade_code}</span></div>
            {cls.subject_focus&&<p className={`mt-1 ${muted}`}>{cls.subject_focus}</p>}
            <p className="mt-3 text-sm">{cls.pupils.length} enrolled pupils</p>
            <p className={`mt-2 ${muted}`}>{cls.teachers.length?cls.teachers.map(t=>t.name+(t.primary?" · Class teacher":"")).join(", "):"No teacher assignment"}</p>
          </article>)}</div>}
      </section>
      {isAdmin&&<section className={panel}><h3 className="font-medium">Staff directory</h3>
        {staff.length===0?<p className={`mt-3 ${muted}`}>No staff records.</p>:<div className="mt-2 divide-y divide-slate-100 dark:divide-white/10">{staff.map(row=><div key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="font-medium text-sm">{row.full_name}</p><p className={muted}>{row.title||row.staff_role.replace("_"," ")}</p></div><span className={`rounded-full px-2.5 py-1 text-xs ${row.is_active?"bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200":"bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300"}`}>{row.is_active?"Active":"Inactive"}</span></div>)}</div>}
      </section>}
    </>}
    {view==="people"&&<section className={panel}>
      <div className="flex flex-wrap gap-3">
        <label className="min-w-[140px] flex-1 text-sm">Class<select value={selectedClass} onChange={e=>setSelectedClass(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm dark:border-white/10 dark:bg-[#171725]">
          <option value="all">All accessible classes</option>{classes.map(cls=><option key={cls.id} value={cls.id}>{cls.name}</option>)}</select></label>
        <label className="min-w-[180px] flex-1 text-sm">Search pupils<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, admission code, roll number" className="mt-1 block w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm dark:border-white/10 dark:bg-[#171725]"/></label>
      </div>
      {filtered.length===0?<p className={`mt-4 ${muted}`}>No accessible classes.</p>:filtered.map(cls=>{
        const rows=cls.pupils.filter(p=>[p.full_name,p.admission_code,p.rollNumber].some(v=>v.toLowerCase().includes(search.toLowerCase())));
        return <div key={cls.id} className="mt-5"><h3 className="rounded-xl bg-slate-100 px-3 py-2 font-medium dark:bg-white/10">{cls.name} · {rows.length} pupils</h3>
          {rows.length===0?<p className={`p-3 ${muted}`}>No matching active pupils.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[360px] text-left text-sm"><thead><tr className="text-slate-500"><th className="p-3 font-medium">Roll no.</th><th className="p-3 font-medium">Pupil name</th><th className="p-3 font-medium">Admission code</th></tr></thead><tbody className="divide-y divide-slate-100 dark:divide-white/10">{rows.map(p=><tr key={p.id}><td className="p-3">{p.rollNumber}</td><td className="p-3 font-medium">{p.full_name}</td><td className="p-3">{p.admission_code}</td></tr>)}</tbody></table></div>}
        </div>;
      })}
    </section>}
  </div>;
}
