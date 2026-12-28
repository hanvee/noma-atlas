import "server-only";
import { z } from "zod";
import { maxCities } from "@/lib/plan/route";
import { MAX_DAYS, type Area, type Base, type Brief, type Stop } from "@/lib/plan/schema";
import { PLACE_TOYS } from "@/lib/plan/toys";
import {
  describeBrief,
  looseText,
  PLACE_RULES,
  placeListShape,
  placeShape,
  placesPrompt,
  readPlace,
  VOICE,
  type NamedPlace,
  type PlacesRequest,
} from "./prompts";
import { askForList, askJson, BadAnswer } from "./ask";

// ---- cities for a route

const citiesShape = z.object({
  cities: z.array(
    z.object({
      name: z.string(),
      why: z.string(),
      toy: z.enum(PLACE_TOYS),
      days: z.number(),
      recommended: z.boolean(),
    }),
  ),
});
const readCity = z.object({
  name: looseText(80).pipe(z.string().min(2)),
  why: looseText(140).catch(""),
  toy: z.enum(PLACE_TOYS).catch("oldtown"),
  days: z.coerce
    .number()
    .catch(1)
    .transform((days) => Math.min(MAX_DAYS, Math.max(1, Math.round(days)))),
  recommended: z.boolean().catch(false),
});
export type NamedCity = z.infer<typeof readCity>;

export async function* askForCities(
  params: { brief: Brief; area: Pick<Area, "name" | "country">; count: number; exclude: string[] },
  signal: AbortSignal,
): AsyncGenerator<NamedCity> {
  const { brief, area, count, exclude } = params;
  const most = maxCities(brief.days);
  const where =
    area.country && area.country !== area.name ? `${area.name}, ${area.country}` : area.name;
  const items = askForList({
    name: "city_suggestions",
    schema: citiesShape,
    system: `${VOICE}
You suggest cities and towns to stay in. For each one:
- name: the city only, in English, as a map app calls it. Never a region, island group or district.
- why: one short sentence on what makes it worth a stay for these travellers, under 80 characters.
- toy: the picture that suits the city best. Use a different one each time.
- days: whole days it deserves on this trip.
- recommended: true for the cities of the best route, false for the others.`,
    user: [
      describeBrief(brief),
      `They want to go to ${where}. Every city must be there.`,
      exclude.length
        ? `Suggest ${count} other cities. recommended is false for all. Don't repeat: ${exclude.join("; ")}.`
        : `Suggest ${count} cities. Start with the best route for this trip: ${most === 1 ? "1 city" : `${most} cities`}, in the order to visit them, easy to travel between, starting where most visitors arrive. Then add other cities that would suit them.`,
    ].join("\n"),
    signal,
  });
  for await (const item of items) {
    const { data } = readCity.safeParse(item);
    if (data) yield data;
  }
}

// ---- places to choose from

export async function* askForPlaces(
  request: PlacesRequest,
  signal: AbortSignal,
): AsyncGenerator<NamedPlace & { city: number }> {
  const { bases } = request;
  const items = askForList({
    name: "place_suggestions",
    schema: placeListShape,
    ...placesPrompt(request),
    signal,
  });
  for await (const item of items) {
    const place = readPlace.safeParse(item).data;
    const city = z.object({ city: z.coerce.number().int() }).safeParse(item).data?.city ?? 0;
    if (place) yield { ...place, city: bases[city] ? city : 0 };
  }
}

// ---- changes in words

const changesShape = z.object({
  summary: z.string(),
  changes: z.array(
    z.object({
      type: z.enum(["remove", "move", "replace", "add"]),
      stop: z.string().nullable(),
      day: z.number().nullable(),
      places: z.array(placeShape),
    }),
  ),
});

export type NamedChange =
  | { type: "remove"; id: string }
  | { type: "move"; id: string; day: number }
  | { type: "replace"; id: string; day: number; places: NamedPlace[] }
  | { type: "add"; day: number; places: NamedPlace[] };

export function askForChanges(
  params: { request: string; brief: Brief; bases: Base[]; days: Stop[][]; dayBases: number[] },
  signal: AbortSignal,
): Promise<{ summary: string; changes: NamedChange[] }> {
  const { request, brief, bases, days, dayBases } = params;
  const refs = new Map<string, { id: string; day: number }>();
  const plan = days
    .map((day, d) => {
      const lines = day.map((stop) => {
        const ref = `s${refs.size + 1}`;
        refs.set(ref, { id: stop.id, day: d });
        return `  ${ref}: ${stop.name} (${stop.category}, ${stop.minutes} min, ${stop.cost === null ? "cost unknown" : `$${stop.cost}`}, ${stop.when})`;
      });
      return `Day ${d + 1} in ${bases[dayBases[d]]?.name}:\n${lines.join("\n") || "  nothing planned"}`;
    })
    .join("\n");

  return askJson({
    name: "trip_changes",
    schema: changesShape,
    system: `${VOICE}
Turn the traveller's request into the fewest changes that satisfy it. Anything they don't mention stays as it is.
- remove: stop is the code of a stop, such as "s3". day is null, places is empty.
- move: stop is a code, day is the day number to move it to, places is empty.
- replace: stop is a code, places holds 3 different new places in the same city, best first. The app uses the first it can find on the map.
- add: stop is null, day is the day number, places holds 3 different options, best first.
summary: one short sentence that says what changes, without codes.
If the request can't be done by changing stops, return no changes and use summary to say why in one friendly sentence.
${PLACE_RULES}`,
    user: `${describeBrief(brief)}\n\nThe plan:\n${plan}\n\nTheir request: "${request}"`,
    signal,
    read(answer) {
      const parsed = z
        .object({
          summary: looseText(200),
          changes: z
            .array(
              z.object({
                type: z.enum(["remove", "move", "replace", "add"]),
                stop: z.string().nullish(),
                day: z.coerce.number().int().nullish(),
                places: z.array(z.unknown()).nullish(),
              }),
            )
            .max(20),
        })
        .safeParse(answer);
      if (!parsed.success) throw new BadAnswer("It must have a summary and a list of changes.");
      const changes = parsed.data.changes.map((change): NamedChange => {
        const places = (change.places ?? []).flatMap((p) => readPlace.safeParse(p).data ?? []);
        const day = (change.day ?? 0) - 1;
        if (change.type === "add") {
          if (!days[day]) throw new BadAnswer(`Day ${change.day} does not exist.`);
          if (!places.length) throw new BadAnswer("An add needs places.");
          return { type: "add", day, places };
        }
        const target = refs.get(change.stop ?? "");
        if (!target) throw new BadAnswer(`There is no stop with the code ${change.stop}.`);
        if (change.type === "remove") return { type: "remove", id: target.id };
        if (change.type === "move") {
          if (!days[day]) throw new BadAnswer(`Day ${change.day} does not exist.`);
          return { type: "move", id: target.id, day };
        }
        if (!places.length) throw new BadAnswer("A replace needs places.");
        return { type: "replace", id: target.id, day: target.day, places };
      });
      return { summary: parsed.data.summary, changes };
    },
  });
}

export type { NamedPlace };
