export const REPORT_SUBJECTS = ["English", "Maths", "EVS"] as const;
export type ReportSubject = (typeof REPORT_SUBJECTS)[number];

export const CHECKPOINTS = { previous: "11 Nov 2026", latest: "25 Nov 2026" };

type Assessment = Record<ReportSubject, { previous: number; latest: number }>;

function assessment(english: [number, number], maths: [number, number], evs: [number, number]): Assessment {
  return {
    English: { previous: english[0], latest: english[1] },
    Maths: { previous: maths[0], latest: maths[1] },
    EVS: { previous: evs[0], latest: evs[1] },
  };
}

// Fictional checkpoint scores keyed to the existing demo pupil directory.
const SAMPLE_ASSESSMENTS: Record<string, Assessment | undefined> = {
  p1: assessment([70, 78], [74, 82], [72, 79]),
  p2: assessment([66, 73], [70, 69], [68, 74]),
  p3: assessment([80, 86], [81, 88], [76, 82]),
  p4: assessment([73, 78], [72, 75], [70, 76]),
  p5: assessment([79, 84], [75, 83], [83, 91]),
  p6: assessment([85, 90], [80, 84], [79, 88]),
  anaya: assessment([84, 90], [78, 86], [76, 82]),
  p8: assessment([78, 82], [80, 82], [74, 85]),
};

export function getAssessment(pupilId: string) {
  return SAMPLE_ASSESSMENTS[pupilId];
}

export function average(values: number[]) {
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
}

export function summarizeAssessment(pupilId: string, subjects: readonly ReportSubject[]) {
  const scores = getAssessment(pupilId);
  if (!scores) return null;
  const previous = average(subjects.map((subject) => scores[subject].previous));
  const latest = average(subjects.map((subject) => scores[subject].latest));
  return previous === null || latest === null ? null : { previous, latest, change: latest - previous };
}

const numberFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

export function formatScore(value: number | null) {
  return value === null ? "—" : `${numberFormat.format(value)}%`;
}

export function formatChange(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? "+" : ""}${numberFormat.format(rounded === 0 ? 0 : rounded)} pp`;
}

export function csvCell(value: string | number | null) {
  if (value === null) return "";
  if (typeof value === "number") return String(Math.round(value * 10) / 10);
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
