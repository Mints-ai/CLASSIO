"use client";

import { useState, type ReactNode } from "react";
import { SharedModalBackdrop } from "./BentoShell";
import type { ScheduleDay, ScheduleSlot, ScheduleTone, ScheduleView } from "./teacher-timetable-data";

const TONE_CLASSES: Record<ScheduleTone, string> = {
  lavender: "bg-[#DFD9FC] text-[#0F172A] dark:bg-[#2B264A] dark:text-indigo-50",
  sky: "bg-[#D5ECFA] text-[#0F172A] dark:bg-[#1B3347] dark:text-sky-50",
  mint: "bg-[#D6F3DF] text-[#0F172A] dark:bg-[#19382F] dark:text-emerald-50",
  peach: "bg-[#FCEFC7] text-[#0F172A] dark:bg-[#3A2E1B] dark:text-amber-50",
  pink: "bg-pink-100 text-pink-950 dark:bg-pink-950 dark:text-pink-50",
  butter: "bg-yellow-100 text-yellow-950 dark:bg-yellow-950 dark:text-yellow-50",
};

const ACCENT_BAR: Record<ScheduleTone, string> = {
  lavender: "bg-[#A78BFA]",
  sky: "bg-[#7DD3FC]",
  mint: "bg-[#6EE7B7]",
  peach: "bg-[#FDBA74]",
  pink: "bg-[#F9A8D4]",
  butter: "bg-[#FDE047]",
};

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const HOUR_HEIGHT = 54;

