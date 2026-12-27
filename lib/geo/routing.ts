import "server-only";
import { cacheLife } from "next/cache";
import { z } from "zod";
import type { Leg, LngLat, RoutesRequest } from "@/lib/plan/schema";
import { estimateLeg, TAXI_WAIT_MIN } from "@/lib/plan/travel";

const ORS_URL = "https://api.heigit.org/openrouteservice/v2/directions";
const PROFILE = { walk: "foot-walking", drive: "driving-car" } as const;
const COOLDOWN_MS = 60 * 1000;
let pausedUntil = 0;

const responseSchema = z.object({
  features: z
    .array(
      z.object({
        geometry: z.object({ coordinates: z.array(z.array(z.number()).min(2)) }),
        properties: z.object({
          way_points: z.array(z.number()),
          segments: z.array(z.object({ distance: z.number(), duration: z.number() })),
        }),
      }),
    )
    .min(1),
});

const point = ([lng, lat]: LngLat) => ({ lng, lat });

async function fetchRoute(mode: "walk" | "drive", points: LngLat[]): Promise<Leg[]> {
  "use cache";
  cacheLife("weeks");

  const response = await fetch(`${ORS_URL}/${PROFILE[mode]}/geojson`, {
    method: "POST",
    headers: {
      Authorization: process.env.OPENROUTESERVICE_API_KEY ?? "",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ coordinates: points, instructions: false }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Routing failed with status ${response.status}`);
  const [feature] = responseSchema.parse(await response.json()).features;
  const { segments, way_points: marks } = feature.properties;
  return segments.map((segment, i) => ({
    mode,
    km: segment.distance / 1000,
    minutes:
      Math.max(1, Math.round(segment.duration / 60)) + (mode === "drive" ? TAXI_WAIT_MIN : 0),
    estimated: false,
    line: feature.geometry.coordinates
      .slice(marks[i], marks[i + 1] + 1)
      .map(([lng, lat]): LngLat => [lng, lat]),
  }));
}

/**
 * Travel between consecutive points. Neighbouring legs with the same mode share one request.
 * Without a key, or when routing fails, legs fall back to a straight-line estimate.
 */
export async function routeLegs({ points, modes }: RoutesRequest): Promise<Leg[]> {
  const estimates = points
    .slice(1)
    .map((to, i) => estimateLeg(point(points[i]), point(to), modes[i]));
  if (!process.env.OPENROUTESERVICE_API_KEY || Date.now() < pausedUntil) return estimates;

  const runs: Array<{ mode: Leg["mode"]; from: number; to: number }> = [];
  estimates.forEach(({ mode }, i) => {
    const last = runs.at(-1);
    if (last?.mode === mode) last.to = i + 1;
    else runs.push({ mode, from: i, to: i + 1 });
  });

  const routed = await Promise.all(
    runs.map(async ({ mode, from, to }) => {
      // Public transport needs a timetable, which this service doesn't have.
      if (mode === "far" || mode === "transit") return estimates.slice(from, to);
      try {
        const legs = await fetchRoute(mode, points.slice(from, to + 1));
        return legs.length === to - from ? legs : estimates.slice(from, to);
      } catch (error) {
        console.warn(
          "Using estimated travel times:",
          error instanceof Error ? error.message : error,
        );
        if (error instanceof Error && /429|403|401/.test(error.message)) {
          pausedUntil = Date.now() + COOLDOWN_MS;
        }
        return estimates.slice(from, to);
      }
    }),
  );
  return routed.flat();
}
