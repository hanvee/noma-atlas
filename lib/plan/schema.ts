import { z } from "zod";
import { PLACE_TOYS } from "./toys";

export const MAX_DAYS = 10;

export const WHO = ["Just me", "Two of us", "Family", "Friends"] as const;
export const PACES = ["Relaxed", "Balanced", "Packed"] as const;
export const SPENDING = ["Low", "Mid-range", "High"] as const;
export const TRANSPORT = ["Best mix", "Public transport", "Mostly walking", "Mostly taxi"] as const;
export type Transport = (typeof TRANSPORT)[number];
export const LIKES = [
  "Design",
  "Food",
  "Nature",
  "History",
  "Technology",
  "Quiet places",
  "Nightlife",
] as const;

export const categorySchema = z.enum(["sight", "food", "nature", "design", "experience"]);
export type Category = z.infer<typeof categorySchema>;

/** A city the trip sleeps in. Coordinates always come from the geocoder. */
export const baseSchema = z.object({
  /** The geocoder's id. */
  id: z.string(),
  name: z.string().min(1).max(120),
  country: z.string().max(120),
  /** Missing in trips saved before it was added. */
  countryCode: z.string().length(2).optional(),
  days: z.number().int().min(1).max(MAX_DAYS),
  lng: z.number(),
  lat: z.number(),
});
export type Base = z.infer<typeof baseSchema>;

export const briefSchema = z.object({
  destination: z.string().max(120),
  days: z.number().int().min(1).max(MAX_DAYS),
  startDate: z.union([z.literal(""), z.iso.date()]),
  /** When they reach the city on day 1, such as "14:30". Empty when they haven't said. */
  arrival: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).default(""),
  who: z.enum(WHO),
  pace: z.enum(PACES),
  spend: z.enum(SPENDING),
  budget: z.number().int().positive().max(100_000).nullable(),
  likes: z.array(z.enum(LIKES)).max(LIKES.length),
  note: z.string().max(300),
  /** Trips saved before this question existed don't have an answer. */
  transport: z.enum(TRANSPORT).default("Best mix"),
});
export type Brief = z.infer<typeof briefSchema>;

export const stopSchema = z.object({
  /** The geocoder's id, so the same place is never added twice and moves don't change it. */
  id: z.string().min(1),
  name: z.string().min(1),
  /** The name on the spot, which helps to find the right place again. */
  localName: z.string().max(160).optional(),
  area: z.string(),
  /** Index into the trip's bases. */
  base: z.number().int().min(0),
  category: categorySchema,
  toy: z.enum(PLACE_TOYS),
  /** Best part of the day, used when working out times. */
  when: z.enum(["any", "morning", "evening"]),
  minutes: z.number().int().min(10).max(720),
  /** Estimated USD per person. Null when nobody has estimated it. */
  cost: z.number().min(0).nullable(),
  why: z.string(),
  lng: z.number(),
  lat: z.number(),
});
export type Stop = z.infer<typeof stopSchema>;

/** A country or region to choose cities in. */
export const areaSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  country: z.string().max(120),
  countryCode: z.string().length(2).optional(),
  /** Missing when it may not be stored. Only used to aim the map. */
  lng: z.number().optional(),
  lat: z.number().optional(),
});
export type Area = z.infer<typeof areaSchema>;

/** A city that could be part of the route. */
export const citySchema = baseSchema.extend({
  why: z.string(),
  toy: z.enum(PLACE_TOYS),
  /** Part of the route the AI likes best. */
  recommended: z.boolean(),
  /** The AI's order, best first. */
  rank: z.number(),
});
export type City = z.infer<typeof citySchema>;

export const changeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("remove"), id: z.string() }),
  z.object({ type: z.literal("move"), id: z.string(), day: z.number().int().min(0) }),
  z.object({ type: z.literal("replace"), id: z.string(), stop: stopSchema }),
  z.object({ type: z.literal("add"), day: z.number().int().min(0), stop: stopSchema }),
]);
export type Change = z.infer<typeof changeSchema>;

