"use client";

import { useEffect, useRef, useState } from "react";
import { Toy } from "@/components/toys/Toy";
import { applyChanges } from "@/lib/plan/changes";
import { formatCost } from "@/lib/plan/schedule";
import type { Stop } from "@/lib/plan/schema";
import { straightLineKm } from "@/lib/plan/travel";
import { messageOf, streamSuggestions } from "./api";
import { Dialog } from "./Dialog";
import { PlaceLink } from "./PlaceLink";
import { usePlanner } from "./usePlanner";

export function SwapDialog({ stop, onClose }: { stop: Stop; onClose: () => void }) {
  const { draft, edit } = usePlanner();
  const [found, setFound] = useState<Stop[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const asking = useRef<AbortController | null>(null);
  useEffect(() => () => asking.current?.abort(), []);

  const planned = new Set(draft.plan?.days.flat());
  const known = draft.stops
    .filter(
      (other) =>
        other.base === stop.base && !planned.has(other.id) && draft.marks[other.id] !== "skip",
    )
    .sort(
      (a, b) =>
        Number(a.category !== stop.category) - Number(b.category !== stop.category) ||
        straightLineKm(stop, a) - straightLineKm(stop, b),
    )
    .slice(0, 3);
  const options = [
    ...found.filter((s) => !planned.has(s.id) && !known.some((k) => k.id === s.id)),
    ...known,
  ];

  async function findMore() {
    asking.current?.abort();
    const controller = new AbortController();
    asking.current = controller;
    setBusy(true);
    setError("");
    try {
      await streamSuggestions(
        {
          brief: draft.brief,
          bases: draft.bases,
          count: 3,
          exclude: [...draft.stops, ...found].map((s) => s.name).slice(-120),
          near: {
            name: stop.name,
            category: stop.category,
            base: stop.base,
            lng: stop.lng,
            lat: stop.lat,
          },
        },
        (next) => setFound((list) => (list.some((s) => s.id === next.id) ? list : [...list, next])),
        controller.signal,
      );
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(messageOf(reason));
    }
    setBusy(false);
  }

  function choose(next: Stop) {
    edit(`${stop.name} swapped for ${next.name}.`, (d) => {
      if (!d.plan) return d;
      const byId = Object.fromEntries(d.stops.map((s) => [s.id, s]));
      const { plan } = applyChanges(d.plan, [{ type: "replace", id: stop.id, stop: next }], byId);
      return {
        ...d,
        plan,
        stops: byId[next.id] ? d.stops : [...d.stops, next],
        marks: { ...d.marks, [next.id]: "keep" },
      };
    });
    onClose();
  }

  return (
    <Dialog title={`Swap ${stop.name}`} onClose={onClose}>
      <p className="mut">Only this stop changes.</p>
      <div aria-live="polite">
        {options.map((option) => (
          <div key={option.id} className="opt">
            <Toy name={option.toy} />
            <div>
              <b>{option.name}</b>
              <small className="mut block">
                {formatCost(option.cost)}, {straightLineKm(stop, option).toFixed(1)}&nbsp;km away
              </small>
              {option.why && <small className="block">{option.why}</small>}
              <PlaceLink stop={option} />
            </div>
            <button
              type="button"
              className="btn sm"
              aria-label={`Choose ${option.name}`}
              onClick={() => choose(option)}
            >
              Choose
            </button>
          </div>
        ))}
        {!options.length && !busy && <p className="empty">Nothing left from your suggestions.</p>}
        {busy && (
          <p className="lead" role="status">
            Looking for something similar nearby
          </p>
        )}
      </div>
      {error && (
        <p className="warn" role="alert">
          {error}
        </p>
      )}
      <div className="tools">
        <button type="button" className="btn alt sm" disabled={busy} onClick={findMore}>
          Find others nearby
        </button>
        <button type="button" className="lnk" onClick={onClose}>
          Keep {stop.name}
        </button>
      </div>
    </Dialog>
  );
}
