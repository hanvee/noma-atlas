import { Vector3 } from "three";

export type LatLng = readonly [lat: number, lng: number];

export function latLngToVector3([lat, lng]: LatLng, radius = 1) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return new Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

export function arcPoints(from: LatLng, to: LatLng, segments = 64) {
  const a = latLngToVector3(from);
  const b = latLngToVector3(to);
  const angle = a.angleTo(b);
  const lift = 0.03 + (angle / Math.PI) * 0.16;
  const points: Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = slerp(a, b, angle, t);
    points.push(p.multiplyScalar(1 + lift * Math.sin(Math.PI * t)));
  }
  return points;
}

function slerp(a: Vector3, b: Vector3, angle: number, t: number) {
  if (angle < 1e-6) return a.clone();
  const s = Math.sin(angle);
  return a
    .clone()
    .multiplyScalar(Math.sin((1 - t) * angle) / s)
    .add(b.clone().multiplyScalar(Math.sin(t * angle) / s));
}

export const ROUTES: ReadonlyArray<{ from: LatLng; to: LatLng }> = [
  { from: [-6.2, 106.85], to: [35.68, 139.69] },
  { from: [35.68, 139.69], to: [37.77, -122.42] },
  { from: [-33.87, 151.21], to: [-6.2, 106.85] },
  { from: [1.35, 103.82], to: [51.51, -0.13] },
  { from: [38.72, -9.14], to: [64.15, -21.94] },
  { from: [40.71, -74.0], to: [38.72, -9.14] },
  { from: [-33.92, 18.42], to: [38.72, -9.14] },
];
