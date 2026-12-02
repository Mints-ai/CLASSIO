export const REPORT_SUBJECTS = ["English", "Maths", "EVS", "Science", "Social Studies"] as const;
export type ReportSubject = (typeof REPORT_SUBJECTS)[number];

export const CHECKPOINTS = { previous: "11 Nov 2026", latest: "25 Nov 2026" };

type Assessment = Record<ReportSubject, { previous: number; latest: number }>;

type CheckpointScores = [number, number];

function assessment(
  english: CheckpointScores, maths: CheckpointScores, evs: CheckpointScores,
  science: CheckpointScores, socialStudies: CheckpointScores,
): Assessment {
  return {
    English: { previous: english[0], latest: english[1] },
    Maths: { previous: maths[0], latest: maths[1] },
    EVS: { previous: evs[0], latest: evs[1] },
    Science: { previous: science[0], latest: science[1] },
    "Social Studies": { previous: socialStudies[0], latest: socialStudies[1] },
  };
}

// Fictional checkpoint scores keyed to the existing demo pupil directory.
const SAMPLE_ASSESSMENTS: Record<string, Assessment | undefined> = {
  p1: assessment([70, 78], [74, 82], [72, 79], [73, 81], [71, 78]),
  p2: assessment([66, 73], [70, 69], [68, 74], [69, 71], [67, 73]),
  p3: assessment([80, 86], [81, 88], [76, 82], [77, 84], [81, 87]),
  p4: assessment([73, 78], [72, 75], [70, 76], [71, 77], [73, 75]),
  p5: assessment([79, 84], [75, 83], [83, 91], [81, 89], [77, 83]),
  p6: assessment([85, 90], [80, 84], [79, 88], [80, 87], [82, 87]),
  anaya: assessment([84, 90], [78, 86], [76, 82], [79, 85], [80, 87]),
  p8: assessment([78, 82], [80, 82], [74, 85], [75, 82], [79, 84]),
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
