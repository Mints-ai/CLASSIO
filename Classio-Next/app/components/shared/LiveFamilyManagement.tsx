"use client";
import { useState, useEffect, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";
import type { AcademicResult } from "../../../lib/academics/live-academics";
import type { SchoolFamilyLink } from "../../../lib/types/database";
const panel =
  "rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#181A2A]";
const field =
  "mt-1 block w-full rounded-xl border border-slate-200 bg-white p-2.5 dark:border-white/15 dark:bg-[#171725]";
const btn = "rounded-full bg-indigo-700 px-4 py-2 text-sm text-white disabled:opacity-50";
export function LiveFamilyManagement({
  schoolId,
  academics,
}: {
  schoolId: string;
  academics: AcademicResult;
}) {
  const [links, setLinks] = useState<SchoolFamilyLink[]>([]),
    [mode, setMode] = useState<"invite" | "link" | "reissue">("invite"),
    [reissue, setReissue] = useState<SchoolFamilyLink | null>(null),
    [epoch, setEpoch] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState("");
  useEffect(() => {
    let ignore = false;
    void createSupabaseBrowserClient()
      .rpc("list_school_family_links", { p_school_id: schoolId })
      .then((r) => {
        if (!ignore) {
          if (r.error) {
            setLinks([]);
            setError("Family records unavailable.");
          } else setLinks(r.data ?? []);
        }
      });
    return () => {
      ignore = true;
    };
  }, [schoolId, epoch]);
  if (academics.status !== "ready") return <section className={panel}>Academic roster unavailable.</section>;
  const pupils = academics.data.classes.flatMap((c) => c.pupils.map((p) => ({ ...p, className: c.name })));
  const families = Array.from(
    new Map(
      links
        .filter((l) => l.family_status === "active" && l.link_status === "verified")
        .map((l) => [l.family_id, l]),
    ).values(),
  );
  const execute = async (action: () => PromiseLike<{ error: unknown }>, message: string) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const r = await action();
      if (r.error) throw Error();
      setStatus(message);
      setEpoch((v) => v + 1);
      return true;
    } catch {
      setError("Could not confirm the change. Refresh and check your details.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget),
      v = (k: string) => String(f.get(k) ?? "").trim(),
      db = createSupabaseBrowserClient();
    if (mode === "link") {
      const target = e.currentTarget;
      if (
        await execute(
          () =>
            db.rpc("add_school_family_child", {
              p_school_id: schoolId,
              p_family_id: v("family"),
              p_enrollment_id: v("pupil"),
            }),
          "Pending relationship created. Verify only after checking the guardian's authorization.",
        )
      )
        target.reset();
      return;
    }
    if (mode === "reissue" && !reissue) return;
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch("/api/admin/families/invitation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "error",
        body: JSON.stringify({
          schoolId,
          email: v("email"),
          ...(mode === "reissue"
            ? { linkId: reissue?.link_id }
            : { enrollmentId: v("pupil"), familyName: v("familyName") }),
        }),
      });
      const result = await res.json();
      if (res.ok && result.sent) setStatus("Invitation submitted for email delivery. Expires in 48 hours.");
      else if (result.issued)
        setError(
          "Invitation created, delivery unconfirmed. Check the email address and reissue the pending invitation.",
        );
      else {
        setError("Invitation unavailable. Check the details and email configuration.");
        return;
      }
      form.reset();
      setMode("invite");
      setReissue(null);
    } catch {
      setError("Delivery unknown. Check the list before retrying. Reissue any pending invitation.");
    } finally {
      setBusy(false);
      setEpoch((v) => v + 1);
    }
  };
  return (
    <section className={panel}>
      <div>
        <h2 className="text-lg font-semibold">Families & guardian access</h2>
        <p className="text-xs text-slate-500">
          Create an invitation only after verifying the recipient's relationship with the child.
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          disabled={busy}
          className={mode === "invite" ? btn : "rounded-full border px-4 py-2 text-sm"}
          onClick={() => {
            setMode("invite");
            setReissue(null);
          }}
        >
          New family invitation
        </button>
        <button
          disabled={busy}
          className={mode === "link" ? btn : "rounded-full border px-4 py-2 text-sm"}
          onClick={() => {
            setMode("link");
            setReissue(null);
          }}
        >
          Link additional child
        </button>
      </div>
      <form
        id="family-editor"
        key={reissue?.link_id ?? mode}
        onSubmit={submit}
        className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-white/5"
      >
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <h3 className="font-medium">
            {mode === "invite"
              ? "Create family invitation"
              : mode === "link"
                ? "Add a pending child link"
                : "Replace pending invitation for " + reissue?.family_name + " · " + reissue?.pupil_name}
          </h3>
          {mode !== "reissue" && (
            <label className="block text-sm">
              Pupil
              <select name="pupil" required className={field}>
                <option value="">Select pupil</option>
                {pupils.map((p) => (
                  <option key={p.enrollmentId} value={p.enrollmentId}>
                    {p.className} · {p.full_name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {mode === "link" ? (
            <label className="block text-sm">
              Existing verified family
              <select name="family" required className={field}>
                <option value="">Select family</option>
                {families.map((f) => (
                  <option key={f.family_id} value={f.family_id}>
                    {f.family_name} · {f.pupil_name} · {f.family_id.slice(-8)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              {mode === "invite" && (
                <label className="block text-sm">
                  Family name
                  <input name="familyName" className={field} required maxLength={150} />
                </label>
              )}
              <label className="block text-sm">
                Verified recipient email
                <input type="email" name="email" className={field} required maxLength={254} />
              </label>
            </>
          )}
          <button className={btn} disabled={busy}>
            {busy ? "Saving…" : mode === "link" ? "Create pending link" : "Email invitation"}
          </button>
        </fieldset>
      </form>
      {status && (
        <p role="status" className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="mt-5 space-y-2">
        <button
          className="text-sm underline"
          disabled={busy}
          onClick={() => {
            setError("");
            setEpoch((v) => v + 1);
          }}
        >
          Refresh family records
        </button>
        {links.map((l) => (
          <article key={l.link_id} className="rounded-xl border p-3 text-sm dark:border-white/10">
            <p className="font-medium">
              {l.family_name} · {l.pupil_name} · {l.family_id.slice(-8)}
            </p>
            <p className="text-xs text-slate-500">
              Family {l.family_status} · Link {l.link_status}
              {l.invitation_status
                ? " · Invitation " +
                  (l.invitation_status === "pending" && l.expires_at && Date.parse(l.expires_at) <= Date.now()
                    ? "expired"
                    : l.invitation_status)
                : ""}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {l.family_status === "active" && l.link_status === "pending" && (
                <button
                  className={btn}
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Confirm that this guardian is authorized to access this pupil's records?",
                      )
                    )
                      void execute(
                        () =>
                          createSupabaseBrowserClient().rpc("admin_verify_family_student_link", {
                            p_link_id: l.link_id,
                          }),
                        "Relationship verified.",
                      );
                  }}
                >
                  Verify link
                </button>
              )}
              {l.link_status !== "revoked" && (
                <button
                  className="rounded-full border px-3 py-1.5 text-red-600"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm("Revoke access to this pupil?"))
                      void execute(
                        () =>
                          createSupabaseBrowserClient().rpc("admin_revoke_family_student_link", {
                            p_link_id: l.link_id,
                            p_reason: "Revoked by school administrator",
                          }),
                        "Relationship revoked.",
                      );
                  }}
                >
                  Revoke link
                </button>
              )}
              {l.family_status === "pending" && l.link_status === "pending" && (
                <button
                  className="rounded-full border px-3 py-1.5"
                  disabled={busy}
                  onClick={() => {
                    setMode("reissue");
                    setReissue(l);
                    document.getElementById("family-editor")?.scrollIntoView({ block: "center" });
                  }}
                >
                  Reissue invitation
                </button>
              )}
              {l.invitation_id && l.invitation_status === "pending" && (
                <button
                  className="rounded-full border px-3 py-1.5"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm("Revoke this unused invitation?"))
                      void execute(
                        () =>
                          createSupabaseBrowserClient().rpc("admin_revoke_family_invitation", {
                            p_invitation_id: l.invitation_id!,
                          }),
                        "Invitation revoked.",
                      );
                  }}
                >
                  Revoke invitation
                </button>
              )}
            </div>
          </article>
        ))}
        {!links.length && <p className="text-sm text-slate-500">No family links available.</p>}
      </div>
    </section>
  );
}
