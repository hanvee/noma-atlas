"use client";

import { useId, useState } from "react";
import { Toy } from "@/components/toys/Toy";
import { capacities } from "@/lib/plan/arrange";
import { dayStart, formatTime } from "@/lib/plan/schedule";
import type { Brief } from "@/lib/plan/schema";
import { plural } from "@/lib/plan/trip";
import { Dialog } from "./Dialog";

const PARTS: Array<[string, number]> = [
  ["Morning", 6],
  ["Afternoon", 12],
  ["Evening", 18],
  ["Night", 0],
];
const MINUTES = ["00", "15", "30", "45"];
const two = (n: number) => String(n).padStart(2, "0");

/** What the arrival time does to day 1. */
function effect(brief: Brief) {
  if (!brief.arrival) return "Without a time, day 1 is a full day.";
  const [stops] = capacities(brief);
  return stops
    ? `Day 1 starts around ${formatTime(dayStart(brief, 0))}, with room for ${plural(stops, "stop")}.`
    : "That’s late, so day 1 stays free.";
}

type Props = { brief: Brief; onArrival: (arrival: string) => void };

/** Asks when the traveller reaches the city. */
export function TimePicker(props: Props) {
  const { arrival } = props.brief;
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <span className="lab" id={`${id}-label`}>
        What time do you arrive? <span className="opt1">Optional</span>
      </span>
      <button
        type="button"
        className="inp when"
        aria-haspopup="dialog"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-describedby={arrival ? `${id}-effect` : undefined}
        onClick={() => setOpen(true)}
      >
        <span id={`${id}-value`} className={arrival ? "num" : "none"}>
          {arrival || "Pick a time"}
        </span>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
          <path
            d="M12 7v5l3.5 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {arrival && (
        <small id={`${id}-effect`} className="mut block num" style={{ marginTop: 8 }}>
          {effect(props.brief)}
        </small>
      )}
      {open && (
        <Dialog title="When do you arrive?" className="cal clock" onClose={() => setOpen(false)}>
          <Clock {...props} onDone={() => setOpen(false)} />
        </Dialog>
      )}
    </>
  );
}

function Clock({ brief, onArrival, onDone }: Props & { onDone: () => void }) {
  const [hour, minute] = brief.arrival ? brief.arrival.split(":") : ["", "00"];
  return (
    <>
      <p className="mut">When your plane or train gets in.</p>
      {PARTS.map(([name, first]) => (
        <div key={name} className="hours" role="group" aria-label={name}>
          <small className="mut" aria-hidden>
            {name}
          </small>
          {Array.from({ length: 6 }, (_, i) => two(first + i)).map((value) => (
            <button
              key={value}
              type="button"
              className="num"
              aria-label={`${value} o’clock`}
              aria-pressed={value === hour}
              onClick={() => onArrival(`${value}:${minute}`)}
            >
              {value}
            </button>
          ))}
        </div>
      ))}
      <div className="hours mins" role="group" aria-label="Minutes">
        <small className="mut" aria-hidden>
          Minutes
        </small>
        {MINUTES.map((value) => (
          <button
            key={value}
            type="button"
            className="num"
            aria-label={`${value} minutes past`}
            aria-pressed={hour !== "" && value === minute}
            disabled={!hour}
            onClick={() => onArrival(`${hour}:${value}`)}
          >
            :{value}
          </button>
        ))}
      </div>
      <div className="calend">
        <Toy name="plane" />
        <div>
          <b className="num">{brief.arrival || "No time yet"}</b>
          <small className="mut num" role="status">
            {effect(brief)}
          </small>
        </div>
        {brief.arrival && (
          <button type="button" className="lnk" onClick={() => onArrival("")}>
            Clear
          </button>
        )}
        <button type="button" className="btn" onClick={onDone}>
          Done
        </button>
      </div>
    </>
  );
}
