"use client";

import type { CSSProperties } from "react";

export interface CircularRingItem {
  id: string;
  label: string;
  subtitle: string;
  percent: number;
  displayValue?: string;
  delta: string;
  stroke: string;
  track: string;
  badgeBg: string;
  badgeText: string;
}

export function CircularRing({
  item,
  selected,
  onSelect,
  large = false,
  delayClass = "",
}: {
  item: CircularRingItem;
  selected: boolean;
  onSelect?: () => void;
  large?: boolean;
  delayClass?: string;
}) {
  const size = large ? 124 : 104;
  const strokeWidth = large ? 10 : 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetPercent = Math.min(100, Math.max(0, item.percent));
  const offset = circumference - (targetPercent / 100) * circumference;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`animate-fade-up ${delayClass} group flex flex-col items-center justify-between rounded-[20px] border p-3.5 text-center transition-all duration-300 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.985] ${
        selected
          ? "border-indigo-200/90 bg-[#FAF9FF] shadow-xs dark:border-indigo-400/40 dark:bg-indigo-500/12 dark:shadow-[0_0_24px_rgba(99,102,241,0.18)]"
          : "border-slate-100/90 bg-[#FAFBFD] hover:border-slate-200 hover:bg-white dark:border-white/[0.07] dark:bg-white/[0.03] dark:hover:border-white/15 dark:hover:bg-white/[0.06]"
      }`}
    >
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90 transition-transform duration-300 group-hover:scale-[1.03]">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={item.track}
            strokeWidth={strokeWidth}
            className="dark:stroke-white/10"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={item.stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={
              {
                "--ring-circ": `${circumference}`,
                "--ring-offset": `${offset}`,
              } as CSSProperties
            }
            className="animate-ring-sweep transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[22px] font-normal tracking-[-0.02em] tabular-nums text-[#0F172A] dark:text-white">
            {item.displayValue ?? `${item.percent}%`}
          </span>
        </div>
      </div>

      <div className="mt-2.5 w-full">
        <p className="text-[13.5px] font-medium text-[#0F172A] dark:text-white">{item.label}</p>
        <p className="mt-0.5 truncate text-[11px] text-[#94A3B8] dark:text-slate-400">
          {item.subtitle}
        </p>
        <span
          className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-transform duration-200 group-hover:scale-[1.02] ${item.badgeBg} ${item.badgeText}`}
        >
          <span>{item.delta}</span>
        </span>
      </div>
    </button>
  );
}