// ---- requests and responses

export const citiesRequestSchema = z.object({
  brief: briefSchema,
  area: areaSchema.pick({ name: true, country: true, countryCode: true }),
  count: z.number().int().min(1).max(12),
  exclude: z.array(z.string().max(120)).max(60).default([]),
});
export const cityEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("city"), city: citySchema }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type CityEvent = z.infer<typeof cityEventSchema>;

export const suggestionsRequestSchema = z.object({
  brief: briefSchema,
  bases: z.array(baseSchema).min(1).max(4),
  count: z.number().int().min(1).max(40),
  /** Names already suggested, so they don't come back. */
  exclude: z.array(z.string().max(160)).max(120).default([]),
  /** Names of places the user kept, to suggest similar ones. */
  liked: z.array(z.string().max(160)).max(60).default([]),
  /** Set when replacing one stop: stay close to it. */
  near: z
    .object({
      name: z.string().max(160),
      category: categorySchema,
      base: z.number().int().min(0),
      lng: z.number(),
      lat: z.number(),
    })
    .optional(),
});
export type SuggestionsRequest = z.input<typeof suggestionsRequestSchema>;

export const suggestionEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stop"), stop: stopSchema }),
  z.object({ type: z.literal("done"), found: z.number(), dropped: z.number() }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
export type SuggestionEvent = z.infer<typeof suggestionEventSchema>;

export const changesRequestSchema = z.object({
  request: z.string().trim().min(3).max(300),
  brief: briefSchema,
  bases: z.array(baseSchema).min(1).max(4),
  days: z.array(z.array(stopSchema)).min(1).max(MAX_DAYS),
});
export const changesResponseSchema = z.object({
  summary: z.string(),
  changes: z.array(changeSchema),
});

const placeNameSchema = baseSchema.pick({ name: true, country: true, countryCode: true });
export const locateRequestSchema = z.object({
  bases: z
    .array(placeNameSchema.extend({ lng: z.number().nullable(), lat: z.number().nullable() }))
    .min(1)
    .max(4),
  stops: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().max(160),
        localName: z.string().max(160).optional(),
        base: z.number().int().min(0),
      }),
    )
    .max(80),
});
const pointSchema = z.object({ lng: z.number(), lat: z.number() });
export const locateResponseSchema = z.object({
  /** Same order as the request. Null when a city can't be found. */
  bases: z.array(pointSchema.extend({ countryCode: z.string().optional() }).nullable()),
  stops: z.array(pointSchema.extend({ id: z.string() })),
});

const lngLat = z.tuple([z.number(), z.number()]);
export type LngLat = z.infer<typeof lngLat>;

/** "drive" is a taxi or car. */
export const travelModeSchema = z.enum(["walk", "transit", "drive"]);
export type TravelMode = z.infer<typeof travelModeSchema>;
const legModeSchema = z.enum([...travelModeSchema.options, "far"]);

export const legSchema = z.object({
  mode: legModeSchema,
  km: z.number(),
  /** Null for long hops between cities, where the app doesn't guess. */
  minutes: z.number().nullable(),
  estimated: z.boolean(),
  line: z.array(lngLat).optional(),
});
export type Leg = z.infer<typeof legSchema>;

export const routesRequestSchema = z
  .object({
    points: z.array(lngLat).min(2).max(20),
    /** How to travel from each point to the next. */
    modes: z.array(legModeSchema),
  })
  .refine(({ points, modes }) => modes.length === points.length - 1);
export type RoutesRequest = z.infer<typeof routesRequestSchema>;
export const routesResponseSchema = z.object({ legs: z.array(legSchema) });

export const photoSchema = z.object({
  src: z.string(),
  credit: z.string(),
  license: z.string(),
  page: z.string(),
});
export type Photo = z.infer<typeof photoSchema>;
export const photoResponseSchema = z.object({ photo: photoSchema.nullable() });
