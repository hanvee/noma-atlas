import { bestPosition, type Arrangement } from "./arrange";
import type { Change, Stop } from "./schema";

export class ChangeError extends Error {}

export type Applied = {
  plan: Arrangement;
  /** Stops the change brings in. */
  added: Stop[];
};

/**
 * Applies changes to a plan without touching anything they don't name.
 * An unknown stop or day is an error; it is never matched to something similar.
 */
export function applyChanges(
  plan: Arrangement,
  changes: Change[],
  stops: Record<string, Stop>,
): Applied {
  const days = plan.days.map((day) => [...day]);
  const spare = [...plan.spare];
  const added: Stop[] = [];
  const known: Record<string, Stop> = { ...stops };

  const locate = (id: string) => {
    const day = days.findIndex((list) => list.includes(id));
    if (day < 0) throw new ChangeError(`Stop ${id} is not in the plan.`);
    return { day, index: days[day].indexOf(id) };
  };
  const dayAt = (day: number) => {
    if (!days[day]) throw new ChangeError(`Day ${day + 1} does not exist.`);
    return days[day];
  };
  const bringIn = (stop: Stop) => {
    if (days.some((day) => day.includes(stop.id))) {
      throw new ChangeError(`${stop.name} is already in the plan.`);
    }
    const waiting = spare.indexOf(stop.id);
    if (waiting >= 0) spare.splice(waiting, 1);
    known[stop.id] = stop;
    added.push(stop);
  };
  const insert = (day: number, id: string) => {
    const list = dayAt(day);
    list.splice(
      bestPosition(
        list.map((other) => known[other]),
        known[id],
      ),
      0,
      id,
    );
  };

  for (const change of changes) {
    if (change.type === "remove") {
      const { day, index } = locate(change.id);
      days[day].splice(index, 1);
      spare.push(change.id);
    } else if (change.type === "move") {
      const { day, index } = locate(change.id);
      dayAt(change.day);
      days[day].splice(index, 1);
      insert(change.day, change.id);
    } else if (change.type === "replace") {
      const { day, index } = locate(change.id);
      bringIn(change.stop);
      days[day].splice(index, 1, change.stop.id);
      spare.push(change.id);
    } else {
      dayAt(change.day);
      bringIn(change.stop);
      insert(change.day, change.stop.id);
    }
  }
  return { plan: { days, spare }, added };
}
