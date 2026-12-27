import type { Place } from "../places";

/** Places with their own country code that belong to a trip next door, such as Vatican City in Rome. */
const PART_OF: Record<string, string[]> = {
  IT: ["VA", "SM"],
  FR: ["MC"],
  CN: ["HK", "MO"],
  IL: ["PS"],
  PS: ["IL"],
};

let codes: Map<string, string> | undefined;

/** The two-letter code of a country's English name. */
export function countryCodeOf(name: string): string | undefined {
  if (!codes) {
    codes = new Map();
    const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    for (let i = 0; i < 26 * 26; i += 1) {
      const code = String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26));
      const label = names.of(code)?.toLowerCase();
      if (label && !codes.has(label)) codes.set(label, code);
    }
  }
  return codes.get(name.trim().toLowerCase());
}

export type InCountry = { name: string; country: string; countryCode?: string };

/** Whether a search result is in the same country as a city. Names repeat across borders. */
export function inSameCountry(
  place: Pick<Place, "context" | "countryCode">,
  city: InCountry,
): boolean {
  // A city-state has no country after its name: it is one.
  const country = city.country || city.name;
  const wanted = city.countryCode ?? countryCodeOf(country);
  if (place.countryCode && wanted) {
    return place.countryCode === wanted || (PART_OF[wanted]?.includes(place.countryCode) ?? false);
  }
  return place.context.toLowerCase().includes(country.toLowerCase());
}