export function TeacherTimetable({
  days, selectedDay, onDayChange, scheduleView, onViewChange, timetableSlots,
  classLabel, classDescription, controls,
}: {
  days: ScheduleDay[];
  selectedDay: string;
  onDayChange: (day: string) => void;
  scheduleView: ScheduleView;
  onViewChange: (view: ScheduleView) => void;
  timetableSlots: ScheduleSlot[];
  classLabel: string;
  classDescription: string;
  controls?: ReactNode;
}) {
  const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null);
  const selectedPeriod = timetableSlots.find((period) => period.id === selectedPeriodId);
  if (selectedPeriodId && !selectedPeriod) setSelectedPeriodId(null);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Schedule view">
        {([{ id: "teaching", label: "My teaching schedule" }, { id: "class", label: classLabel }] as const).map((item) => (
          <button key={item.id} type="button" aria-pressed={scheduleView === item.id}
            onClick={() => { setSelectedPeriodId(null); onViewChange(item.id); }}
            className={`rounded-full px-4 py-2 text-sm font-medium ${scheduleView === item.id ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]" : "bg-white text-slate-700 dark:bg-white/10 dark:text-white"}`}>
            {item.label}
          </button>
        ))}
        {controls}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 xl:grid-cols-12">
        <section className="flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] xl:col-span-9 dark:border-white/10 dark:bg-[#181A2A]">
          <div className="classio-scroll min-h-0 min-w-0 flex-1 overflow-auto pr-1" role="region" aria-label="Weekly timetable, scroll to see all days" tabIndex={0}>
            <div className="min-w-[740px]">
              <div className="sticky top-0 z-20 grid grid-cols-[56px_repeat(7,minmax(0,1fr))] items-center bg-white pb-3 dark:bg-[#181A2A]">
                <div />
                {days.map((day) => {
                  const active = day.dayKey === selectedDay;
                  return (
                    <button
                      key={day.dayKey}
                      type="button"
                      onClick={() => onDayChange(day.dayKey)}
                      className="flex flex-col items-center gap-1 py-1 text-center"
                    >
                      <span className="text-[11px] font-medium text-[#94A3B8]">{day.dayShort}</span>
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-medium transition ${
                          active
                            ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                            : "text-[#0F172A] hover:bg-slate-100 dark:text-slate-200"
                        }`}
                      >
                        {day.dayNum}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="relative grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-t border-slate-100 dark:border-white/10">
                <div>
                  {HOURS.map((hr) => (
                    <div key={hr} style={{ height: `${HOUR_HEIGHT}px` }} className="pr-3 text-right">
                      <span className="relative -top-2 text-[11px] text-[#94A3B8]">{hr}:00</span>
                    </div>
                  ))}
                </div>
                {days.map((day) => {
                  const active = day.dayKey === selectedDay;
                  const daySlots = timetableSlots.filter((s) => s.dayKey === day.dayKey);
                  return (
                    <div
                      key={day.dayKey}
                      className={`relative border-l border-slate-100 dark:border-white/10 ${
                        active ? "bg-[#F8FAFC]/85 dark:bg-white/[0.03]" : ""
                      }`}
                      style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
                    >
                      {HOURS.map((hr) => (
                        <div
                          key={hr}
                          style={{ height: `${HOUR_HEIGHT}px` }}
                          className="border-b border-slate-100/80 dark:border-white/5"
                        />
                      ))}
                      {daySlots.map((slot) => {
                        const topPx = (slot.startHour - 8) * HOUR_HEIGHT + 3;
                        const heightPx = Math.max(1, (slot.durationMin / 60) * HOUR_HEIGHT - 6);
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => setSelectedPeriodId(slot.id)}
                            aria-label={`Class ${slot.grade} · ${slot.title}, ${slot.time} to ${slot.endTime}`}
                            style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                            className={`absolute right-1.5 left-1.5 z-10 flex flex-col justify-start overflow-hidden rounded-[12px] px-2.5 py-2 text-left transition hover:-translate-y-0.5 hover:shadow-md ${TONE_CLASSES[slot.tone]}`}
                          >
                            <p className="truncate text-[11.5px] font-medium leading-tight">
                              {scheduleView === "teaching" ? `Class ${slot.grade} · ${slot.title}` : slot.title}
                            </p>
                            <p className="mt-0.5 truncate text-[10.5px] opacity-75">
                              {slot.time} – {slot.endTime}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <aside className="flex min-h-0 flex-col overflow-hidden rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] xl:col-span-3 dark:border-white/10 dark:bg-[#181A2A]">
          <div className="shrink-0">
            <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
              Weekly periods
            </h2>
            <p className="mt-0.5 text-[12px] text-[#94A3B8]">{scheduleView === "teaching" ? "Your lessons this week" : classDescription}</p>
          </div>
          <div className="classio-scroll mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {!timetableSlots.length && <p className="text-sm text-slate-600 dark:text-slate-300">No periods scheduled this week.</p>}
            {timetableSlots.map((slot) => (
              <button
                key={slot.id}
                type="button"
                onClick={() => setSelectedPeriodId(slot.id)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl py-1.5 pr-1 text-left transition hover:bg-slate-50 dark:hover:bg-white/[0.04]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`h-9 w-[3px] shrink-0 rounded-full ${ACCENT_BAR[slot.tone]}`} />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[#0F172A] dark:text-white">
                      {slot.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                      {slot.dayShort} · {slot.time} – {slot.endTime} {scheduleView === "class" && `· ${slot.teacherName}`}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#F5F6FA] px-2.5 py-1 text-[11px] font-medium text-[#334155]">
                  {slot.grade}
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>
      {selectedPeriod && (
        <SharedModalBackdrop
          title={selectedPeriod.title}
          subtitle={`Class ${selectedPeriod.grade} · ${selectedPeriod.dayShort} · ${selectedPeriod.time} – ${selectedPeriod.endTime}`}
          onClose={() => setSelectedPeriodId(null)}
        >
          <p className="text-sm text-slate-700 dark:text-slate-200">
            {[selectedPeriod.subject, selectedPeriod.teacherName, selectedPeriod.room].filter(Boolean).join(" · ")}
          </p>
          {selectedPeriod.description && <p className="mt-3 text-sm text-slate-700 dark:text-slate-200">{selectedPeriod.description}</p>}
        </SharedModalBackdrop>
      )}
    </div>
  );
}
