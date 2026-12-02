"use client";

import { useEffect, useState, type ReactNode } from "react";
import { STUDENT_DEMO_ACCOUNTS } from "../../../lib/auth";
import { BentoShell } from "../shared/BentoShell";
import { DEMO_PUPIL_RECORDS, MANAGEMENT_STORAGE_KEY, formatINR, type PupilRecord } from "../shared/demo-pupil-records";
import type { DemoPupil } from "../shared/pupil-observations";
import { usePersistedDashboardState, useToastMessage } from "../shared/useDashboardMemory";
import { DEMO_DAY, useClassTimetable } from "../shared/school-timetable";
import { ParentTransport } from "../transport/TransportWorkspace";
import { HomeworkFullView, LearningView, RailSectionView, TimetableView } from "./BentoViews";
import { LearningMaterialDrawer, MessageTeacherDrawer } from "./DrawersAndModals";
import { INITIAL_CLUBS, INITIAL_EVENTS, INITIAL_HOMEWORK, STUDENT_PROFILE, TEACHERS } from "./data";
import { RAIL_ITEMS, TOP_TABS } from "./navigation";
import { PupilProgressUpdates } from "./PupilProgressUpdates";
import type { ActiveView, ChatMessage, LessonItem, StudentDashboardState } from "./types";

type FamilyState = StudentDashboardState & { simulatedAttendance?: PupilRecord["attendance"] };

function initialState(): FamilyState {
  return {
    attendance: "not_marked",
    absenceReports: [],
    homework: INITIAL_HOMEWORK.filter((item) => item.id === "hw-maths").map((item) => ({
      ...item,
      completed: false,
      progress: 0,
      baseProgress: 0,
    })),
    messages: [],
    events: INITIAL_EVENTS.map((event) => ({ ...event, rsvp: false })),
    clubs: INITIAL_CLUBS.map((club) => ({ ...club, enrolled: false })),
    readingGroupPosts: [],
  };
}

