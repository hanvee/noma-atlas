import { z } from "zod";

export const placeRefSchema = z
  .object({
    name: z.string().min(1),
    city: z.string().min(1).optional(),
    country: z.string().min(1).optional(),
  })
  .strict();

export const activitySchema = z.object({
  title: z.string().min(1),
  place: placeRefSchema,
  startTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  durationMinutes: z.number().int().positive().max(24 * 60).optional(),
  estimatedCostUsd: z.number().nonnegative().optional(),
  category: z.enum([
    "sight",
    "food",
    "transit",
    "stay",
    "experience",
    "other",
  ]),
  notes: z.string().optional(),
}).strict();

export const daySchema = z.object({
  day: z.number().int().positive(),
  title: z.string().min(1),
  activities: z.array(activitySchema).min(1),
}).strict();

export const itinerarySchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  currency: z.literal("USD"),
  estimatedBudgetUsd: z.number().nonnegative(),
  destinations: z.array(placeRefSchema).min(1),
  days: z.array(daySchema).min(1),
}).strict();

export type Itinerary = z.infer<typeof itinerarySchema>;

export const itineraryJsonSchema = {
  name: "itinerary",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: [
      "title",
      "summary",
      "currency",
      "estimatedBudgetUsd",
      "destinations",
      "days",
    ],
    properties: {
      title: { type: "string" },
      summary: { type: "string" },
      currency: { type: "string", enum: ["USD"] },
      estimatedBudgetUsd: { type: "number" },
      destinations: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["name"],
          properties: {
            name: { type: "string" },
            city: { type: "string" },
            country: { type: "string" },
          },
        },
      },
      days: {
        type: "array",
        minItems: 1,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["day", "title", "activities"],
          properties: {
            day: { type: "integer" },
            title: { type: "string" },
            activities: {
              type: "array",
              minItems: 1,
              items: {
                type: "object",
                additionalProperties: false,
                required: ["title", "place", "category"],
                properties: {
                  title: { type: "string" },
                  place: {
                    type: "object",
                    additionalProperties: false,
                    required: ["name"],
                    properties: {
                      name: { type: "string" },
                      city: { type: "string" },
                      country: { type: "string" },
                    },
                  },
                  startTime: { type: "string" },
                  durationMinutes: { type: "integer" },
                  estimatedCostUsd: { type: "number" },
                  category: {
                    type: "string",
                    enum: [
                      "sight",
                      "food",
                      "transit",
                      "stay",
                      "experience",
                      "other",
                    ],
                  },
                  notes: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;
