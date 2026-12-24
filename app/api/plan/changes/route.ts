import { askForChanges, type NamedPlace } from "@/lib/ai/plan";
import { errorResponse, readBody, tooMany } from "@/lib/api";
import { mapLimit, outageGuard } from "@/lib/geo/locate";
import { baseOfDays } from "@/lib/plan/arrange";
import { applyChanges, ChangeError } from "@/lib/plan/changes";
import { findStop } from "@/lib/plan/find";
import { changesRequestSchema, type Change } from "@/lib/plan/schema";

export const maxDuration = 120;

export async function POST(request: Request) {
  const { data, refusal } = await readBody(request, changesRequestSchema);
  if (refusal) return refusal;
  const limited = tooMany(request, "changes", 30);
  if (limited) return limited;

  const { bases, days } = data;
  const dayBases = baseOfDays(bases, days.length);
  try {
    const { summary, changes } = await askForChanges({ ...data, dayBases }, request.signal);
    if (!changes.length) return Response.json({ summary, changes: [] });

    const guard = outageGuard();
    const used = new Set(days.flat().map((stop) => stop.id));
    const firstFound = async (places: NamedPlace[], day: number) => {
      for (const place of places.slice(0, 3)) {
        const stop = await guard(() => findStop(place, bases, dayBases[day]));
        if (stop && !used.has(stop.id)) {
          used.add(stop.id);
          return stop;
        }
      }
      return null;
    };

    const located = await mapLimit(changes, async (change): Promise<Change | null> => {
      if (change.type === "remove" || change.type === "move") return change;
      const stop = await firstFound(change.places, change.day);
      if (!stop) return null;
      return change.type === "add"
        ? { type: "add", day: change.day, stop }
        : { type: "replace", id: change.id, stop };
    });
    const usable = located.filter((change) => change !== null);
    if (!usable.length) {
      return Response.json(
        { error: "The new places couldn’t be found on the map. Try wording it differently." },
        { status: 422 },
      );
    }

    // Check that the changes fit together before anyone sees them.
    applyChanges(
      { days: days.map((day) => day.map((stop) => stop.id)), spare: [] },
      usable,
      Object.fromEntries(days.flat().map((stop) => [stop.id, stop])),
    );
    // The AI's sentence may mention a place that couldn't be found, so drop it in that case.
    return Response.json({
      summary: usable.length === changes.length ? summary : "",
      changes: usable,
    });
  } catch (error) {
    if (error instanceof ChangeError) {
      return Response.json(
        { error: "Those changes didn’t fit together. Try one change at a time." },
        { status: 422 },
      );
    }
    return errorResponse(error);
  }
}
