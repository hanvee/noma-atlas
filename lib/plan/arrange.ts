import type { Base, Brief, Stop } from "./schema";
import { straightLineKm } from "./travel";

const PER_DAY: Record<Brief["pace"], number> = { Relaxed: 3, Balanced: 4, Packed: 5 };

export function capacity(pace: Brief["pace"]) {
  return PER_DAY[pace];
}

export type Arrangement = { days: string[][]; spare: string[] };

/** Which base each day belongs to, e.g. two days in Osaka then one in Nara gives [0, 0, 1]. */
export function baseOfDays(bases: Base[], days: number): number[] {
  const result = bases.flatMap((base, index) => Array<number>(base.days).fill(index));
  while (result.length < days) result.push(Math.max(0, bases.length - 1));
  return result.slice(0, days);
}

/** Makes the bases' days add up to the trip length, keeping their proportions roughly intact. */
export function fitBases<T extends { days: number }>(bases: T[], days: number): T[] {
  const fitted = bases.slice(0, days).map((base) => ({ ...base, days: Math.max(1, base.days) }));
  const total = () => fitted.reduce((sum, base) => sum + base.days, 0);
  while (total() > days) {
    fitted.reduce((a, b) => (b.days > a.days ? b : a)).days -= 1;
  }
  while (total() < days) {
    fitted.reduce((a, b) => (b.days > a.days ? b : a)).days += 1;
  }
  return fitted;
}

const spread = (day: Stop[]) => {
  let km = 0;
  for (let i = 0; i < day.length; i += 1) {
    for (let j = i + 1; j < day.length; j += 1) km += straightLineKm(day[i], day[j]);
  }
  return km;
};
const count = (day: Stop[], test: (stop: Stop) => boolean) => day.filter(test).length;
const isFood = (stop: Stop) => stop.category === "food";
const isEvening = (stop: Stop) => stop.when === "evening";
/** Distance, plus a penalty for days with several meals or several evenings. */
const awkwardness = (day: Stop[]) =>
  spread(day) +
  Math.max(0, count(day, isFood) - 2) * 6 +
  Math.max(0, count(day, isFood) - 1) * 2 +
  Math.max(0, count(day, isEvening) - 1) * 4;

function groupByDistance(stops: Stop[], dayCount: number, perDay: number) {
  const days: Stop[][] = Array.from({ length: dayCount }, () => []);
  if (!stops.length || !dayCount) return { days, spare: stops };

  // Seed each day with stops that are far from each other.
  const seeds = [stops.reduce((a, b) => (b.lng < a.lng ? b : a))];
  const nearest = (stop: Stop, group: Stop[]) =>
    Math.min(...group.map((other) => straightLineKm(stop, other)));
  while (seeds.length < Math.min(dayCount, stops.length)) {
    seeds.push(
      stops
        .filter((stop) => !seeds.includes(stop))
        .reduce((a, b) => (nearest(b, seeds) > nearest(a, seeds) ? b : a)),
    );
  }
  seeds.forEach((seed, index) => days[index].push(seed));

  // Keep adding the closest stop to a day with room.
  let left = stops.filter((stop) => !seeds.includes(stop));
  while (left.length) {
    let best: { km: number; stop: Stop; day: Stop[] } | null = null;
    for (const stop of left) {
      for (const day of days) {
        if (!day.length || day.length >= perDay) continue;
        const km = nearest(stop, day);
        if (!best || km < best.km) best = { km, stop, day };
      }
    }
    if (!best) break;
    const { stop, day } = best;
    day.push(stop);
    left = left.filter((other) => other !== stop);
  }

  // Swap pairs between days while that makes both days tidier.
  for (let round = 0, improved = true; improved && round < 20; round += 1) {
    improved = false;
    for (const a of days) {
      for (const b of days) {
        if (a === b) continue;
        for (let i = 0; i < a.length; i += 1) {
          for (let j = 0; j < b.length; j += 1) {
            const before = awkwardness(a) + awkwardness(b);
            [a[i], b[j]] = [b[j], a[i]];
            if (awkwardness(a) + awkwardness(b) < before - 0.01) improved = true;
            else [a[i], b[j]] = [b[j], a[i]];
          }
        }
      }
    }
  }
  return { days, spare: left };
}

function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [
      item,
      ...rest,
    ]),
  );
}

/** Starts with a morning place if there is one, ends with the evening, and walks the shortest way. */
export function orderDay(day: Stop[]): Stop[] {
  const pathKm = (route: Stop[]) =>
    route.reduce((km, stop, i) => km + (i ? straightLineKm(route[i - 1], stop) : 0), 0);
  const evening = day.filter(isEvening).sort((a, b) => Number(isFood(a)) - Number(isFood(b)));
  const daytime = day.filter((stop) => !isEvening(stop));
  const early = daytime.some((stop) => stop.when === "morning");
  return permutations(daytime)
    .filter((route) => !early || route[0].when === "morning")
    .map((route) => [...route, ...evening])
    .reduce((a, b) => (pathKm(b) < pathKm(a) - 0.001 ? b : a));
}

