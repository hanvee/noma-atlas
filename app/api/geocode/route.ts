import { z } from "zod";
import { PlaceSearchError, searchPlaces } from "@/lib/geo/search";

const querySchema = z.object({
  q: z.string().trim().min(2).max(120),
  lang: z.enum(["en", "de", "fr"]).default("en"),
});

export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const query = querySchema.safeParse(params);
  if (!query.success) {
    return Response.json(
      { error: "Search needs 2 to 120 characters." },
      { status: 400 },
    );
  }

  try {
    const { places, source } = await searchPlaces({
      q: query.data.q,
      lang: query.data.lang,
      layers: ["country", "state", "city"],
    });
    return Response.json(
      { places },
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
