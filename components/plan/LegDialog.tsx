"use client";

import { Toy } from "@/components/toys/Toy";
import { formatDuration } from "@/lib/plan/schedule";
import type { Leg, Stop, TravelMode } from "@/lib/plan/schema";
import type { Toy as ToyName } from "@/lib/plan/toys";
import { estimateLeg, legId, recommend } from "@/lib/plan/travel";
import { googleMapsUrl, shortTravelLabel, travelLabel } from "@/lib/plan/trip";
import { Dialog } from "./Dialog";
import { usePlanner } from "./usePlanner";

export const MODE_TOYS: Record<Leg["mode"], ToyName> = {
  walk: "walker",
  transit: "train",
  drive: "car",
  far: "plane",
};
const OPTIONS: Array<[TravelMode, string]> = [
  ["walk", "Walk"],
  ["transit", "Public transport"],
  ["drive", "Taxi"],
];

export type Hop = { from: Stop; to: Stop };

export function MapsLink({ from, to }: Hop) {
  return (
    <a
      className="lnk sm maps"
      href={googleMapsUrl(from, to)}
      target="_blank"
      rel="noreferrer"
      aria-label={`Public transport from ${from.name} to ${to.name} in Google Maps, opens a new tab`}
    >
      Lines and times in Google Maps
    </a>
  );
}

/** The travel between two stops. Opens the choice of ways to get there. */
export function LegButton({
  hop,
  leg,
  short = false,
  onOpen,
}: {
  hop: Hop;
  leg: Leg;
  short?: boolean;
  onOpen: (hop: Hop) => void;
}) {
  const label = short ? shortTravelLabel(leg) : travelLabel(leg);
  if (leg.mode === "far") return <span className="legb">{label}</span>;
  return (
    <button
      type="button"
      className="legb"
      aria-label={`${travelLabel(leg)} from ${hop.from.name} to ${hop.to.name}. Change how you travel.`}
      onClick={() => onOpen(hop)}
    >
      <Toy name={MODE_TOYS[leg.mode]} />
      <span>{label}</span>
    </button>
  );
}

export function LegDialog({ from, to, onClose }: Hop & { onClose: () => void }) {
  const { draft, legFor, setLegMode } = usePlanner();
  const current = legFor(from, to);
  const best = recommend(from, to, draft.brief.transport);
  const chosen = draft.legModes[legId(from, to)];

  function choose(mode: TravelMode) {
    // Choosing the recommendation follows it again if the preference changes later.
    setLegMode(from, to, mode === best.mode ? null : mode);
    onClose();
  }

  return (
    <Dialog title={`Getting to ${to.name}`} onClose={onClose}>
      <p className="mut">From {from.name}.</p>
      {OPTIONS.map(([mode, name]) => {
        const leg = current.mode === mode ? current : estimateLeg(from, to, mode);
        return (
          <div key={mode} className={`opt way ${current.mode === mode ? "now" : ""}`}>
            <Toy name={MODE_TOYS[mode]} />
            <div>
              <b>{name}</b>
              {best.mode === mode && <span className="best">Recommended</span>}
              <small className="mut block num">
                {leg.estimated && "About "}
                {leg.minutes !== null && formatDuration(leg.minutes)}, {leg.km.toFixed(1)}&nbsp;km
              </small>
              {best.mode === mode && <small className="block">{best.reason}</small>}
              {mode === "transit" && <MapsLink from={from} to={to} />}
            </div>
            {current.mode === mode ? (
              <span className="sm mut">Chosen</span>
            ) : (
              <button
                type="button"
                className="btn sm"
                aria-label={`Choose ${name.toLowerCase()}`}
                onClick={() => choose(mode)}
              >
                Choose
              </button>
            )}
          </div>
        );
      })}
      <p className="sm mut" style={{ marginTop: 12 }}>
        Times are estimates from door to door. Google Maps shows departures for the moment you open
        it, not for your travel date.
      </p>
      <div className="tools">
        {chosen && (
          <button
            type="button"
            className="btn alt sm"
            onClick={() => {
              setLegMode(from, to, null);
              onClose();
            }}
          >
            Use recommended
          </button>
        )}
        <button type="button" className="lnk" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
