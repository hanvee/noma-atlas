import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  itineraryJsonSchema,
  itinerarySchema,
  type Itinerary,
} from "./itinerary-schema.ts";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODELS_URL = "https://openrouter.ai/api/v1/models";

const DEFAULT_MODELS = [
  "particle-ai/particle-1:free",
  "prime-intellect/intellect-4:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "deepseek/deepseek-v4.1-flash-1214",
];

const PROMPTS = [
  {
    id: "japan-budget",
    text: "Find me beautiful destinations in Japan for a 5-day trip with a budget of $700. I love architecture, technology, and unique experiences.",
  },
  {
    id: "tokyo-five",
    text: "Plan a 5-day trip to Tokyo.",
  },
  {
    id: "europe-affordable",
    text: "Find affordable destinations in Europe.",
  },
  {
    id: "switzerland-three",
    text: "Create a 3-day itinerary around Switzerland.",
  },
  {
    id: "relax-nature",
    text: "I want a relaxing trip with beautiful nature.",
  },
] as const;

const SYSTEM_PROMPT = `You are the trip planner for Noma Atlas.
Return a structured itinerary. Use place names only. Do not invent coordinates, distances, or travel durations.
Call geocodePlace for every destination and every activity place before you finish.
Keep estimated costs in USD. Prefer real, well-known places.`;

type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
};

type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

type ModelPrice = { prompt: number; completion: number };

type PromptResult = {
  promptId: string;
  ok: boolean;
  schemaPass: boolean;
  usedGeocodeTool: boolean;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  error?: string;
};

type ModelResult = {
  model: string;
  prompts: PromptResult[];
  schemaPassRate: number;
  toolUseRate: number;
  avgLatencyMs: number;
  totalCostUsd: number;
};

