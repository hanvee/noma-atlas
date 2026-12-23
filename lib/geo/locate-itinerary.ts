import "server-only";
import type { Itinerary } from "@/lib/itinerary";
import type { Place } from "@/lib/places";
import { straightLineKm, type StopLocation } from "@/lib/trip";
import { PlaceSearchError, searchPlaces } from "./search";

const MAX_KM_FROM_CITY = 75;
const CONCURRENCY = 2;

type PlaceRef = Itinerary["destinations"][number];

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function namesMatch(a: string, b: string) {
  const x = normalize(a);
  const y = normalize(b);
  return x.length > 0 && y.length > 0 && (x.includes(y) || y.includes(x));
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function cityKey(ref: { city?: string; country?: string }) {
  return `${ref.city ?? ""}|${ref.country ?? ""}`.toLowerCase();
}

/**
 * Geocodes every activity in the itinerary. The model only names places;
 * coordinates always come from the geocoder. Activities with a known city are searched
 * near that city and rejected if the match is too far away.
 */
export async function locateItinerary(
  itinerary: Itinerary,
): Promise<Array<Array<StopLocation | null>>> {
  let attempts = 0;
  let failures = 0;

  async function search(query: Parameters<typeof searchPlaces>[0]) {
    attempts += 1;
    try {
      return (await searchPlaces(query)).places;
    } catch (error) {
      if (!(error instanceof PlaceSearchError)) throw error;
      failures += 1;
      return [];
    }
  }

  const cityRefs = new Map<string, { city: string; country?: string }>();
  for (const day of itinerary.days) {
    for (const { place } of day.activities) {
      if (place.city) cityRefs.set(cityKey(place), { city: place.city, country: place.country });
    }
  }
  const cityEntries = [...cityRefs.entries()];
  const cityCenters = new Map<string, Place | undefined>(
    await mapLimit(cityEntries, CONCURRENCY, async ([key, ref]) => {
      const [match] = await search({
        q: [ref.city, ref.country].filter(Boolean).join(", "),
        layers: ["city", "state", "country"],
        limit: 1,
      });
      return [key, match] as const;
    }),
  );

  async function locate(place: PlaceRef): Promise<StopLocation | null> {
    const center = place.city ? cityCenters.get(cityKey(place)) : undefined;
    const candidates = center
      ? (await search({ q: place.name, near: center, limit: 5 })).filter(
          (candidate) => straightLineKm(candidate, center) <= MAX_KM_FROM_CITY,
        )
      : await search({
          q: [place.name, place.city, place.country].filter(Boolean).join(", "),
          limit: 5,
        });
    const match =
      candidates.find((candidate) => namesMatch(candidate.name, place.name)) ??
      candidates[0];
    if (!match) return null;
    return {
      id: match.id,
      label: [match.name, match.context].filter(Boolean).join(", "),
      lng: match.lng,
      lat: match.lat,
    };
  }

  const flat = itinerary.days.flatMap((day) => day.activities.map((activity) => activity.place));
  const located = await mapLimit(flat, CONCURRENCY, locate);

  if (attempts > 0 && failures === attempts) {
    throw new PlaceSearchError("The place search service is unavailable right now.", 502);
  }

  let offset = 0;
  return itinerary.days.map((day) => {
    const slice = located.slice(offset, offset + day.activities.length);
    offset += day.activities.length;
    return slice;
  });
}
