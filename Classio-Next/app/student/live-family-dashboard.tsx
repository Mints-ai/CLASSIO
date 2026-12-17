"use client";
import type { FamilyModule } from "../../lib/supabase/config";
import {useEffect,useState} from "react";
import {useStaffLogout} from "../../lib/auth/useStaffLogout";
import {createSupabaseBrowserClient} from "../../lib/supabase/client";
import type {FamilyChild,FamilyEnrollmentHistory,TimetablePeriod,AttendanceStatus,FamilyFee,FamilyTransport,FamilyAssessment} from "../../lib/types/database";
import {LiveMessagesWorkspace, useMessageDrafts} from "../components/shared/LiveMessagesWorkspace";
import {LiveFamilyLearning} from "../components/shared/LiveLearningWorkspace";
import {LiveFamilyAttendance} from "./LiveFamilyAttendance";
import {clock} from "../components/shared/LiveTimetableWorkspace";
import {rupees} from "../components/shared/LiveExtendedWorkspace";
const days=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
type Tab="timetable"|"attendance"|"fees"|"transport"|"progress"|"messages"|"learning";
type RecordSet={tab:"timetable";rows:TimetablePeriod[]}|{tab:"attendance";rows:{attendance_date:string;status:AttendanceStatus}[]}|{tab:"fees";rows:FamilyFee[]}|{tab:"transport";rows:FamilyTransport[]}|{tab:"progress";rows:FamilyAssessment[]};
type Load={key:string;data?:RecordSet;error?:boolean};
export default function LiveFamilyDashboard({children:childrenList,history:historyList=[],historyUnavailable=false,modules=["attendance"]}:{children:FamilyChild[];history?:FamilyEnrollmentHistory[];historyUnavailable?:boolean;modules?:FamilyModule[]}){
 const [selected,setSelected]=useState(childrenList[0]?.enrollment_id??""),[priorEnrollmentId,setPriorEnrollmentId]=useState(""),[workspaceTab,setTab]=useState<Tab>(modules[0]),[load,setLoad]=useState<Load>({key:""}),[epoch,setEpoch]=useState(0),[historyState,setHistoryState]=useState<{rows:FamilyEnrollmentHistory[];unavailable:boolean}>({rows:historyList,unavailable:historyUnavailable});
 const [darkMode,setDarkMode]=useState(false);
 const tab:Tab=modules.some(k=>k===workspaceTab)?workspaceTab:modules[0];
 const {signOut,signingOut,logoutError}=useStaffLogout();
 const messageDrafts = useMessageDrafts(signingOut);
 const child=childrenList.find(c=>c.enrollment_id===selected);
 const childHistory=child?historyState.rows.filter(h=>h.school_id===child.school_id&&h.student_id===child.student_id&&h.enrollment_id!==child.enrollment_id):[];
 const historySupportedTab=tab==="attendance"||tab==="fees"||tab==="progress";
 const activeTargetEnrollment=historySupportedTab&&priorEnrollmentId&&childHistory.some(h=>h.enrollment_id===priorEnrollmentId)?priorEnrollmentId:child?.enrollment_id??"";
 const key=selected+":"+activeTargetEnrollment+":"+tab+":"+epoch;
 useEffect(()=>{let ignore=false;if(!child||!activeTargetEnrollment||tab==="messages"||tab==="learning")return;void(async()=>{try{
 const db=createSupabaseBrowserClient();
 let result:RecordSet;
 if(tab==="timetable"){const r=await db.from("school_timetable_periods").select("*").eq("school_id",child.school_id).eq("academic_year_id",child.academic_year_id).eq("class_id",child.class_id).order("day_of_week").order("start_minute").limit(500);if(r.error)throw Error();result={tab,rows:r.data??[]};}
 else if(tab==="attendance"){const r=await db.rpc("get_my_child_attendance",{p_enrollment_id:activeTargetEnrollment});if(r.error||!Array.isArray(r.data))throw Error();result={tab,rows:r.data};}
 else if(tab==="fees"){const r=await db.rpc("get_my_child_fees",{p_enrollment_id:activeTargetEnrollment});if(r.error)throw Error();result={tab,rows:r.data??[]};}
 else if(tab==="transport"){const r=await db.rpc("get_my_child_transport",{p_enrollment_id:child.enrollment_id});if(r.error)throw Error();result={tab,rows:r.data??[]};}
 else {const r=await db.rpc("get_my_child_progress",{p_enrollment_id:activeTargetEnrollment});if(r.error)throw Error();result={tab,rows:r.data??[]};}
 if(!ignore)setLoad({key,data:result});
 }catch{if(!ignore)setLoad({key,error:true});}})();return()=>{ignore=true;};},[child,activeTargetEnrollment,tab,key]);
 const record=load.key===key?load.data:undefined;
 // Each attendance selection gets a fresh read, including when returning to the same child.
 function refresh(){
  setEpoch(v=>v+1);
  if(historyState.unavailable){
   void createSupabaseBrowserClient().rpc("get_my_family_enrollment_history").then(r=>{
    if(!r.error&&Array.isArray(r.data))setHistoryState({rows:r.data as FamilyEnrollmentHistory[],unavailable:false});
   },()=>{});
  }
 }
 return <main className={`classio-family min-h-dvh bg-[#F5F6FA] p-3 text-slate-900 sm:p-8 dark:bg-[#111022] dark:text-slate-100 ${darkMode?"dark":""}`}><div className="mx-auto max-w-4xl space-y-4"><header className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-4 shadow-sm dark:bg-[#181A2A]"><div><p className="text-sm text-emerald-700 dark:text-emerald-300">Classio · Live family portal</p><h1 className="text-2xl font-semibold">My children</h1></div>
 <div className="flex flex-wrap gap-2">
 <button type="button" aria-pressed={darkMode} onClick={()=>setDarkMode(value=>!value)} className="rounded-full border px-4 py-2 text-sm aria-pressed:bg-indigo-700 aria-pressed:text-white">Dark mode</button>
 <button type="button" disabled={signingOut} className="rounded-full border px-4 py-2 text-sm disabled:opacity-50" onClick={()=>void signOut()}>{signingOut?"Signing out…":"Sign out"}</button></div></header>
 {logoutError&&<p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-rose-300">{logoutError}</p>}
 {!child?<section className="rounded-3xl bg-white p-6 dark:bg-[#181A2A]">No current verified child enrollment is linked to your family. Contact your school.</section>:<>
 <section className="rounded-3xl bg-white p-3 sm:p-5 dark:bg-[#181A2A]"><label className="block text-sm">Choose child<select value={selected} onChange={e=>{setSelected(e.target.value);setPriorEnrollmentId("");if(tab==="attendance")refresh();}} className="mt-1 block w-full rounded-xl border p-3">{childrenList.map(c=><option key={c.enrollment_id} value={c.enrollment_id}>{c.pupil_name} · {c.class_name}</option>)}</select></label><p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Roll number {child.roll_number}</p></section>
 {modules.length>1&&<nav aria-label="Family sections" className="flex flex-wrap justify-start gap-1 sm:gap-2 rounded-3xl bg-white p-3 dark:bg-[#181A2A]">{modules.map(k=><button key={k} aria-pressed={tab===k} onClick={()=>{if(tab!==k&&(tab==="attendance"||k==="attendance"))refresh();setTab(k);}} className={"rounded-full px-2 py-2 text-sm font-medium capitalize sm:px-4 "+(tab===k?"bg-indigo-700 text-white":"bg-slate-100 dark:bg-white/10")}>{k}</button>)}</nav>}
 {tab==="messages"?<LiveMessagesWorkspace draftState={messageDrafts} key={child.enrollment_id} child={child} pollingPaused={signingOut}/>:tab==="learning"?<LiveFamilyLearning key={child.enrollment_id} child={child}/>:<section className="rounded-3xl bg-white p-3 sm:p-5 dark:bg-[#181A2A]"><div className="flex justify-between"><h2 className="text-lg font-semibold capitalize">{tab}</h2><button className="rounded-full border px-3 py-1.5 text-xs" onClick={refresh}>Refresh</button></div>
 {historySupportedTab&&historyState.unavailable&&<p role="alert" className="mt-3 text-sm text-amber-800 dark:text-amber-300">Enrolment history is temporarily unavailable. Select Refresh to try again.</p>}
 {historySupportedTab&&childHistory.length>0&&<label className="mt-3 block text-sm">Enrolment period<select value={priorEnrollmentId} onChange={e=>{setPriorEnrollmentId(e.target.value);if(tab==="attendance")refresh();}} className="mt-1 block w-full rounded-xl border p-2.5 text-sm"><option value="">Current · {child.class_name} (Roll {child.roll_number})</option>{childHistory.map(h=><option key={h.enrollment_id} value={h.enrollment_id}>Prior ({h.status}) · {h.class_name} · {h.academic_year_name} (Roll {h.roll_number})</option>)}</select></label>}
 {load.key!==key?<p role="status" className="mt-3 text-slate-600 dark:text-slate-300">{tab==="attendance"?"Loading attendance…":"Loading live records…"}</p>:load.error?<p role="alert" className="mt-3 text-red-700 dark:text-rose-300">{tab==="attendance"?"Unable to load attendance. Select Refresh to try again.":"Unable to load the live records. No sample data is displayed."}</p>:null}
 {record?.tab==="timetable"&&days.map((day,i)=><div key={day} className="mt-4"><h3 className="rounded-xl bg-slate-100 px-3 py-2 font-medium">{day}</h3>{record.rows.filter(p=>p.day_of_week===i+1).map(p=><div key={p.id} className="border-b p-3"><p className="text-xs text-indigo-700">{clock(p.start_minute)}–{clock(p.end_minute)}</p><p className="font-medium">{p.subject} · {p.title}</p>{p.room&&<p className="text-sm text-slate-600 dark:text-slate-300">{p.room}</p>}</div>)}{!record.rows.some(p=>p.day_of_week===i+1)&&<p className="p-3 text-sm text-slate-600 dark:text-slate-300">No periods scheduled</p>}</div>)}
 {record?.tab==="attendance"&&<LiveFamilyAttendance key={activeTargetEnrollment} rows={record.rows}/>}
 {record?.tab==="fees"&&record.rows.map(f=><article key={f.id} className="mt-3 rounded-xl bg-slate-50 p-4"><p className="font-semibold">{f.label}</p><p className="text-sm text-slate-600 dark:text-slate-300">Due {f.due_date}</p><div className="mt-2 grid grid-cols-3 gap-2 text-sm"><div>Charged<p className="font-semibold">{rupees(f.amount_paise)}</p></div><div>Paid<p className="font-semibold text-emerald-700">{rupees(f.paid_paise)}</p></div><div>Outstanding<p className="font-semibold">{rupees(f.amount_paise-f.paid_paise)}</p></div></div></article>)}
 {record?.tab==="transport"&&record.rows.map(r=><article key={r.route_name} className="mt-3 rounded-xl bg-slate-50 p-4 space-y-3"><div><h3 className="font-semibold">{r.route_name}</h3><p className="text-sm text-slate-600 dark:text-slate-300">{r.vehicle} · {r.stop_name}</p></div><div className="grid grid-cols-2 gap-2 text-sm"><div>Pickup<p className="font-medium">{r.pickup_time?.slice(0,5)??"Not set"}</p></div><div>Drop-off<p className="font-medium">{r.dropoff_time?.slice(0,5)??"Not set"}</p></div><div>Trip status<p className="font-medium capitalize">{r.trip_status.replaceAll("_"," ")}</p></div><div>Child status<p className="font-medium capitalize">{r.boarding_status.replaceAll("_"," ")}</p></div></div><div><p className="text-xs text-slate-600 dark:text-slate-300">Driver</p><p>{r.driver_name||"Not assigned"}</p>{r.driver_phone&&<a className="mt-1 inline-block rounded-full bg-indigo-700 px-4 py-2 text-sm text-white" href={"tel:"+r.driver_phone.replace(/[^+\d]/g,"")}>Call {r.driver_phone}</a>}</div>{r.notice&&<p className="rounded-xl bg-amber-50 p-3 text-sm">{r.notice}</p>}</article>)}
 {record?.tab==="progress"&&record.rows.map(a=><article className="mt-3 rounded-xl border p-3" key={a.id}><div className="flex justify-between"><div><p className="font-medium">{a.subject} · {a.assessment}</p><p className="text-xs text-slate-600 dark:text-slate-300">{a.assessment_date}</p></div><span className="font-semibold">{(100*a.score/a.max_score).toFixed(1)}%</span></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600" style={{width:(100*a.score/a.max_score)+"%"}}/></div><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{a.score} / {a.max_score} marks</p></article>)}
 {record&&record.tab!=="timetable"&&record.tab!=="attendance"&&record.rows.length===0&&<p className="mt-4 text-sm text-slate-600 dark:text-slate-300">No records available yet.</p>}</section>}</>}</div></main>;
}
