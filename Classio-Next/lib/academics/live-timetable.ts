import { createSupabaseServerClient } from "../supabase/server";
import type { TimetablePeriod } from "../types/database";
type Client=Awaited<ReturnType<typeof createSupabaseServerClient>>;
export type TimetableResult={status:"ready";periods:TimetablePeriod[]}|{status:"unavailable"|"migration_required"|"denied"};
export async function loadLiveTimetable(schoolId:string,yearId:string|null,client?:Client):Promise<TimetableResult>{
 if(!yearId)return {status:"ready",periods:[]};
 try{
  const db=client??await createSupabaseServerClient(),periods:TimetablePeriod[]=[];
  for(let start=0;start<20000;start+=500){
   const {data,error}=await db.from("school_timetable_periods").select("*").eq("school_id",schoolId).eq("academic_year_id",yearId).order("id").range(start,start+499);
   if(error?.code==="42501")return {status:"denied"};
   if(error||!data)return {status:["42P01","PGRST205"].includes(error?.code??"")?"migration_required":"unavailable"};
   periods.push(...data);
   if(data.length<500)return {status:"ready",periods:periods.sort((a,b)=>a.day_of_week-b.day_of_week||a.start_minute-b.start_minute)};
  }
 }catch{}
 return {status:"unavailable"};
}
