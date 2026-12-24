import type { Draft } from "./draft";
import { dayLabel, formatCost, formatDuration, formatTime, type Visit } from "./schedule";
import type { Base, Stop } from "./schema";

export const DAY_COLORS = ["#0069e0", "#b83c14", "#187349", "#7440c4", "#181d27"];
export const dayColor = (day: number) => DAY_COLORS[day % DAY_COLORS.length];

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function listNames(names: string[]) {
  return names.length < 3
    ? names.join(" and ")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export const tripName = (draft: Draft) =>
  listNames(draft.bases.map((base) => base.name)) || draft.brief.destination;

/** Identifies the cities the current suggestions belong to. */
export const basesKey = (bases: Base[]) => bases.map((base) => base.name).join("|");

export function totalCost(stops: Stop[]) {
  return stops.reduce((sum, stop) => sum + (stop.cost ?? 0), 0);
}

export function travelLabel({ leg }: Visit) {
  if (!leg) return "";
  if (leg.minutes === null) return "Travel between cities";
  const time = formatDuration(leg.minutes);
  return `${leg.estimated ? "About " : ""}${time} ${leg.mode}, ${leg.km.toFixed(1)}\u00a0km`;
}

/** The trip as plain text, for pasting into a message. */
export function tripText(draft: Draft, days: Visit[][]) {
  const stops = days.flat().map((visit) => visit.stop);
  const lines = days.map((visits, i) => {
    const date = dayLabel(draft.brief.startDate, i);
    const list = visits.map(
      ({ stop, start }) =>
        `${formatTime(start)}  ${stop.name} (${formatDuration(stop.minutes)}, ${formatCost(stop.cost)})`,
    );
    return [`Day ${i + 1}${date ? `, ${date}` : ""}`, ...(list.length ? list : ["Free day"])].join(
      "\n",
    );
  });
  return [
    `${plural(days.length, "day")} in ${tripName(draft)}`,
    `About $${totalCost(stops)} each for activities and food (estimate)`,
    "",
    lines.join("\n\n"),
  ]
    .join("\n")
    .replaceAll("\u00a0", " ");
}
