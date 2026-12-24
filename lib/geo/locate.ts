import "server-only";
import type { Place } from "@/lib/places";
import { sameName } from "@/lib/plan/names";
import { straightLineKm } from "@/lib/plan/travel";
import { PlaceSearchError, searchPlaces } from "./search";

const MAX_KM_FROM_CITY = 75;
/** Photon is a free public service, so only a few lookups run at once. */
export const LOOKUPS = 2;

type Point = { lng: number; lat: number };
type City = Point & { name: string };

export async function mapLimit<T, R>(
  items: T[],
  fn: (item: T, index: number) => Promise<R>,
  limit = LOOKUPS,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function locateCity(name: string, country: string): Promise<Place | null> {
  const { places } = await searchPlaces({
    q: [name, country].filter(Boolean).join(", "),
    layers: ["city", "state"],
    limit: 5,
  });
  const matches = places.filter((place) => sameName(place.name, name));
  const inCountry = matches.filter(
    (place) => !country || place.context.toLowerCase().includes(country.toLowerCase()),
  );
  return inCountry.find((place) => place.kind === "city") ?? inCountry[0] ?? matches[0] ?? null;
}

/**
 * Finds a named place near a city. The AI only supplies names; coordinates always come
 * from the geocoder, and a result whose name doesn't match is refused.
 */
export async function locatePlace(
  names: { name: string; localName?: string },
  city: City,
): Promise<Place | null> {
  const wanted = [names.name, names.localName].filter((name): name is string => Boolean(name));
  const queries = [names.name, `${names.name}, ${city.name}`, ...wanted.slice(1)];
  for (const q of new Set(queries)) {
    const { places } = await searchPlaces({ q, near: city, limit: 6 });
    const match = places.find(
      (place) =>
        place.kind === "other" &&
        straightLineKm(place, city) <= MAX_KM_FROM_CITY &&
        wanted.some((name) => sameName(place.name, name)),
    );
    if (match) return match;
  }
  return null;
}

/** Counts failed lookups, so one slow answer doesn't end the search but an outage does. */
export function outageGuard(limit = 4) {
  let failures = 0;
  return async function guard<T>(lookup: () => Promise<T>): Promise<T | null> {
    try {
      const result = await lookup();
      failures = 0;
      return result;
    } catch (error) {
      failures += 1;
      if (!(error instanceof PlaceSearchError) || failures >= limit) throw error;
      return null;
    }
  };
}
