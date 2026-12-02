"use client";

import { useMemo, useState } from "react";
import { ChartColumn, Download, Printer, Search } from "lucide-react";
import { SharedModalBackdrop } from "../shared/BentoShell";
import type { PupilRecord } from "../shared/demo-pupil-records";
import { usePupilObservations, type Observation } from "../shared/pupil-observations";
import {
  CHECKPOINTS, REPORT_SUBJECTS, average, csvCell, formatChange, formatScore,
  getAssessment, summarizeAssessment, type ReportSubject,
} from "./progress-report-data";

import { attendanceSummary } from "./analytics-samples";
import {
  AttendanceAnalytics, GrowthAnalytics, TeacherFollowUps, type FollowUp,
  analyticsAction as action, analyticsMuted as muted, analyticsPanel as panel,
} from "./AnalyticsPanels";
const control = "mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-white/15 dark:bg-[#22253A] dark:text-white";

function activeSupport(records: Observation[]) {
  return records.filter((record) => record.supportStatus && record.supportStatus !== "Complete").length;
}

function Change({ value }: { value: number }) {
  const change = formatChange(value);
  return (
    <span className={change.startsWith("+") ? "text-emerald-700 dark:text-emerald-300" :
      change.startsWith("-") ? "text-amber-800 dark:text-amber-300" : muted}>
      {change}
    </span>
  );
}

function ComparisonBars({ name, previous, latest, onDetails }: { name: string; previous: number; latest: number; onDetails?: () => void }) {
  return (
    <li className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">{name}</span>
        <span className="shrink-0 font-medium tabular-nums"><Change value={latest - previous} /></span>
      </div>
      {onDetails && <button type="button" aria-label={`View ${name} analysis`} className={`print:hidden w-fit ${action}`} onClick={onDetails}>View analysis</button>}
      {[
        { label: "Previous", score: previous, color: "bg-slate-400 dark:bg-slate-500" },
        { label: "Latest", score: latest, color: "bg-[#6756DE] dark:bg-indigo-400" },
      ].map(({ label, score, color }) => (
        <div key={label} className="grid grid-cols-[4rem_minmax(0,1fr)_3.4rem] items-center gap-2 text-sm">
          <span className={muted}>{label}</span>
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
            <div className={`h-full rounded-full ${color}`} style={{ width: `${score}%` }} />
          </div>
          <span className="text-right tabular-nums">{formatScore(score)}</span>
        </div>
      ))}
    </li>
  );
}

function PupilReport({ pupil, records, subjects, onClose }: {
  pupil: PupilRecord;
  records: Observation[];
  subjects: readonly ReportSubject[];
  onClose: () => void;
}) {
  const assessment = getAssessment(pupil.id);
  const observations = [...records].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <SharedModalBackdrop drawer title={pupil.name} subtitle={`Class ${pupil.grade} · Pupil progress report`} onClose={onClose}>
      <div className="space-y-6 text-slate-900 dark:text-white">
        <section aria-label="Assessment scores">
          <h4 className="text-base font-semibold">Assessment scores</h4>
          <p className={`mt-1 text-sm ${muted}`}>{CHECKPOINTS.previous} to {CHECKPOINTS.latest} · Sample marks</p>
          {assessment ? (
            <ul className="mt-4 space-y-4">
              {subjects.map((subject) => <ComparisonBars key={subject} name={subject} {...assessment[subject]} />)}
            </ul>
          ) : <p className={`mt-3 text-sm ${muted}`}>No assessment scores are recorded for this pupil.</p>}
        </section>
        <section className="border-t border-slate-200 pt-5 dark:border-white/10">
          <h4 className="text-base font-semibold">Teacher observations</h4>
          <p className={`mt-1 text-sm ${muted}`}>{activeSupport(records)} open support actions</p>
          {observations.length ? (
            <ul className="mt-3 divide-y divide-slate-200 dark:divide-white/10">
              {observations.map((record) => (
                <li key={record.id} className="space-y-1.5 break-words py-3 text-sm">
                  <p className="font-medium">{record.title}</p>
                  <p className={muted}>{[record.date, record.subject, record.shared ? "Shared with parents" : "Staff-only draft"].filter(Boolean).join(" · ")}</p>
                  <p className="whitespace-pre-wrap">{record.description}</p>
                  {record.nextStep && <p><strong>Next step</strong> {record.nextStep}</p>}
                  {record.supportStatus && <p className={muted}>Support status · {record.supportStatus}</p>}
                </li>
              ))}
            </ul>
          ) : <p className={`mt-3 text-sm ${muted}`}>No teacher observations are recorded in this browser.</p>}
        </section>
      </div>
    </SharedModalBackdrop>
  );
}

