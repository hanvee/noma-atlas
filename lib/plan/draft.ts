import { z } from "zod";
import { countryOf, isCity, type Place } from "../places";
import {
  areaSchema,
  baseSchema,
  briefSchema,
  citySchema,
  stopSchema,
  travelModeSchema,
  type Brief,
  type Stop,
} from "./schema";
import { straightLineKm } from "./travel";
import { basesKey } from "./trip";

const VERSION = 1;
const KEY = "noma-atlas-trip";

export const emptyBrief: Brief = {
  destination: "",
  days: 3,
  startDate: "",
  arrival: "",
  who: "Two of us",
  pace: "Balanced",
  spend: "Mid-range",
  budget: null,
  likes: [],
  note: "",
  transport: "Best mix",
};

const arrangementSchema = z.object({
  days: z.array(z.array(z.string())),
  spare: z.array(z.string()),
});

export const draftSchema = z.object({
  version: z.literal(VERSION),
  brief: briefSchema,
  /** The country or region the trip goes to, when the cities are chosen in the Route step. */
  area: areaSchema.nullable().default(null),
  /** Whether they want to visit more than one city. Null until they have said. */
  several: z.boolean().nullable().default(null),
  /** Cities suggested for the area. */
  cities: z.array(citySchema).default([]),
  /** The cities they stay in, in travelling order. */
  bases: z.array(baseSchema),
  /** The cities the stops below were suggested for. */
  placesFor: z.string(),
  /** In the order they were suggested. */
  stops: z.array(stopSchema),
  marks: z.record(z.string(), z.enum(["keep", "skip"])),
  plan: arrangementSchema.nullable(),
  /** How to travel between two stops, by `legId`, where the traveller chose for themselves. */
  legModes: z.record(z.string(), travelModeSchema).default({}),
});
export type Draft = z.infer<typeof draftSchema>;

export function emptyDraft(): Draft {
  return {
    version: VERSION,
    brief: { ...emptyBrief },
    area: null,
    several: null,
    cities: [],
    bases: [],
    placesFor: "",
    stops: [],
    marks: {},
    plan: null,
    legModes: {},
  };
}

/** The same trip, somewhere else: in a city, or in a country where the cities are still to be chosen. */
export function withDestination(draft: Draft, place: Place): Draft {
  const { id, name, countryCode, lng, lat } = place;
  if (draft.area?.id === id) return draft;
  const { brief } = draft;
  const country = countryOf(place);
  const single = isCity(place);
  return {
    ...draft,
    brief: { ...brief, destination: name },
    area: single ? null : { id, name, country, countryCode, lng, lat },
    several: null,
    cities: [],
    bases: single ? [{ id, name, country, countryCode, days: brief.days, lng, lat }] : [],
  };
}

/**
 * Brings the suggested places in line with the cities. A new order or fewer cities keep
 * what was found; a new city needs a new search.
 */
export function matchPlaces(draft: Draft): Draft {
  const { bases, placesFor } = draft;
  const key = basesKey(bases);
  if (placesFor === key) return draft;
  const before = placesFor.split("|");
  const empty = { ...draft, placesFor: key, stops: [], marks: {}, plan: null, legModes: {} };
  if (bases.some((base) => !before.includes(base.name))) return empty;
  const stops = draft.stops.flatMap((stop) => {
    const base = bases.findIndex(({ name }) => name === before[stop.base]);
    return base < 0 ? [] : [{ ...stop, base }];
  });
  return { ...draft, placesFor: key, stops, plan: null };
}

// Mapbox search results may be shown but not stored, so their coordinates are left out and looked up again.
const isMapbox = (item: { id: string }) => item.id.startsWith("mapbox:");
const maybePoint = { lng: z.number().nullable(), lat: z.number().nullable() };
const storedStop = stopSchema.extend(maybePoint);
const storedBase = baseSchema.extend(maybePoint);
const storedSchema = draftSchema.extend({
  stops: z.array(storedStop),
  bases: z.array(storedBase),
});
const NOWHERE = { lng: undefined, lat: undefined };
const blank = <T extends { id: string }>(item: T) =>
  isMapbox(item) ? { ...item, lng: null, lat: null } : item;

