import "server-only";
import type { NamedPlace } from "@/lib/ai/plan";
import { locatePlace } from "@/lib/geo/locate";
import type { Base, Stop } from "./schema";

/** Looks up a place the AI named. Null when the map doesn't know it. */
export async function findStop(
  place: NamedPlace,
  bases: Base[],
  base: number,
): Promise<Stop | null> {
  const match = await locatePlace(place, bases[base]);
  if (!match) return null;
  const city = bases[base].name;
  // "Gion, Kyoto" says the city twice once it is shown under a Kyoto trip.
  const area = place.area.split(",")[0].trim();
  return {
    id: match.id,
    name: place.name,
    localName: place.localName || undefined,
    area: area && area !== city ? area : city,
    base,
    category: place.category,
    toy: place.toy,
    when: place.when,
    minutes: place.minutes,
    cost: place.cost,
    why: place.why,
    lng: match.lng,
    lat: match.lat,
  };
}
