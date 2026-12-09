"use client";

import { useState, type FormEvent } from "react";
import type { AcademicResult, AdminAcademicManagementResult, AdminEnrollmentRecord } from "../../../lib/academics/live-academics";
import { SharedModalBackdrop } from "./BentoShell";

const panel = "rounded-[24px] border border-white/95 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#181A2A]";
const muted = "text-sm text-slate-600 dark:text-slate-300";
const field = "mt-1 block w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm dark:border-white/15 dark:bg-[#171725]";
const btn = "rounded-full bg-indigo-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
const secondaryBtn = "rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium dark:border-white/15 disabled:opacity-50";

const todayInIndia = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

type ModalState =
  | { kind: "provision" }
  | { kind: "assign"; classId: string; className: string; academicYearId: string }
  | { kind: "create_year" }
  | { kind: "create_class"; academicYearId: string }
  | {
      kind: "transfer";
      enrollment: AdminEnrollmentRecord;
      studentName: string;
      fromClassName: string;
      requestId: string;
    }
  | {
      kind: "promote";
      enrollment: AdminEnrollmentRecord;
      studentName: string;
      fromClassName: string;
      fromYearName: string;
      requestId: string;
    }
  | {
      kind: "history";
      studentId: string;
      studentName: string;
      admissionCode: string;
    };

async function staffInviteTokenPair() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return {
    token,
    hash: Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join(""),
  };
}

async function postAdminJson(endpoint: string, payload: Record<string, unknown>) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean; authStatus?: string; authAdminConfigured?: boolean };
  if (!response.ok) {
    throw new Error(data.error || "Could not complete request.");
  }
  return data;
}

