"use client";

import { useState } from "react";
import { SearchBox } from "@/components/map/SearchBox";
import type { Stop } from "@/lib/plan/schema";
import { categoryForTag, toyForTag } from "@/lib/plan/toys";
import type { Place } from "@/lib/places";
import { Dialog } from "./Dialog";
import { usePlanner } from "./usePlanner";

export function AddPlace({ onClose }: { onClose: () => void }) {
  const { draft, change, toast, setHot } = usePlanner();
  const [base, setBase] = useState(0);
  const city = draft.bases[base] ?? draft.bases[0];

  function add(place: Place) {
    const stop: Stop = {
      id: place.id,
      name: place.name,
      area: place.context.split(",")[0] || city.name,
      base,
      category: categoryForTag(place.tag),
      toy: toyForTag(place.tag),
      when: "any",
      minutes: 60,
      cost: null,
      why: "You added this one.",
      lng: place.lng,
      lat: place.lat,
    };
    change((d) => ({
      ...d,
      stops: d.stops.some((other) => other.id === stop.id) ? d.stops : [stop, ...d.stops],
      marks: { ...d.marks, [stop.id]: "keep" },
    }));
    setHot(stop.id);
    toast(`${place.name} added.`);
    onClose();
  }

  return (
    <Dialog title="Add a place" onClose={onClose}>
      {draft.bases.length > 1 && (
        <div className="chips" role="group" aria-label="City" style={{ margin: "10px 0" }}>
          {draft.bases.map((item, i) => (
            <button
              key={item.name}
              type="button"
              className="chip"
              aria-pressed={i === base}
              onClick={() => setBase(i)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
      <SearchBox
        key={base}
        near={city}
        label={`Search for a place in ${city.name}`}
        placeholder={`Search in ${city.name}`}
        onSelect={add}
      />
      <button type="button" className="lnk" onClick={onClose}>
        Cancel
      </button>
    </Dialog>
  );
}
