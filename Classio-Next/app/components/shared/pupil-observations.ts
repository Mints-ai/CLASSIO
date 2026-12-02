"use client";

import { useMemo, useSyncExternalStore } from "react";

export const DEMO_PUPILS = [
  { id: "anaya", name: "Anaya Nair", grade: "4A", average: "86%", note: "Excelling in fractions & reading circle." },
  { id: "p8", name: "Kabir Thomas", grade: "4A", average: "83%", note: "Steady improvement in EVS field notes." },
] as const;

export type DemoPupil = (typeof DEMO_PUPILS)[number];
export const SUPPORT_STATUSES = ["In progress", "Monitoring", "Improving", "Complete"] as const;

export type Observation = {
  id: string;
  title: string;
  subject: string;
  description: string;
  nextStep: string;
  date: string;
  shared: boolean;
  supportStatus: (typeof SUPPORT_STATUSES)[number] | null;
};

const keyFor = (pupilId: string) => `classio-observations-v1:${pupilId}`;
const changeEvent = "classio-observations-changed";

function read(pupilId: string) {
  try {
    return localStorage.getItem(keyFor(pupilId)) ?? "[]";
  } catch {
    return "[]";
  }
}

function parse(raw: string): Observation[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(changeEvent, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(changeEvent, notify);
  };
}

export function useObservations(pupilId: string) {
  const raw = useSyncExternalStore(subscribe, () => read(pupilId), () => "[]");
  return useMemo(() => parse(raw), [raw]);
}

export function usePupilObservations(pupilIds: readonly string[]) {
  const raw = useSyncExternalStore(subscribe, () => JSON.stringify(pupilIds.map(read)), () => "[]");
  return useMemo(() => {
    const records: string[] = JSON.parse(raw);
    return new Map(pupilIds.map((id, index) => [id, parse(records[index] ?? "[]")]));
  }, [pupilIds, raw]);
}

export function updateObservations(pupilId: string, update: (current: Observation[]) => Observation[]) {
  try {
    localStorage.setItem(keyFor(pupilId), JSON.stringify(update(parse(read(pupilId)))));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(changeEvent));
  return true;
}
