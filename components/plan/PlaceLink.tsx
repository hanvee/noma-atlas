"use client";

import type { Stop } from "@/lib/plan/schema";
import { googlePlaceUrl } from "@/lib/plan/trip";
import { usePlanner } from "./usePlanner";

export function PlaceLink({ stop }: { stop: Stop }) {
  const { bases } = usePlanner().draft;
  return (
    <a
      className="lnk sm maps"
      href={googlePlaceUrl(stop, bases)}
      target="_blank"
      rel="noreferrer"
      aria-label={`${stop.name} in Google Maps, opens a new tab`}
    >
      Google Maps
    </a>
  );
}
