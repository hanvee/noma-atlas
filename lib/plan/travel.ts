import type { Leg, Transport, TravelMode } from "./schema";

type Point = { lng: number; lat: number };

const EARTH_RADIUS_KM = 6371;
/** Streets are never straight; this turns a straight line into a likely distance. */
const DETOUR = 1.3;
export const WALK_LIMIT_KM = 2;
const SHORT_WALK_KM = 1;
const LONG_WALK_KM = 4;
export const FAR_KM = 300;

export function straightLineKm(a: Point, b: Point) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** A taxi has to save this much before it is worth recommending. */
const TAXI_WORTH_MIN = 15;
/** Beyond this, a taxi costs too much to recommend unless the traveller prefers taxis. */
const TAXI_LIMIT_KM = 30;
/** Finding a taxi and getting in and out. Routing services only count the drive. */
export const TAXI_WAIT_MIN = 10;

const roadKm = (a: Point, b: Point) => straightLineKm(a, b) * DETOUR;
const isFar = (a: Point, b: Point) => straightLineKm(a, b) > FAR_KM;

const MINUTES: Record<TravelMode, (km: number) => number> = {
  walk: (km) => Math.max(2, Math.round((km / 4.5) * 60)),
  // Walking to a stop, waiting and changing take most of a short ride. Longer trips use faster trains.
  transit: (km) => Math.round((22 + Math.min(km, 20) * 2.2 + Math.max(0, km - 20) * 0.6) / 5) * 5,
  // City driving is slow; longer drives use faster roads.
  drive: (km) => Math.round((km / Math.min(80, 22 + km * 0.6)) * 60) + TAXI_WAIT_MIN,
};

/** The way of travelling that suits a leg best, and why. */
export function recommend(
  a: Point,
  b: Point,
  preference: Transport = "Best mix",
): { mode: Leg["mode"]; reason: string } {
  if (isFar(a, b)) return { mode: "far", reason: "" };
  const km = roadKm(a, b);
  if (preference === "Mostly walking") {
    return km <= LONG_WALK_KM
      ? { mode: "walk", reason: "You like walking." }
      : { mode: "transit", reason: "This one is too far to walk." };
  }
  if (preference !== "Best mix") {
    if (km <= SHORT_WALK_KM) return { mode: "walk", reason: "Too short to need a ride." };
    return preference === "Mostly taxi"
      ? { mode: "drive", reason: "You prefer taxis." }
      : { mode: "transit", reason: "You prefer public transport." };
  }
  if (km <= WALK_LIMIT_KM) return { mode: "walk", reason: "Close enough to walk." };
  const saved = MINUTES.transit(km) - MINUTES.drive(km);
  if (km > TAXI_LIMIT_KM) return { mode: "transit", reason: "A long way to go by taxi." };
  if (saved >= TAXI_WORTH_MIN) {
    return { mode: "drive", reason: `A taxi saves about ${saved}\u00a0min here.` };
  }
  return {
    mode: "transit",
    reason: saved > 0 ? `A taxi would save only about ${saved}\u00a0min.` : "As quick as a taxi.",
  };
}

/** Used until a real route arrives, and whenever routing is unavailable. */
export function estimateLeg(a: Point, b: Point, mode: Leg["mode"] = recommend(a, b).mode): Leg {
  const km = roadKm(a, b);
  if (mode === "far" || isFar(a, b)) return { mode: "far", km, minutes: null, estimated: true };
  return { mode, km, minutes: MINUTES[mode](km), estimated: true };
}

/** Names a leg without its coordinates, which may not be stored. */
export const legId = (from: { id: string }, to: { id: string }) => `${from.id}>${to.id}`;

export function legKey(a: Point, b: Point, mode: Leg["mode"]) {
  return `${mode}:` + [a.lng, a.lat, b.lng, b.lat].map((n) => n.toFixed(5)).join(",");
}
