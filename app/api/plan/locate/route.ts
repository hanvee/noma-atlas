import { errorResponse, readBody, tooMany } from "@/lib/api";
import { countryCodeOf } from "@/lib/geo/country";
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
    const bases = await mapLimit(data.bases, async ({ lng, lat, ...city }) => {
      if (lng !== null && lat !== null) return { ...city, lng, lat };
      const found = await guard(() => locateCity(city.name, city.country));
      return found && { ...city, lng: found.lng, lat: found.lat };
    });
    const stops = await mapLimit(data.stops, async ({ id, name, localName, base }) => {
      const city = bases[base];
      const place = city && (await guard(() => locatePlace({ id, name, localName }, city)));
      return place && { id, lng: place.lng, lat: place.lat };
    });
    return Response.json({
      bases: bases.map(
        (base) =>
          base && {
            lng: base.lng,
            lat: base.lat,
            countryCode: base.countryCode ?? countryCodeOf(base.country || base.name),
          },
      ),
      stops: stops.filter((stop) => stop !== null),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
