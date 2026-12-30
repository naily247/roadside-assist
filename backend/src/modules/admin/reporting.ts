export const REPORTING_TIME_ZONE = 'Asia/Colombo';
const DAY_MS = 86_400_000;
const SRI_LANKA_OFFSET_MS = 330 * 60_000;

export function reportingDate(now = new Date()) {
  return new Date(now.getTime() + SRI_LANKA_OFFSET_MS).toISOString().slice(0, 10);
}

export function reportingDayStart(date: string) {
  return new Date(date + 'T00:00:00+05:30');
}

export function reportingDays(length: number, now = new Date()) {
  const today = reportingDayStart(reportingDate(now));
  return Array.from({ length }, (_, index) => {
    const start = new Date(today.getTime() - (length - index - 1) * DAY_MS);
    return {
      date: reportingDate(start),
      start,
      end: new Date(start.getTime() + DAY_MS),
    };
  });
}
