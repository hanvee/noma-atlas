export type Spot = {
  id: string;
  x: number;
  y: number;
  small: boolean;
  /** Stays where it is and pushes others away. */
  fixed?: boolean;
};
type Room = { left: number; right: number; top: number; bottom: number };

/** Nudges round pins apart so none overlap. Returns how far each moves from its place. */
export function spreadPins(
  spots: Spot[],
  {
    radius,
    smallRadius,
    lift,
    room,
  }: { radius: number; smallRadius: number; lift: number; room: Room },
): Map<string, { x: number; y: number }> {
  const pins = spots.map((spot) => ({
    spot,
    x: spot.x,
    y: spot.y - (spot.small || spot.fixed ? 0 : lift),
  }));
  const size = (spot: Spot) => (spot.small ? smallRadius : radius);
  const inside = (spot: Spot) =>
    spot.x > room.left && spot.x < room.right && spot.y > room.top && spot.y < room.bottom;

  for (let round = 0; round < 70; round += 1) {
    for (const a of pins) {
      for (const b of pins) {
        if (a === b) continue;
        const dx = b.x - a.x || (a.spot.x < b.spot.x ? 0.3 : -0.3);
        const dy = b.y - a.y || 0.2;
        const distance = Math.hypot(dx, dy);
        const gap = size(a.spot) + size(b.spot);
        if (distance < gap) {
          const push = ((gap - distance) / 2 / distance) * 0.8;
          if (!a.spot.fixed) {
            a.x -= dx * push;
            a.y -= dy * push;
          }
          if (!b.spot.fixed) {
            b.x += dx * push;
            b.y += dy * push;
          }
        }
      }
      if (a.spot.fixed) continue;
      // Drift back towards the real place.
      a.x += (a.spot.x - a.x) * 0.015;
      a.y += (a.spot.y - (a.spot.small ? 0 : lift) - a.y) * 0.015;
      if (inside(a.spot)) {
        a.x = Math.min(room.right - radius, Math.max(room.left + radius, a.x));
        a.y = Math.min(room.bottom - radius, Math.max(room.top + radius, a.y));
      }
    }
  }
  return new Map(pins.map(({ spot, x, y }) => [spot.id, { x: x - spot.x, y: y - spot.y }]));
}

/** Finds crowds of three or more spots that are too close together to read. */
export function groupPins(spots: Spot[], reach: number): Spot[][] {
  const left = [...spots];
  const groups: Spot[][] = [];
  while (left.length) {
    const near = (spot: Spot) =>
      left.filter((other) => Math.hypot(other.x - spot.x, other.y - spot.y) <= reach);
    const crowd = left.map(near).reduce((a, b) => (b.length > a.length ? b : a));
    if (crowd.length < 3) break;
    groups.push(crowd);
    crowd.forEach((spot) => left.splice(left.indexOf(spot), 1));
  }
  return groups;
}
