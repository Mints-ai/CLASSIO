"use client";

import { useState } from "react";
import { ArrowUpRight, ChevronDown, Maximize2 } from "lucide-react";
import { CircularRing, type CircularRingItem } from "../shared/CircularRing";
import type { ProgressRange } from "./types";

const WEEKLY_METRICS: CircularRingItem[] = [
  {
    id: "overall",
    label: "Weekly Avg",
    subtitle: "All Class 4A subjects",
    percent: 82,
    delta: "+2 Lessons completed",
    stroke: "#10B981",
    track: "#E2F7EC",
    badgeBg: "bg-[#D1F2DB] dark:bg-emerald-500/20",
    badgeText: "text-[#065F46] dark:text-emerald-200",
  },
  {
    id: "maths",
    label: "Maths",
    subtitle: "Halves & Quarters",
    percent: 84,
    delta: "+6% vs last week",
    stroke: "#38BDF8",
    track: "#E4F4FD",
    badgeBg: "bg-[#D1EBFB] dark:bg-sky-500/20",
    badgeText: "text-[#0C4A6E] dark:text-sky-200",
  },
  {
    id: "english",
    label: "English",
    subtitle: "Literature & Reading",
    percent: 86,
    delta: "+4% vs last week",
    stroke: "#6366F1",
    track: "#EAE8FE",
    badgeBg: "bg-[#DCD6FC] dark:bg-indigo-500/20",
    badgeText: "text-[#312E81] dark:text-indigo-200",
  },
  {
    id: "evs",
    label: "EVS",
    subtitle: "Our Environment",
    percent: 76,
    delta: "+5% vs last week",
    stroke: "#F472B6",
    track: "#FDE7F3",
    badgeBg: "bg-[#FCDCE9] dark:bg-pink-500/20",
    badgeText: "text-[#831843] dark:text-pink-200",
  },
];

const DAILY_METRICS: CircularRingItem[] = [
  {
    id: "overall",
    label: "Today Avg",
    subtitle: "Wed, 25 Nov",
    percent: 88,
    delta: "+3 Checkpoints done",
    stroke: "#10B981",
    track: "#E2F7EC",
    badgeBg: "bg-[#D1F2DB] dark:bg-emerald-500/20",
    badgeText: "text-[#065F46] dark:text-emerald-200",
  },
  {
    id: "maths",
    label: "Maths",
    subtitle: "Fraction grid score",
    percent: 90,
    delta: "Worksheet 60% done",
    stroke: "#38BDF8",
    track: "#E4F4FD",
    badgeBg: "bg-[#D1EBFB] dark:bg-sky-500/20",
    badgeText: "text-[#0C4A6E] dark:text-sky-200",
  },
  {
    id: "english",
    label: "English",
    subtitle: "Reading comprehension",
    percent: 92,
    delta: "Book club 85% done",
    stroke: "#6366F1",
    track: "#EAE8FE",
    badgeBg: "bg-[#DCD6FC] dark:bg-indigo-500/20",
    badgeText: "text-[#312E81] dark:text-indigo-200",
  },
  {
    id: "evs",
    label: "EVS",
    subtitle: "Garden Lab notes",
    percent: 82,
    delta: "Diagram 40% done",
    stroke: "#F472B6",
    track: "#FDE7F3",
    badgeBg: "bg-[#FCDCE9] dark:bg-pink-500/20",
    badgeText: "text-[#831843] dark:text-pink-200",
  },
];

const STAGGER_DELAYS = ["stagger-1", "stagger-2", "stagger-3", "stagger-4"];

export function LearningProgressChart({
  range,
  onRangeChange,
  onExpand,
  expanded = false,
}: {
  range: ProgressRange;
  onRangeChange: (next: ProgressRange) => void;
  onExpand?: () => void;
  expanded?: boolean;
}) {
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>("overall");

  const metrics = range === "weekly" ? WEEKLY_METRICS : DAILY_METRICS;
  const activeMetric = metrics.find((m) => m.id === selectedId) || metrics[0];

  return (
    <section className="animate-fade-up stagger-2 relative flex flex-col justify-between rounded-[24px] border border-white/95 bg-white px-6 py-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/[0.08] dark:bg-[#161528]/95 dark:shadow-[0_18px_45px_-12px_rgba(0,0,0,0.6)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[#0F172A] dark:text-white">
            Learning Progress
          </h2>
          <p className="mt-0.5 text-[12px] text-[#94A3B8] dark:text-slate-400">
            Track subject scores and watch your progress rise
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#18181B] px-3 py-1.5 text-[11.5px] font-medium text-white transition-all duration-200 dark:bg-white dark:text-[#18181B]">
            <ArrowUpRight className="h-3.5 w-3.5 text-emerald-400 dark:text-emerald-600" />
            <span>
              {activeMetric.label}: {activeMetric.percent}%
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setRangeMenuOpen((open) => !open)}
              className="flex h-9 items-center gap-2 rounded-full border border-slate-100 bg-[#F8FAFC] px-3.5 text-[12px] font-medium text-[#334155] transition hover:bg-slate-100 active:scale-95 dark:border-white/10 dark:bg-white/5 dark:text-white"
              aria-expanded={rangeMenuOpen}
            >
              <span>{range === "weekly" ? "Weekly" : "Daily"}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#64748B] transition-transform duration-200 ${
                  rangeMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {rangeMenuOpen && (
              <div className="animate-pop-in absolute right-0 z-20 mt-1.5 w-28 rounded-2xl border border-slate-100 bg-white p-1 shadow-lg dark:border-white/10 dark:bg-[#22253A]">
                {(["weekly", "daily"] as ProgressRange[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      onRangeChange(option);
                      setRangeMenuOpen(false);
                    }}
                    className={`flex w-full rounded-xl px-3 py-1.5 text-left text-[12px] font-medium transition ${
                      range === option
                        ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                        : "text-[#0F172A] hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                    }`}
                  >
                    {option === "weekly" ? "Weekly" : "Daily"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-100 bg-[#F8FAFC] text-[#475569] transition duration-200 hover:scale-105 hover:bg-slate-100 hover:text-[#0F172A] active:scale-95 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
              title="Expand Learning Progress"
              aria-label="Expand Learning Progress"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {metrics.map((metric, idx) => (
          <CircularRing
            key={metric.id}
            item={metric}
            selected={metric.id === selectedId}
            onSelect={() => setSelectedId(metric.id)}
            large={expanded}
            delayClass={STAGGER_DELAYS[idx] || ""}
          />
        ))}
      </div>
    </section>
  );
}
