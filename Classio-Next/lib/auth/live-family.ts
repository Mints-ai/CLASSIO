import {createSupabaseServerClient} from "../supabase/server";
import type {FamilyChild,FamilyEnrollmentHistory} from "../types/database";
export type FamilyResolution={status:"ready";userId:string;children:FamilyChild[];history:FamilyEnrollmentHistory[];historyUnavailable?:boolean;schoolId:string}|{status:"denied"|"unavailable"|"migration_required"};
export async function resolveLiveFamily():Promise<FamilyResolution>{
 try{
  const db=await createSupabaseServerClient();
  const {data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user)return {status:"denied"};
  const {data:profile,error}=await db.from("user_profiles").select("school_id,role,status").eq("id",user.id).maybeSingle();
  if(error)return {status:"unavailable"};
  if(!profile||profile.role!=="family"||profile.status!=="active")return {status:"denied"};
  const family=await db.rpc("current_active_family_id");
  if(family.error)return {status:"unavailable"};
  if(!family.data)return {status:"denied"};
  const children=await db.rpc("get_my_family_children");
  if(children.error)return {status:["PGRST202","42883"].includes(children.error.code)?"migration_required":"unavailable"};
  const hist=await db.rpc("get_my_family_enrollment_history");
  const historyUnavailable=Boolean(hist.error);
  const history=(!hist.error&&Array.isArray(hist.data)?hist.data:[]) as FamilyEnrollmentHistory[];
  return {status:"ready",userId:user.id,schoolId:profile.school_id,children:children.data??[],history,historyUnavailable};
 }catch{return {status:"unavailable"};}
}
