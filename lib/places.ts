import { z } from "zod";

export const placeSchema = z.object({
  id: z.string(),
  name: z.string(),
  context: z.string(),
  kind: z.enum(["country", "state", "city", "other"]),
  /** What the place is, e.g. "museum". From OpenStreetMap or Mapbox. */
  tag: z.string().optional(),
  lng: z.number(),
  lat: z.number(),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
});

export type Place = z.infer<typeof placeSchema>;

export const geocodeResponseSchema = z.object({
  places: z.array(placeSchema),
});
