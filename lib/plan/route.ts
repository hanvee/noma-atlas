import { fitBases } from "./arrange";
import type { Base, City } from "./schema";
import { straightLineKm } from "./travel";

/** Changing cities takes half a day, so short trips hold only a few. */
export function maxCities(days: number) {
  if (days < 2) return 1;
  if (days < 5) return 2;
  return days < 7 ? 3 : 4;
}

const toBase = ({ id, name, country, countryCode, days, lng, lat }: City): Base => ({
  id,
  name,
  country,
  countryCode,
  days,
  lng,
  lat,
});

/**
 * Every city on offer. One the traveller added themselves may be missing from the saved
 * suggestions, because Mapbox results aren't stored, but it stays part of the route.
 */
export function cityChoices(cities: City[], bases: Base[]): City[] {
  const own = bases.filter((base) => !cities.some((city) => city.id === base.id));
  return [
    ...cities,
    ...own.map((base, i): City => ({
      ...base,
      why: "You added this one.",
      toy: "oldtown",
      recommended: false,
      rank: cities.length + i,
    })),
  ];
}

export const routeKm = (bases: Base[]) =>
  bases.reduce((km, base, i) => km + (i ? straightLineKm(bases[i - 1], base) : 0), 0);

/** Every order of the cities after the first one. There are never more than six. */
function orders(rest: Base[]): Base[][] {
  if (rest.length < 2) return [rest];
  return rest.flatMap((base) =>
    orders(rest.filter((other) => other !== base)).map((tail) => [base, ...tail]),
  );
}

/** The shortest way through all cities that still starts where it did. */
export function shortestRoute(bases: Base[]): Base[] {
  const [first, ...rest] = bases;
  if (rest.length < 2) return bases;
  return orders(rest)
    .map((tail) => [first, ...tail])
    .reduce((a, b) => (routeKm(b) < routeKm(a) - 0.01 ? b : a), bases);
}

/** Adds a city where it means the least extra travel, but never before the starting point. */
export function addCity(bases: Base[], city: City, days: number): Base[] {
  if (bases.some((base) => base.id === city.id)) return bases;
  const base = toBase(city);
  const options = bases.length
    ? bases.map((_, i) => [...bases.slice(0, i + 1), base, ...bases.slice(i + 1)])
    : [[base]];
  return fitBases(
    options.reduce((a, b) => (routeKm(b) < routeKm(a) - 0.01 ? b : a)),
    days,
  );
}

export const removeCity = (bases: Base[], id: string, days: number) =>
  fitBases(
    bases.filter((base) => base.id !== id),
    days,
  );

export function moveCity(bases: Base[], id: string, to: number): Base[] {
  const moved = bases.find((base) => base.id === id);
  if (!moved) return bases;
  const rest = bases.filter((base) => base !== moved);
  return [...rest.slice(0, to), moved, ...rest.slice(to)];
}

/**
 * One day more or less in a city. The trip keeps its length, so the day comes from the
 * city with the most days, or goes to the one with the fewest. Null when that can't be done.
 */
export function shiftDay(
  bases: Base[],
  id: string,
  by: 1 | -1,
): { bases: Base[]; other: Base } | null {
  const others = bases.filter((base) => base.id !== id && base.days - by >= 1);
  const city = bases.find((base) => base.id === id);
  if (!city || city.days + by < 1 || !others.length) return null;
  const other = others.reduce((a, b) => ((b.days - a.days) * by > 0 ? b : a));
  return {
    other,
    bases: bases.map((base) =>
      base === city
        ? { ...base, days: base.days + by }
        : base === other
          ? { ...base, days: base.days - by }
          : base,
    ),
  };
}

/** The AI's best combination that fits the trip, starting where it suggests. */
export function recommendRoute(cities: City[], days: number, several: boolean): Base[] {
  const best = [...cities].sort(
    (a, b) => Number(b.recommended) - Number(a.recommended) || a.rank - b.rank,
  );
  const picked = best.filter((city, i) => i === 0 || (several && city.recommended));
  if (several && picked.length < 2) picked.push(...best.slice(1, 2));
  return fitBases(shortestRoute(picked.slice(0, maxCities(days)).map(toBase)), days);
}
