import { cacheLife } from "next/cache";
import { z } from "zod";
import type { Place } from "@/lib/places";

const PHOTON_URL = "https://photon.komoot.io/api/";
const USER_AGENT = "NomaAtlas/0.1 (+https://github.com/hanvee/noma-atlas)";

const photonSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({
        coordinates: z.tuple([z.number(), z.number()]),
      }),
      properties: z.object({
        osm_type: z.string(),
        osm_id: z.number(),
        type: z.string().optional(),
        name: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        country: z.string().optional(),
        extent: z
          .tuple([z.number(), z.number(), z.number(), z.number()])
          .optional(),
      }),
    }),
  ),
});

type PhotonFeature = z.infer<typeof photonSchema>["features"][number];

export class PhotonError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type PhotonQuery = {
  q: string;
  lang?: "en" | "de" | "fr";
  limit?: number;
  layers?: Array<"country" | "state" | "city">;
  near?: { lng: number; lat: number };
};

function toPlace({ geometry, properties: p }: PhotonFeature): Place | null {
  if (!p.name) return null;
  const kind =
    p.type === "country" || p.type === "state" || p.type === "city"
      ? p.type
      : "other";
  const context = [
    kind === "other" ? p.city : undefined,
    kind === "state" ? undefined : p.state,
    p.country,
  ]
    .filter((part, index, parts) => part && part !== p.name && parts.indexOf(part) === index)
    .join(", ");
  const [lng, lat] = geometry.coordinates;
  return {
    id: `${p.osm_type}${p.osm_id}`,
    name: p.name,
    context,
    kind,
    lng,
    lat,
    bbox: p.extent && [p.extent[0], p.extent[3], p.extent[2], p.extent[1]],
  };
}

export async function searchPhoton(query: PhotonQuery): Promise<Place[]> {
  try {
    return await cachedSearch(query);
  } catch (error) {
    // Errors thrown inside a "use cache" scope lose their class on the way out.
    const status =
      typeof error === "object" && error && "status" in error && typeof error.status === "number"
        ? error.status
        : 502;
    throw new PhotonError(
      status === 504
        ? "The place search service did not respond."
        : "The place search service is unavailable right now.",
      status,
    );
  }
}

async function cachedSearch({
  q,
  lang = "en",
  limit = 6,
  layers,
  near,
}: PhotonQuery): Promise<Place[]> {
  "use cache";
  cacheLife("days");

  const url = new URL(PHOTON_URL);
  url.searchParams.set("q", q);
  url.searchParams.set("lang", lang);
  url.searchParams.set("limit", String(limit));
  for (const layer of layers ?? []) {
    url.searchParams.append("layer", layer);
  }
  if (near) {
    url.searchParams.set("lat", near.lat.toFixed(4));
    url.searchParams.set("lon", near.lng.toFixed(4));
  }

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    throw new PhotonError("The place search service did not respond.", 504);
  }

  if (!upstream.ok) {
    throw new PhotonError(
      "The place search service returned an error.",
      upstream.status === 429 ? 429 : 502,
    );
  }

  const parsed = photonSchema.safeParse(await upstream.json());
  if (!parsed.success) {
    throw new PhotonError(
      "The place search service sent an unexpected response.",
      502,
    );
  }

  return parsed.data.features
    .map(toPlace)
    .filter((place): place is Place => place !== null);
}