export function serialize(draft: Draft): string {
  return JSON.stringify({
    ...draft,
    area: draft.area && isMapbox(draft.area) ? { ...draft.area, ...NOWHERE } : draft.area,
    cities: draft.cities.filter((city) => !isMapbox(city)),
    bases: draft.bases.map(blank),
    stops: draft.stops.map(blank),
  });
}

/** A saved trip as read from storage. Some coordinates may have to be looked up again. */
export type StoredDraft = z.infer<typeof storedSchema>;

export function deserialize(text: string | null): StoredDraft | null {
  if (!text) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const { data } = storedSchema.safeParse(value);
  if (!data) return null;
  // Older versions could save a country without its place on the map, so it has to be asked for again.
  return data.bases.length || data.area
    ? data
    : { ...data, brief: { ...data.brief, destination: "" } };
}

const hasPoint = <T extends { lng: number | null; lat: number | null }>(
  item: T,
): item is T & { lng: number; lat: number } => item.lng !== null && item.lat !== null;

/** Past this distance from its city, a place saved by an older version may be a namesake elsewhere. */
const DOUBT_KM = 25;

/**
 * Trips saved before the app compared countries can hold a place across a border.
 * Those far from their city lose their coordinates, so they are looked up again.
 */
export function doubt(stored: StoredDraft): StoredDraft {
  const suspect = (stop: StoredDraft["stops"][number]) => {
    const base = stored.bases[stop.base];
    return (
      base &&
      !base.countryCode &&
      hasPoint(base) &&
      hasPoint(stop) &&
      straightLineKm(base, stop) > DOUBT_KM
    );
  };
  return stored.stops.some(suspect)
    ? {
        ...stored,
        stops: stored.stops.map((s) => (suspect(s) ? { ...s, lng: null, lat: null } : s)),
      }
    : stored;
}

/** The saved trip if nothing needs looking up, otherwise null. */
export function asDraft(stored: StoredDraft): Draft | null {
  const { bases, stops } = stored;
  return bases.every(hasPoint) && stops.every(hasPoint)
    ? { ...stored, bases: bases as Draft["bases"], stops: stops as Draft["stops"] }
    : null;
}

/** Fills in looked-up coordinates. Places that couldn't be found again are left out. */
export function fillDraft(
  stored: StoredDraft,
  points: {
    bases: Array<{ lng: number; lat: number; countryCode?: string } | null>;
    stops: Array<{ id: string; lng: number; lat: number }>;
  },
): Draft {
  const found = new Map(points.stops.map(({ id, lng, lat }) => [id, { lng, lat }]));
  const bases = stored.bases.map((base, i) => ({
    ...base,
    countryCode: base.countryCode ?? points.bases[i]?.countryCode,
    ...(hasPoint(base) ? {} : points.bases[i]),
  }));
  const stops = stored.stops.map((stop) => ({
    ...stop,
    ...(hasPoint(stop) ? {} : found.get(stop.id)),
  }));
  const located = stops.filter(hasPoint) as Stop[];
  const ids = new Set(located.map((stop) => stop.id));
  const known = (list: string[]) => list.filter((id) => ids.has(id));
  return {
    ...stored,
    bases: bases.every(hasPoint) ? (bases as Draft["bases"]) : [],
    stops: located,
    plan: stored.plan && { days: stored.plan.days.map(known), spare: known(stored.plan.spare) },
  };
}

export function loadDraft(): StoredDraft | null {
  try {
    return deserialize(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft) {
  try {
    localStorage.setItem(KEY, serialize(draft));
  } catch {
    // Private windows may refuse storage. The trip still works until the tab closes.
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
