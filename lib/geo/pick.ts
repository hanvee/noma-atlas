import type { Place } from "../places";
import { nameMatch } from "../plan/names";
import { straightLineKm } from "../plan/travel";
import { inSameCountry, type InCountry } from "./country";

const MAX_KM_FROM_CITY = 75;
/** Most places of a city lie within this distance. */
const CITY_KM = 25;
/** From this score on, a match needs no further searching. */
export const SURE = 0.85;

export type City = { lng: number; lat: number } & InCountry;
export type Wanted = {
  name: string;
  localName?: string;
  /** The id it had when it was found before. */
  id?: string;
};

/**
 * The search result that is most likely the wanted place, and how sure that is from 0 to 1.
 * Names repeat: there is a Sultan Mosque in Singapore and another on the next island.
 * So the country has to be right, then the closest name wins, then the search's own order.
 */
export function pickPlace(places: Place[], wanted: Wanted, city: City) {
  const names = [wanted.name, wanted.localName].filter((name): name is string => Boolean(name));
  let best: { place: Place; score: number } | null = null;
  for (const [rank, place] of places.entries()) {
    const km = straightLineKm(place, city);
    if (place.kind !== "other" || km > MAX_KM_FROM_CITY || !inSameCountry(place, city)) continue;
    const match =
      place.id === wanted.id ? 1 : Math.max(...names.map((name) => nameMatch(place.name, name)));
    if (!match) continue;
    // The search puts well-known places first, so its order settles ties: many cities have a
    // hotel named after the landmark. Far outside the city, even the same name is doubtful.
    // A chain or namesake in a suburb has another town in its address.
    const inCity = place.context.toLowerCase().includes(city.name.toLowerCase());
    const score = match + (inCity ? 0.1 : 0) - (km > CITY_KM ? 0.3 : 0) - rank / 100;
    if (!best || score > best.score) best = { place, score };
  }
  return best;
}
