"use client";

import { useState, useTransition } from "react";
import type { AcademicResult } from "../../../lib/academics/live-academics";
import type { TimetableResult } from "../../../lib/academics/live-timetable";
import { TeacherTimetable } from "./TeacherTimetable";
import { getLiveSchoolWeek, mapLiveTeacherTimetable, selectTeacherTimetableSlots, type ScheduleView } from "./teacher-timetable-data";

export function LiveTeacherTimetable({ result, academics, schoolId, staffId, initialClassId = "", onRefresh, refreshDisabled }: {
  result: TimetableResult;
  academics: AcademicResult;
  schoolId: string;
  staffId: string;
  initialClassId?: string;
  onRefresh: () => void;
  refreshDisabled: boolean;
}) {
  const [scheduleView, setScheduleView] = useState<ScheduleView>(initialClassId ? "class" : "teaching");
  const [classId, setClassId] = useState(initialClassId);
  const [day, setDay] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const schedule = mapLiveTeacherTimetable(result, academics, schoolId, staffId);
  const refresh = (
    <button
      type="button"
      disabled={refreshDisabled || refreshing}
      onClick={() => startRefresh(onRefresh)}
      className="rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50 dark:bg-white/10 dark:text-white"
    >
      {refreshing ? "Refreshing timetable…" : schedule.status === "ready" ? "Refresh" : "Retry"}
    </button>
  );

  if (schedule.status !== "ready") {
    const messages = {
      denied: "You do not have access to this timetable.",
      unavailable: "The live timetable could not be loaded.",
      migration_required: "The timetable database migration is not installed.",
      unassigned: "You have no class assignments in the current academic year.",
      no_year: "No current academic year is configured.",
    };
    const failed = schedule.status === "denied" || schedule.status === "unavailable" || schedule.status === "migration_required";
    return (
      <section className="rounded-[24px] border border-white/95 bg-white p-5 dark:border-white/10 dark:bg-[#181A2A]">
        <h2 className="text-lg font-medium dark:text-white">Weekly timetable</h2>
        <p role={failed ? "alert" : "status"} className="my-3 text-sm text-slate-600 dark:text-slate-300">
          {messages[schedule.status]}
        </p>
        {refresh}
      </section>
    );
  }

  const { days, todayKey } = getLiveSchoolWeek();
  const selectedClass = schedule.classes.find((item) => item.id === classId) ?? schedule.classes[0];
  // Retire a removed class selection so it cannot reappear if the assignment returns.
  if (classId && classId !== selectedClass.id) setClassId("");
  const classSelector = scheduleView === "class" && schedule.classes.length > 1 && (
    <select
      aria-label="Assigned class"
      value={selectedClass.id}
      onChange={(event) => setClassId(event.target.value)}
      className="max-w-full rounded-full bg-white px-4 py-2 text-sm text-slate-700 dark:bg-[#181A2A] dark:text-white"
    >
      {schedule.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
  );

  return (
    <TeacherTimetable
      key={scheduleView === "class" ? selectedClass.id : "teaching"}
      days={days}
      selectedDay={day || todayKey}
      onDayChange={setDay}
      scheduleView={scheduleView}
      onViewChange={setScheduleView}
      classLabel={`My Class · ${selectedClass.grade_code}`}
      classDescription={`All lessons for ${selectedClass.name}`}
      controls={<>{classSelector}{refresh}</>}
      timetableSlots={selectTeacherTimetableSlots(schedule.periods, scheduleView, selectedClass.id)}
    />
  );
}
