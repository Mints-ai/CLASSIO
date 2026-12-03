import { createSupabaseServerClient } from "../supabase/server";
import type { AuthenticatedStaffContext } from "../auth/server-auth";
import type { AcademicResult } from "./live-academics";
import type { AdmissionStatus, AttendanceStatus } from "../types/database";
export type AdmissionRow = {id:string; class_id:string; application_reference:string; pupil_name:string; guardian_name:string; guardian_contact:string; received_on:string; status:AdmissionStatus};
export type LiveEnrollmentNotice = {id:string; pupilName:string; className:string; rollNumber:string; createdAt:string; readAt:string|null};
export type LiveOperations = {status:"ready"; admissions:AdmissionRow[]; notices:LiveEnrollmentNotice[]; attendance:Record<string,AttendanceStatus>; today:string} | {status:"migration_required"|"unavailable"};
type Client=Awaited<ReturnType<typeof createSupabaseServerClient>>;
const todayInIndia=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
class ReadError extends Error { constructor(public code?:string){super("Live data unavailable");} }
async function readAll<T>(query:(start:number,end:number)=>PromiseLike<{data:T[]|null,error:{code?:string}|null}>):Promise<T[]> {
 const rows:T[]=[];
 for(let start=0;start<20000;start+=500){
  const {data,error}=await query(start,start+499);
  if(error||!data) throw new ReadError(error?.code);
  rows.push(...data);
  if(data.length<500)return rows;
 }
 throw new ReadError();
}
export async function loadLiveOperations(staff:AuthenticatedStaffContext,academics:AcademicResult,override?:Client):Promise<LiveOperations> {
 if(academics.status!=="ready"||(staff.role==="school_admin"&&staff.aal!=="aal2"))return {status:"unavailable"};
 try{
  const db=override??await createSupabaseServerClient(),today=todayInIndia(),school=staff.schoolId;
  const admissions=staff.role==="school_admin"&&academics.data.year
   ?await readAll<AdmissionRow>((f,t)=>db.from("admission_applications").select("id,class_id,application_reference,pupil_name,guardian_name,guardian_contact,received_on,status")
      .eq("school_id",school).eq("academic_year_id",academics.data.year!.id).order("id").range(f,t)):[];
  const pupils=new Map(academics.data.classes.flatMap(c=>c.pupils.map(p=>[p.enrollmentId,{p,c}] as const)));
  const raw=staff.role==="teacher"?await readAll((f,t)=>db.from("enrollment_notifications").select("id,enrollment_id,created_at,read_at")
   .eq("school_id",school).eq("staff_id",staff.staffId).order("id").range(f,t)):[];
  const notices=raw.flatMap(n=>{const pair=pupils.get(n.enrollment_id);return pair?[{id:n.id,pupilName:pair.p.full_name,className:pair.c.name,rollNumber:pair.p.rollNumber,createdAt:n.created_at,readAt:n.read_at}]:[]}).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const attendance:Record<string,AttendanceStatus>={};
  const records=await readAll((f,t)=>db.from("pupil_attendance").select("enrollment_id,status").eq("school_id",school).eq("attendance_date",today).order("enrollment_id").range(f,t));
  for(const r of records)if(pupils.has(r.enrollment_id))attendance[r.enrollment_id]=r.status;
  return {status:"ready",admissions,notices,attendance,today};
 }catch(e){return {status:e instanceof ReadError&&["42P01","PGRST205","PGRST202"].includes(e.code??"")?"migration_required":"unavailable"};}
}