/** Sorts kept stops into days. Stops stay in their own city; what doesn't fit is returned as spare. */
export function arrange(
  stops: Stop[],
  brief: Pick<Brief, "days" | "pace">,
  bases: Base[],
): Arrangement {
  const perDay = capacity(brief.pace);
  const dayBases = baseOfDays(bases, brief.days);
  const days: string[][] = Array.from({ length: brief.days }, () => []);
  const spare: string[] = [];

  const known = new Set(dayBases);
  for (const base of known) {
    const dayIndexes = dayBases.flatMap((b, day) => (b === base ? [day] : []));
    const grouped = groupByDistance(
      stops.filter((stop) => stop.base === base),
      dayIndexes.length,
      perDay,
    );
    grouped.days.forEach((day, i) => {
      days[dayIndexes[i]] = orderDay(day).map((stop) => stop.id);
    });
    spare.push(...grouped.spare.map((stop) => stop.id));
  }
  spare.push(...stops.filter((stop) => !known.has(stop.base)).map((stop) => stop.id));
  return { days, spare };
}

/** Brings an existing plan in line with what is kept and how many days there are. */
export function reconcile(plan: Arrangement, keptIds: string[], dayCount: number): Arrangement {
  const kept = new Set(keptIds);
  const days = plan.days.slice(0, dayCount).map((day) => day.filter((id) => kept.has(id)));
  while (days.length < dayCount) days.push([]);
  const placed = new Set(days.flat());
  const spare = [
    ...new Set([...plan.spare, ...plan.days.slice(dayCount).flat(), ...keptIds]),
  ].filter((id) => kept.has(id) && !placed.has(id));
  return { days, spare };
}

/** Like reconcile, but gives newly kept stops a day in their own city when one has room. */
export function settle(
  plan: Arrangement,
  stops: Stop[],
  brief: Pick<Brief, "days" | "pace">,
  bases: Base[],
): Arrangement {
  const byId = new Map(stops.map((stop) => [stop.id, stop]));
  const known = new Set([...plan.days.flat(), ...plan.spare]);
  const dayBases = baseOfDays(bases, brief.days);
  const next = reconcile(plan, [...byId.keys()], brief.days);
  for (const id of [...next.spare]) {
    const stop = byId.get(id);
    if (!stop || known.has(id)) continue;
    let best: { day: number; km: number } | null = null;
    next.days.forEach((day, i) => {
      if (dayBases[i] !== stop.base || day.length >= capacity(brief.pace)) return;
      const km = Math.min(20, ...day.map((other) => straightLineKm(byId.get(other)!, stop)));
      if (!best || km < best.km) best = { day: i, km };
    });
    if (!best) continue;
    const { day } = best as { day: number };
    const list = next.days[day];
    list.splice(
      bestPosition(
        list.map((other) => byId.get(other)!),
        stop,
      ),
      0,
      id,
    );
    next.spare.splice(next.spare.indexOf(id), 1);
  }
  return next;
}

export function moveStop(
  plan: Arrangement,
  id: string,
  day: number | "spare",
  position?: number,
): Arrangement {
  const days = plan.days.map((list) => list.filter((other) => other !== id));
  const spare = plan.spare.filter((other) => other !== id);
  const target = day === "spare" ? spare : days[day];
  if (!target) return plan;
  target.splice(position ?? target.length, 0, id);
  return { days, spare };
}

/** Moves a stop to a day at the point where it adds the least travel. */
export function bestPosition(day: Stop[], stop: Stop): number {
  if (stop.when === "evening") return day.length;
  let best = { index: day.length, km: Infinity };
  const lastDaytime = day.findIndex(isEvening);
  const limit = lastDaytime < 0 ? day.length : lastDaytime;
  for (let i = 0; i <= limit; i += 1) {
    const before = day[i - 1];
    const after = day[i];
    const km =
      (before ? straightLineKm(before, stop) : 0) +
      (after ? straightLineKm(stop, after) : 0) -
      (before && after ? straightLineKm(before, after) : 0);
    if (km < best.km - 0.001) best = { index: i, km };
  }
  return best.index;
}

/** Splits a number of places between cities by the days spent there, at least one each. */
export function shareByDays(bases: Pick<Base, "days">[], count: number): number[] {
  const days = bases.reduce((sum, base) => sum + base.days, 0) || 1;
  const exact = bases.map((base) => (base.days / days) * count);
  const shares = exact.map((share) => Math.max(1, Math.floor(share)));
  let left = count - shares.reduce((sum, share) => sum + share, 0);
  const byRest = exact.map((share, i) => ({ i, rest: share % 1 })).sort((a, b) => b.rest - a.rest);
  for (const { i } of byRest) {
    if (left <= 0) break;
    shares[i] += 1;
    left -= 1;
  }
  return shares;
}