const geocodeTool = {
  type: "function" as const,
  function: {
    name: "geocodePlace",
    description:
      "Resolve a place name to a verified location. Call this for every place you include.",
    parameters: {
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
};

function parseArgs(argv: string[]) {
  const dryRun = argv.includes("--dry-run");
  const modelsFlag = argv.find((arg) => arg.startsWith("--models="));
  const models = modelsFlag
    ? modelsFlag.slice("--models=".length).split(",").filter(Boolean)
    : DEFAULT_MODELS;
  return { dryRun, models };
}

function fixtureGeocode(args: { name: string; city?: string; country?: string }) {
  return {
    query: args,
    matchedName: args.name,
    city: args.city ?? null,
    country: args.country ?? null,
    source: "eval-fixture",
    note: "Coordinates are withheld in this eval. The application geocoder supplies them.",
  };
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

function validateItinerary(value: unknown): Itinerary | null {
  const parsed = itinerarySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

async function loadCatalog(): Promise<{
  prices: Map<string, ModelPrice>;
  expirations: Map<string, string>;
}> {
  const response = await fetch(MODELS_URL);
  if (!response.ok) {
    throw new Error(`Failed to load OpenRouter models: ${response.status}`);
  }
  const body = (await response.json()) as {
    data: Array<{
      id: string;
      expiration_date?: string | null;
      pricing: { prompt: string; completion: string };
    }>;
  };
  const prices = new Map<string, ModelPrice>();
  const expirations = new Map<string, string>();
  for (const model of body.data) {
    prices.set(model.id, {
      prompt: Number(model.pricing.prompt),
      completion: Number(model.pricing.completion),
    });
    if (model.expiration_date) {
      expirations.set(model.id, model.expiration_date);
    }
  }
  return { prices, expirations };
}

async function chat(params: {
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  useStructuredOutput: boolean;
}) {
  const payload: Record<string, unknown> = {
    model: params.model,
    messages: params.messages,
    tools: [geocodeTool],
    tool_choice: "auto",
    provider: { require_parameters: true },
  };
  if (params.useStructuredOutput) {
    payload.response_format = {
      type: "json_schema",
      json_schema: itineraryJsonSchema,
    };
  }

  const started = Date.now();
  const response = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://noma-atlas.local",
      "X-Title": "Noma Atlas model eval",
    },
    body: JSON.stringify(payload),
  });
  const latencyMs = Date.now() - started;
  const body = (await response.json()) as {
    error?: { message?: string };
    choices?: Array<{ message?: ChatMessage }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  if (!response.ok) {
    throw new Error(body.error?.message ?? `HTTP ${response.status}`);
  }
  return { body, latencyMs };
}

async function runPrompt(params: {
  apiKey: string;
  model: string;
  promptId: string;
  promptText: string;
  price: ModelPrice;
}): Promise<PromptResult> {
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: params.promptText },
  ];
  let usedGeocodeTool = false;
  let promptTokens = 0;
  let completionTokens = 0;
  let latencyMs = 0;
  let lastText = "";

  try {
    for (let step = 0; step < 6; step += 1) {
      const { body, latencyMs: stepLatency } = await chat({
        apiKey: params.apiKey,
        model: params.model,
        messages,
        useStructuredOutput: usedGeocodeTool || step === 5,
      });
      latencyMs += stepLatency;
      promptTokens += body.usage?.prompt_tokens ?? 0;
      completionTokens += body.usage?.completion_tokens ?? 0;

      const message = body.choices?.[0]?.message;
      if (!message) {
        throw new Error("Empty model response");
      }

      if (message.tool_calls?.length) {
        messages.push({
          role: "assistant",
          content: message.content ?? null,
          tool_calls: message.tool_calls,
        });
        for (const call of message.tool_calls) {
          if (call.function.name === "geocodePlace") {
            usedGeocodeTool = true;
          }
          let args: { name: string; city?: string; country?: string } = {
            name: "",
          };
          try {
            args = JSON.parse(call.function.arguments) as typeof args;
          } catch {
            args = { name: call.function.arguments };
          }
          messages.push({
            role: "tool",
            tool_call_id: call.id,
            content: JSON.stringify(fixtureGeocode(args)),
          });
        }
        continue;
      }

      lastText = message.content ?? "";
      break;
    }

    const itinerary = validateItinerary(extractJson(lastText));
    const costUsd =
      promptTokens * params.price.prompt +
      completionTokens * params.price.completion;

    return {
      promptId: params.promptId,
      ok: Boolean(itinerary) && usedGeocodeTool,
      schemaPass: Boolean(itinerary),
      usedGeocodeTool,
      latencyMs,
      promptTokens,
      completionTokens,
      costUsd,
      error: itinerary ? undefined : "Schema validation failed",
    };
  } catch (error) {
    return {
      promptId: params.promptId,
      ok: false,
      schemaPass: false,
      usedGeocodeTool,
      latencyMs,
      promptTokens,
      completionTokens,
      costUsd:
        promptTokens * params.price.prompt +
        completionTokens * params.price.completion,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function summarize(model: string, prompts: PromptResult[]): ModelResult {
  const schemaPasses = prompts.filter((item) => item.schemaPass).length;
  const toolUses = prompts.filter((item) => item.usedGeocodeTool).length;
  const avgLatencyMs =
    prompts.reduce((sum, item) => sum + item.latencyMs, 0) / prompts.length;
  const totalCostUsd = prompts.reduce((sum, item) => sum + item.costUsd, 0);
  return {
    model,
    prompts,
    schemaPassRate: schemaPasses / prompts.length,
    toolUseRate: toolUses / prompts.length,
    avgLatencyMs,
    totalCostUsd,
  };
}

function printTable(results: ModelResult[]) {
  const header = [
    "model".padEnd(42),
    "schema".padStart(8),
    "tools".padStart(8),
    "latency".padStart(10),
    "cost".padStart(10),
  ].join(" ");
  console.log(header);
  console.log("-".repeat(header.length));
  for (const result of results) {
    console.log(
      [
        result.model.padEnd(42),
        `${Math.round(result.schemaPassRate * 100)}%`.padStart(8),
        `${Math.round(result.toolUseRate * 100)}%`.padStart(8),
        `${Math.round(result.avgLatencyMs)}ms`.padStart(10),
        `$${result.totalCostUsd.toFixed(4)}`.padStart(10),
      ].join(" "),
    );
    for (const prompt of result.prompts) {
      if (!prompt.ok) {
        console.log(`  - ${prompt.promptId}: ${prompt.error ?? "failed"}`);
      }
    }
  }
}

function runDryRun() {
  const sample: Itinerary = {
    title: "Tokyo architecture and technology",
    summary: "Five days across Tokyo and nearby cities, kept near $700.",
    currency: "USD",
    estimatedBudgetUsd: 700,
    destinations: [
      { name: "Tokyo", country: "Japan" },
      { name: "Yokohama", city: "Yokohama", country: "Japan" },
    ],
    days: [
      {
        day: 1,
        title: "Central Tokyo",
        activities: [
          {
            title: "Walk the Imperial Palace East Gardens",
            place: { name: "Imperial Palace East Gardens", city: "Tokyo" },
            category: "sight",
            estimatedCostUsd: 0,
          },
        ],
      },
    ],
  };
  const parsed = itinerarySchema.safeParse(sample);
  if (!parsed.success) {
    console.error(parsed.error.flatten());
    process.exit(1);
  }
  const invalid = itinerarySchema.safeParse({
    ...sample,
    destinations: [{ name: "Tokyo", lat: 35.6, lng: 139.7 }],
  });
  if (invalid.success) {
    console.error("Schema accepted coordinates. It must reject them.");
    process.exit(1);
  }
  console.log("Dry run passed.");
  console.log(`Prompts: ${PROMPTS.map((prompt) => prompt.id).join(", ")}`);
  console.log(`Default models: ${DEFAULT_MODELS.join(", ")}`);
  console.log("Set OPENROUTER_API_KEY and run npm run eval for live scores.");
}

async function main() {
  const { dryRun, models } = parseArgs(process.argv.slice(2));
  if (dryRun) {
    runDryRun();
    return;
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    console.error(
      "OPENROUTER_API_KEY is not set. Run npm run eval:dry to check the schema, or export a key and rerun npm run eval.",
    );
    process.exit(2);
  }

  const { prices, expirations } = await loadCatalog();
  const results: ModelResult[] = [];

  for (const model of models) {
    const expiration = expirations.get(model);
    if (expiration) {
      console.error(`Warning: ${model} expires on ${expiration}`);
    }
    const price = prices.get(model) ?? { prompt: 0, completion: 0 };
    const promptResults: PromptResult[] = [];
    for (const prompt of PROMPTS) {
      process.stderr.write(`Evaluating ${model} / ${prompt.id}\n`);
      promptResults.push(
        await runPrompt({
          apiKey,
          model,
          promptId: prompt.id,
          promptText: prompt.text,
          price,
        }),
      );
    }
    results.push(summarize(model, promptResults));
  }

  printTable(results);
  const outPath = resolve(ROOT, "docs/eval-results.json");
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(
    outPath,
    JSON.stringify(
      {
        ranAt: new Date().toISOString(),
        results,
      },
      null,
      2,
    ),
  );
  console.log(`Wrote ${outPath}`);
}

await main();
