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

export const geocodeResponseSchema = z.object({
  places: z.array(placeSchema),
});
