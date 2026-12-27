export type SketchPoint = { x: number; y: number };

/**
 * Places a day's stops in a box, north up, keeping their real directions and proportions.
 * Stops that would overlap are moved apart, so distances are only approximate.
 */
export function sketch(
  stops: { lng: number; lat: number }[],
  { width, height, pad, gap }: { width: number; height: number; pad: number; gap: number },
): SketchPoint[] {
  if (!stops.length) return [];
  const midLat = stops.reduce((sum, stop) => sum + stop.lat, 0) / stops.length;
  const squeeze = Math.cos((midLat * Math.PI) / 180);
  // Measured from the first stop, so a day that crosses the date line stays together.
  const flat = stops.map((stop) => ({
    x: (((((stop.lng - stops[0].lng) % 360) + 540) % 360) - 180) * squeeze,
    y: -stop.lat,
  }));
  const xs = flat.map((p) => p.x);
  const ys = flat.map((p) => p.y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(
    (width - 2 * pad) / Math.max(right - left, 1e-4),
    (height - 2 * pad) / Math.max(bottom - top, 1e-4),
  );
  const points = flat.map((p) => ({
    x: width / 2 + (p.x - (left + right) / 2) * scale,
    y: height / 2 + (p.y - (top + bottom) / 2) * scale,
  }));

  const inside = (value: number, size: number) => Math.min(size - pad, Math.max(pad, value));
  for (let round = 0; round < 200; round++) {
    let moved = false;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const [a, b] = [points[i], points[j]];
        const distance = Math.hypot(b.x - a.x, b.y - a.y);
        if (distance >= gap - 0.5) continue;
        moved = true;
        // Two stops on the same spot need some direction to part in.
        const angle = distance > 0.01 ? Math.atan2(b.y - a.y, b.x - a.x) : i + j;
        const push = (gap - distance) / 2;
        a.x = inside(a.x - Math.cos(angle) * push, width);
        a.y = inside(a.y - Math.sin(angle) * push, height);
        b.x = inside(b.x + Math.cos(angle) * push, width);
        b.y = inside(b.y + Math.sin(angle) * push, height);
      }
    }
    if (!moved) break;
  }
  return points;
}
