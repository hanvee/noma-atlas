import type { LngLat } from "./schema";

type Point = { lng: number; lat: number };

/** A gentle curve between two stops, bending away from the middle of the day. */
export function curve(a: Point, b: Point, center: Point, steps = 24): LngLat[] {
  const squeeze = Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180) || 1;
  const dx = (b.lng - a.lng) * squeeze;
  const dy = b.lat - a.lat;
  const mid = { lng: (a.lng + b.lng) / 2, lat: (a.lat + b.lat) / 2 };
  const outward =
    -dy * (mid.lng - center.lng) * squeeze + dx * (mid.lat - center.lat) >= 0 ? 1 : -1;
  const bend = {
    lng: mid.lng + ((-dy * 0.2) / squeeze) * outward,
    lat: mid.lat + dx * 0.2 * outward,
  };
  return Array.from({ length: steps + 1 }, (_, i): LngLat => {
    const t = i / steps;
    const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t ** 2];
    return [p * a.lng + q * bend.lng + r * b.lng, p * a.lat + q * bend.lat + r * b.lat];
  });
}

/** The first part of a line, and the point it has reached. `t` runs from 0 to 1. */
export function cutLine(line: LngLat[], t: number): { part: LngLat[]; end: LngLat } {
  if (t >= 1 || line.length < 2) return { part: line, end: line[line.length - 1] };
  const lengths = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  let left = Math.max(0, t) * lengths.reduce((sum, length) => sum + length, 0);
  for (let i = 0; i < lengths.length; i += 1) {
    if (left <= lengths[i]) {
      const share = lengths[i] ? left / lengths[i] : 0;
      const end: LngLat = [
        line[i][0] + (line[i + 1][0] - line[i][0]) * share,
        line[i][1] + (line[i + 1][1] - line[i][1]) * share,
      ];
      return { part: [...line.slice(0, i + 1), end], end };
    }
    left -= lengths[i];
  }
  return { part: line, end: line[line.length - 1] };
}
