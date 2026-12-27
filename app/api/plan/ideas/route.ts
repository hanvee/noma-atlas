import { askForIdeas } from "@/lib/ai/plan";
import { ModelError } from "@/lib/ai/openrouter";
import { errorResponse, readBody, tooMany } from "@/lib/api";
import { locateCity, mapLimit, outageGuard } from "@/lib/geo/locate";
import { fitBases } from "@/lib/plan/arrange";
import { ideasRequestSchema, type Idea } from "@/lib/plan/schema";

export const maxDuration = 120;

export async function POST(request: Request) {
  const { data, refusal } = await readBody(request, ideasRequestSchema);
  if (refusal) return refusal;
  const limited = tooMany(request, "ideas", 15);
  if (limited) return limited;

  try {
    const named = await askForIdeas(data.brief, request.signal);
    const guard = outageGuard();
    const located = await mapLimit(named, async (idea): Promise<Idea | null> => {
      const cities = fitBases(
        idea.cities
          .slice(0, 4)
          .map((city) => ({ ...city, days: Math.max(1, Math.round(city.days)) })),
        data.brief.days,
      );
      const bases = [];
      for (const city of cities) {
        const place = await guard(() => locateCity(city.name, city.country));
        if (!place) return null;
        const { id, lng, lat, countryCode } = place;
        const { name, country, days } = city;
        bases.push({ id, name, country, countryCode, days, lng, lat });
      }
      return { title: idea.title, pitch: idea.pitch, toy: idea.toy, bases };
    });
    const ideas = located.filter((idea) => idea !== null).slice(0, 3);
    if (!ideas.length) {
      throw new ModelError("None of the ideas could be found on the map. Try again.", "upstream");
    }
    return Response.json({ ideas });
  } catch (error) {
    return errorResponse(error);
  }
}
