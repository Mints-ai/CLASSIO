import { MANAGEMENT_STORAGE_KEY } from "./demo-pupil-records";

export interface SchoolNotice {
  id: string;
  title: string;
  body: string;
  audience: string;
  date: string;
}

export const DEFAULT_SCHOOL_NOTICES: SchoolNotice[] = [
  {
    id: "not-1",
    title: "Winter Showcase Schedule Posted",
    body: "Class 1–4 winter showcase rehearsal schedule is live for Friday, 11 Dec.",
    audience: "All Classes (1A–4A)",
    date: "Wed, 25 Nov",
  },
  {
    id: "not-2",
    title: "Term 2 Fee Reminder",
    body: "Kindly settle remaining Term 2 fee balances before 30 November.",
    audience: "Pending Families",
    date: "Tue, 24 Nov",
  },
];

export function readSchoolNotices(): SchoolNotice[] {
  if (typeof window === "undefined") return DEFAULT_SCHOOL_NOTICES;
  try {
    const raw = window.localStorage.getItem(MANAGEMENT_STORAGE_KEY);
    if (!raw) return DEFAULT_SCHOOL_NOTICES;
    const parsed = JSON.parse(raw) as { notices?: SchoolNotice[] };
    if (Array.isArray(parsed?.notices) && parsed.notices.length > 0) {
      return parsed.notices;
    }
  } catch {
    // Fallback to default notices if storage is unavailable or malformed.
  }
  return DEFAULT_SCHOOL_NOTICES;
}
