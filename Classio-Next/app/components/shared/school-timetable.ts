"use client";

import { useMemo, useSyncExternalStore } from "react";
import { TEACHERS, WEEKLY_TIMETABLE } from "../student-dashboard/data";
import type { LessonItem } from "../student-dashboard/types";

export const SCHOOL_CLASSES = ["1A", "2A", "3A", "4A"] as const;
const SCHOOL_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const SCHOOL_WEEK = WEEKLY_TIMETABLE.map(({ lessons: _, ...day }, index) => ({
  ...day,
  label: SCHOOL_DAYS[index],
}));
export const DEMO_DAY = "wed";
export const DEMO_TEACHER_ID = "m4";

export const CLASS_STAFF = [
  { id: "m1", name: "Ms. Asha Menon", role: "Class 1A Teacher" },
  { id: "m2", name: "Mr. Ravi Kumar", role: "Class 2A Teacher" },
  { id: "m3", name: "Ms. Nisha Das", role: "Class 3A Teacher" },
  { id: DEMO_TEACHER_ID, name: "Ms. Meera Joseph", role: "Class 4A Teacher" },
];

export type SchoolPeriod = {
  id: string;
  grade: string;
  dayKey: string;
  subject: string;
  title: string;
  teacherId: string;
  time: string;
  endTime: string;
  room: string;
  description: string;
};

const seededLessons = new Map(WEEKLY_TIMETABLE.flatMap((day) =>
  day.lessons.map((lesson) => [lesson.id, lesson] as const)
));

const extraPeriods: SchoolPeriod[] = [
  { id: "t-mon-1", dayKey: "mon", grade: "4A", subject: "Maths", title: "Fractions of a Whole", description: "Equal partitioning warm-up.", time: "10:00", endTime: "11:00", room: "Room 4A · North Wing", teacherId: DEMO_TEACHER_ID },
  { id: "t-tue-1", dayKey: "tue", grade: "2A", subject: "Maths", title: "Addition with Regrouping", description: "Hands-on counter practice.", time: "10:30", endTime: "11:30", room: "Room 2A", teacherId: DEMO_TEACHER_ID },
  { id: "t-wed-3", dayKey: "wed", grade: "3A", subject: "EVS", title: "Plants Around Us", description: "Garden walk observation and parts of a plant.", time: "11:30", endTime: "12:30", room: "Room 3A", teacherId: DEMO_TEACHER_ID },
  { id: "t-wed-4", dayKey: "wed", grade: "2A", subject: "Maths", title: "Two-Digit Addition", description: "Addition with regrouping using tens blocks.", time: "13:30", endTime: "14:30", room: "Room 2A", teacherId: DEMO_TEACHER_ID },
  { id: "class1-english", dayKey: "wed", grade: "1A", subject: "English", title: "Beginning Sounds", description: "Match letters with their first sounds.", time: "09:00", endTime: "09:45", room: "Room 1A", teacherId: "m1" },
];

const initialPeriods: SchoolPeriod[] = [
  ...WEEKLY_TIMETABLE.flatMap((day) => day.lessons.map((lesson): SchoolPeriod => ({
    id: lesson.id,
    grade: "4A",
    dayKey: day.dayKey,
    subject: lesson.subject,
    title: lesson.title,
    teacherId: lesson.subject === "Maths" ? DEMO_TEACHER_ID : lesson.teacherId,
    time: lesson.time,
    endTime: lesson.endTime,
    room: lesson.room,
    description: lesson.description,
  }))),
  ...extraPeriods,
];

const STORAGE_KEY = "classio-school-timetable-v1";
const CHANGE_EVENT = "classio-school-timetable-change";

function getSnapshot() {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function parsePeriods(raw: string | null): SchoolPeriod[] {
  if (raw === null) return initialPeriods;
  try {
    const saved = JSON.parse(raw);
    if (Array.isArray(saved)) return saved;
  } catch {
    // Use the sample schedule if the saved copy cannot be parsed.
  }
  return initialPeriods;
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) onChange();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useSchoolPeriods() {
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => null);
  return useMemo(() => parsePeriods(raw), [raw]);
}

function writePeriods(periods: SchoolPeriod[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(periods));
  } catch {
    return "The timetable could not be saved in this browser.";
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return null;
}

export function saveSchoolPeriod(period: SchoolPeriod, previous?: SchoolPeriod) {
  if (!SCHOOL_CLASSES.some((grade) => grade === period.grade) || !SCHOOL_WEEK.some((day) => day.dayKey === period.dayKey)) {
    return "Choose a class and day.";
  }
  if (!period.subject || !period.title || !period.teacherId) return "Enter a subject, lesson title and teacher.";
  const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!clockTime.test(period.time) || !clockTime.test(period.endTime) || period.time < "08:00" || period.endTime > "18:00" || period.time >= period.endTime) {
    return "Choose a start and end time between 08:00 and 18:00. End time must be after start time.";
  }
  const periods = parsePeriods(getSnapshot());
  if (previous && !periods.some((item) => JSON.stringify(item) === JSON.stringify(previous))) {
    return "This period has changed. Reopen it to edit the latest version.";
  }
  const overlapping = periods.filter((item) => item.id !== period.id &&
    item.dayKey === period.dayKey && item.time < period.endTime && period.time < item.endTime);
  if (overlapping.some((item) => item.grade === period.grade)) {
    return `Class ${period.grade} already has a period during this time.`;
  }
  if (overlapping.some((item) => item.teacherId === period.teacherId)) {
    return "This teacher already has a period during this time.";
  }
  const room = period.room.toLowerCase();
  if (room && overlapping.some((item) => item.room.toLowerCase() === room)) {
    return "This room already has a period during this time.";
  }
  return writePeriods([...periods.filter((item) => item.id !== period.id), period]);
}

export function removeSchoolPeriod(period: SchoolPeriod) {
  const periods = parsePeriods(getSnapshot());
  if (!periods.some((item) => JSON.stringify(item) === JSON.stringify(period))) {
    return "This period has changed. Reopen it to see the latest version.";
  }
  return writePeriods(periods.filter((item) => item.id !== period.id));
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

export function toLesson(period: SchoolPeriod): LessonItem {
  const original = seededLessons.get(period.id);
  return {
    ...period,
    shortTitle: period.title === original?.title ? original.shortTitle : undefined,
    startHour: minutes(period.time) / 60,
    durationMin: minutes(period.endTime) - minutes(period.time),
    tone: original?.tone ?? "lavender",
    recap: original?.recap ?? period.description,
    objectives: original?.objectives ?? [],
    resources: original?.resources ?? [],
  };
}

export function useClassTimetable(grade: string) {
  const periods = useSchoolPeriods();
  return useMemo(() => SCHOOL_WEEK.map((day) => ({
    ...day,
    lessons: periods
      .filter((period) => period.grade === grade && period.dayKey === day.dayKey)
      .sort((a, b) => a.time.localeCompare(b.time))
      .map(toLesson),
  })), [grade, periods]);
}

export function getTimetableTeacher(teacherId: string) {
  if (TEACHERS[teacherId]) return TEACHERS[teacherId];
  const staff = CLASS_STAFF.find((teacher) => teacher.id === teacherId);
  return {
    id: teacherId,
    name: staff?.name ?? "Unassigned",
    role: staff?.role ?? "",
    initials: staff?.name.split(" ").slice(1).map((part) => part[0]).join("") ?? "—",
    avatarBg: "bg-indigo-600",
    avatarText: "text-white",
  };
}
