import "server-only";
import {
  itineraryJsonSchema,
  itinerarySchema,
  type Itinerary,
} from "@/lib/itinerary";
import { chatJson, ModelError, type ChatMessage } from "./openrouter";

const SYSTEM_PROMPT = `You are the trip planner for Noma Atlas, a travel app built around a map.
Return one itinerary as JSON that matches the schema.

Rules:
- Use real, specific places that exist today. Name each place the way a map app would, in English.
- Set city and country on every place. city is the town or city the place is in.
- destinations lists the cities or regions the trip visits, not individual sights.
- Do not include coordinates, distances, or travel times. The app looks those up.
- At most 10 days. 3 to 5 activities per day, in the order they happen.
- Costs are rough per-person estimates in USD. estimatedBudgetUsd covers the whole trip per person, including stays and meals, and must respect any budget the user gives.
- If the request names no destination, pick one that fits and say why in summary.
- summary is one or two plain sentences.`;

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? fenced[1] : text).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    return undefined;
  }
}

function describeIssues(value: unknown) {
  if (value === undefined) return "The reply was not valid JSON.";
  const result = itinerarySchema.safeParse(value);
  if (result.success) return "";
  return result.error.issues
    .slice(0, 6)
    .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
    .join("\n");
}

function firstMessages(prompt: string, current?: Itinerary): ChatMessage[] {
  const user = current
    ? `Here is the current itinerary:\n${JSON.stringify(current)}\n\nChange it as follows: ${prompt}\n\nReturn the full updated itinerary. Keep everything the request does not ask to change.`
    : prompt;
  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: user },
  ];
}

export async function generateItinerary(
  prompt: string,
  current?: Itinerary,
): Promise<{ itinerary: Itinerary; model: string }> {
  const messages = firstMessages(prompt, current);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { content, model } = await chatJson({
      messages,
      jsonSchema: itineraryJsonSchema,
    });
    const value = extractJson(content);
    const parsed = itinerarySchema.safeParse(value);
    if (parsed.success) {
      return { itinerary: parsed.data, model };
    }
    messages.push(
      { role: "assistant", content },
      {
        role: "user",
        content: `That reply did not match the schema:\n${describeIssues(value)}\nReturn the corrected full itinerary as JSON only.`,
      },
    );
  }

  throw new ModelError(
    "The AI returned an itinerary the app could not read. Try rephrasing the request.",
    "upstream",
  );
}
