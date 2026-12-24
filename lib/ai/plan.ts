import "server-only";
import { z } from "zod";
import type { Base, Brief, Stop } from "@/lib/plan/schema";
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

// ---- three ways to spend the trip

const ideasShape = z.object({
  ideas: z.array(
    z.object({
      title: z.string(),
      pitch: z.string(),
      toy: z.enum(PLACE_TOYS),
      cities: z.array(z.object({ name: z.string(), country: z.string(), days: z.number() })),
    }),
  ),
});
const readIdea = z.object({
  title: looseText(60).pipe(z.string().min(2)),
  pitch: looseText(140),
  toy: z.enum(PLACE_TOYS).catch("balloon"),
  cities: z
    .array(
      z.object({
        name: looseText(80).pipe(z.string().min(2)),
        country: looseText(80),
        days: z.coerce.number().catch(1),
      }),
    )
    .min(1),
});
export type NamedIdea = z.infer<typeof readIdea>;

export function askForIdeas(brief: Brief, signal: AbortSignal): Promise<NamedIdea[]> {
  const cities = brief.days <= 2 ? "1 city" : brief.days <= 5 ? "1 or 2 cities" : "1 to 3 cities";
  return askJson({
    name: "trip_ideas",
    schema: ideasShape,
    system: `${VOICE}
Suggest 4 clearly different trips. Each one names ${cities} to stay in, easy to travel between, with whole days that add up to the trip length.
title: the city names, such as "Lisbon and Sintra". pitch: one sentence under 90 characters.`,
    user: `${describeBrief(brief)}\n${
      brief.destination
        ? `They want to go to: ${brief.destination}. Every city must be there.`
        : "They have no destination in mind. Surprise them with places that fit, in different countries."
    }`,
    signal,
    read(answer) {
      const list = z.object({ ideas: z.array(z.unknown()) }).safeParse(answer);
      const ideas = (list.data?.ideas ?? []).flatMap((idea) => readIdea.safeParse(idea).data ?? []);
      if (!ideas.length) throw new BadAnswer("It must contain a list of ideas with cities.");
      return ideas;
    },
  });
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