function Panel({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-[24px] bg-white p-5 text-slate-900 dark:bg-[#181A2A] dark:text-white">
      <h2 className="mb-3 text-lg font-medium tracking-tight">{heading}</h2>
      {children}
    </section>
  );
}

export default function PupilDashboard({
  pupil, onLogout, onSwitchRole,
}: {
  pupil: DemoPupil;
  onLogout: () => void;
  onSwitchRole?: (role: "student" | "teacher" | "management") => void;
}) {
  const { state, setState, darkMode, setDarkMode } = usePersistedDashboardState(
    `classio-family-view:${pupil.id}`, initialState, 0
  );
  const { toast, showToast } = useToastMessage();
  const [view, setView] = useState<ActiveView>("today");
  const [savedRecord, setSavedRecord] = useState<PupilRecord>();
  const [lesson, setLesson] = useState<LessonItem | null>(null);
  const [homeworkId, setHomeworkId] = useState<string | null>(null);
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const record = savedRecord ?? DEMO_PUPIL_RECORDS.find((item) => item.id === pupil.id);
  const attendance = state.simulatedAttendance ?? record?.attendance;
  const account = STUDENT_DEMO_ACCOUNTS.find((item) => item.pupilId === pupil.id);
  const homework = state.homework.find((item) => item.id === homeworkId);
  const pendingCount = state.homework.filter((item) => !item.completed).length;
  const week = useClassTimetable(pupil.grade);
  const todayLessons = week.find((day) => day.dayKey === DEMO_DAY)?.lessons ?? [];
  const firstName = pupil.name.split(" ")[0];

  useEffect(() => {
    function readRecord() {
      try {
        const saved = JSON.parse(window.localStorage.getItem(MANAGEMENT_STORAGE_KEY) ?? "null");
        if (Array.isArray(saved?.pupils)) {
          setSavedRecord(saved.pupils.find((item: PupilRecord) => item?.id === pupil.id));
        } else {
          setSavedRecord(undefined);
        }
      } catch {
        setSavedRecord(undefined);
      }
    }
    function syncRecord(event: StorageEvent) {
      if (event.key === MANAGEMENT_STORAGE_KEY || event.key === null) readRecord();
    }
    readRecord();
    window.addEventListener("storage", syncRecord);
    return () => window.removeEventListener("storage", syncRecord);
  }, [pupil.id]);

  function toggleHomework(id: string) {
    setState((previous) => ({
      ...previous,
      homework: previous.homework.map((item) => item.id === id
        ? { ...item, completed: !item.completed, progress: item.completed ? item.baseProgress : 100 }
        : item),
    }));
  }

  function addMessage(message: Omit<ChatMessage, "id" | "timestamp">) {
    const timestamp = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    setState((previous) => ({
      ...previous,
      messages: [...previous.messages, { ...message, id: crypto.randomUUID(), timestamp }],
    }));
  }

  function sendMessage(teacherId: string, text: string) {
    addMessage({ teacherId, text, sender: "student", author: record?.guardian ?? `${firstName}’s family` });
    showToast(`Message saved for ${TEACHERS[teacherId].name} in this demo.`);
  }

  function resetDemo() {
    setState(initialState());
    setView("today");
    showToast("Family demo reset.");
  }

  function runSimulation(preset: "normal" | "completed" | "absent" | "announcement") {
    if (preset === "announcement") {
      addMessage({
        teacherId: "rohan",
        sender: "teacher",
        author: TEACHERS.rohan.name,
        text: `Hi ${firstName}! Great work comparing halves and quarters in Maths today.`,
      });
    } else if (preset === "absent") {
      setState((previous) => ({ ...previous, simulatedAttendance: "Absent" }));
    } else {
      const completed = preset === "completed";
      setState((previous) => ({
        ...previous,
        simulatedAttendance: "Present",
        homework: previous.homework.map((item) => ({ ...item, completed, progress: completed ? 100 : item.baseProgress })),
      }));
    }
    showToast("Demo scenario applied.");
  }

  return (
    <>
      <BentoShell<ActiveView>
        activeView={view}
        onSelectView={setView}
        topTabs={TOP_TABS}
        railItems={RAIL_ITEMS}
        pageTitle={view === "today" ? `${firstName}’s school day` : [...TOP_TABS, ...RAIL_ITEMS].find((item) => item.id === view)?.label ?? ""}
        pageSubtitle={`${STUDENT_PROFILE.school} · Class ${pupil.grade}`}
        darkMode={darkMode}
        onToggleDarkMode={setDarkMode}
        onResetDemo={resetDemo}
        onLogout={onLogout}
        roleBadge={`Parents · Class ${pupil.grade}`}
        avatarInitials={pupil.name.split(" ").map((part) => part[0]).join("")}
        profileName={pupil.name}
        profileSubtitle={STUDENT_PROFILE.school}
        profileMeta={account ? `Student ID: ${account.id}` : `Class ${pupil.grade}`}
        notifications={[]}
        currentRole="student"
        onSwitchRole={onSwitchRole}
        toast={toast}
      >
        {view === "today" ? (
          <div className="grid content-start gap-4 lg:grid-cols-2">
            <Panel heading="Today’s timetable">
              {!todayLessons.length && <p className="text-sm">No lessons scheduled for this day.</p>}
              <ul className="space-y-2 text-sm">
                {todayLessons.map((item) => (
                  <li key={item.id}>
                    <button type="button" className="flex w-full flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-slate-50 px-3 py-2 text-left hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10" onClick={() => setLesson(item)}>
                      <span>{item.title}</span><time className="text-xs text-slate-600 dark:text-slate-300">{item.time}</time>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
            <div className="grid content-start gap-4">
              <Panel heading="Attendance">
                <p className="text-sm">{attendance ?? "No attendance record for this demo day."}</p>
                <button type="button" className="mt-3 text-sm font-medium underline underline-offset-4" onClick={() => setView("attendance")}>View attendance</button>
              </Panel>
              <Panel heading="Homework">
                <p className="text-sm">{state.homework.length ? `${pendingCount} of ${state.homework.length} tasks to do` : "No homework assigned yet."}</p>
                <button type="button" className="mt-3 text-sm font-medium underline underline-offset-4" onClick={() => setView("homework")}>View homework</button>
              </Panel>
            </div>
          </div>
        ) : view === "timetable" ? (
          <TimetableView grade={pupil.grade} onSelectLesson={setLesson} />
        ) : view === "learning" ? (
          <LearningView onSelectLesson={setLesson} onMessageTeacher={setTeacherId} />
        ) : view === "homework" ? (
          state.homework.length ? (
            <HomeworkFullView homework={state.homework} onToggleHomework={toggleHomework} onInspectHomework={(item) => setHomeworkId(item.id)} />
          ) : (
            <Panel heading="Daily homework tracker"><p className="text-sm">No homework assigned yet.</p></Panel>
          )
        ) : view === "progress" ? (
          <PupilProgressUpdates pupilId={pupil.id} />
        ) : view === "attendance" ? (
          <Panel heading="Attendance record">
            <p className="text-sm">{STUDENT_PROFILE.shortDateLabel} · {attendance ?? "No record"}</p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{state.simulatedAttendance ? "Demo simulation." : "No earlier attendance records are available in this demo."}</p>
          </Panel>
        ) : view === "transport" ? (
          <ParentTransport pupilId={pupil.id} pupilName={pupil.name} />
        ) : view === "fees" ? (
          <Panel heading="Annual school fees">
            {record ? (
              <dl className="grid max-w-xl gap-3 sm:grid-cols-3">
                {[
                  { label: "Annual fee", value: record.annualFee },
                  { label: "Paid", value: record.paidFee },
                  { label: "Balance due", value: Math.max(0, record.annualFee - record.paidFee) },
                ].map(({ label, value }) => (
                  <div key={label} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
                    <dt className="text-xs text-slate-600 dark:text-slate-300">{label}</dt>
                    <dd className="mt-1 text-base font-medium tabular-nums">{formatINR(value)}</dd>
                  </div>
                ))}
              </dl>
            ) : <p className="text-sm">No fee records available yet.</p>}
          </Panel>
        ) : (
          <RailSectionView
            key={view}
            section={view}
            state={state}
            pupilName={pupil.name}
            onBackToday={() => setView("today")}
            onSendMessage={sendMessage}
            onToggleEventRsvp={(id) => setState((previous) => ({
              ...previous,
              events: previous.events.map((item) => item.id === id ? { ...item, rsvp: !item.rsvp } : item),
            }))}
            onToggleClub={(id) => setState((previous) => ({
              ...previous,
              clubs: previous.clubs.map((item) => item.id === id ? { ...item, enrolled: !item.enrolled } : item),
            }))}
            onRunSimulation={runSimulation}
            onResetDemo={resetDemo}
          />
        )}
      </BentoShell>
      {(lesson || homework) && (
        <LearningMaterialDrawer
          lesson={lesson}
          homework={homework ?? null}
          onClose={() => { setLesson(null); setHomeworkId(null); }}
          onToggleHomework={toggleHomework}
          onMessageTeacher={(id) => { setLesson(null); setHomeworkId(null); setTeacherId(id); }}
        />
      )}
      {teacherId && (
        <MessageTeacherDrawer
          open
          initialTeacherId={teacherId}
          messages={state.messages}
          onClose={() => setTeacherId(null)}
          onSendMessage={sendMessage}
        />
      )}
    </>
  );
}
