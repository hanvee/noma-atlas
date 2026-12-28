import { askForCities, type NamedCity } from "@/lib/ai/plan";
import { ModelError } from "@/lib/ai/openrouter";
import { describeError, readBody, tooMany } from "@/lib/api";
import { locateCity, LOOKUPS, outageGuard } from "@/lib/geo/locate";
import { countryOf } from "@/lib/places";
import { citiesRequestSchema, type City, type CityEvent } from "@/lib/plan/schema";

export const maxDuration = 120;

/** Suggests cities to stay in, sending each one as soon as it has been found on the map. */
export async function POST(request: Request) {
  const { data, refusal } = await readBody(request, citiesRequestSchema);
  if (refusal) return refusal;
  const limited = tooMany(request, "cities", 15);
  if (limited) return limited;

  const { brief, area, count, exclude } = data;
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal]);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: CityEvent) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      const guard = outageGuard();
      const seen = new Map<string, City>();
      const known = new Set(exclude.map((name) => name.toLowerCase()));

      async function look(named: NamedCity, rank: number) {
        if (signal.aborted || known.has(named.name.toLowerCase())) return;
        const place = await guard(() => locateCity(named.name, area.country));
        if (!place || seen.has(place.id)) return;
        if (area.countryCode && place.countryCode && place.countryCode !== area.countryCode) return;
        const { id, lng, lat, countryCode } = place;
        const country = area.country || countryOf(place);
        const city = { ...named, id, country, countryCode, lng, lat, rank };
        seen.set(id, city);
        send({ type: "city", city });
      }

      const running = new Set<Promise<void>>();
      try {
        let rank = 0;
        try {
          for await (const city of askForCities({ brief, area, count, exclude }, signal)) {
            const lookup = look(city, rank).finally(() => running.delete(lookup));
            rank += 1;
            running.add(lookup);
            if (running.size >= LOOKUPS) await Promise.race(running);
          }
          await Promise.all(running);
        } catch (error) {
          await Promise.allSettled(running);
          // A problem halfway still leaves enough to choose from.
          if (seen.size < 3) throw error;
        }
        if (!seen.size) {
          throw new ModelError(
            "None of the cities could be found on the map. Try again.",
            "upstream",
          );
        }
        send({ type: "done" });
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
