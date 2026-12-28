import { z } from "zod";
import { PlaceSearchError, searchPlaces } from "@/lib/geo/search";
import { countryOf, isCity, withoutDoubles } from "@/lib/places";
import { straightLineKm } from "@/lib/plan/travel";

const LAYERS = ["country", "state", "city"] as const;
const SHOWN = 6;

const querySchema = z.object({
  q: z.string().trim().min(2).max(120),
  lang: z.enum(["en", "de", "fr"]).default("en"),
  /** "lng,lat" of a city: search for places around it instead of cities and countries. */
  near: z
    .string()
    .regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/)
    .transform((text) => {
      const [lng, lat] = text.split(",").map(Number);
      return { lng, lat };
    })
    .optional(),
  /** A country: only cities there. */
  country: z.string().trim().min(2).max(120).optional(),
  code: z.string().length(2).optional(),
});

const NEARBY_KM = 75;

export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = querySchema.safeParse(params);
  if (!query.success) {
    return Response.json({ error: "Search needs 2 to 120 characters." }, { status: 400 });
  }

  const { q, lang, near, country, code } = query.data;
  try {
    const result = await searchPlaces(
      near
        ? { q, lang, near, limit: 10 }
        : { q: country ? `${q}, ${country}` : q, lang, layers: [...LAYERS], limit: 10 },
    );
    const { source } = result;
    const places = near
      ? result.places.filter(
          (place) => place.kind === "other" && straightLineKm(place, near) <= NEARBY_KM,
        )
      : withoutDoubles(result.places).filter(
          (place) =>
            !country ||
            (isCity(place) &&
              (code && place.countryCode
                ? place.countryCode === code
                : countryOf(place) === country)),
        );
    return Response.json(
      { places: places.slice(0, SHOWN) },
      {
        headers: {
          "Cache-Control":
            source === "photon"
              ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
              : "no-store",
        },
      },
    );
  } catch (error) {
    if (error instanceof PlaceSearchError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
