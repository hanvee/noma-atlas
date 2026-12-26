import { askForPlaces, type NamedPlace } from "@/lib/ai/plan";
import { ModelError } from "@/lib/ai/openrouter";
import { describeError, readBody, tooMany } from "@/lib/api";
import { LOOKUPS, outageGuard } from "@/lib/geo/locate";
import { shareByDays } from "@/lib/plan/arrange";
import { straightLineKm } from "@/lib/plan/travel";
import { findStop } from "@/lib/plan/find";
import { suggestionsRequestSchema, type Stop, type SuggestionEvent } from "@/lib/plan/schema";

export const maxDuration = 180;

/** Ask for a few more than needed, because some won't be found on the map. */
const EXTRA = 1.3;
const ENOUGH = 0.5;

export async function POST(request: Request) {
  const { data, refusal } = await readBody(request, suggestionsRequestSchema);
  if (refusal) return refusal;
  const limited = tooMany(request, "suggestions", 40);
  if (limited) return limited;

  const { brief, bases, count, exclude, liked, near } = data;
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal]);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: SuggestionEvent) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      const guard = outageGuard();
      const seen = new Map<string, Stop>();
      const names = [...exclude];
      let dropped = 0;
      // Every city needs enough places to fill its days, so none may use up another's share.
      const shares = near ? [] : shareByDays(bases, count);
      const missing = () =>
        shares.map((share, i) =>
          Math.max(0, share - [...seen.values()].filter((stop) => stop.base === i).length),
        );
      const isFull = (base: number) => missing()[base] === 0;
      /** One place under two names, such as a market hall and the food court inside it. */
      const isTwin = (stop: Stop) =>
        [...seen.values()].some(
          (other) => other.category === stop.category && straightLineKm(other, stop) < 0.04,
        );

      async function look(place: NamedPlace & { city: number }) {
        if (signal.aborted || seen.size >= count || isFull(place.city)) return;
        const stop = await guard(() => findStop(place, bases, near?.base ?? place.city));
        if (!stop) dropped += 1;
        else if (!seen.has(stop.id) && !isTwin(stop) && seen.size < count && !isFull(stop.base)) {
          seen.set(stop.id, stop);
          send({ type: "stop", stop });
        }
      }

      async function round(wanted: number) {
        const ask = {
          brief,
          bases,
          count: Math.ceil(wanted * EXTRA) + 1,
          shares: missing().map((share) => (share ? Math.ceil(share * EXTRA) : 0)),
          exclude: names,
          liked,
          near,
        };
        const enough = new AbortController();
        const running = new Set<Promise<void>>();
        const added: string[] = [];
        try {
          for await (const place of askForPlaces(ask, AbortSignal.any([signal, enough.signal]))) {
            added.push(place.name);
            const lookup = look(place).finally(() => running.delete(lookup));
            running.add(lookup);
            if (running.size >= LOOKUPS) await Promise.race(running);
            if (seen.size >= count) break;
          }
          await Promise.all(running);
        } finally {
          enough.abort();
          await Promise.allSettled(running);
          names.push(...added);
        }
      }

      try {
        // A problem halfway still leaves the places found so far.
        await round(count).catch((error: unknown) => {
          if (seen.size < count * ENOUGH) throw error;
        });
        const short = missing().some((left, i) => left > shares[i] * ENOUGH);
        if ((short || seen.size < count * ENOUGH) && !signal.aborted) {
          await round(count - seen.size).catch((error: unknown) => {
            if (!seen.size) throw error;
          });
        }
        if (!seen.size) {
          throw new ModelError(
            "None of the suggestions could be found on the map. Try again.",
            "upstream",
          );
        }
        send({ type: "done", found: seen.size, dropped });
      } catch (error) {
        if (!signal.aborted) send({ type: "error", message: describeError(error).message });
      } finally {
        if (!abort.signal.aborted) controller.close();
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
