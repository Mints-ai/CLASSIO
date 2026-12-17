"use client";
import { useState, useEffect, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";
import type { AcademicResult } from "../../../lib/academics/live-academics";
import type {
  FamilyChild,
  FamilyLearningPost,
  LearningPost,
  LearningKind,
  LearningStatus,
  LearningAttachment,
  LearningPostRevision,
  LearningPostReview,
} from "../../../lib/types/database";
import { SharedModalBackdrop } from "./BentoShell";

const panel = "rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#181A2A]";
const field = "mt-1 block w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm dark:border-white/15 dark:bg-[#171725]";
const btn = "rounded-full bg-indigo-700 px-4 py-2 text-sm text-white disabled:opacity-50";
const kinds: LearningKind[] = ["notice", "homework", "event", "activity", "lesson_recap", "material"];
const label = (s: string) => s.replaceAll("_", " ");
const BUCKET = "classio-learning";
const allowed = ["application/pdf", "video/mp4", "video/webm"];

export function LearningFiles({ schoolId, postId, editable }: { schoolId: string; postId: string; editable: boolean }) {
  const [rows, setRows] = useState<LearningAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [epoch, setEpoch] = useState(0);

  useEffect(() => {
    let ignore = false;
    void createSupabaseBrowserClient()
      .rpc("get_learning_attachments", { p_school_id: schoolId, p_post_id: postId })
      .then((r) => {
        if (!ignore) {
          if (r.error) setError("Attachments unavailable.");
          else setRows(r.data ?? []);
        }
      });
    return () => {
      ignore = true;
    };
  }, [schoolId, postId, epoch]);

  const action = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
      setEpoch((v) => v + 1);
    } catch {
      setError("Attachment operation was not confirmed. Refresh and retry or cancel the pending attachment.");
      setEpoch((v) => v + 1);
    } finally {
      setBusy(false);
    }
  };

  const upload = (file: File) => {
    if (!allowed.includes(file.type) || file.size < 1 || file.size > 26214400) {
      setError("Choose a PDF, MP4 or WebM file up to 25 MB.");
      return;
    }
    return void action(async () => {
      const db = createSupabaseBrowserClient();
      const r = await db.rpc("register_learning_attachment", {
        p_school_id: schoolId,
        p_post_id: postId,
        p_filename: file.name.slice(0, 180),
        p_mime: file.type,
        p_size: file.size,
      });
      const row = r.data?.[0];
      if (r.error || !row) throw Error();
      const up = await db.storage.from(BUCKET).upload(row.object_path, file, { contentType: file.type, upsert: false });
      if (up.error) {
        // Best-effort cleanup so an interrupted upload does not leave a blocking pending attachment.
        try {
          await db.rpc("cancel_learning_attachment", { p_attachment_id: row.id });
        } catch {
          // Ignore cleanup errors; the user can still retry or remove manually.
        }
        throw Error();
      }
      const done = await db.rpc("finalize_learning_attachment", { p_attachment_id: row.id });
      if (done.error || !done.data) throw Error();
    });
  };

  const download = (r: LearningAttachment) =>
    void action(async () => {
      const res = await createSupabaseBrowserClient().storage.from(BUCKET).download(r.object_path);
      if (res.error || !res.data) throw Error();
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = r.filename;
      a.rel = "noopener";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

  const remove = (r: LearningAttachment) => {
    if (!window.confirm("Remove this attachment from the draft?")) return;
    void action(async () => {
      const db = createSupabaseBrowserClient();
      const removed = await db.storage.from(BUCKET).remove([r.object_path]);
      if (removed.error) throw Error();
      const result = await db.rpc("cancel_learning_attachment", { p_attachment_id: r.id });
      if (result.error || !result.data) throw Error();
    });
  };

  return (
    <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/5">
      <p className="font-medium">Private attachments</p>
      {!rows.length && <p className="text-xs text-slate-500">No attached files.</p>}
      {rows.map((r) => (
        <div key={r.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 border-b py-2">
          <span className="break-all">
            {r.filename} · {Math.ceil(r.size_bytes / 1024)} KB · {r.status}
          </span>
          <div className="flex gap-2">
            {r.status === "ready" && (
              <button className="rounded-full border px-3 py-1 text-xs" disabled={busy} onClick={() => download(r)}>
                Download
              </button>
            )}
            {editable && r.status === "pending" && (
              <button
                className="rounded-full border px-3 py-1 text-xs"
                disabled={busy}
                onClick={() =>
                  void action(async () => {
                    const r2 = await createSupabaseBrowserClient().rpc("finalize_learning_attachment", { p_attachment_id: r.id });
                    if (r2.error || !r2.data) throw Error();
                  })
                }
              >
                Finalize upload
              </button>
            )}
            {editable && (
              <button className="rounded-full border px-3 py-1 text-xs text-red-600" onClick={() => remove(r)} disabled={busy}>
                Remove
              </button>
            )}
          </div>
        </div>
      ))}
      {editable && (
        <label className="mt-3 block text-xs">
          <span>Upload PDF or video (maximum 25 MB)</span>
          <input
            className={field}
            type="file"
            accept="application/pdf,video/mp4,video/webm"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload(file);
            }}
          />
        </label>
      )}
      {busy && (
        <p role="status" className="text-xs">
          Working…
        </p>
      )}
      {error && (
        <p className="text-xs text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

type EditingModal =
  | { mode: "new" }
  | { mode: "edit"; post: LearningPost }
  | { mode: "replace"; target: LearningPost };

export function LiveLearningWorkspace({
  schoolId,
  staffId,
  isAdmin,
  academics,
}: {
  schoolId: string;
  staffId: string;
  isAdmin: boolean;
  academics: AcademicResult;
}) {
  const [posts, setPosts] = useState<LearningPost[]>([]);
  const [revisions, setRevisions] = useState<LearningPostRevision[]>([]);
  const [reviews, setReviews] = useState<LearningPostReview[]>([]);
  const [opened, setOpened] = useState("");
  const [historyOpen, setHistoryOpen] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [kindFilter, setKindFilter] = useState("all");
  const [editing, setEditing] = useState<EditingModal | null>(null);
  const [draftRequestId, setDraftRequestId] = useState("");
  const [review, setReview] = useState<{ post: LearningPost; status: LearningStatus } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [epoch, setEpoch] = useState(0);

  const year = academics.status === "ready" ? academics.data.year : null;

  useEffect(() => {
    let ignore = false;
    setPosts([]);
    setRevisions([]);
    setReviews([]);
    if (!year) return;
    void fetch("/api/v1/recaps")
      .then(async (res) => {
        if (!res.ok) throw Error();
        return (await res.json()) as {
          posts?: LearningPost[];
          revisions?: LearningPostRevision[];
          reviews?: LearningPostReview[];
        };
      })
      .then((data) => {
        if (ignore) return;
        setPosts(data.posts ?? []);
        setRevisions(data.revisions ?? []);
        setReviews(data.reviews ?? []);
      })
      .catch(() => {
        if (!ignore) setError("Learning records unavailable.");
      });
    return () => {
      ignore = true;
    };
  }, [schoolId, year, epoch]);

  if (academics.status !== "ready" || !year) {
    return <section className={panel}>Current academic year unavailable.</section>;
  }

  const classes = academics.data.classes;

  const postRecapApi = async (payload: Record<string, unknown>, message: string) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch("/api/v1/recaps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not save this change. Check approval status, attachments and your permissions.");
        return false;
      }
      setStatus(message);
      setEpoch((v) => v + 1);
      return true;
    } catch {
      setError("Could not save this change. Check approval status, attachments and your permissions.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? "");
    const old = editing.mode === "edit" ? editing.post : undefined;
    const target = editing.mode === "replace" ? editing.target : undefined;
    const ok = await postRecapApi(
      {
        action: "save_draft",
        schoolId,
        yearId: year.id,
        classId: old ? old.class_id : target ? target.class_id : v("class") || null,
        kind: old ? old.kind : target ? target.kind : (v("kind") as LearningKind),
        title: v("title"),
        body: v("body"),
        dueDate: v("date") || null,
        location: v("location"),
        requestId: draftRequestId || crypto.randomUUID(),
        ...(old ? { postId: old.id, expectedUpdatedAt: old.updated_at } : {}),
        ...(target ? { replacesPostId: target.id } : {}),
      },
      target
        ? "Replacement draft saved. The published recap stays live until management approves this replacement."
        : "Draft saved. Attach files if needed, then submit for approval."
    );
    if (ok) setEditing(null);
  };

  const transition = async (p: LearningPost, next: LearningStatus, note = "") => {
    const payload =
      next === "pending_approval"
        ? { action: "submit", schoolId, postId: p.id, expectedUpdatedAt: p.updated_at }
        : next === "archived"
        ? { action: "archive", schoolId, postId: p.id, expectedUpdatedAt: p.updated_at }
        : { action: "review", schoolId, postId: p.id, decision: next, note, expectedUpdatedAt: p.updated_at };
    if (await postRecapApi(payload, "Post " + label(next) + ".")) {
      setReview(null);
    }
  };

  const editable = (p: LearningPost) => (isAdmin || p.author_staff_id === staffId) && ["draft", "changes_requested"].includes(p.status);

  return (
    <section className={panel}>
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Notices, homework & learning</h2>
          <p className="text-xs text-slate-500">Live posts · teacher drafts require management MFA approval; revisions & review decisions are audited</p>
        </div>
        <button
          className={btn}
          disabled={!isAdmin && !classes.length}
          onClick={() => {
            setDraftRequestId(crypto.randomUUID());
            setEditing({ mode: "new" });
            setError("");
          }}
        >
          Create post
        </button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-sm">
          Class
          <select className={field} value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            <option value="all">All accessible classes</option>
            <option value="school">School-wide</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Type
          <select className={field} value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
            <option value="all">All types</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {label(k)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {status && (
        <p role="status" className="mt-3 text-sm text-emerald-700">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="mt-4 space-y-3">
        {posts
          .filter(
            (p) =>
              (classFilter === "all" || (classFilter === "school" ? !p.class_id : p.class_id === classFilter)) &&
              (kindFilter === "all" || p.kind === kindFilter)
          )
          .map((p) => {
            const postRevs = revisions.filter((r) => r.post_id === p.id);
            const postReviews = reviews.filter((rv) => rv.post_id === p.id);
            const openReplacement =
              p.status === "approved"
                ? posts.find(
                    (item) =>
                      item.replaces_post_id === p.id &&
                      ["draft", "pending_approval", "changes_requested"].includes(item.status)
                  )
                : undefined;
            const replacedPost = p.replaces_post_id ? posts.find((item) => item.id === p.replaces_post_id) : undefined;
            return (
              <article key={p.id} className="rounded-xl border p-4 dark:border-white/10">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500 capitalize">
                      {label(p.kind)} · {p.class_id ? classes.find((c) => c.id === p.class_id)?.name ?? "Class" : "School-wide"}
                    </p>
                    <h3 className="font-semibold">{p.title}</h3>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-xs capitalize dark:bg-white/10">{label(p.status)}</span>
                </div>
                {p.replaces_post_id && (
                  <p className="mt-1 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                    Replacement draft for &ldquo;{replacedPost?.title ?? "published recap"}&rdquo; (previous approved recap stays live until approved)
                  </p>
                )}
                {openReplacement && (
                  <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Live approved recap · Replacement &ldquo;{openReplacement.title}&rdquo; awaiting review ({label(openReplacement.status)})
                  </p>
                )}
                <p className="mt-2 whitespace-pre-wrap break-words text-sm">{p.body}</p>
                {p.due_date && <p className="mt-2 text-xs text-slate-500">Date: {p.due_date}</p>}
                {p.event_location && <p className="text-xs">Location: {p.event_location}</p>}
                {p.review_note && <p className="mt-2 text-xs text-amber-700">Review: {p.review_note}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="rounded-full border px-3 py-1.5 text-sm" onClick={() => setOpened(opened === p.id ? "" : p.id)}>
                    {opened === p.id ? "Hide" : "Show"} attachments
                  </button>
                  <button className="rounded-full border px-3 py-1.5 text-sm" onClick={() => setHistoryOpen(historyOpen === p.id ? "" : p.id)}>
                    {historyOpen === p.id ? "Hide" : "Show"} revisions & audit ({postRevs.length}/{postReviews.length})
                  </button>
                  {editable(p) && (
                    <>
                      <button
                        className="rounded-full border px-3 py-1.5 text-sm"
                        onClick={() => {
                          setDraftRequestId(crypto.randomUUID());
                          setEditing({ mode: "edit", post: p });
                        }}
                      >
                        Edit
                      </button>
                      <button className={btn} disabled={busy} onClick={() => void transition(p, "pending_approval")}>
                        Submit for approval
                      </button>
                    </>
                  )}
                  {p.status === "approved" && !openReplacement && (isAdmin || (p.class_id && classes.some((c) => c.id === p.class_id))) && (
                    <button
                      className="rounded-full border px-3 py-1.5 text-sm"
                      disabled={busy}
                      onClick={() => {
                        setDraftRequestId(crypto.randomUUID());
                        setEditing({ mode: "replace", target: p });
                        setError("");
                      }}
                    >
                      Create replacement
                    </button>
                  )}
                  {isAdmin && p.status === "pending_approval" && (
                    <>
                      <button className={btn} disabled={busy} onClick={() => setReview({ post: p, status: "approved" })}>
                        Approve & publish
                      </button>
                      <button
                        className="rounded-full border px-3 py-1.5 text-sm"
                        disabled={busy}
                        onClick={() => setReview({ post: p, status: "changes_requested" })}
                      >
                        Request changes
                      </button>
                    </>
                  )}
                  {isAdmin && p.status === "approved" && (
                    <button
                      className="rounded-full border px-3 py-1.5 text-sm"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("Archive this published post? Families will no longer see it.")) {
                          void transition(p, "archived");
                        }
                      }}
                    >
                      Archive
                    </button>
                  )}
                </div>
                {opened === p.id && <LearningFiles schoolId={schoolId} postId={p.id} editable={editable(p)} />}
                {historyOpen === p.id && (
                  <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-white/5">
                    <p className="font-semibold">Revisions ({postRevs.length})</p>
                    {postRevs.map((rv) => (
                      <div key={rv.id} className="border-b border-slate-200 pb-1.5 dark:border-white/10">
                        <span className="font-medium">
                          Rev {rv.revision_number} ({rv.status})
                        </span>{" "}
                        · {rv.title}
                      </div>
                    ))}
                    <p className="pt-1 font-semibold">Review decisions ({postReviews.length})</p>
                    {!postReviews.length && <p className="text-slate-500">No review transitions recorded yet.</p>}
                    {postReviews.map((au) => (
                      <div key={au.id} className="border-b border-slate-200 pb-1.5 dark:border-white/10">
                        <span className="font-medium capitalize">{label(au.decision)}</span> (Rev {au.revision_number}: {au.from_status} →{" "}
                        {au.to_status}){au.review_note ? ` · "${au.review_note}"` : ""}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        {!posts.length && <p className="text-sm text-slate-500">No posts yet.</p>}
      </div>
      {editing && (
        <SharedModalBackdrop
          title={editing.mode === "new" ? "Create draft" : editing.mode === "replace" ? "Create replacement draft" : "Edit draft"}
          subtitle={editing.mode === "replace" ? `Current approved recap "${editing.target.title}" remains visible until approved.` : undefined}
          protectEdits
          busy={busy}
          onClose={() => setEditing(null)}
        >
          <form className="space-y-3 text-sm" onSubmit={save}>
            {editing.mode === "new" && (
              <>
                <label className="block">
                  Type
                  <select className={field} name="kind">
                    {kinds.map((k) => (
                      <option key={k} value={k}>
                        {label(k)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  Class
                  <select name="class" className={field} required={!isAdmin}>
                    {isAdmin && <option value="">School-wide (notice, event, activity)</option>}
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <label className="block">
              Title
              <input
                className={field}
                name="title"
                required
                maxLength={150}
                defaultValue={editing.mode === "edit" ? editing.post.title : editing.mode === "replace" ? editing.target.title : ""}
              />
            </label>
            <label className="block">
              Content
              <textarea
                className={field}
                name="body"
                rows={5}
                maxLength={12000}
                defaultValue={editing.mode === "edit" ? editing.post.body : editing.mode === "replace" ? editing.target.body : ""}
              />
            </label>
            <label className="block">
              Due / event date
              <input
                className={field}
                type="date"
                name="date"
                defaultValue={editing.mode === "edit" ? editing.post.due_date ?? "" : editing.mode === "replace" ? editing.target.due_date ?? "" : ""}
              />
            </label>
            <label className="block">
              Location (optional)
              <input
                className={field}
                name="location"
                maxLength={200}
                defaultValue={editing.mode === "edit" ? editing.post.event_location : editing.mode === "replace" ? editing.target.event_location : ""}
              />
            </label>
            {error && (
              <p role="alert" className="text-red-600">
                {error}
              </p>
            )}
            <button className={btn} disabled={busy}>
              Save draft
            </button>
          </form>
        </SharedModalBackdrop>
      )}
      {review && (
        <SharedModalBackdrop
          title={review.status === "approved" ? "Publish this post?" : "Request revisions"}
          subtitle={review.post.title}
          protectEdits
          busy={busy}
          onClose={() => setReview(null)}
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void transition(review.post, review.status, String(new FormData(e.currentTarget).get("note") ?? ""));
            }}
          >
            <label className="block text-sm">
              Review note
              <textarea className={field} name="note" maxLength={500} rows={3} required={review.status === "changes_requested"} />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <button className={btn} disabled={busy}>
              {review.status === "approved" ? "Publish" : "Request changes"}
            </button>
          </form>
        </SharedModalBackdrop>
      )}
    </section>
  );
}

export function LiveFamilyLearning({ child }: { child: FamilyChild }) {
  const [rows, setRows] = useState<FamilyLearningPost[]>([]);
  const [kind, setKind] = useState("all");
  const [open, setOpen] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [epoch, setEpoch] = useState(0);

  const [loading, setLoading] = useState(true);
  const visible = rows.filter(p => kind === "all" || p.kind === kind);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError("");
    setRows([]);
    setOpen("");
    void createSupabaseBrowserClient()
      .rpc("get_my_child_learning_posts", { p_enrollment_id: child.enrollment_id })
      .then((r) => {
        if (!ignore) {
          setLoading(false);
          if (r.error) setError("Learning records unavailable.");
          else setRows(r.data ?? []);
        }
      }, () => {
        if (!ignore) {
          setLoading(false);
          setError("Learning records unavailable.");
        }
      });
    return () => {
      ignore = true;
    };
  }, [child.enrollment_id, epoch]);

  const respond = async (p: FamilyLearningPost, response: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await createSupabaseBrowserClient().rpc("set_family_learning_response", {
        p_post_id: p.id,
        p_enrollment_id: child.enrollment_id,
        p_response: response,
      });
      if (r.error || !r.data) throw Error();
      setRows((prev) => prev.map((x) => (x.id === p.id ? { ...x, response } : x)));
    } catch {
      setError("Response was not confirmed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={panel}>
      <div className="flex justify-between">
        <h2 className="text-lg font-semibold">Learning & school notices</h2>
        <button className="rounded-full border px-3 py-1.5 text-xs" onClick={() => setEpoch((v) => v + 1)}>
          Refresh
        </button>
      </div>
      <label className="mt-3 block text-sm">
        Show
        <select className={field} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All posts</option>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {label(k)}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
      {loading && <p role="status" className="mt-4 text-sm">Loading learning posts…</p>}
      {visible.map((p) => (
          <article key={p.id} className="mt-4 rounded-3xl border border-slate-100 bg-slate-50 p-5 shadow-sm dark:border-white/10 dark:bg-white/5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="rounded-full bg-indigo-100 px-3 py-1 font-medium capitalize text-indigo-800">{label(p.kind)}</span>
              <time className="text-slate-500" dateTime={p.created_at}>{new Date(p.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</time>
            </div>
            <h3 className="mt-3 break-words text-lg font-semibold">{p.title}</h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm">{p.body}</p>
            {p.due_date && <p className="mt-2 text-xs">Date: {p.due_date}</p>}
            {p.event_location && <p className="text-xs">Location: {p.event_location}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="rounded-full border px-3 py-1.5 text-sm" onClick={() => setOpen(open === p.id ? "" : p.id)}>
                {open === p.id ? "Hide files" : "View files"}
              </button>
              {(p.kind === "homework" ? ["done", "not_done"] : p.kind === "event" || p.kind === "activity" ? ["attending", "not_attending"] : ["read"]).map(
                (r) => (
                  <button
                    key={r}
                    aria-pressed={p.response === r}
                    className={p.response === r ? btn : "rounded-full border px-3 py-1.5 text-sm"}
                    disabled={busy}
                    onClick={() => void respond(p, r)}
                  >
                    {label(r)}
                  </button>
                )
              )}
            </div>
            {open === p.id && <LearningFiles schoolId={p.school_id} postId={p.id} editable={false} />}
          </article>
        ))}
      {!loading && !error && !visible.length && <p className="mt-4 text-sm text-slate-500">No approved posts for this selection.</p>}
    </section>
  );
}
