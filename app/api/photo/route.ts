import { z } from "zod";
import { tooMany } from "@/lib/api";
import { findPhoto, photoPause } from "@/lib/geo/photos";

const querySchema = z.object({
  name: z.string().trim().min(2).max(160),
  lng: z.coerce.number().min(-180).max(180),
  lat: z.coerce.number().min(-90).max(90),
});

export async function GET(request: Request) {
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return Response.json({ error: "Name a place." }, { status: 400 });
  const limited = tooMany(request, "photo", 400);
  if (limited) return limited;

  try {
    const { name, lng, lat } = query.data;
    return Response.json(
      { photo: await findPhoto(name, lng, lat) },
      { headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" } },
    );
  } catch (error) {
    const pause = photoPause();
    if (pause > 0) {
      return Response.json(
        { photo: null },
        { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": String(pause) } },
      );
    }
    // A missing photo is never worth an error message; the toy is shown instead.
    console.warn("Photo lookup failed:", error instanceof Error ? error.message : error);
    return Response.json({ photo: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
