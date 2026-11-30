// Date-only helpers on "YYYY-MM-DD" strings, in UTC so results never depend on the device timezone.
export const DAY_MS = 86_400_000;

export function toUtcMs(d: string): number {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
}

export function fromUtcMs(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

export function addDays(d: string, n: number): string {
  return fromUtcMs(toUtcMs(d) + n * DAY_MS);
}

export function daysBetween(from: string, to: string): number {
  return Math.floor((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Local calendar date of a Date as YYYY-MM-DD. */
export function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function localTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}
