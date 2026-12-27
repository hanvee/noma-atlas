import "server-only";
import { z } from "zod";
import type { Place } from "@/lib/places";
import { PlaceSearchError, type PlaceQuery } from "./query";

const SEARCH_BOX_URL = "https://api.mapbox.com/search/searchbox/v1/forward";

const LAYER_TYPES = { country: "country", state: "region", city: "place" } as const;

const responseSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.object({
        mapbox_id: z.string(),
        name: z.string(),
        feature_type: z.string(),
        poi_category: z.array(z.string()).optional(),
        place_formatted: z.string().optional(),
        context: z
          .object({ country: z.object({ country_code: z.string().optional() }).optional() })
          .optional()
          .catch(undefined),
        bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
      }),
    }),
  ),
});

function kindOf(featureType: string): Place["kind"] {
  if (featureType === "country") return "country";
  if (featureType === "region") return "state";
  if (featureType === "place" || featureType === "locality") return "city";
  return "other";
}

export async function searchMapbox(
  { q, lang = "en", limit = 6, layers, near }: PlaceQuery,
  token: string,
): Promise<Place[]> {
  const url = new URL(SEARCH_BOX_URL);
  url.searchParams.set("q", q);
  url.searchParams.set("language", lang);
  url.searchParams.set("limit", String(Math.min(limit, 10)));
  url.searchParams.set("access_token", token);
  if (layers?.length) {
    url.searchParams.set("types", layers.map((layer) => LAYER_TYPES[layer]).join(","));
  }
  if (near) {
    url.searchParams.set("proximity", `${near.lng.toFixed(4)},${near.lat.toFixed(4)}`);
  }

  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  } catch {
    throw new PlaceSearchError("The place search service did not respond.", 504);
  }
  if (!response.ok) {
    throw new PlaceSearchError(
      "The place search service returned an error.",
      response.status === 429 ? 429 : 502,
    );
  }

  const parsed = responseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new PlaceSearchError("The place search service sent an unexpected response.", 502);
  }

  return parsed.data.features.map(({ geometry, properties: p }) => {
    const [lng, lat] = geometry.coordinates;
    const code = p.context?.country?.country_code;
    return {
      id: `mapbox:${p.mapbox_id}`,
      name: p.name,
      context: p.place_formatted ?? "",
      kind: kindOf(p.feature_type),
      countryCode: code?.length === 2 ? code.toUpperCase() : undefined,
      tag: p.poi_category?.[0]?.replaceAll(" ", "_"),
      lng,
      lat,
      bbox: p.bbox,
    };
  });
}
