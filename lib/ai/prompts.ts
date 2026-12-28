import { z } from "zod";
import { categorySchema, type Base, type Brief, type Category } from "../plan/schema";
import { CATEGORY_TOY, PLACE_TOYS, type PlaceToy } from "../plan/toys";

export const VOICE = `You help people plan trips in Noma Atlas, a travel app built around a map.
Use real, specific places that exist today. Never include coordinates, distances or travel times; the app looks those up.
Write plain, friendly English. No emoji, no exclamation marks.`;

export const PLACE_RULES = `For each place:
- name: what a map app calls it, in English.
- localName: the name in the local script or language, or the same name.
- area: the neighbourhood only, without the city name.
- why: one short sentence on why these travellers would like it, under 90 characters.
- minutes: a typical visit length. cost: estimated USD per person, 0 if free.
- when: "any" for most places. "evening" for dinner, bars and night views. "morning" for at most one place in six, only when arriving early makes a real difference.
- toy: the picture that suits the place best.
Every place must be in the same country as its city, never across a border, even when the border is close.
Name one single place each time, never a district tour, a chain, a hotel or an airport. For food, choose well-known, long-running restaurants, cafes and food markets that a map is sure to know.`;

export const placeShape = z.object({
  name: z.string(),
  localName: z.string(),
  area: z.string(),
  category: categorySchema,
  toy: z.enum(PLACE_TOYS),
  when: z.enum(["any", "morning", "evening"]),
  minutes: z.number(),
  cost: z.number(),
  why: z.string(),
});

export const looseText = (max: number) =>
  z.string().transform((text) => text.replace(/\s+/g, " ").trim().slice(0, max));

/** Accepts small mistakes, such as an unknown picture, without losing the place. */
export const readPlace = z
  .object({
    name: looseText(120).pipe(z.string().min(2)),
    localName: looseText(120).catch(""),
    area: looseText(60).catch(""),
    category: categorySchema.catch("sight"),
    toy: z.enum(PLACE_TOYS).nullable().catch(null),
    when: z.enum(["any", "morning", "evening"]).catch("any"),
    minutes: z.coerce.number().catch(60),
    cost: z.coerce.number().min(0).nullable().catch(null),
    why: looseText(160).catch(""),
  })
  .transform((place) => ({
    ...place,
    toy: (place.toy ?? CATEGORY_TOY[place.category]) as PlaceToy,
    minutes: Math.round(Math.min(480, Math.max(15, place.minutes)) / 5) * 5,
    cost: place.cost === null ? null : Math.round(Math.min(place.cost, 5000)),
  }));
export type NamedPlace = z.infer<typeof readPlace>;

export function describeBrief(brief: Brief) {
  return [
    `Trip: ${brief.days} days, ${brief.pace.toLowerCase()} pace.`,
    `Travellers: ${brief.who}.`,
    `Spending: ${brief.spend.toLowerCase()}${brief.budget ? `, about $${brief.budget} per person in total for activities and food` : ""}.`,
    brief.startDate && `Starts on ${brief.startDate}; suit the season.`,
    brief.arrival && `They reach the city at ${brief.arrival} on day 1, so that day is shorter.`,
    {
      "Best mix": "",
      "Public transport":
        "They get around by public transport: choose places near a station or stop.",
      "Mostly walking": "They mostly walk: choose places close to each other.",
      "Mostly taxi": "",
    }[brief.transport],
    brief.likes.length > 0 && `They like: ${brief.likes.join(", ")}.`,
    brief.note.trim() && `Their own note, to be respected: "${brief.note.trim()}"`,
  ]
    .filter(Boolean)
    .join("\n");
}

export const describeBases = (bases: Base[]) =>
  bases
    .map(
      (base, i) =>
        `${i}: ${base.name}${base.country && base.country !== base.name ? `, ${base.country}` : ""} (${base.days} days)`,
    )
    .join("\n");

export const placeListShape = z.object({
  places: z.array(placeShape.extend({ city: z.number() })),
});

export type PlacesRequest = {
  brief: Brief;
  bases: Base[];
  count: number;
  /** How many places each city needs, when there is more than one city. */
  shares?: number[];
  exclude: string[];
  liked: string[];
  near?: { name: string; category: Category; base: number };
};

export function placesPrompt({ brief, bases, count, shares, exclude, liked, near }: PlacesRequest) {
  const meals = Math.max(1, Math.round(count * 0.3));
  const split =
    shares && shares.length > 1
      ? `Give exactly ${bases
          .flatMap((base, i) => (shares[i] > 0 ? [`${shares[i]} in city ${i} (${base.name})`] : []))
          .join(" and ")}. Alternate between the cities instead of finishing one first.`
      : "";
  const task = near
    ? `Suggest ${count} places to visit instead of ${near.name}. Prefer the same kind of place (${near.category}), close to it, in city ${near.base}.`
    : `Suggest ${count} places. ${split} Mix well-known sights with quieter finds. Exactly ${meals} must be places to eat or drink, about half of them for the evening. Spread those through the list instead of leaving them for the end.`;
  return {
    system: `${VOICE}\n${PLACE_RULES}\n- city: the number of the city it is in, from the list.`,
    user: [
      describeBrief(brief),
      `Cities:\n${describeBases(bases)}`,
      task,
      liked.length > 0 && `They already kept: ${liked.join("; ")}.`,
      exclude.length > 0 && `Don't suggest any of these again: ${exclude.join("; ")}.`,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}
