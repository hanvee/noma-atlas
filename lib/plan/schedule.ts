import type { Brief, Leg, Stop } from "./schema";
import { estimateLeg } from "./travel";

const DAY_START = 9 * 60;
const EVENING = 17 * 60 + 30;
const DINNER = 18 * 60 + 30;
const LATE = 21 * 60 + 30;
/** From the airport or station into the city, and dropping the bags. */
const SETTLE_IN = 60;

/** When a day can start, in minutes since midnight. Day 1 waits for the traveller to arrive. */
export function dayStart({ arrival }: Partial<Pick<Brief, "arrival">>, day: number) {
  if (day > 0 || !arrival) return DAY_START;
  const [hours, minutes] = arrival.split(":").map(Number);
  return Math.max(DAY_START, Math.ceil((hours * 60 + minutes + SETTLE_IN) / 15) * 15);
}

/** How much of a full day is left from this start, between 0 and 1. */
export const dayShare = (start: number) =>
  Math.min(1, Math.max(0, (LATE - start) / (LATE - DAY_START)));

/** From here on only evening places make sense. */
export const isEveningStart = (start: number) => start >= EVENING - 60;
export const isMorningOver = (start: number) => start > 11 * 60;

/** "Arriving 14:00, free day": joins the parts there are and starts with a capital. */
export function sentence(parts: Array<string | number | false>, between = ", ") {
  const text = parts.filter(Boolean).join(between);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const arrivalLabel = ({ arrival }: Pick<Brief, "arrival">, day: number) =>
  day === 0 && arrival ? `arriving ${arrival}` : "";

export type Visit = {
  stop: Stop;
  /** Travel from the previous stop. */
  leg: Leg | null;
  /** Minutes since midnight. */
  start: number;
  end: number;
  /** Unplanned minutes before this stop, when it waits for the evening. */
  free: number;
};

export function schedule(
  day: Stop[],
  legFor: (from: Stop, to: Stop) => Leg = estimateLeg,
  startsAt = DAY_START,
): Visit[] {
  let clock = startsAt;
  return day.map((stop, index) => {
    const leg = index ? legFor(day[index - 1], stop) : null;
    if (leg?.minutes) clock = Math.ceil((clock + leg.minutes) / 5) * 5;
    // Wait for the evening only if nothing daytime follows, so a moved dinner can't push sights into the night.
    const waits =
      stop.when === "evening" && day.slice(index).every((later) => later.when === "evening");
    const earliest = waits ? (stop.category === "food" ? DINNER : EVENING) : 0;
    const free = Math.max(0, earliest - clock);
    const start = clock + free;
    clock = start + stop.minutes;
    return { stop, leg, start, end: clock, free };
  });
}

export function isOverfull(visits: Visit[], perDay: number) {
  return visits.length > perDay || (visits.at(-1)?.end ?? 0) > LATE;
}

export function travelMinutes(visits: Visit[]) {
  return visits.reduce((sum, visit) => sum + (visit.leg?.minutes ?? 0), 0);
}

export function formatTime(minutes: number) {
  const m = Math.min(minutes, 24 * 60 - 1);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return [hours ? `${hours}\u00a0hr` : "", rest || !hours ? `${rest}\u00a0min` : ""]
    .filter(Boolean)
    .join("\u00a0");
}

export function formatCost(cost: number | null) {
  if (cost === null) return "Cost unknown";
  return cost === 0 ? "Free" : `$${Math.round(cost)}`;
}

/** A calendar label for a day of the trip. Dates are local, never UTC. */
export function dayLabel(startDate: string, index: number) {
  if (!startDate) return "";
  const [year, month, day] = startDate.split("-").map(Number);
  return new Date(year, month - 1, day + index).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}
