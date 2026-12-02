const MONTHS = [
  { label: "Aug", days: 20 },
  { label: "Sep", days: 20 },
  { label: "Oct", days: 20 },
  { label: "Nov", days: 20 },
] as const;

// Sample absence counts keyed to the same pupils as the assessment records.
const ABSENT: Record<string, readonly number[] | undefined> = {
  p1: [1, 0, 1, 1], p2: [2, 1, 3, 2], p3: [0, 2, 1, 1], p4: [2, 3, 4, 3],
  p5: [2, 1, 3, 2], p6: [1, 3, 2, 2], anaya: [0, 1, 0, 0], p8: [1, 1, 2, 1],
};

export function attendanceSummary(pupilIds: string[], month?: number) {
  let days = 0;
  let absent = 0;
  for (const id of pupilIds) {
    const counts = ABSENT[id];
    if (!counts) continue;
    MONTHS.forEach((entry, index) => {
      if (month !== undefined && index !== month) return;
      days += entry.days;
      absent += counts[index];
    });
  }
  return { rate: days ? (days - absent) / days * 100 : null, present: days - absent, absent };
}

export function monthlyAttendance(pupilIds: string[]) {
  return MONTHS.map(({ label }, index) => ({ label, ...attendanceSummary(pupilIds, index) }));
}