export function LiveAcademicWorkspace({
  result,
  view,
  isAdmin,
  onRefresh,
  staffId,
  adminManagement,
}: {
  result: AcademicResult;
  view: "overview" | "classes" | "people" | "operations";
  isAdmin: boolean;
  onRefresh: () => void;
  staffId?: string;
  adminManagement?: AdminAcademicManagementResult;
}) {
  const [selectedClass, setSelectedClass] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedYearId, setSelectedYearId] = useState<string>("");
  const [modal, setModal] = useState<ModalState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [issuedInvite, setIssuedInvite] = useState<{ email: string; token: string } | null>(null);
  const [promoteYearId, setPromoteYearId] = useState("");

  if (view === "operations") {
    return (
      <section className={panel}>
        <h2 className="font-medium">Operational modules</h2>
        <p className={`mt-2 ${muted}`}>
          Attendance, notices and classroom operations are not yet connected to Supabase. No demo records are shown here.
        </p>
      </section>
    );
  }

  if (result.status !== "ready") {
    return (
      <section className={panel} role="alert">
        <h2 className="font-semibold">Academic records unavailable</h2>
        <p className={`mt-2 ${muted}`}>The live database could not be read. No sample records have been substituted.</p>
        <button type="button" onClick={onRefresh} className="mt-3 rounded-full bg-indigo-600 px-4 py-2 text-sm text-white">
          Retry
        </button>
      </section>
    );
  }

  const { year, classes, staff } = result.data;
  const adminData = isAdmin && adminManagement?.status === "ready" ? adminManagement.data : null;
  const activeYearId = selectedYearId || year?.id || adminData?.years[0]?.id || "";
  const activeYearObj = adminData?.years.find((y) => y.id === activeYearId) ?? year;

  const yearClasses = adminData
    ? adminData.classes
        .filter((c) => c.academic_year_id === activeYearId)
        .map((c) => {
          const classAssignments = adminData.assignments.filter((a) => a.academic_year_id === activeYearId && a.class_id === c.id);
          const classEnrollments = adminData.enrollments.filter(
            (e) => e.academic_year_id === activeYearId && e.class_id === c.id && e.status === "active"
          );
          const teachers = classAssignments
            .map((a) => {
              const member = adminData.staff.find((s) => s.id === a.staff_id);
              return member ? { id: member.id, name: member.full_name, primary: a.is_primary, isActive: member.is_active } : null;
            })
            .filter((t): t is { id: string; name: string; primary: boolean; isActive: boolean } => Boolean(t));
          const pupils = classEnrollments
            .map((e) => {
              const pupil = adminData.students.find((s) => s.id === e.student_id);
              return pupil
                ? {
                    id: pupil.id,
                    full_name: pupil.full_name,
                    admission_code: pupil.admission_code,
                    rollNumber: e.roll_number,
                    enrollmentId: e.id,
                    enrollment: e,
                  }
                : null;
            })
            .filter((p): p is NonNullable<typeof p> => Boolean(p))
            .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true }));
          return { ...c, teachers, pupils };
        })
        .sort((a, b) => a.grade_code.localeCompare(b.grade_code, undefined, { numeric: true }))
    : classes.map((c) => ({
        ...c,
        teachers: c.teachers.map((t) => ({ ...t, isActive: true })),
        pupils: c.pupils.map((p) => ({
          ...p,
          enrollment: {
            id: p.enrollmentId,
            student_id: p.id,
            academic_year_id: year?.id ?? "",
            class_id: c.id,
            roll_number: p.rollNumber,
            status: "active" as const,
            enrolled_at: year?.start_date ?? todayInIndia(),
            ended_at: null,
          },
        })),
      }));

  const staffList = adminData ? adminData.staff : staff.map((s) => ({ ...s, email: "", user_id: null as string | null }));
  const activeTeachers = staffList.filter((s) => s.staff_role === "teacher" && s.is_active);
  const priorYearActiveEnrollments = adminData
    ? adminData.enrollments.filter((e) => e.status === "active" && e.academic_year_id !== year?.id)
    : [];

  const count = yearClasses.reduce((total, cls) => total + cls.pupils.length, 0);
  const title = view === "overview" ? "Academic overview" : view === "classes" ? (isAdmin ? "Classes & staff" : "My classes") : "Class roster";
  const filtered = yearClasses.filter((cls) => selectedClass === "all" || cls.id === selectedClass);

  const runAction = async (work: () => Promise<string>) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const msg = await work();
      setStatus(msg);
      onRefresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleModalSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!modal) return;
    const f = new FormData(e.currentTarget);
    const val = (k: string) => String(f.get(k) ?? "").trim();

    if (modal.kind === "provision") {
      const ok = await runAction(async () => {
        const res = await postAdminJson("/api/v1/roster", {
          action: "provision",
          email: val("email"),
          fullName: val("fullName"),
          staffRole: val("staffRole"),
          title: val("title"),
          temporaryPassword: String(f.get("temporaryPassword") ?? ""),
          provisionAuthAccount: f.get("provisionAuthAccount") === "on",
        });
        if (res.authStatus === "created") return "Staff account created and linked.";
        if (res.authStatus === "invited") return "Staff invitation sent and record provisioned.";
        return res.authAdminConfigured
          ? "Staff record provisioned and linked if verified Auth account existed."
          : "Staff record saved. Issue a verified staff invite below so they can activate their login.";
      });
      if (ok) setModal(null);
      return;
    }

    if (modal.kind === "assign") {
      const ok = await runAction(async () => {
        await postAdminJson("/api/v1/roster", {
          action: "assign_class",
          academicYearId: modal.academicYearId,
          classId: modal.classId,
          staffId: val("staffId"),
          isPrimary: f.get("isPrimary") === "on",
        });
        return `Teacher assigned to ${modal.className}.`;
      });
      if (ok) setModal(null);
      return;
    }

    if (modal.kind === "create_year") {
      const ok = await runAction(async () => {
        const res = (await postAdminJson("/api/v1/roster", {
          action: "create_year",
          name: val("name"),
          startDate: val("startDate"),
          endDate: val("endDate"),
          makeCurrent: f.get("makeCurrent") === "on",
        })) as { academicYearId?: string };
        if (res.academicYearId) setSelectedYearId(res.academicYearId);
        return "Academic year created.";
      });
      if (ok) setModal(null);
      return;
    }

    if (modal.kind === "create_class") {
      const ok = await runAction(async () => {
        await postAdminJson("/api/v1/roster", {
          action: "create_class",
          academicYearId: modal.academicYearId,
          gradeCode: val("gradeCode"),
          name: val("name"),
          subjectFocus: val("subjectFocus"),
        });
        return "Class created.";
      });
      if (ok) setModal(null);
      return;
    }

    if (modal.kind === "transfer") {
      const ok = await runAction(async () => {
        await postAdminJson("/api/v1/roster", {
          action: "transfer",
          fromEnrollmentId: modal.enrollment.id,
          toClassId: val("toClassId"),
          newRollNumber: val("newRollNumber"),
          effectiveDate: val("effectiveDate"),
          reason: val("reason"),
          carryTransport: f.get("carryTransport") === "on",
          requestId: modal.requestId,
        });
        return `${modal.studentName} transferred.`;
      });
      if (ok) setModal(null);
      return;
    }

    if (modal.kind === "promote") {
      const ok = await runAction(async () => {
        await postAdminJson("/api/v1/roster", {
          action: "promote",
          fromEnrollmentId: modal.enrollment.id,
          toAcademicYearId: val("toAcademicYearId"),
          toClassId: val("toClassId"),
          newRollNumber: val("newRollNumber"),
          effectiveDate: val("effectiveDate"),
          reason: val("reason"),
          requestId: modal.requestId,
        });
        return `${modal.studentName} promoted.`;
      });
      if (ok) setModal(null);
    }
  };

  const feedback = (
    <>
      {status && (
        <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          {status}
        </p>
      )}
      {error && !modal && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}
    </>
  );

  return (
    <div className="space-y-4">
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {isAdmin ? "Live Supabase records · Administrator MFA" : "Live Supabase records · Assigned roster"}
            </p>
            <h2 className="mt-1 text-lg font-semibold">{title}</h2>
            <p className={muted}>{activeYearObj ? activeYearObj.name : "No current academic year configured"}</p>
          </div>
          <button type="button" onClick={onRefresh} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-medium dark:border-white/15">
            Refresh records
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ["Classes", yearClasses.length],
            ["Enrolled pupils", count],
            ...(isAdmin ? [["Active staff", staffList.filter((row) => row.is_active).length]] : []),
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
              <p className={muted}>{label}</p>
              <p className="mt-1 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </div>
        {feedback}
      </section>

      {view === "classes" && (
        <>
          {isAdmin && adminData && (
            <section className={panel}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <label className="min-w-[200px] flex-1 text-sm">
                  Academic year
                  <select
                    className={field}
                    value={activeYearId}
                    onChange={(e) => {
                      setSelectedYearId(e.target.value);
                      setSelectedClass("all");
                    }}
                  >
                    {adminData.years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                        {y.is_current ? " (Current)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={secondaryBtn}
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setModal({ kind: "create_year" });
                    }}
                  >
                    New academic year
                  </button>
                  {activeYearObj && activeYearId !== year?.id && (
                    <button
                      type="button"
                      className={secondaryBtn}
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Set ${activeYearObj.name} as the current academic year for the school?`)) {
                          void runAction(async () => {
                            await postAdminJson("/api/v1/roster", {
                              action: "set_current_year",
                              academicYearId: activeYearId,
                            });
                            return `${activeYearObj.name} is now the current academic year.`;
                          });
                        }
                      }}
                    >
                      Set as current year
                    </button>
                  )}
                  {activeYearId && (
                    <button
                      type="button"
                      className={btn}
                      disabled={busy}
                      onClick={() => {
                        setError("");
                        setModal({ kind: "create_class", academicYearId: activeYearId });
                      }}
                    >
                      Add class
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          <section className={panel}>
            <h3 className="font-medium">{isAdmin ? "Classes & teacher assignments" : "Assigned classes"}</h3>
            {yearClasses.length === 0 ? (
              <p className={`mt-3 ${muted}`}>{isAdmin ? "No classes in the selected academic year." : "No assigned classes in the current year."}</p>
            ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {yearClasses.map((cls) => (
                  <article key={cls.id} className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                    <div className="flex flex-wrap justify-between gap-2">
                      <h4 className="font-semibold">{cls.name}</h4>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                        {cls.grade_code}
                      </span>
                    </div>
                    {cls.subject_focus && <p className={`mt-1 ${muted}`}>{cls.subject_focus}</p>}
                    <p className="mt-2 text-sm">{cls.pupils.length} enrolled pupils</p>

                    <div className="mt-3 space-y-2">
                      {cls.teachers.length === 0 ? (
                        <p className={muted}>No teacher assignment</p>
                      ) : (
                        cls.teachers.map((t) => (
                          <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-white/5">
                            <span>
                              <strong className="font-medium">{t.name}</strong>
                              {t.primary ? " · Class teacher" : ""}
                              {!t.isActive ? " · Inactive staff" : ""}
                            </span>
                            {isAdmin && activeYearId && (
                              <button
                                type="button"
                                disabled={busy}
                                className="rounded-full border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-300"
                                onClick={() =>
                                  void runAction(async () => {
                                    await postAdminJson("/api/v1/roster", {
                                      action: "remove_assignment",
                                      academicYearId: activeYearId,
                                      classId: cls.id,
                                      staffId: t.id,
                                    });
                                    return `Removed ${t.name} from ${cls.name}.`;
                                  })
                                }
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    {isAdmin && activeYearId && (
                      <div className="mt-3">
                        <button
                          type="button"
                          disabled={busy || activeTeachers.length === 0}
                          className={secondaryBtn}
                          onClick={() => {
                            setError("");
                            setModal({ kind: "assign", classId: cls.id, className: cls.name, academicYearId: activeYearId });
                          }}
                        >
                          Assign teacher
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {isAdmin && (
            <section className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-medium">Staff directory</h3>
                  <p className="text-xs text-slate-500">Provision or link staff accounts and manage active status.</p>
                </div>
                <button
                  type="button"
                  className={btn}
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setModal({ kind: "provision" });
                  }}
                >
                  Provision / link staff
                </button>
              </div>
              {staffList.length === 0 ? (
                <p className={`mt-3 ${muted}`}>No staff records.</p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
                  {staffList.map((row) => {
                    const isSelf = Boolean(staffId && row.id === staffId);
                    const pendingInvite = adminData?.staffInvitations?.find(
                      (inv) => inv.staff_id === row.id && inv.status === "pending"
                    );
                    return (
                      <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                        <div>
                          <p className="text-sm font-medium">
                            {row.full_name}
                            {isSelf ? " (You)" : ""}
                          </p>
                          <p className={muted}>
                            {row.title || row.staff_role.replace("_", " ")}
                            {row.email ? ` · ${row.email}` : ""}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {"user_id" in row && (
                            <span
                              className={`rounded-full px-2.5 py-1 text-xs ${
                                row.user_id
                                  ? "bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200"
                                  : "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                              }`}
                            >
                              {row.user_id ? "Verified Auth" : pendingInvite ? "Invite pending" : "Pending invite"}
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs ${
                              row.is_active
                                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                                : "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300"
                            }`}
                          >
                            {row.is_active ? "Active" : "Inactive"}
                          </span>
                          {!isSelf && !row.user_id && row.is_active && row.email && (
                            <button
                              type="button"
                              disabled={busy}
                              className={secondaryBtn}
                              onClick={() =>
                                void runAction(async () => {
                                  const pair = await staffInviteTokenPair();
                                  await postAdminJson("/api/v1/roster", {
                                    action: "issue_staff_invite",
                                    staffId: row.id,
                                    tokenHash: pair.hash,
                                  });
                                  setIssuedInvite({ email: row.email, token: pair.token });
                                  return `Verified staff invitation issued for ${row.email}.`;
                                })
                              }
                            >
                              {pendingInvite ? "Reissue invite" : "Issue invite"}
                            </button>
                          )}
                          {!isSelf && pendingInvite && (
                            <button
                              type="button"
                              disabled={busy}
                              className={secondaryBtn}
                              onClick={() =>
                                void runAction(async () => {
                                  await postAdminJson("/api/v1/roster", {
                                    action: "revoke_staff_invite",
                                    invitationId: pendingInvite.id,
                                  });
                                  return `Revoked staff invitation for ${row.email}.`;
                                })
                              }
                            >
                              Revoke invite
                            </button>
                          )}
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busy}
                              className={secondaryBtn}
                              onClick={() =>
                                void runAction(async () => {
                                  await postAdminJson("/api/v1/roster", {
                                    action: "set_active",
                                    staffId: row.id,
                                    isActive: !row.is_active,
                                  });
                                  return `${row.full_name} ${row.is_active ? "deactivated" : "reactivated"}.`;
                                })
                              }
                            >
                              {row.is_active ? "Deactivate" : "Reactivate"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {issuedInvite && (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-slate-900">
                  <p className="font-semibold">One-time verified staff invitation</p>
                  <p className="mt-1 text-xs text-slate-700">
                    Share this one-time code privately with {issuedInvite.email}. Only its SHA-256 hash is stored; it expires in 72 hours.
                  </p>
                  <code className="mt-2 block break-all rounded-lg bg-white p-2 text-xs">{issuedInvite.token}</code>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={secondaryBtn}
                      onClick={() =>
                        void navigator.clipboard.writeText(
                          `${window.location.origin}/staff/invite?email=${encodeURIComponent(issuedInvite.email)}&token=${issuedInvite.token}`
                        )
                      }
                    >
                      Copy activation link
                    </button>
                    <button type="button" className="text-xs underline" onClick={() => setIssuedInvite(null)}>
                      Hide code
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {view === "people" && (
        <>
          <section className={panel}>
            <div className="flex flex-wrap gap-3">
              {isAdmin && adminData && (
                <label className="min-w-[160px] flex-1 text-sm">
                  Academic year
                  <select
                    value={activeYearId}
                    onChange={(e) => {
                      setSelectedYearId(e.target.value);
                      setSelectedClass("all");
                    }}
                    className={field}
                  >
                    {adminData.years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                        {y.is_current ? " (Current)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="min-w-[140px] flex-1 text-sm">
                Class
                <select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className={field}>
                  <option value="all">All accessible classes</option>
                  {yearClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="min-w-[180px] flex-1 text-sm">
                Search pupils
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name, admission code, roll number"
                  className={field}
                />
              </label>
            </div>
            {filtered.length === 0 ? (
              <p className={`mt-4 ${muted}`}>No accessible classes.</p>
            ) : (
              filtered.map((cls) => {
                const rows = cls.pupils.filter((p) =>
                  [p.full_name, p.admission_code, p.rollNumber].some((v) => v.toLowerCase().includes(search.toLowerCase()))
                );
                return (
                  <div key={cls.id} className="mt-5">
                    <h3 className="rounded-xl bg-slate-100 px-3 py-2 font-medium dark:bg-white/10">
                      {cls.name} · {rows.length} pupils
                    </h3>
                    {rows.length === 0 ? (
                      <p className={`p-3 ${muted}`}>No matching active pupils.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[420px] text-left text-sm">
                          <thead>
                            <tr className="text-slate-500">
                              <th className="p-3 font-medium">Roll no.</th>
                              <th className="p-3 font-medium">Pupil name</th>
                              <th className="p-3 font-medium">Admission code</th>
                              {isAdmin && adminData && <th className="p-3 font-medium">Enrolment actions</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                            {rows.map((p) => {
                              const otherClassesInYear = yearClasses.filter((c) => c.id !== cls.id);
                              const targetYears = adminData?.years.filter((y) => y.id !== activeYearId) ?? [];
                              return (
                                <tr key={p.id}>
                                  <td className="p-3">{p.rollNumber}</td>
                                  <td className="p-3 font-medium">{p.full_name}</td>
                                  <td className="p-3">{p.admission_code}</td>
                                  {isAdmin && adminData && (
                                    <td className="p-3">
                                      <div className="flex flex-wrap gap-1.5">
                                        {otherClassesInYear.length > 0 && (
                                          <button
                                            type="button"
                                            disabled={busy}
                                            className={secondaryBtn}
                                            onClick={() => {
                                              setError("");
                                              setModal({
                                                kind: "transfer",
                                                enrollment: p.enrollment,
                                                studentName: p.full_name,
                                                fromClassName: cls.name,
                                                requestId: crypto.randomUUID(),
                                              });
                                            }}
                                          >
                                            Transfer
                                          </button>
                                        )}
                                        {targetYears.length > 0 && (
                                          <button
                                            type="button"
                                            disabled={busy}
                                            className={secondaryBtn}
                                            onClick={() => {
                                              setError("");
                                              setPromoteYearId(targetYears[0].id);
                                              setModal({
                                                kind: "promote",
                                                enrollment: p.enrollment,
                                                studentName: p.full_name,
                                                fromClassName: cls.name,
                                                fromYearName: activeYearObj?.name ?? "",
                                                requestId: crypto.randomUUID(),
                                              });
                                            }}
                                          >
                                            Promote
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          disabled={busy}
                                          className={secondaryBtn}
                                          onClick={() => {
                                            setError("");
                                            setModal({
                                              kind: "history",
                                              studentId: p.id,
                                              studentName: p.full_name,
                                              admissionCode: p.admission_code,
                                            });
                                          }}
                                        >
                                          History
                                        </button>
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>

          {isAdmin && adminData && priorYearActiveEnrollments.length > 0 && (
            <section className={panel}>
              <h3 className="font-medium">Active enrolments in other academic years</h3>
              <p className={`mt-1 ${muted}`}>
                Pupils still marked active in a non-current year can be promoted into the current or target academic year.
              </p>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
                {priorYearActiveEnrollments.map((e) => {
                  const pupil = adminData.students.find((s) => s.id === e.student_id);
                  const oldYear = adminData.years.find((y) => y.id === e.academic_year_id);
                  const oldClass = adminData.classes.find((c) => c.id === e.class_id);
                  const targetYears = adminData.years.filter((y) => y.id !== e.academic_year_id);
                  if (!pupil) return null;
                  return (
                    <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <div>
                        <p className="font-medium">
                          {pupil.full_name} ({pupil.admission_code})
                        </p>
                        <p className="text-xs text-slate-500">
                          {oldYear?.name} · {oldClass?.name} · Roll {e.roll_number}
                        </p>
                      </div>
                      {targetYears.length > 0 && (
                        <button
                          type="button"
                          className={btn}
                          disabled={busy}
                          onClick={() => {
                            setError("");
                            setPromoteYearId(year?.id ?? targetYears[0].id);
                            setModal({
                              kind: "promote",
                              enrollment: e,
                              studentName: pupil.full_name,
                              fromClassName: oldClass?.name ?? "",
                              fromYearName: oldYear?.name ?? "",
                              requestId: crypto.randomUUID(),
                            });
                          }}
                        >
                          Promote / Rollover
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {modal && (
        <SharedModalBackdrop
          title={
            modal.kind === "provision"
              ? "Provision or link staff"
              : modal.kind === "assign"
              ? `Assign teacher · ${modal.className}`
              : modal.kind === "create_year"
              ? "New academic year"
              : modal.kind === "create_class"
              ? "Add class"
              : modal.kind === "transfer"
              ? `Transfer ${modal.studentName}`
              : modal.kind === "promote"
              ? `Promote ${modal.studentName}`
              : `Enrolment history · ${modal.studentName}`
          }
          onClose={() => !busy && setModal(null)}
        >
          {modal.kind === "history" && adminData ? (
            <div className="space-y-3 text-sm">
              <p className="text-xs text-slate-500">Admission code: {modal.admissionCode}</p>
              {adminData.enrollments
                .filter((e) => e.student_id === modal.studentId)
                .map((e) => {
                  const yName = adminData.years.find((y) => y.id === e.academic_year_id)?.name ?? "Unknown year";
                  const cName = adminData.classes.find((c) => c.id === e.class_id)?.name ?? "Unknown class";
                  return (
                    <div key={e.id} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium">
                          {cName} · {yName}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs capitalize dark:bg-white/10">{e.status}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Roll {e.roll_number} · {e.enrolled_at} to {e.ended_at ?? "Present"}
                      </p>
                    </div>
                  );
                })}
            </div>
          ) : (
            <form className="space-y-3 text-sm" onSubmit={handleModalSubmit}>
              {modal.kind === "provision" && (
                <>
                  <label className="block">
                    Full name
                    <input name="fullName" required maxLength={150} className={field} />
                  </label>
                  <label className="block">
                    Work email
                    <input name="email" type="email" required maxLength={254} className={field} />
                  </label>
                  <label className="block">
                    Role
                    <select name="staffRole" className={field} defaultValue="teacher">
                      <option value="teacher">Teacher</option>
                      <option value="school_admin">School administrator</option>
                    </select>
                  </label>
                  <label className="block">
                    Title (optional)
                    <input name="title" maxLength={150} placeholder="e.g. Class 4B Teacher" className={field} />
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" name="provisionAuthAccount" defaultChecked />
                    Create or invite Auth login when server admin key is configured
                  </label>
                  <label className="block">
                    Temporary password (optional, min 8 chars)
                    <input name="temporaryPassword" type="password" minLength={8} className={field} />
                  </label>
                </>
              )}

              {modal.kind === "assign" && (
                <>
                  <label className="block">
                    Active teacher
                    <select name="staffId" required className={field}>
                      <option value="">Select teacher</option>
                      {activeTeachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name} {t.title ? `· ${t.title}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" name="isPrimary" />
                    Primary class teacher
                  </label>
                </>
              )}

              {modal.kind === "create_year" && (
                <>
                  <label className="block">
                    Academic year name
                    <input name="name" required maxLength={80} placeholder="e.g. 2027-2028" className={field} />
                  </label>
                  <label className="block">
                    Start date
                    <input name="startDate" type="date" required className={field} />
                  </label>
                  <label className="block">
                    End date
                    <input name="endDate" type="date" required className={field} />
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" name="makeCurrent" />
                    Switch current academic year immediately
                  </label>
                </>
              )}

              {modal.kind === "create_class" && (
                <>
                  <label className="block">
                    Grade code
                    <input name="gradeCode" required maxLength={40} placeholder="e.g. 4B" className={field} />
                  </label>
                  <label className="block">
                    Class name
                    <input name="name" required maxLength={120} placeholder="e.g. Class 4B" className={field} />
                  </label>
                  <label className="block">
                    Subject focus (optional)
                    <input name="subjectFocus" maxLength={200} className={field} />
                  </label>
                </>
              )}

              {modal.kind === "transfer" && (
                <>
                  <p className="text-xs text-slate-500">
                    Current class: {modal.fromClassName} (Roll {modal.enrollment.roll_number}). Existing attendance, fees, and assessments stay attached to the prior enrolment.
                  </p>
                  <label className="block">
                    Target class
                    <select name="toClassId" required className={field}>
                      {yearClasses
                        .filter((c) => c.id !== modal.enrollment.class_id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.grade_code})
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="block">
                    New roll number
                    <input name="newRollNumber" required maxLength={40} defaultValue={modal.enrollment.roll_number} className={field} />
                  </label>
                  <label className="block">
                    Effective date
                    <input
                      name="effectiveDate"
                      type="date"
                      required
                      min={modal.enrollment.enrolled_at}
                      max={todayInIndia()}
                      defaultValue={todayInIndia()}
                      className={field}
                    />
                  </label>
                  <label className="block">
                    Reason (optional)
                    <input name="reason" maxLength={500} className={field} />
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" name="carryTransport" defaultChecked />
                    Carry existing transport route assignment to new class enrolment
                  </label>
                </>
              )}

              {modal.kind === "promote" && adminData && (
                <>
                  <p className="text-xs text-slate-500">
                    From: {modal.fromClassName} ({modal.fromYearName}). Historical records stay attached to {modal.fromYearName}.
                  </p>
                  <label className="block">
                    Target academic year
                    <select
                      name="toAcademicYearId"
                      required
                      className={field}
                      value={promoteYearId}
                      onChange={(e) => setPromoteYearId(e.target.value)}
                    >
                      {adminData.years
                        .filter((y) => y.id !== modal.enrollment.academic_year_id)
                        .map((y) => (
                          <option key={y.id} value={y.id}>
                            {y.name}
                            {y.is_current ? " (Current)" : ""}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="block">
                    Target class
                    <select name="toClassId" required className={field}>
                      {adminData.classes
                        .filter((c) => c.academic_year_id === promoteYearId)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.grade_code})
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="block">
                    New roll number
                    <input name="newRollNumber" required maxLength={40} defaultValue={modal.enrollment.roll_number} className={field} />
                  </label>
                  <label className="block">
                    Effective date
                    <input
                      name="effectiveDate"
                      type="date"
                      required
                      min={modal.enrollment.enrolled_at}
                      max={todayInIndia()}
                      defaultValue={todayInIndia()}
                      className={field}
                    />
                  </label>
                  <label className="block">
                    Notes (optional)
                    <input name="reason" maxLength={500} className={field} />
                  </label>
                </>
              )}

              {error && (
                <p role="alert" className="text-xs text-red-600">
                  {error}
                </p>
              )}
              <button className={btn} disabled={busy}>
                {busy ? "Saving…" : "Confirm"}
              </button>
            </form>
          )}
        </SharedModalBackdrop>
      )}
    </div>
  );
}
