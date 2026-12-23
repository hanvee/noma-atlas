import { z } from "zod";
import { itinerarySchema } from "@/lib/itinerary";

export const stopLocationSchema = z.object({
  id: z.string(),
  label: z.string(),
  lng: z.number(),
  lat: z.number(),
});

export type StopLocation = z.infer<typeof stopLocationSchema>;

export const tripSchema = z.object({
  itinerary: itinerarySchema,
  // locations[day][activity] mirrors itinerary.days; null means the geocoder found no match.
  locations: z.array(z.array(stopLocationSchema.nullable())),
  model: z.string(),
});

export type Trip = z.infer<typeof tripSchema>;

export const planRequestSchema = z.object({
  prompt: z.string().trim().min(3).max(600),
  current: itinerarySchema.optional(),
});

export type PlanRequest = z.infer<typeof planRequestSchema>;

export const planEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("status"), message: z.string() }),
  z.object({ type: z.literal("trip"), trip: tripSchema }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

export type PlanEvent = z.infer<typeof planEventSchema>;

export const DAY_COLORS = ["#0066cc", "#b64400", "#2f7d4f", "#7a4bb3", "#1d1d1f"];

export function dayColor(dayIndex: number) {
  return DAY_COLORS[dayIndex % DAY_COLORS.length];
}

export function stopKey(dayIndex: number, activityIndex: number) {
  return `${dayIndex}-${activityIndex}`;
}

const EARTH_RADIUS_KM = 6371;

export function straightLineKm(
  a: { lng: number; lat: number },
  b: { lng: number; lat: number },
) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}
