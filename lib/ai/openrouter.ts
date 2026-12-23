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

export async function chatJson(params: {
  messages: ChatMessage[];
  jsonSchema: unknown;
  signal?: AbortSignal;
}): Promise<{ content: string; model: string }> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const models = plannerModels();
  if (!apiKey || models.length === 0) {
    throw new ModelError(
      "The trip planner is not configured. Set OPENROUTER_API_KEY and AI_MODEL_PRIMARY in .env.local.",
      "config",
    );
  }

  let response: Response;
  try {
    response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://github.com/hanvee/noma-atlas",
        "X-Title": "Noma Atlas",
      },
      body: JSON.stringify({
        models,
        messages: params.messages,
        response_format: { type: "json_schema", json_schema: params.jsonSchema },
        provider: { require_parameters: true },
      }),
      signal: params.signal ?? AbortSignal.timeout(90_000),
    });
  } catch {
    throw new ModelError("The AI service did not respond in time.", "upstream");
  }

  const body = (await response.json().catch(() => null)) as {
    model?: string;
    error?: { message?: string };
    choices?: Array<{ message?: { content?: string | null } }>;
  } | null;

  if (response.status === 429) {
    throw new ModelError(
      "The AI models are busy right now. Wait a minute and try again.",
      "rate-limit",
    );
  }
  if (response.status === 401 || response.status === 403) {
    throw new ModelError(
      "OpenRouter rejected the API key. Check OPENROUTER_API_KEY in .env.local.",
      "config",
    );
  }
  if (response.status === 402) {
    throw new ModelError(
      "The OpenRouter account is out of credit for the fallback model.",
      "config",
    );
  }
  const content = body?.choices?.[0]?.message?.content;
  if (!response.ok || !content) {
    throw new ModelError("The AI service returned an error.", "upstream");
  }
  return { content, model: body?.model ?? models[0] };
}
