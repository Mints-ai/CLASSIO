"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  BookOpen,
  CalendarCheck,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  MessageSquare,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import { SharedModalBackdrop } from "../shared/BentoShell";
import { getTimetableTeacher } from "../shared/school-timetable";
import { ANNOUNCEMENTS, STUDENT_PROFILE, TEACHERS, TODAY_LESSONS } from "./data";
import type {
  AttendanceStatus,
  ChatMessage,
  HomeworkItem,
  LessonItem,
  StudentDashboardState,
} from "./types";

const ModalBackdrop = SharedModalBackdrop;

const LESSON_TONE_BADGE: Record<LessonItem["tone"], string> = {
  lavender: "bg-[#DCD6FC] text-[#312E81]",
  sky: "bg-[#D1EBFB] text-[#0C4A6E]",
  mint: "bg-[#D1F2DB] text-[#064E3B]",
  peach: "bg-[#FDE2CA] text-[#78350F]",
  pink: "bg-[#FCDCE9] text-[#831843]",
  butter: "bg-[#F7EEB8] text-[#713F12]",
};

export function LearningMaterialDrawer({
  lesson,
  homework,
  onClose,
  onToggleHomework,
  onMessageTeacher,
}: {
  lesson: LessonItem | null;
  homework: HomeworkItem | null;
  onClose: () => void;
  onToggleHomework: (id: string) => void;
  onMessageTeacher: (teacherId: string) => void;
}) {
  if (!lesson && !homework) return null;

  const teacher = lesson ? getTimetableTeacher(lesson.teacherId) : TEACHERS.rohan;

  return (
    <ModalBackdrop
      drawer
      title={lesson ? lesson.title : homework?.worksheetTitle || homework?.title || "Learning Materials"}
      subtitle={
        lesson
          ? [`${lesson.time} – ${lesson.endTime}`, lesson.room, teacher.name].filter(Boolean).join(" · ")
          : `${homework?.subject} · ${homework?.dueLabel}`
      }
      onClose={onClose}
    >
      <div className="space-y-5">
        {lesson && (
          <>
            <div className={`rounded-2xl p-4 ${LESSON_TONE_BADGE[lesson.tone]}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider opacity-80">
                  Lesson details
                </span>
                <span className="rounded-full bg-[#18181B] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  {lesson.time}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed font-medium">{lesson.recap || lesson.description || lesson.subject}</p>
            </div>

            {lesson.objectives.length > 0 && <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Today&apos;s Learning Goals
              </h4>
              <ul className="mt-2.5 space-y-2">
                {lesson.objectives.map((goal) => (
                  <li
                    key={goal}
                    className="flex items-start gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-sm text-[#0F172A] dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{goal}</span>
                  </li>
                ))}
              </ul>
            </div>}

            {lesson.resources.length > 0 && <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Attached Resources
              </h4>
              <div className="mt-2.5 space-y-2">
                {lesson.resources.map((res) => (
                  <div
                    key={res.label}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-xs dark:border-white/10 dark:bg-white/5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ECE9FE] text-[#4F46E5] dark:bg-indigo-500/20 dark:text-indigo-300">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-white">{res.label}</p>
                        <p className="text-xs capitalize text-[#64748B] dark:text-slate-400">{res.type}</p>
                      </div>
                    </div>
                    {res.href ? (
                      <a
                        href={res.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
                      >
                        <span>Open</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-[#64748B] dark:bg-white/10 dark:text-slate-300">
                        Ready
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>}
          </>
        )}

        {homework && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-sky-100 bg-[#DCF0FA]/70 p-4 dark:border-sky-500/20 dark:bg-sky-950/30">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-sky-900 dark:text-sky-200">
                  {homework.worksheetTitle || "Task Details"}
                </span>
                <span className="rounded-full bg-[#18181B] px-2.5 py-0.5 text-xs font-semibold text-white">
                  {homework.progress}%
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-800 dark:text-slate-200">
                {homework.worksheetSummary || homework.description}
              </p>
            </div>

            {homework.worksheetQuestions && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Worksheet Checklist
                </h4>
                <ul className="mt-2.5 space-y-2">
                  {homework.worksheetQuestions.map((q) => (
                    <li
                      key={q}
                      className="rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-sm text-[#0F172A] dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                    >
                      {q}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {homework.subject === "Maths" && (
              <div className="flex flex-wrap gap-2">
                <a
                  href="/worksheet.html"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Open printable worksheet</span>
                </a>
                <a
                  href="/sample-fractions.pdf"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Visual guide PDF</span>
                </a>
              </div>
            )}

            <button
              type="button"
              onClick={() => onToggleHomework(homework.id)}
              className={`flex w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-semibold transition ${
                homework.completed
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "bg-[#18181B] text-white hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
              }`}
            >
              <Check className="h-4 w-4" />
              <span>{homework.completed ? "Completed · Click to reopen" : "Mark complete"}</span>
            </button>
          </div>
        )}

        <div className="border-t border-slate-100 pt-4 dark:border-white/10">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3.5 dark:bg-white/5">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold ${teacher.avatarBg} ${teacher.avatarText}`}
              >
                {teacher.initials}
              </div>
              <div>
                <p className="text-sm font-semibold text-[#0F172A] dark:text-white">{teacher.name}</p>
                <p className="text-xs text-[#64748B] dark:text-slate-400">{teacher.role}</p>
              </div>
            </div>
            {TEACHERS[teacher.id] && <button
              type="button"
              onClick={() => {
                onClose();
                onMessageTeacher(teacher.id);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Message</span>
            </button>}
          </div>
        </div>
      </div>
    </ModalBackdrop>
  );
}

export function MessageTeacherDrawer({
  open,
  initialTeacherId,
  messages,
  onClose,
  onSendMessage,
}: {
  open: boolean;
  initialTeacherId: string;
  messages: ChatMessage[];
  onClose: () => void;
  onSendMessage: (teacherId: string, text: string) => void;
}) {
  const [selectedTeacherId, setSelectedTeacherId] = useState(initialTeacherId || "rohan");
  const [draft, setDraft] = useState("");

  if (!open) return null;

  const teacher = TEACHERS[selectedTeacherId] || TEACHERS.rohan;
  const thread = messages.filter((m) => m.teacherId === teacher.id);

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onSendMessage(teacher.id, cleaned);
    setDraft("");
  };

  return (
    <ModalBackdrop
      drawer
      title="Message a teacher"
      subtitle="Sunrise Public School · Class 4A direct inbox"
      onClose={onClose}
    >
      <div className="flex h-full flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          {Object.values(TEACHERS).map((item) => {
            const active = item.id === teacher.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedTeacherId(item.id)}
                className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                    : "border border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${item.online ? "bg-emerald-400" : "bg-slate-300"}`} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs text-[#64748B] dark:bg-white/5 dark:text-slate-300">
          Sending to <strong className="text-[#0F172A] dark:text-white">{teacher.name}</strong> ({teacher.role})
          {" · "}
          <span className={teacher.online ? "text-emerald-600 dark:text-emerald-400 font-medium" : ""}>
            {teacher.online ? "Online now" : "Replies within school hours"}
          </span>
        </div>

        <div className="classio-scroll flex-1 space-y-3 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/50 p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
          {thread.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
              No messages yet with {teacher.name}. Write a quick question below!
            </p>
          ) : (
            thread.map((msg) => {
              const isStudent = msg.sender === "student";
              return (
                <div key={msg.id} className={`flex flex-col ${isStudent ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${
                      isStudent
                        ? "bg-[#18181B] text-white dark:bg-indigo-500"
                        : "border border-slate-100 bg-white text-[#0F172A] shadow-xs dark:border-white/10 dark:bg-[#23263B] dark:text-slate-100"
                    }`}
                  >
                    <p className="leading-relaxed">{msg.text}</p>
                  </div>
                  <span className="mt-1 px-1 text-[10px] text-[#64748B] dark:text-slate-400">
                    {msg.author} · {msg.timestamp}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSend} className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Write to ${teacher.name}...`}
            className="flex-1 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#18181B] focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white"
          />
          <button
            type="submit"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#18181B] text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </ModalBackdrop>
  );
}

export function AttendanceModal({
  open,
  status,
  initialReason,
  onClose,
  onMarkPresent,
  onReportAbsence,
}: {
  open: boolean;
  status: AttendanceStatus;
  initialReason?: string;
  onClose: () => void;
  onMarkPresent: () => void;
  onReportAbsence: (reason: string, note: string) => void;
}) {
  const [reason, setReason] = useState(initialReason || "Medical appointment");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open && initialReason) {
      setReason(initialReason);
    }
  }, [open, initialReason]);

  if (!open) return null;

  return (
    <ModalBackdrop
      title="Daily Attendance"
      subtitle={`${STUDENT_PROFILE.name} · ${STUDENT_PROFILE.dateLabel}`}
      onClose={onClose}
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-2xl bg-[#F5F6FB] p-4 dark:bg-white/5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Current status</p>
              <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                {status === "present"
                  ? "Marked Present"
                  : status === "absent"
                  ? "Absence Reported"
                  : "Not marked yet"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onMarkPresent();
              onClose();
            }}
            className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            Mark Present
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onReportAbsence(reason, note);
            setNote("");
            onClose();
          }}
          className="space-y-3 rounded-2xl border border-slate-100 p-4 dark:border-white/10"
        >
          <h4 className="text-sm font-semibold text-[#0F172A] dark:text-white">Need to report an absence?</h4>
          <div>
            <label className="block text-xs font-medium text-[#64748B] dark:text-slate-400">Reason</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-[#22253A] dark:text-white"
            >
              <option>Medical appointment</option>
              <option>Feeling unwell</option>
              <option>Family travel</option>
              <option>Other reason</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] dark:text-slate-400">
              Note for Mr. Rohan Verma (optional)
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Anaya will join after 12 PM or complete homework from home."
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-[#22253A] dark:text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-full bg-[#18181B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
          >
            Submit Absence Report
          </button>
        </form>
      </div>
    </ModalBackdrop>
  );
}

export function ReadingGroupModal({
  open,
  posts,
  onClose,
  onAddPost,
}: {
  open: boolean;
  posts: StudentDashboardState["readingGroupPosts"];
  onClose: () => void;
  onAddPost: (book: string, note: string) => void;
}) {
  const [book, setBook] = useState("The Banyan Tree Library");
  const [note, setNote] = useState("");

  if (!open) return null;

  return (
    <ModalBackdrop
      title="Class 4A Reading Group"
      subtitle="Sharing favourite books this week · Moderated by Ms. Priya Sharma"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="space-y-2.5">
          {posts.map((post) => (
            <div
              key={post.id}
              className="rounded-2xl border border-slate-100 bg-[#F8F7FF] p-3.5 dark:border-white/10 dark:bg-white/5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0F172A] dark:text-white">{post.author}</span>
                <span className="text-[#64748B] dark:text-slate-400">{post.time}</span>
              </div>
              <p className="mt-1 text-xs font-semibold text-[#4F46E5] dark:text-indigo-300">
                Reading: {post.book}
              </p>
              <p className="mt-1 text-sm text-[#0F172A] dark:text-slate-200">{post.note}</p>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!note.trim()) return;
            onAddPost(book.trim() || "My Reading Pick", note.trim());
            setNote("");
          }}
          className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-white/10"
        >
          <input
            type="text"
            value={book}
            onChange={(e) => setBook(e.target.value)}
            placeholder="Book title"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-white/5 dark:text-white"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Share what you liked about it..."
              className="flex-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-white/5 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-full bg-[#18181B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
            >
              Post
            </button>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  );
}

export function QuickSearchModal({
  open,
  homework,
  onClose,
  onSelectLesson,
  onSelectHomework,
  onMessageTeacher,
}: {
  open: boolean;
  homework: HomeworkItem[];
  onClose: () => void;
  onSelectLesson: (lesson: LessonItem) => void;
  onSelectHomework: (item: HomeworkItem) => void;
  onMessageTeacher: (teacherId: string) => void;
}) {
  const [query, setQuery] = useState("");
  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedLessons = TODAY_LESSONS.filter(
    (l) => !q || l.title.toLowerCase().includes(q) || l.description.toLowerCase().includes(q)
  );
  const matchedHomework = homework.filter(
    (h) => !q || h.title.toLowerCase().includes(q) || h.subject.toLowerCase().includes(q)
  );
  const matchedNotices = ANNOUNCEMENTS.filter(
    (a) => !q || a.title.toLowerCase().includes(q) || a.preview.toLowerCase().includes(q)
  );

  return (
    <ModalBackdrop title="Quick Search" subtitle="Jump to lessons, homework, teachers, or notices" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-white/10 dark:bg-white/5">
          <Search className="h-4 w-4 text-[#64748B]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search fractions, reading, Mr. Rohan, attendance..."
            className="w-full bg-transparent text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none dark:text-white"
          />
        </div>

        <div className="space-y-3">
          {matchedLessons.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Lessons</p>
              <div className="space-y-1.5">
                {matchedLessons.map((lesson) => (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectLesson(lesson);
                    }}
                    className="flex w-full items-center justify-between rounded-2xl border border-slate-100 px-3.5 py-2.5 text-left transition hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-medium text-[#0F172A] dark:text-white">
                      <BookOpen className="h-4 w-4 text-indigo-500" />
                      {lesson.title}
                    </span>
                    <span className="text-xs text-[#64748B]">{lesson.time}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchedHomework.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Homework</p>
              <div className="space-y-1.5">
                {matchedHomework.map((hw) => (
                  <button
                    key={hw.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectHomework(hw);
                    }}
                    className="flex w-full items-center justify-between rounded-2xl border border-slate-100 px-3.5 py-2.5 text-left transition hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-medium text-[#0F172A] dark:text-white">
                      <Sparkles className="h-4 w-4 text-purple-500" />
                      {hw.title}
                    </span>
                    <span className="text-xs font-semibold text-[#64748B]">{hw.progress}%</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchedNotices.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Teachers & Notices</p>
              <div className="space-y-1.5">
                {Object.values(TEACHERS)
                  .filter((t) => !q || t.name.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q))
                  .map((teacher) => (
                    <button
                      key={teacher.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onMessageTeacher(teacher.id);
                      }}
                      className="flex w-full items-center justify-between rounded-2xl border border-slate-100 px-3.5 py-2.5 text-left transition hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5"
                    >
                      <span className="text-sm font-medium text-[#0F172A] dark:text-white">{teacher.name}</span>
                      <span className="text-xs text-[#64748B]">{teacher.subject}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalBackdrop>
  );
}

export function AddStudyBlockModal({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (dayKey: string, lesson: LessonItem) => void;
}) {
  const [dayKey, setDayKey] = useState("wed");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("Maths");
  const [startHour, setStartHour] = useState(15);

  if (!open) return null;

  const toneBySubject: Record<string, LessonItem["tone"]> = {
    Maths: "sky",
    English: "lavender",
    EVS: "mint",
    Art: "peach",
  };

  const teacherBySubject: Record<string, string> = {
    Maths: "rohan",
    English: "priya",
    EVS: "kavita",
    Art: "meera",
  };

  const formatHour = (h: number) => `${String(h).padStart(2, "0")}:00`;

  return (
    <ModalBackdrop
      title="Add study block"
      subtitle="Add a personal study or practice session to your Class 4A week"
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const clean = title.trim() || `${subject} Practice`;
          onAdd(dayKey, {
            id: `custom-${Date.now()}`,
            subject,
            title: clean,
            shortTitle: clean,
            description: "Personal study block scheduled on your weekly timetable.",
            time: formatHour(startHour),
            endTime: formatHour(startHour + 1),
            startHour,
            durationMin: 60,
            room: "Home Study",
            tone: toneBySubject[subject] || "lavender",
            teacherId: teacherBySubject[subject] || "rohan",
            recap: "Self-study and homework review session.",
            objectives: ["Complete daily practice set", "Review class notes"],
            resources: [],
          });
          onClose();
        }}
        className="space-y-4"
      >
        <div>
          <label className="block text-xs font-medium text-[#64748B]">Session title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Fractions revision or Reading circle prep"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#18181B] focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
          />
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-[#64748B]">Day</label>
            <select
              value={dayKey}
              onChange={(e) => setDayKey(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-[#22253A] dark:text-white"
            >
              <option value="mon">Mon 23</option>
              <option value="tue">Tue 24</option>
              <option value="wed">Wed 25</option>
              <option value="thu">Thu 26</option>
              <option value="fri">Fri 27</option>
              <option value="sat">Sat 28</option>
              <option value="sun">Sun 29</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B]">Subject</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-[#22253A] dark:text-white"
            >
              <option>Maths</option>
              <option>English</option>
              <option>EVS</option>
              <option>Art</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B]">Start time</label>
            <select
              value={startHour}
              onChange={(e) => setStartHour(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] dark:border-white/10 dark:bg-[#22253A] dark:text-white"
            >
              {[8, 9, 10, 11, 12, 13, 14, 15, 16].map((h) => (
                <option key={h} value={h}>
                  {formatHour(h)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button
          type="submit"
          className="w-full rounded-full bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
        >
          Add to Timetable
        </button>
      </form>
    </ModalBackdrop>
  );
}
