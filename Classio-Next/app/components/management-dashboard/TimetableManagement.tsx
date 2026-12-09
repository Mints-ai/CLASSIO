"use client";

import { TimetableEditor } from "../shared/TimetableEditor";
import {
  DEMO_DAY, SCHOOL_CLASSES, SCHOOL_WEEK, getTimetableTeacher,
  removeSchoolPeriod, saveSchoolPeriod, useSchoolPeriods,
} from "../shared/school-timetable";
import { TEACHERS } from "../student-dashboard/data";

const classes = SCHOOL_CLASSES.map((id) => ({ id, name: `Class ${id}` }));

export function TimetableManagement({
  initialGrade, staff, classTeachers, onSaved,
}: {
  initialGrade: string;
  staff: { id: string; name: string }[];
  classTeachers: Record<string, string>;
  onSaved: (message: string) => void;
}) {
  const periods = useSchoolPeriods();
  const teachers = [...staff, ...Object.values(TEACHERS)];
  return (
    <TimetableEditor
      initialGrade={initialGrade}
      initialDay={DEMO_DAY}
      classes={classes}
      days={SCHOOL_WEEK}
      periods={periods}
      teachersForClass={() => teachers}
      getTeacherName={(id) => teachers.find((teacher) => teacher.id === id)?.name ?? getTimetableTeacher(id).name}
      defaultTeacher={(id) => classTeachers[id] ?? staff[0]?.id ?? ""}
      savePeriod={saveSchoolPeriod}
      removePeriod={removeSchoolPeriod}
      onSaved={onSaved}
    />
  );
}
