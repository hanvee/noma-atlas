import "server-only";
import type { z } from "zod";
import { ModelError } from "@/lib/ai/openrouter";
import { PlaceSearchError } from "@/lib/geo/search";
import { rateLimit } from "@/lib/rate-limit";

const WINDOW_MS = 10 * 60 * 1000;

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/** Limits one kind of request per visitor. Returns the refusal, or null when allowed. */
export function tooMany(request: Request, kind: string, perWindow: number) {
  const limit = rateLimit(`${kind}:${clientKey(request)}`, perWindow, WINDOW_MS);
  if (limit.ok) return null;
  const minutes = Math.ceil(limit.retryAfterSeconds / 60);
  return Response.json(
    {
      error: `That’s a lot of requests. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
    },
    { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
  );
}

export async function readBody<T extends z.ZodType>(request: Request, schema: T) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  return parsed.success
    ? { data: parsed.data as z.output<T>, refusal: null }
    : {
        data: null,
        refusal: Response.json(
          { error: "Something in the trip couldn’t be read." },
          { status: 400 },
        ),
      };
}

/** A message that is safe to show, whatever went wrong. */
export function describeError(error: unknown): { message: string; status: number } {
  if (error instanceof PlaceSearchError) return { message: error.message, status: error.status };
  if (error instanceof ModelError) {
    return {
      message: error.message,
      status: { config: 503, "rate-limit": 429, upstream: 502 }[error.kind],
    };
  }
  console.error("Request failed", error);
  return { message: "Something went wrong. Try again.", status: 500 };
}

export function errorResponse(error: unknown) {
  const { message, status } = describeError(error);
  return Response.json({ error: message }, { status });
}
