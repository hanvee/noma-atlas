"use client";

import { PauseIcon, ResumeIcon } from "./icons";
import { setCalm } from "./motion";

export function MotionButton({ calm, className = "" }: { calm: boolean; className?: string }) {
  return (
    <button
      type="button"
      className={`ic ${className}`}
      aria-pressed={calm}
      aria-label="Pause motion"
      title={calm ? "Motion is paused" : "Pause motion"}
      onClick={() => setCalm(!calm)}
    >
      {calm ? <ResumeIcon /> : <PauseIcon />}
    </button>
  );
}
