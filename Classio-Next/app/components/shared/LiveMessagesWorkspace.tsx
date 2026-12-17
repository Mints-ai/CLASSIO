"use client";
import {useState,useEffect,useRef,type FormEvent} from "react";
import {createSupabaseBrowserClient} from "../../../lib/supabase/client";
import type {FamilyChild,Conversation,FamilyMessage,MessageContact,FamilyTeacherContact} from "../../../lib/types/database";
const panel="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#181A2A]";
const button="rounded-full bg-indigo-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
const field="mt-1 block w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm dark:border-white/15 dark:bg-[#171725]";
type Contact={key:string;label:string;school_id:string;enrollment_id:string;family_id:string;teacher_id:string};
type Message=Pick<FamilyMessage,"id"|"sender_role"|"body"|"created_at">;
export function LiveMessagesWorkspace({child,pollingPaused=false}:{child?:FamilyChild;pollingPaused?:boolean}){
 const [threads,setThreads]=useState<Conversation[]>([]),[contacts,setContacts]=useState<Contact[]>([]),[selected,setSelected]=useState(""),[contact,setContact]=useState(""),[messages,setMessages]=useState<Message[]>([]),[loadedThread,setLoadedThread]=useState(""),[draft,setDraft]=useState(""),[busy,setBusy]=useState(false),[sendState,setSendState]=useState<"idle"|"sending"|"sent"|"failed">("idle"),[error,setError]=useState(""),[loaded,setLoaded]=useState(false),[epoch,setEpoch]=useState(0);
 const attempt=useRef<{thread:string;body:string;id:string}|null>(null);
 const isFamily=!!child;
 useEffect(()=>{let ignore=false;setLoaded(false);setThreads([]);setContacts([]);setSelected("");const db=createSupabaseBrowserClient();
 void(async()=>{try{
 const [list,people]=await Promise.all([db.rpc("list_my_conversations"),child?db.rpc("get_family_message_contacts",{p_enrollment_id:child.enrollment_id}):db.rpc("get_teacher_message_contacts")]);
 if(ignore)return;if(list.error||people.error)throw Error();
 setThreads((list.data??[]).filter(t=>!child||t.enrollment_id===child.enrollment_id));
 const mapped:Contact[]=child?(people.data as FamilyTeacherContact[]).map(t=>({key:t.teacher_id,label:t.teacher_name,school_id:t.school_id,enrollment_id:child.enrollment_id,family_id:t.family_id,teacher_id:t.teacher_id})):(people.data as MessageContact[]).map(t=>({key:t.enrollment_id+":"+t.family_id,label:t.pupil_name+" · "+t.class_name+" · "+t.family_name,school_id:t.school_id,enrollment_id:t.enrollment_id,family_id:t.family_id,teacher_id:t.teacher_id}));
 setContacts(mapped);setLoaded(true);
 }catch{if(!ignore){setLoaded(true);setError("Messages unavailable. Please retry when the database is connected.");}}})();
 return()=>{ignore=true;};},[child]);
 const thread=threads.find(t=>t.id===selected);
 useEffect(()=>{if(pollingPaused)return;let active=true;const db=createSupabaseBrowserClient();async function refresh(){if(!active)return;try{
 const list=await db.rpc("list_my_conversations");if(!active)return;if(list.error){setError("Could not refresh messaging access.");setThreads([]);setMessages([]);setLoadedThread("");return;}
 const next=(list.data??[]).filter(t=>!child||t.enrollment_id===child.enrollment_id);setThreads(next);
 if(!selected||!next.some(t=>t.id===selected)){setMessages([]);setLoadedThread("");if(selected)setSelected("");return;}
 const reply=await db.from("family_teacher_messages").select("id,sender_role,body,created_at").eq("thread_id",selected).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(200);
 if(!active)return;if(reply.error){setMessages([]);setLoadedThread("");setError("Could not read this conversation.");return;}
 setMessages((reply.data??[]).reverse());setLoadedThread(selected);
 }catch{if(active){setMessages([]);setLoadedThread("");setError("Connection unavailable.");}}}
 void refresh();const timer=window.setInterval(()=>{if(!document.hidden)void refresh();},10000);return()=>{active=false;window.clearInterval(timer);};},[selected,child,epoch,pollingPaused]);
 const open=async()=>{const c=contacts.find(t=>t.key===contact);if(!c||busy)return;setBusy(true);setError("");try{const r=await createSupabaseBrowserClient().rpc("open_family_teacher_thread",{p_school_id:c.school_id,p_enrollment_id:c.enrollment_id,p_family_id:c.family_id,p_teacher_id:c.teacher_id});if(r.error||!r.data)throw Error();
 setSelected(r.data);setContact("");setDraft("");setEpoch(v=>v+1);
 }catch{setError("Could not open this conversation.");}finally{setBusy(false);}};
 const send=async(e:FormEvent)=>{e.preventDefault();if(!thread||busy||!draft.trim())return;setBusy(true);setSendState("sending");setError("");const body=draft.trim();
 if(!attempt.current||attempt.current.body!==body||attempt.current.thread!==thread.id)attempt.current={body,thread:thread.id,id:crypto.randomUUID()};
 try{const r=await createSupabaseBrowserClient().rpc("send_family_teacher_message",{p_school_id:thread.school_id,p_thread_id:thread.id,p_body:body,p_request_id:attempt.current.id});if(r.error||!r.data)throw Error();setDraft("");attempt.current=null;setSendState("sent");setEpoch(v=>v+1);}catch{setSendState("failed");setError("Message delivery was not confirmed. Your text is preserved — click Retry to send without duplicates.");}finally{setBusy(false);}};
 return <section className={panel}><div className="flex flex-wrap justify-between gap-2"><div><h2 className="text-lg font-semibold">Private messages</h2><p className="text-xs text-slate-500">Live school messaging · only authorized participants</p></div><button onClick={()=>setEpoch(v=>v+1)} className="rounded-full border px-3 py-1.5 text-xs">Refresh</button></div>
 {error&&<p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}{!loaded?<p className="mt-3 text-sm">Loading conversations…</p>:<div className="mt-4 grid gap-4 md:grid-cols-[230px_1fr]"><aside className="space-y-2"><label className="text-sm">New conversation<select className={field} value={contact} onChange={e=>setContact(e.target.value)}><option value="">Choose {isFamily?"teacher":"family"}</option>{contacts.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</select></label><button className={button} disabled={!contact||busy} onClick={()=>void open()}>Open conversation</button><div className="mt-3 space-y-1">{threads.map(t=><button key={t.id} type="button" onClick={()=>{setSelected(t.id);setDraft("");setError("");setSendState("idle");attempt.current=null;}} className={"block w-full rounded-xl border p-3 text-left text-sm "+(selected===t.id?"border-indigo-500 bg-indigo-50 dark:bg-indigo-950":"border-slate-100 dark:border-white/10")}><strong>{t.counterpart}</strong><p className="text-xs text-slate-500">{t.pupil_name}</p></button>)}{!threads.length&&<p className="text-xs text-slate-500">No conversations yet.</p>}</div></aside>
 <div className="min-w-0 rounded-2xl bg-slate-50 p-3 dark:bg-white/5">{!thread?<p className="p-5 text-sm text-slate-500">Choose a conversation to read or send messages.</p>:<><div className="border-b pb-2"><strong>{thread.counterpart}</strong><p className="text-xs text-slate-500">Pupil: {thread.pupil_name}</p></div><div className="max-h-[450px] min-h-[180px] overflow-y-auto space-y-2 py-3">{loadedThread!==thread.id?<p className="text-xs text-slate-500">Loading messages…</p>:messages.map(m=>{const own=m.sender_role===(isFamily?"family":"teacher");return <div key={m.id} className={"flex "+(own?"justify-end":"justify-start")}><div className={"max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-sm "+(own?"bg-indigo-700 text-white":"border bg-white dark:border-white/10 dark:bg-[#26283a]")}><p>{m.body}</p><p className="mt-1 text-[10px] opacity-70">{new Date(m.created_at).toLocaleString("en-IN")}</p></div></div>;})}{loadedThread===thread.id&&!messages.length&&<p className="text-xs text-slate-500">No messages yet.</p>}</div><form onSubmit={send} className="space-y-1.5"><div className="flex items-end gap-2"><label className="flex-1 text-xs">Message<textarea aria-label="Message" className={field} rows={2} maxLength={2000} value={draft} onChange={e=>{setDraft(e.target.value);if(sendState!=="idle")setSendState("idle");}} required/></label><button className={button} disabled={busy||!draft.trim()}>{sendState==="sending"?"Sending…":sendState==="failed"?"Retry":"Send"}</button></div>{sendState==="sent"&&<p role="status" className="text-xs text-emerald-700 dark:text-emerald-300">Message delivered.</p>}</form></>}</div></div>}
 </section>;
}
