const schoolDateFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function schoolAttendanceDate(now = new Date()) {
  return schoolDateFormat.format(now);
}
