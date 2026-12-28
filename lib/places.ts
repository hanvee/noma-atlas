import { z } from "zod";

export const placeSchema = z.object({
  id: z.string(),
  name: z.string(),
  context: z.string(),
  kind: z.enum(["country", "state", "city", "other"]),
  /** Two letters, such as "SG". */
  countryCode: z.string().length(2).optional(),
  /** What the place is, e.g. "museum". From OpenStreetMap or Mapbox. */
  tag: z.string().optional(),
  lng: z.number(),
  lat: z.number(),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
});

export type Place = z.infer<typeof placeSchema>;

/** The country a place is in. A city-state such as Singapore is its own. */
export const countryOf = (place: Place) => place.context.split(", ").at(-1) || place.name;

/** Corner to corner. Bali and the province of Istanbul fit, Tuscany doesn't. */
const ONE_BASE_KM = 260;

function acrossKm([west, south, east, north]: NonNullable<Place["bbox"]>) {
  const middle = (((south + north) / 2) * Math.PI) / 180;
  return Math.hypot((east - west) * Math.cos(middle), north - south) * 111.2;
}

/**
 * Whether a trip can stay in this one place. Maps file some cities as a region or a country,
 * such as Istanbul, Mexico City and Singapore, so size decides for those.
 */
export function isCity(place: Place) {
  if (place.kind === "city" || place.kind === "other") return true;
  return place.bbox !== undefined && acrossKm(place.bbox) <= ONE_BASE_KM;
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Leaves out "Kyoto Prefecture" and the country Singapore, which add nothing next to the city. */
export function withoutDoubles(places: Place[]): Place[] {
  return places.filter(
    (place) =>
      place.kind === "city" ||
      place.kind === "other" ||
      !isCity(place) ||
      !places.some(
        (city) =>
          city.kind === "city" &&
          city.countryCode === place.countryCode &&
          plain(place.name).startsWith(plain(city.name)),
      ),
  );
}

export const geocodeResponseSchema = z.object({
  places: z.array(placeSchema),
});
