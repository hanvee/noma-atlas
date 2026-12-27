import "server-only";
import type { Place } from "../places";
import { sameName } from "../plan/names";
import { inSameCountry } from "./country";
import { pickPlace, SURE, type City, type Wanted } from "./pick";
import { PlaceSearchError, searchPlaces } from "./search";

/** Photon is a free public service, so only a few lookups run at once. */
export const LOOKUPS = 2;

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
  // Without a country to go by, the best-known city of that name is the likeliest.
  const inCountry = country
    ? matches.filter((place) => place.name === country || inSameCountry(place, { name, country }))
    : matches;
  return inCountry.find((place) => place.kind === "city") ?? inCountry[0] ?? null;
}

/**
 * Finds a named place near a city. The AI only supplies names; coordinates always come
 * from the geocoder. A result with another name, or across a border, is refused.
 */
export async function locatePlace(wanted: Wanted, city: City): Promise<Place | null> {
  const { name, localName } = wanted;
  const queries = [name, `${name}, ${city.name}`, ...(localName ? [localName] : [])];
  let best: ReturnType<typeof pickPlace> = null;
  for (const q of new Set(queries)) {
    const { places } = await searchPlaces({ q, near: city, limit: 10 });
    const found = pickPlace(places, wanted, city);
    if (found && (!best || found.score > best.score)) best = found;
    // Good enough to stop. A doubtful match is only used when no other search finds better.
    if (best && best.score >= SURE) break;
  }
  return best?.place ?? null;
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
