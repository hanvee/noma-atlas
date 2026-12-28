import {
  changesResponseSchema,
  cityEventSchema,
  locateResponseSchema,
  photoResponseSchema,
  routesResponseSchema,
  suggestionEventSchema,
  type Area,
  type Brief,
  type City,
  type Base,
  type RoutesRequest,
  type Photo,
  type Stop,
  type SuggestionsRequest,
} from "@/lib/plan/schema";
import { asDraft, doubt, fillDraft, type Draft, type StoredDraft } from "@/lib/plan/draft";
import type { z } from "zod";

/** Carries a message that can be shown as it is. */
export class RequestError extends Error {}

const OFFLINE = "Can’t reach Noma Atlas. Check your connection and try again.";
const ODD = "Something came back that the app couldn’t read. Try again.";

async function post(path: string, body: unknown, signal?: AbortSignal) {
  let response: Response;
  try {
    response = await fetch(path, { method: "POST", body: JSON.stringify(body), signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new RequestError(OFFLINE);
  }
  if (!response.ok) {
    const answer = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new RequestError(answer?.error ?? "Something went wrong. Try again.");
  }
  return response;
}

async function read<T extends z.ZodType>(response: Response, schema: T): Promise<z.output<T>> {
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new RequestError(ODD);
  return parsed.data;
}

export const messageOf = (error: unknown) =>
  error instanceof RequestError ? error.message : "Something went wrong. Try again.";

export const fetchChanges = async (body: {
  request: string;
  brief: Brief;
  bases: Base[];
  days: Stop[][];
}) => read(await post("/api/plan/changes", body), changesResponseSchema);

export const fetchLegs = async (request: RoutesRequest) =>
  (await read(await post("/api/routes", request), routesResponseSchema)).legs;

type StreamEvent = { type: "done" } | { type: "error"; message: string } | { type: string };

/** Hands over each line of an answer as soon as it arrives. */
async function readEvents<T extends StreamEvent>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  onEvent: (event: T) => void,
  signal: AbortSignal,
) {
  const response = await post(path, body, signal);
  if (!response.body) throw new RequestError(ODD);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let finished = false;
  for (;;) {
    const { value, done } = await reader.read().catch((error: unknown) => {
      if (signal.aborted) throw error;
      throw new RequestError(OFFLINE);
    });
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines.filter(Boolean)) {
      const { data } = schema.safeParse(JSON.parse(line));
      if (!data) continue;
      if (data.type === "error" && "message" in data) throw new RequestError(data.message);
      if (data.type === "done") finished = true;
      else onEvent(data);
    }
  }
  if (!finished) throw new RequestError("The search stopped early. Try again.");
}

/** Calls `onStop` for every place as soon as it has been found on the map. */
export const streamSuggestions = (
  body: SuggestionsRequest,
  onStop: (stop: Stop) => void,
  signal: AbortSignal,
) =>
  readEvents(
    "/api/plan/suggestions",
    body,
    suggestionEventSchema,
    (event) => event.type === "stop" && onStop(event.stop),
    signal,
  );

/** Calls `onCity` for every city as soon as it has been found on the map. */
export const streamCities = (
  body: {
    brief: Brief;
    area: Pick<Area, "name" | "country" | "countryCode">;
    count: number;
    exclude: string[];
  },
  onCity: (city: City) => void,
  signal: AbortSignal,
) =>
  readEvents(
    "/api/plan/cities",
    body,
    cityEventSchema,
    (event) => event.type === "city" && onCity(event.city),
    signal,
  );

const photos = new Map<string, Promise<Photo | null>>();

export function fetchPhoto({ id, name, lng, lat }: Stop): Promise<Photo | null> {
  const known = photos.get(id);
  if (known) return known;
  const query = new URLSearchParams({ name, lng: String(lng), lat: String(lat) });
  const look = async (tries: number): Promise<Photo | null> => {
    const response = await fetch(`/api/photo?${query}`);
    if (response.status === 503 && tries > 0) {
      const wait = Number(response.headers.get("Retry-After")) || 5;
      await new Promise((done) => setTimeout(done, (wait + Math.random() * 4) * 1000));
      return look(tries - 1);
    }
    return photoResponseSchema.parse(await response.json()).photo;
  };
  const request = look(3).catch(() => null);
  photos.set(id, request);
  return request;
}

/** Turns a saved trip back into a usable one, looking up what couldn't be stored. */
export async function restoreDraft(saved: StoredDraft): Promise<Draft> {
  const stored = doubt(saved);
  const ready = asDraft(stored);
  if (ready) return ready;
  const points = await read(
    await post("/api/plan/locate", {
      bases: stored.bases.map(({ name, country, countryCode, lng, lat }) => ({
        name,
        country,
        countryCode,
        lng,
        lat,
      })),
      stops: stored.stops
        .filter((stop) => stop.lng === null)
        .slice(0, 80)
        .map(({ id, name, localName, base }) => ({ id, name, localName, base })),
    }),
    locateResponseSchema,
  );
  return fillDraft(stored, points);
}