export function ProgressReports({ pupils, approvals }: { pupils: PupilRecord[]; approvals: FollowUp[] }) {
  const [grade, setGrade] = useState("all");
  const [subject, setSubject] = useState<ReportSubject | "all">("all");
  const [performance, setPerformance] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState<ReportSubject | null>(null);
  const [query, setQuery] = useState("");
  const [selectedPupilId, setSelectedPupilId] = useState<string | null>(null);
  const pupilIds = useMemo(() => pupils.map((pupil) => pupil.id), [pupils]);
  const observations = usePupilObservations(pupilIds);
  const classes = [...new Set(pupils.map((pupil) => pupil.grade))].sort();
  const subjects = subject === "all" ? REPORT_SUBJECTS : [subject];
  const search = query.trim().toLowerCase();
  const rows = pupils
    .filter((pupil) => (grade === "all" || pupil.grade === grade) && pupil.name.toLowerCase().includes(search))
    .map((pupil) => {
      const records = observations.get(pupil.id) ?? [];
      return {
        pupil, records, scores: summarizeAssessment(pupil.id, subjects),
        support: activeSupport(records), attendance: attendanceSummary([pupil.id]).rate,
      };
    }).filter(({ scores }) => {
      if (performance === "all") return true;
      if (!scores) return performance === "unassessed";
      if (performance === "high") return scores.latest >= 85;
      if (performance === "below") return scores.latest < 75;
      return scores.latest >= 75 && scores.latest < 85;
    });
  const rowsByClass = new Map<string, typeof rows>();
  for (const row of rows) {
    const classRows = rowsByClass.get(row.pupil.grade);
    if (classRows) classRows.push(row);
    else rowsByClass.set(row.pupil.grade, [row]);
  }
  const classGroups = classes.flatMap((name) => {
    const classRows = rowsByClass.get(name);
    return classRows ? [{ name, rows: classRows }] : [];
  });
  const selected = rows.find(({ pupil }) => pupil.id === selectedPupilId);
  const scored = rows.flatMap(({ scores }) => scores ? [scores] : []);
  const latestAverage = average(scored.map(({ latest }) => latest));
  const previousAverage = average(scored.map(({ previous }) => previous));
  const records = rows.flatMap((row) => row.records);
  const openActions = rows.reduce((total, { support }) => total + support, 0);
  const belowTarget = scored.filter(({ latest }) => latest < 75).length;
  const highScores = scored.filter(({ latest }) => latest >= 85).length;

  function downloadReport() {
    const lines = [
      ["Pupil", "Class", "Subject", `Previous score (%) ${CHECKPOINTS.previous}`,
        `Latest score (%) ${CHECKPOINTS.latest}`, "Change (percentage points)", "Sample attendance (%)", "Teacher observations", "Open support actions"],
      ...classGroups.flatMap((group) => group.rows).map(({ pupil, scores, records, support, attendance }) => [
        pupil.name, pupil.grade, subject === "all" ? "All subjects" : subject,
        scores?.previous ?? null, scores?.latest ?? null, scores?.change ?? null, attendance, records.length, support,
      ]),
    ];
    const csv = lines.map((line) => line.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "classio-pupil-progress.csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="classio-report-print classio-scroll min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto pr-1 text-slate-900 dark:text-white">
      <header className="hidden print:block"><h1>Classio · Reports &amp; Analytics</h1><p>{grade === "all" ? "All classes" : `Class ${grade}`} · {subject === "all" ? "All subjects" : subject}</p></header>
      <section className={panel} aria-label="Report filters">
        <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
          <label className="text-sm font-medium">Class
            <select className={control} value={grade} onChange={(event) => setGrade(event.target.value)}>
              <option value="all">All classes</option>
              {classes.map((item) => <option key={item} value={item}>Class {item}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">Subject
            <select className={control} value={subject} onChange={(event) => setSubject(event.target.value as ReportSubject | "all")}>
              <option value="all">All subjects</option>
              {REPORT_SUBJECTS.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">Performance
            <select className={control} value={performance} onChange={(event) => setPerformance(event.target.value)}>
              <option value="all">All scores</option><option value="high">85% and above</option>
              <option value="middle">75% to below 85%</option><option value="below">Below 75%</option>
              <option value="unassessed">No scores</option>
            </select>
          </label>
          <label className="text-sm font-medium">Search pupils
            <span className="relative block">
              <Search aria-hidden="true" className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
              <input type="search" className={`${control} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pupil name" />
            </span>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className={`text-sm ${muted}`}>2026–27 · Sample checkpoints for {CHECKPOINTS.previous} and {CHECKPOINTS.latest}</p>
          <div className="flex flex-wrap gap-2 print:hidden">
            <button type="button" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#18181B] px-4 text-sm font-medium text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-[#18181B]"
              disabled={!rows.length} onClick={downloadReport}>
              <Download aria-hidden="true" className="h-4 w-4" /> Download CSV
            </button>
            <button type="button" className={`inline-flex items-center gap-2 ${action}`} onClick={() => window.print()}>
              <Printer aria-hidden="true" className="h-4 w-4" /> Print / Save as PDF
            </button>
          </div>
        </div>
      </section>

      <dl className="grid gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <div className={panel}>
          <dt className={`text-sm font-medium ${muted}`}>Latest average</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">{formatScore(latestAverage)}</dd>
          <p className={`mt-1 text-sm ${muted}`}>{scored.length} of {rows.length} pupils assessed</p>
        </div>
        <div className={panel}>
          <dt className={`text-sm font-medium ${muted}`}>Change since previous checkpoint</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">{latestAverage === null || previousAverage === null ? "—" : <Change value={latestAverage - previousAverage} />}</dd>
          <p className={`mt-1 text-sm ${muted}`}>Percentage points</p>
        </div>
        <div className={panel}>
          <dt className={`text-sm font-medium ${muted}`}>Below 75%</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">{belowTarget}</dd>
          <p className={`mt-1 text-sm ${muted}`}>Pupils at latest checkpoint</p>
        </div>
        <div className={panel}>
          <dt className={`text-sm font-medium ${muted}`}>85% and above</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">{highScores}</dd>
          <p className={`mt-1 text-sm ${muted}`}>Pupils at latest checkpoint</p>
        </div>
      </dl>

      <section className={panel}>
        <h2 className="flex items-center gap-2 text-lg font-medium">
          <ChartColumn aria-hidden="true" className="h-5 w-5 text-indigo-600 dark:text-indigo-300" /> Academic performance overview
        </h2>
        <ul className="mt-4 grid gap-5 lg:grid-cols-3">
          {subjects.map((name) => {
            const scores = rows.flatMap(({ pupil }) => {
              const assessment = getAssessment(pupil.id);
              return assessment ? [assessment[name]] : [];
            });
            const previous = average(scores.map((score) => score.previous));
            const latest = average(scores.map((score) => score.latest));
            return previous === null || latest === null
              ? <li key={name} className={`text-sm ${muted}`}>{name} · No scores</li>
              : <ComparisonBars key={name} name={name} previous={previous} latest={latest} onDetails={() => setSelectedSubject(name)} />;
          })}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <AttendanceAnalytics groups={classGroups.map(({ name, rows }) => ({ name, pupilIds: rows.map(({ pupil }) => pupil.id) }))} />
        <GrowthAnalytics groups={classGroups.map(({ name, rows }) => ({
          name, change: average(rows.flatMap(({ scores }) => scores ? [scores.change] : [])),
        }))} observations={records.length} open={openActions} completed={records.filter((item) => item.supportStatus === "Complete").length} />
      </div>
      <TeacherFollowUps items={approvals.filter((item) => grade === "all" || item.grade === grade)} />

      <section className={`classio-pupil-progress ${panel}`}>
        <h2 className="text-lg font-medium">Pupil progress</h2>
        <p className={`mt-1 text-sm ${muted}`}>{rows.length} {rows.length === 1 ? "pupil" : "pupils"}</p>
        {rows.length > 0 ? (
          <div className="mt-4 space-y-4">
            {classGroups.map(({ name, rows: classRows }) => (
              <section key={name} aria-label={`Class ${name} pupil progress`}
                className="rounded-2xl border border-slate-200 dark:border-white/10">
                <header className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-indigo-100 bg-indigo-50 px-4 py-3 dark:border-indigo-900/60 dark:bg-indigo-950/55">
                  <h3 className="font-semibold text-indigo-950 dark:text-indigo-100">Class {name}</h3>
                  <span className="text-sm font-medium text-indigo-800 dark:text-indigo-200">
                    {classRows.length} {classRows.length === 1 ? "pupil" : "pupils"}
                  </span>
                </header>
                <div className="classio-scroll overflow-x-auto px-2 sm:px-3" role="region" aria-label={`Class ${name} progress table`} tabIndex={0}>
                  <table className="w-full min-w-[42rem] table-fixed text-left text-sm" aria-label={`Progress scores for Class ${name}`}>
                    <thead className={muted}>
                      <tr className="border-b border-slate-200 dark:border-white/10">
                        <th scope="col" className="w-[24%] px-2 py-3 font-medium">Pupil</th>
                        <th scope="col" className="w-[10%] px-2 py-3 font-medium">Previous</th>
                        <th scope="col" className="w-[10%] px-2 py-3 font-medium">Latest</th>
                        <th scope="col" className="w-[10%] px-2 py-3 font-medium">Change</th>
                        <th scope="col" className="w-[14%] px-2 py-3 font-medium">Attendance</th>
                        <th scope="col" className="w-[14%] px-2 py-3 font-medium">Open support</th>
                        <th scope="col" className="w-[18%] px-2 py-3 font-medium print:hidden">Report</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                      {classRows.map(({ pupil, scores, support, attendance }) => (
                        <tr key={pupil.id}>
                          <th scope="row" className="break-words px-2 py-3 font-medium">{pupil.name}</th>
                          <td className="px-2 py-3 tabular-nums">{formatScore(scores?.previous ?? null)}</td>
                          <td className="px-2 py-3 tabular-nums">{formatScore(scores?.latest ?? null)}</td>
                          <td className="px-2 py-3 tabular-nums">{scores ? <Change value={scores.change} /> : "—"}</td>
                          <td className="px-2 py-3 tabular-nums">{formatScore(attendance)}</td>
                          <td className="px-2 py-3 tabular-nums">{support}</td>
                          <td className="px-2 py-3 print:hidden">
                            <button type="button" className={action} aria-label={`View report for ${pupil.name}`} onClick={() => setSelectedPupilId(pupil.id)}>View report</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        ) : <p className={`mt-4 text-sm ${muted}`}>No pupils match these filters.</p>}
      </section>

      {selectedSubject && (
        <SharedModalBackdrop title={`${selectedSubject} · Detailed analysis`} subtitle="Assessment checkpoints by pupil" onClose={() => setSelectedSubject(null)}>
          <ul className="space-y-4 text-slate-900 dark:text-white">
            {rows.flatMap(({ pupil }) => {
              const scores = getAssessment(pupil.id)?.[selectedSubject];
              return scores ? <ComparisonBars key={pupil.id} name={`${pupil.name} · ${pupil.grade}`} {...scores} /> : [];
            })}
          </ul>
        </SharedModalBackdrop>
      )}
      {selected && <PupilReport pupil={selected.pupil} records={selected.records} subjects={subjects} onClose={() => setSelectedPupilId(null)} />}
    </div>
  );
}
