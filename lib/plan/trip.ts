import type { Draft } from "./draft";
import {
  arrivalLabel,
  dayLabel,
  formatCost,
  formatDuration,
  formatTime,
  type Visit,
} from "./schedule";
import type { Base, Leg, Stop } from "./schema";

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

const HOW: Record<Leg["mode"], string> = {
  walk: "walk",
  transit: "by public transport",
  drive: "by taxi",
  far: "",
};

export function travelLabel(leg: Leg) {
  if (leg.minutes === null) return "Travel between cities";
  const time = formatDuration(leg.minutes);
  return `${leg.estimated ? "About " : ""}${time} ${HOW[leg.mode]}, ${leg.km.toFixed(1)}\u00a0km`;
}

/** For small spaces, such as labels on the map. */
export function shortTravelLabel(leg: Leg) {
  if (leg.minutes === null) return "Between cities";
  const how = { walk: "walk", transit: "transit", drive: "taxi", far: "" }[leg.mode];
  return `${formatDuration(leg.minutes)} ${how}`;
}

const GOOGLE_MODE = { walk: "walking", transit: "transit", drive: "driving", far: "transit" };

/** Opens Google Maps with both places and the way of travelling filled in. */
export function googleMapsUrl(
  from: { lng: number; lat: number },
  to: { lng: number; lat: number },
  mode: Leg["mode"] = "transit",
) {
  const query = new URLSearchParams({
    api: "1",
    origin: `${from.lat},${from.lng}`,
    destination: `${to.lat},${to.lng}`,
    travelmode: GOOGLE_MODE[mode],
  });
  return `https://www.google.com/maps/dir/?${query}`;
}

/** What to type into Google Maps to find a stop: its name, city and country. */
function placeQuery(stop: Pick<Stop, "name" | "base">, bases: Base[]) {
  const base = bases[stop.base] ?? bases[0];
  const parts = [stop.name, base?.name, base?.country];
  return parts.filter((part, i) => part && parts.indexOf(part) === i).join(", ");
}

/** Opens a place's own page in Google Maps, with its opening hours and reviews. */
export function googlePlaceUrl(stop: Pick<Stop, "name" | "base">, bases: Base[]) {
  const query = placeQuery(stop, bases);
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query })}`;
}

/**
 * Directions by name, for exported files. Coordinates from Mapbox may not be stored,
 * and a file is stored.
 */
export function googleRouteUrl(from: Stop, to: Stop, mode: Leg["mode"], bases: Base[]) {
  const query = new URLSearchParams({
    api: "1",
    origin: placeQuery(from, bases),
    destination: placeQuery(to, bases),
    travelmode: GOOGLE_MODE[mode],
  });
  return `https://www.google.com/maps/dir/?${query}`;
}

/** A file name that works on every system: "noma-atlas-kyoto-3-days.pdf". */
export function exportFileName(draft: Draft) {
  const place = tripName(draft)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  const days = plural(draft.brief.days, "day").replace(" ", "-");
  return `${["noma-atlas", place, days].filter(Boolean).join("-")}.pdf`;
}

/** The trip as plain text, for pasting into a message. */
export function tripText(draft: Draft, days: Visit[][]) {
  const stops = days.flat().map((visit) => visit.stop);
  const lines = days.map((visits, i) => {
    const facts = [dayLabel(draft.brief.startDate, i), arrivalLabel(draft.brief, i)].filter(
      Boolean,
    );
    const list = visits.flatMap(({ stop, start, leg }) => {
      return [
        ...(leg ? [`       ${travelLabel(leg)}`] : []),
        `${formatTime(start)}  ${stop.name} (${formatDuration(stop.minutes)}, ${formatCost(stop.cost)})`,
        `       ${googlePlaceUrl(stop, draft.bases)}`,
      ];
    });
    return [["Day " + (i + 1), ...facts].join(", "), ...(list.length ? list : ["Free day"])].join(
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
