"use client";

import NextLink from "next/link";
import { useEffect, useState } from "react";
import { Toy } from "@/components/toys/Toy";
import { loadDraft } from "@/lib/plan/draft";
import { listNames, plural } from "@/lib/plan/trip";

type Saved = { name: string; days: number; kept: number; step: string };

/** Offers to go on with the trip saved in this browser. */
export function ResumeCard() {
  const [saved, setSaved] = useState<Saved | null>(null);

  // Runs again each time the page is shown, so the numbers are never old.
  useEffect(() => {
    const timer = setTimeout(() => {
      const draft = loadDraft();
      const kept = draft?.stops.filter((stop) => draft.marks[stop.id] === "keep").length ?? 0;
      setSaved(
        draft && kept
          ? {
              name: listNames(draft.placesFor.split("|")),
              days: draft.brief.days,
              kept,
              step: draft.plan?.days.some((day) => day.length) ? "trip" : "places",
            }
          : null,
      );
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  if (!saved) return null;
  return (
    <div className="resume">
      <Toy name="suitcase" />
      <div>
        <b>Continue your {saved.name} trip</b>
        <small className="mut block">
          {plural(saved.days, "day")}, {plural(saved.kept, "place")} kept
        </small>
      </div>
      <NextLink href={`/plan?step=${saved.step}`} className="btn sm">
        Continue
      </NextLink>
      <NextLink
        href="/plan?new=1"
        className="lnk sm"
        onClick={(event) => {
          if (
            !window.confirm(`Start over? This removes your ${saved.name} trip from this browser.`)
          ) {
            event.preventDefault();
          }
        }}
      >
        Start over
      </NextLink>
    </div>
  );
}
