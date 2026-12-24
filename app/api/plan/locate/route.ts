import { errorResponse, readBody, tooMany } from "@/lib/api";
import { locateCity, locatePlace, mapLimit, outageGuard } from "@/lib/geo/locate";
import { locateRequestSchema } from "@/lib/plan/schema";

export const maxDuration = 60;

/** Finds the places of a saved trip again when their coordinates weren't allowed to be stored. */
export async function POST(request: Request) {
  const { data, refusal } = await readBody(request, locateRequestSchema);
  if (refusal) return refusal;
  const limited = tooMany(request, "locate", 20);
  if (limited) return limited;

  try {
    const guard = outageGuard();
    const bases = await mapLimit(data.bases, async ({ name, country, lng, lat }) => {
      if (lng !== null && lat !== null) return { name, lng, lat };
      const city = await guard(() => locateCity(name, country));
      return city && { name, lng: city.lng, lat: city.lat };
    });
    const stops = await mapLimit(data.stops, async ({ id, name, base }) => {
      const city = bases[base];
      const place = city && (await guard(() => locatePlace({ name }, city)));
      return place && { id, lng: place.lng, lat: place.lat };
    });
    return Response.json({
      bases: bases.map((base) => base && { lng: base.lng, lat: base.lat }),
      stops: stops.filter((stop) => stop !== null),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
