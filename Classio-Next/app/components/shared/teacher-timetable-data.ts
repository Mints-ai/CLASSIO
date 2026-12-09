import type { AcademicResult } from "../../../lib/academics/live-academics";
import type { TimetableResult } from "../../../lib/academics/live-timetable";

export type ScheduleView = "teaching" | "class";
export type ScheduleTone = "lavender" | "sky" | "mint" | "peach" | "pink" | "butter";
export type ScheduleDay = { dayKey: string; dayShort: string; dayNum: string };
export type ScheduleSlot = {
  id: string;
  grade: string;
  dayKey: string;
  dayShort: string;
  teacherName: string;
  subject: string;
  title: string;
  room: string;
  description: string;
  time: string;
  endTime: string;
  startHour: number;
  durationMin: number;
  tone: ScheduleTone;
};

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dayKeys = weekdays.map((day) => day.toLowerCase());
const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export function getLiveSchoolWeek(now = new Date()) {
  const localDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
  const date = new Date(`${localDate}T00:00:00Z`);
  const todayIndex = (date.getUTCDay() + 6) % 7;
  const days = weekdays.map((dayShort, index) => {
    const day = new Date(date);
    day.setUTCDate(date.getUTCDate() - todayIndex + index);
    return { dayKey: dayKeys[index], dayShort, dayNum: String(day.getUTCDate()) };
  });
  return { days, todayKey: dayKeys[todayIndex] };
}

export function mapLiveTeacherTimetable(
  result: TimetableResult,
  academics: AcademicResult,
  schoolId: string,
  staffId: string,
) {
  if (result.status === "denied") return { status: "denied" } as const;
  if (academics.status !== "ready") return { status: "unavailable" } as const;
  if (result.status !== "ready") return { status: result.status } as const;
  const { year, classes, staff } = academics.data;
  if (!year) return { status: "no_year" } as const;
  const assigned = new Map(classes.map((item) => [item.id, item.grade_code]));
  if (!assigned.size) return { status: "unassigned" } as const;
  const teacherNames = new Map(staff.map((teacher) => [teacher.id, teacher.full_name]));
  const periods = result.periods
    .filter((period) => period.school_id === schoolId
      && period.academic_year_id === year.id && assigned.has(period.class_id))
    .map((period) => ({
      classId: period.class_id,
      own: period.teacher_id === staffId,
      slot: {
        id: period.id,
        grade: assigned.get(period.class_id)!,
        dayKey: dayKeys[period.day_of_week - 1],
        dayShort: weekdays[period.day_of_week - 1],
        teacherName: teacherNames.get(period.teacher_id) ?? "Assigned teacher",
        subject: period.subject,
        title: period.title,
        room: period.room,
        description: period.description,
        time: clock(period.start_minute),
        endTime: clock(period.end_minute),
        startHour: period.start_minute / 60,
        durationMin: period.end_minute - period.start_minute,
        tone: "lavender",
      } satisfies ScheduleSlot,
    }));
  return { status: "ready", classes, periods } as const;
}

export function selectTeacherTimetableSlots(
  periods: { classId: string; own: boolean; slot: ScheduleSlot }[],
  view: ScheduleView,
  classId: string,
) {
  return periods.filter((period) => view === "teaching" ? period.own : period.classId === classId)
    .map(({ slot }) => slot);
}
