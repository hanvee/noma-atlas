import { z } from "zod";
import type { Place } from "@/lib/places";

const PHOTON_URL = "https://photon.komoot.io/api/";
const USER_AGENT = "NomaAtlas/0.1 (+https://github.com/hanvee/noma-atlas)";

const querySchema = z.object({
  q: z.string().trim().min(2).max(120),
  lang: z.enum(["en", "de", "fr"]).default("en"),
});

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

function toPlace({ geometry, properties: p }: PhotonFeature): Place | null {
  if (!p.name) return null;
  const kind =
    p.type === "country" || p.type === "state" || p.type === "city"
      ? p.type
      : "other";
  const context = [kind === "state" ? undefined : p.state, p.country]
    .filter((part) => part && part !== p.name)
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

export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = querySchema.safeParse(params);
  if (!query.success) {
    return Response.json(
      { error: "Search needs 2 to 120 characters." },
      { status: 400 },
    );
  }

  const url = new URL(PHOTON_URL);
  url.searchParams.set("q", query.data.q);
  url.searchParams.set("lang", query.data.lang);
  url.searchParams.set("limit", "6");
  for (const layer of ["country", "state", "city"]) {
    url.searchParams.append("layer", layer);
  }

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    return Response.json(
      { error: "The place search service did not respond." },
      { status: 504 },
    );
  }

  if (!upstream.ok) {
    return Response.json(
      { error: "The place search service returned an error." },
      { status: upstream.status === 429 ? 429 : 502 },
    );
  }

  const parsed = photonSchema.safeParse(await upstream.json());
  if (!parsed.success) {
    return Response.json(
      { error: "The place search service sent an unexpected response." },
      { status: 502 },
    );
  }

  const places = parsed.data.features
    .map(toPlace)
    .filter((place): place is Place => place !== null);

  return Response.json(
    { places },
    {
      headers: {
        "Cache-Control":
          "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}
