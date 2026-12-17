"use client";

import { useState } from "react";
import { Bell, CalendarCheck, TrendingUp } from "lucide-react";
import { REPORT_TEACHER, sendReportReminder, useReportReminders } from "../shared/report-reminders";
import { attendanceSummary, monthlyAttendance } from "./analytics-samples";
import { formatChange, formatScore } from "./progress-report-data";

export const analyticsPanel = "min-w-0 rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]";
export const analyticsMuted = "text-slate-600 dark:text-slate-300";
export const analyticsAction = "rounded-full border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:border-white/15 dark:hover:bg-white/10";

export type FollowUp = { id: string; grade: string; teacher: string; title: string; status: string };

export function AttendanceAnalytics({ groups }: { groups: { name: string; pupilIds: string[] }[] }) {
  const [view, setView] = useState<"classes" | "months">("classes");
  const pupilIds = groups.flatMap((group) => group.pupilIds);
  const summary = attendanceSummary(pupilIds);
  const series = view === "classes"
    ? groups.map(({ name, pupilIds }) => ({ label: `Class ${name}`, ...attendanceSummary(pupilIds) }))
    : monthlyAttendance(pupilIds);
  return (
    <section className={analyticsPanel}>
      <h2 className="flex items-center gap-2 text-lg font-medium"><CalendarCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />Attendance analytics</h2>
      <p className={`mt-1 text-sm ${analyticsMuted}`}>Sample attendance · August–November 2026</p>
      <dl className="my-4 grid grid-cols-3 gap-2">
        {[
          { label: "Attendance", value: formatScore(summary.rate) },
          { label: "Present days", value: summary.rate === null ? "—" : summary.present },
          { label: "Absent days", value: summary.rate === null ? "—" : summary.absent },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-xl bg-slate-50 p-2.5 dark:bg-white/5">
            <dt className={`text-sm ${analyticsMuted}`}>{label}</dt>
            <dd className="mt-1 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="print:hidden mb-4 flex flex-wrap gap-2" role="group" aria-label="Attendance chart view">
        <button type="button" className={`${analyticsAction} aria-pressed:bg-indigo-100 dark:aria-pressed:bg-indigo-900/60`} aria-pressed={view === "classes"} onClick={() => setView("classes")}>By class</button>
        <button type="button" className={`${analyticsAction} aria-pressed:bg-indigo-100 dark:aria-pressed:bg-indigo-900/60`} aria-pressed={view === "months"} onClick={() => setView("months")}>Monthly trend</button>
      </div>
      {summary.rate === null ? <p className={`text-sm ${analyticsMuted}`}>No attendance samples for the selected pupils.</p> : (
        <ul className="flex gap-2" aria-label={view === "classes" ? "Attendance by class" : "Attendance by month"}>
          {series.map(({ label, rate }) => (
            <li key={label} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center text-sm">
              <span className="font-medium tabular-nums">{formatScore(rate)}</span>
              <span aria-hidden="true" className="flex h-24 w-full max-w-14 items-end rounded-lg bg-slate-100 dark:bg-white/10">
                <span className={`w-full rounded-lg ${rate !== null && rate < 90 ? "bg-amber-500" : "bg-indigo-500"}`} style={{ height: `${rate ?? 0}%` }} />
              </span>
              <span className={analyticsMuted}>{label}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function GrowthAnalytics({ groups, observations, open, completed }: {
  groups: { name: string; change: number | null }[]; observations: number; open: number; completed: number;
}) {
  return (
    <section className={analyticsPanel}>
      <h2 className="flex items-center gap-2 text-lg font-medium"><TrendingUp className="h-5 w-5 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />Student growth analytics</h2>
      <p className={`mt-1 text-sm ${analyticsMuted}`}>Average assessment change by class</p>
      <ul className="my-4 divide-y divide-slate-100 dark:divide-white/10">
        {groups.map(({ name, change }) => (
          <li key={name} className="flex justify-between gap-2 py-2 text-sm">
            <span>Class {name}</span>
            <span className="font-medium tabular-nums">{change === null ? "—" : formatChange(change)}</span>
          </li>
        ))}
      </ul>
      {groups.length === 0 && <p className={`text-sm ${analyticsMuted}`}>No pupils match the selected filters.</p>}
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          { label: "Observations", value: observations },
          { label: "Open support", value: open },
          { label: "Completed actions", value: completed },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-xl bg-slate-50 p-2.5 dark:bg-white/5">
            <dt className={`text-sm ${analyticsMuted}`}>{label}</dt>
            <dd className="mt-1 font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function TeacherFollowUps({ items }: { items: FollowUp[] }) {
  const reminders = useReportReminders();
  const [feedback, setFeedback] = useState("");
  return (
    <section className={analyticsPanel}>
      <h2 className="flex items-center gap-2 text-lg font-medium"><Bell className="h-5 w-5 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />Teacher follow-ups</h2>
      <p className={`mt-1 text-sm ${analyticsMuted}`}>Review status from School Management approvals</p>
      {feedback && <p className="mt-2 text-sm print:hidden" role="status">{feedback}</p>}
      {items.length === 0 ? <p className={`mt-3 text-sm ${analyticsMuted}`}>No submissions for this class.</p> : (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
          {items.map((item) => {
            const sent = reminders.some((reminder) => reminder.id === item.id);
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div><p className="font-medium">{item.title}</p><p className={analyticsMuted}>{item.teacher} · Class {item.grade}</p></div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 dark:bg-white/10">{item.status}</span>
                  {item.teacher === REPORT_TEACHER && item.status === "Changes requested" && (
                    sent ? <span className={analyticsMuted}>Reminder sent</span> :
                    <button className={`${analyticsAction} print:hidden`} type="button" onClick={() => {
                      const saved = sendReportReminder({ id: item.id, teacher: item.teacher, title: item.title });
                      setFeedback(saved ? "Reminder added to the Teacher portal." : "This browser could not save the reminder.");
                    }}>Send reminder</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
