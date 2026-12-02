export type TopTab = "today" | "timetable" | "learning" | "homework" | "progress";

export type RailSection =
  | "attendance"
  | "messages"
  | "notices"
  | "events"
  | "extracurriculars"
  | "fees"
  | "transport"
  | "simulations";

export type ActiveView = TopTab | RailSection;

export type AttendanceStatus = "not_marked" | "present" | "absent";

export type ProgressRange = "weekly" | "daily";

export type HomeworkFilter = "today" | "pending" | "completed";

export type AnnouncementFilter = "all" | "discussion" | "action" | "notice";

export interface TeacherProfile {
  id: string;
  name: string;
  initials: string;
  role: string;
  subject: string;
  avatarBg: string;
  avatarText: string;
  online: boolean;
}

export interface LessonItem {
  id: string;
  subject: string;
  title: string;
  shortTitle?: string;
  description: string;
  time: string;
  endTime: string;
  startHour: number;
  durationMin: number;
  room: string;
  tone: "lavender" | "sky" | "mint" | "peach" | "pink" | "butter";
  teacherId: string;
  recap: string;
  objectives: string[];
  resources: {
    label: string;
    type: "worksheet" | "pdf" | "notes";
    href?: string;
  }[];
}

export interface DaySchedule {
  dayKey: string;
  dayShort: string;
  dayNum: string;
  dateLabel: string;
  isToday?: boolean;
  lessons: LessonItem[];
}

export interface HomeworkItem {
  id: string;
  subject: string;
  title: string;
  description: string;
  dueLabel: string;
  progress: number;
  baseProgress: number;
  completed: boolean;
  worksheetTitle?: string;
  worksheetSummary?: string;
  worksheetQuestions?: string[];
  iconKey: "math" | "english" | "evs" | "art";
}

export interface AnnouncementItem {
  id: string;
  title: string;
  preview: string;
  tag: string;
  category: "discussion" | "action" | "notice";
  iconKey: "book" | "attendance" | "message" | "notice";
  iconBg: string;
  iconColor: string;
  actionType: "reading_group" | "mark_attendance" | "message_teacher" | "events_notice";
}

export interface ProgressPoint {
  label: string;
  maths: number;
  english: number;
  evs: number;
  lessonsDelta: string;
  avgScore: number;
  highlight?: boolean;
}

export interface ChatMessage {
  id: string;
  teacherId: string;
  sender: "student" | "teacher";
  author: string;
  text: string;
  timestamp: string;
}

export interface AbsenceReport {
  id: string;
  date: string;
  reason: string;
  note: string;
  status: "Submitted" | "Acknowledged";
}

export interface SchoolEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  venue: string;
  category: string;
  rsvp: boolean;
  description: string;
}

export interface ClubItem {
  id: string;
  name: string;
  schedule: string;
  mentor: string;
  spotsLeft: number;
  enrolled: boolean;
  tone: "lavender" | "sky" | "mint" | "peach";
}

export interface FeeItem {
  id: string;
  title: string;
  term: string;
  amount: string;
  dueDate: string;
  status: "Paid" | "Upcoming";
}

export interface StudentDashboardState {
  attendance: AttendanceStatus;
  attendanceMarkedAt?: string;
  absenceReports: AbsenceReport[];
  homework: HomeworkItem[];
  messages: ChatMessage[];
  events: SchoolEvent[];
  clubs: ClubItem[];
  readingGroupPosts: { id: string; author: string; book: string; note: string; time: string }[];
}
