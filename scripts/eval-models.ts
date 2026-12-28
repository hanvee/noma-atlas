/**
 * Compares models on the request the planner depends on most: suggesting places.
 * Run `npm run eval`, or `npm run eval:dry` to check the script without calling a model.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { objectReader } from "../lib/ai/partial.ts";
import { placeListShape, placesPrompt, readPlace } from "../lib/ai/prompts.ts";
import type { Base, Brief } from "../lib/plan/schema.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const COUNT = 18;

const DEFAULT_MODELS = [
  "particle-ai/particle-1:free",
  "prime-intellect/intellect-4:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "deepseek/deepseek-v4.1-flash-1214",
];

const brief = (patch: Partial<Brief>): Brief => ({
  destination: "",
  days: 3,
  startDate: "",
  arrival: "",
  who: "Two of us",
  pace: "Balanced",
  spend: "Mid-range",
  budget: null,
  likes: [],
  note: "",
  transport: "Best mix",
  ...patch,
});
const base = (name: string, country: string, days: number): Base => ({
  id: name,
  name,
  country,
  days,
  lng: 0,
  lat: 0,
});

const TRIPS: Array<{ id: string; brief: Brief; bases: Base[] }> = [
  {
    id: "kyoto-vegetarian",
    brief: brief({
      destination: "Kyoto",
      likes: ["Food", "Quiet places"],
      note: "We don’t eat meat",
    }),
    bases: [base("Kyoto", "Japan", 3)],
  },
  {
    id: "lisbon-sintra",
    brief: brief({ destination: "Portugal", days: 4, who: "Family", spend: "Low", budget: 150 }),
    bases: [base("Lisbon", "Portugal", 3), base("Sintra", "Portugal", 1)],
  },
  {
    id: "zurich-design",
    brief: brief({
      destination: "Zurich",
      days: 2,
      who: "Just me",
      likes: ["Design", "Technology"],
    }),
    bases: [base("Zurich", "Switzerland", 2)],
  },
];

type Result = {
  trip: string;
  places: number;
  meals: number;
  firstMs: number;
  totalMs: number;
  error?: string;
};

async function run(apiKey: string, model: string, trip: (typeof TRIPS)[number]): Promise<Result> {
  const { system, user } = placesPrompt({ ...trip, count: COUNT, exclude: [], liked: [] });
  const schema: Record<string, unknown> = z.toJSONSchema(placeListShape);
  delete schema.$schema;
  const started = Date.now();
  const result: Result = { trip: trip.id, places: 0, meals: 0, firstMs: 0, totalMs: 0 };
  try {
    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: true,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: "places", strict: true, schema },
        },
        provider: { require_parameters: true },
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const reader = objectReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const data = line.startsWith("data:") ? line.slice(5).trim() : "";
        if (!data || data === "[DONE]") continue;
        const event = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
        for (const item of reader.push(event.choices?.[0]?.delta?.content ?? "")) {
          const place = readPlace.safeParse(item).data;
          if (!place) continue;
          result.places += 1;
          if (place.category === "food") result.meals += 1;
          result.firstMs ||= Date.now() - started;
        }
      }
    }
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
  }
  result.totalMs = Date.now() - started;
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  const chosen = args.find((arg) => arg.startsWith("--models="))?.slice("--models=".length);
  const models = chosen ? chosen.split(",").filter(Boolean) : DEFAULT_MODELS;

  if (args.includes("--dry-run")) {
    const prompt = placesPrompt({ ...TRIPS[1], count: COUNT, exclude: [], liked: [] });
    const [item] = objectReader().push(
      '{"places":[{"name":"Miradouro","category":"view","minutes":"40"}',
    );
    const place = readPlace.parse(item);
    if (!prompt.user.includes("Sintra") || place.category !== "sight" || place.minutes !== 40) {
      throw new Error("The prompt or the reader no longer works as the app expects.");
    }
    console.log(`Dry run passed. Trips: ${TRIPS.map((trip) => trip.id).join(", ")}`);
    return;
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    console.error("OPENROUTER_API_KEY is not set. Try npm run eval:dry, or export a key first.");
    process.exit(2);
  }
  const results: Record<string, Result[]> = {};
  for (const model of models) {
    results[model] = [];
    for (const trip of TRIPS) {
      const result = await run(apiKey, model, trip);
      results[model].push(result);
      console.log(
        `${model.padEnd(40)} ${trip.id.padEnd(18)} ${result.error ?? `${result.places} places, ${result.meals} meals, first after ${(result.firstMs / 1000).toFixed(1)}s, all after ${(result.totalMs / 1000).toFixed(1)}s`}`,
      );
    }
  }
  const file = resolve(ROOT, "docs/eval-results.json");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
  console.log(`Wrote ${file}`);
}

await main();
