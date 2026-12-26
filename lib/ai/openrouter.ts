import "server-only";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export class ModelError extends Error {
  constructor(
    message: string,
    readonly kind: "config" | "rate-limit" | "upstream",
  ) {
    super(message);
  }
}

export function plannerModels() {
  return [process.env.AI_MODEL_PRIMARY, process.env.AI_MODEL_FALLBACK].filter(
    (model): model is string => Boolean(model),
  );
}

type ChatParams = { messages: ChatMessage[]; jsonSchema: unknown; signal: AbortSignal };

const BUSY = "The AI is busy right now. Wait a minute and try again.";

async function post(params: ChatParams, models: string[], apiKey: string, stream: boolean) {
  try {
    return await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://github.com/hanvee/noma-atlas",
        "X-Title": "Noma Atlas",
      },
      body: JSON.stringify({
        models,
        stream,
        messages: params.messages,
        response_format: { type: "json_schema", json_schema: params.jsonSchema },
        provider: { require_parameters: true },
      }),
      signal: params.signal,
    });
  } catch {
    throw new ModelError("The AI didn’t answer in time. Try again.", "upstream");
  }
}

async function send(params: ChatParams, stream: boolean): Promise<Response> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const models = plannerModels();
  if (!apiKey || models.length === 0) {
    throw new ModelError(
      "The trip planner is not configured. Set OPENROUTER_API_KEY and AI_MODEL_PRIMARY in .env.local.",
      "config",
    );
  }

  let response = await post(params, models, apiKey, stream);
  // The first model was busy and the fallback has no credit: give the first one another moment.
  for (const wait of [2500, 6000]) {
    if (response.status !== 402 && response.status !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, wait));
    if (params.signal.aborted) break;
    response = await post(params, models.slice(0, 1), apiKey, stream);
  }

  if (response.ok) return response;
  if (response.status === 429 || response.status === 402) {
    console.warn(`OpenRouter refused with status ${response.status}`);
    throw new ModelError(BUSY, "rate-limit");
  }
  if (response.status === 401 || response.status === 403) {
    throw new ModelError(
      "OpenRouter rejected the API key. Check OPENROUTER_API_KEY in .env.local.",
      "config",
    );
  }
  throw new ModelError("The AI service had a problem. Try again.", "upstream");
}

export async function chatJson(params: ChatParams): Promise<string> {
  const response = await send(params, false);
  const body = (await response.json().catch(() => null)) as {
    error?: { code?: number };
    choices?: Array<{ message?: { content?: string | null } }>;
  } | null;
  if (body?.error?.code === 429) throw new ModelError(BUSY, "rate-limit");
  const content = body?.choices?.[0]?.message?.content;
  if (!content) throw new ModelError("The AI service had a problem. Try again.", "upstream");
  return content;
}

const FIRST_WORDS_MS = 40_000;
const NEXT_WORDS_MS = 20_000;

/**
 * The answer in pieces, as the AI writes it. A model that stays silent is given up on,
 * and asked once more if it hadn't written anything yet.
 */
export async function* chatStream(params: ChatParams): AsyncGenerator<string> {
  for (let attempt = 0; ; attempt += 1) {
    const silence = new AbortController();
    let timer = setTimeout(() => silence.abort(), FIRST_WORDS_MS);
    let started = false;
    try {
      const signal = AbortSignal.any([params.signal, silence.signal]);
      for await (const text of readStream({ ...params, signal })) {
        started = true;
        clearTimeout(timer);
        yield text;
        timer = setTimeout(() => silence.abort(), NEXT_WORDS_MS);
      }
      return;
    } catch (error) {
      if (started || attempt > 0 || !silence.signal.aborted || params.signal.aborted) throw error;
      console.warn("The AI stayed silent; asking again.");
    } finally {
      clearTimeout(timer);
    }
  }
}

async function* readStream(params: ChatParams): AsyncGenerator<string> {
  const response = await send(params, true);
  if (!response.body) return;
  let buffer = "";
  try {
    for await (const chunk of response.body.pipeThrough(
      new TextDecoderStream(),
    ) as unknown as AsyncIterable<string>) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const data = line.startsWith("data:") ? line.slice(5).trim() : "";
        if (!data || data === "[DONE]") continue;
        const event = JSON.parse(data) as {
          error?: { code?: number };
          choices?: Array<{ delta?: { content?: string | null } }>;
        };
        if (event.error) {
          throw event.error.code === 429
            ? new ModelError(BUSY, "rate-limit")
            : new ModelError("The AI service had a problem. Try again.", "upstream");
        }
        const text = event.choices?.[0]?.delta?.content;
        if (text) yield text;
      }
    }
  } catch (error) {
    if (error instanceof ModelError) throw error;
    throw new ModelError("The AI stopped answering. Try again.", "upstream");
  }
}
