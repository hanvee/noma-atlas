"use client";

import type { CSSProperties } from "react";
import { dayColor } from "@/lib/plan/trip";
import { usePlanner } from "./usePlanner";

export function DayTabs({
  target,
  onPick,
}: {
  /** The day a dragged stop is over. */
  target?: number | "spare" | null;
  onPick: (day: number) => void;
}) {
  const { days, day } = usePlanner();
  if (days.length < 2) return null;
  return (
    <div className="dtabs" role="group" aria-label="Choose a day">
      {days.map((_, i) => (
        <button
          key={i}
          type="button"
          data-tab={i}
          aria-pressed={day === i}
          className={target === i ? "hit" : ""}
          style={{ "--c": dayColor(i) } as CSSProperties}
          onClick={() => onPick(i)}
        >
          Day {i + 1}
        </button>
      ))}
    </div>
  );
}
