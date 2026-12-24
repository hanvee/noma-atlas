import "server-only";
import { z } from "zod";
import { chatJson, chatStream, ModelError, type ChatMessage } from "./openrouter";
import { objectReader } from "./partial";

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  try {
    return JSON.parse((fenced ? fenced[1] : text).trim());
  } catch {
    return undefined;
  }
}

/** Thrown by `read` when the answer is unusable; the message is sent back to the AI once. */
export class BadAnswer extends Error {}

function describe(name: string, schema: z.ZodType) {
  const jsonSchema: Record<string, unknown> = z.toJSONSchema(schema);
  delete jsonSchema.$schema;
  return { name, strict: true, schema: jsonSchema };
}

/** Asks for a list and hands over each item as soon as the AI has finished writing it. */
export async function* askForList(params: {
  name: string;
  schema: z.ZodType;
  system: string;
  user: string;
  signal: AbortSignal;
}): AsyncGenerator<unknown> {
  const reader = objectReader();
  const pieces = chatStream({
    messages: [
      { role: "system", content: params.system },
      { role: "user", content: params.user },
    ],
    jsonSchema: describe(params.name, params.schema),
    signal: AbortSignal.any([params.signal, AbortSignal.timeout(110_000)]),
  });
  for await (const piece of pieces) yield* reader.push(piece);
}

/** Asks for JSON and retries once with the problem explained. */
export async function askJson<T>(params: {
  name: string;
  schema: z.ZodType;
  system: string;
  user: string;
  signal: AbortSignal;
  read: (answer: unknown) => T;
}): Promise<T> {
  const messages: ChatMessage[] = [
    { role: "system", content: params.system },
    { role: "user", content: params.user },
  ];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const content = await chatJson({
      messages,
      jsonSchema: describe(params.name, params.schema),
      signal: AbortSignal.any([params.signal, AbortSignal.timeout(75_000)]),
    });
    try {
      const answer = extractJson(content);
      if (answer === undefined) throw new BadAnswer("The reply was not valid JSON.");
      return params.read(answer);
    } catch (error) {
      if (!(error instanceof BadAnswer)) throw error;
      messages.push(
        { role: "assistant", content },
        {
          role: "user",
          content: `That reply can't be used: ${error.message}\nReturn the corrected answer as JSON only.`,
        },
      );
    }
  }
  throw new ModelError("The AI gave an answer the app couldn’t read. Try again.", "upstream");
}
