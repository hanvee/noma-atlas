import { ModelError } from "@/lib/ai/openrouter";
import { generateItinerary } from "@/lib/ai/planner";
import { locateItinerary } from "@/lib/geo/locate-itinerary";
import { PlaceSearchError } from "@/lib/geo/search";
import { rateLimit } from "@/lib/rate-limit";
import { planRequestSchema, type PlanEvent } from "@/lib/trip";

export const maxDuration = 120;

const PLANS_PER_WINDOW = 10;
const WINDOW_MS = 10 * 60 * 1000;

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = planRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Describe the trip in 3 to 600 characters." },
      { status: 400 },
    );
  }

  const limit = rateLimit(clientKey(request), PLANS_PER_WINDOW, WINDOW_MS);
  if (!limit.ok) {
    return Response.json(
      {
        error: `That is a lot of trips in a short time. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minutes.`,
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const { prompt, current } = parsed.data;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: PlanEvent) =>
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));

      try {
        send({
          type: "status",
          message: current ? "Rewriting your itinerary" : "Writing your itinerary",
        });
        const { itinerary, model } = await generateItinerary(prompt, current);

        const stopCount = itinerary.days.reduce(
          (sum, day) => sum + day.activities.length,
          0,
        );
        send({ type: "status", message: `Finding ${stopCount} places on the map` });
        const locations = await locateItinerary(itinerary);

        send({ type: "trip", trip: { itinerary, locations, model } });
      } catch (error) {
        if (error instanceof ModelError || error instanceof PlaceSearchError) {
          send({ type: "error", message: error.message });
        } else {
          console.error("Plan request failed", error);
          send({ type: "error", message: "Something went wrong while planning. Try again." });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
