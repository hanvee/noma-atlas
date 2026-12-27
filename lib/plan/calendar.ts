/** Dates are local calendar days written as YYYY-MM-DD, never moments in UTC. */

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function toDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  // Noon keeps the day right when clocks change.
  return new Date(year, month - 1, day, 12);
}

export const today = () => toIso(new Date());

export function addDays(iso: string, days: number) {
  const date = toDate(iso);
  date.setDate(date.getDate() + days);
  return toIso(date);
}

/** Moves by whole months and stays inside the new month: January 31 becomes February 28. */
export function addMonths(iso: string, months: number) {
  const date = toDate(iso);
  const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0, 12);
  last.setDate(Math.min(date.getDate(), last.getDate()));
  return toIso(last);
}

export const monthOf = (iso: string) => iso.slice(0, 7);

/** 0 for Monday to 6 for Sunday. */
export const weekday = (iso: string) => (toDate(iso).getDay() + 6) % 7;

/** The weeks of a month, Monday first, with null outside the month. */
export function monthWeeks(month: string): Array<Array<string | null>> {
  const first = `${month}-01`;
  const length = toDate(addDays(addMonths(first, 1), -1)).getDate();
  const cells: Array<string | null> = [
    ...Array<null>(weekday(first)).fill(null),
    ...Array.from({ length }, (_, i) => `${month}-${pad(i + 1)}`),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/**
 * When to leave for this weekend, or a later one. Trips of three days or more start on Friday.
 * Never earlier than today.
 */
export function weekendStart(now: string, days: number, later = 0) {
  const saturday = addDays(now, 5 - weekday(now));
  const start = addDays(saturday, later * 7 - (days > 2 ? 1 : 0));
  return start < now ? now : start;
}

const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  toDate(iso).toLocaleDateString("en-US", options);

export const monthTitle = (month: string) =>
  format(`${month}-01`, { month: "long", year: "numeric" });
export const longDate = (iso: string) =>
  format(iso, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

/** "Sat, Jan 9 to Mon, Jan 11" */
export function rangeLabel(start: string, days: number) {
  const short = { weekday: "short", month: "short", day: "numeric" } as const;
  const first = format(start, short);
  return days < 2 ? first : `${first} to ${format(addDays(start, days - 1), short)}`;
}
