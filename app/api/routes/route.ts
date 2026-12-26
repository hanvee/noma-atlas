import { errorResponse, readBody, tooMany } from "@/lib/api";
import { routeLegs } from "@/lib/geo/routing";
import { routesRequestSchema } from "@/lib/plan/schema";

export async function POST(request: Request) {
  const { data, refusal } = await readBody(request, routesRequestSchema);
  if (refusal) return refusal;
  const limited = tooMany(request, "routes", 200);
  if (limited) return limited;
  try {
    return Response.json({ legs: await routeLegs(data.points) });
  } catch (error) {
    return errorResponse(error);
  }
}
