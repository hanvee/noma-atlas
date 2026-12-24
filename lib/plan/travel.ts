import type { Leg } from "./schema";

type Point = { lng: number; lat: number };

const EARTH_RADIUS_KM = 6371;
/** Streets are never straight; this turns a straight line into a likely distance. */
const DETOUR = 1.3;
export const WALK_LIMIT_KM = 2;
export const FAR_KM = 300;

export function straightLineKm(a: Point, b: Point) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function legMode(a: Point, b: Point): Leg["mode"] {
  const km = straightLineKm(a, b);
  if (km > FAR_KM) return "far";
  return km * DETOUR <= WALK_LIMIT_KM ? "walk" : "drive";
}

/** Used until a real route arrives, and whenever routing is unavailable. */
export function estimateLeg(a: Point, b: Point): Leg {
  const km = straightLineKm(a, b) * DETOUR;
  const mode = legMode(a, b);
  if (mode === "far") return { mode, km, minutes: null, estimated: true };
  if (mode === "walk") {
    return { mode, km, minutes: Math.max(2, Math.round((km / 4.5) * 60)), estimated: true };
  }
  // City driving is slow; longer drives use faster roads.
  const speed = Math.min(80, 22 + km * 0.6);
  return { mode, km, minutes: Math.round((km / speed) * 60) + 5, estimated: true };
}

export function legKey(a: Point, b: Point) {
  return [a.lng, a.lat, b.lng, b.lat].map((n) => n.toFixed(5)).join(",");
}
