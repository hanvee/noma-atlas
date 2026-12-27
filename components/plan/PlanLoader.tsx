"use client";

import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Toy } from "@/components/toys/Toy";
import { clearDraft, emptyDraft, loadDraft, type Draft } from "@/lib/plan/draft";
import { countryOf, placeSchema, type Place } from "@/lib/places";
import { messageOf, restoreDraft } from "./api";

const PlanFlow = dynamic(() => import("./PlanFlow").then((module) => module.PlanFlow), {
  ssr: false,
  loading: () => <Waiting text="Opening your planner" />,
});

function Waiting({ text }: { text: string }) {
  return (
    <main className="fail" style={{ paddingTop: "24vh" }}>
      <Toy name="suitcase" />
      <p className="lead" role="status">
        {text}
      </p>
    </main>
  );
}

/** A destination handed over by the globe, as JSON in the address. */
function placeFrom(value: string | null): Place | null {
  if (!value) return null;
  try {
    return placeSchema.safeParse(JSON.parse(value)).data ?? null;
  } catch {
    return null;
  }
}

function withDestination(draft: Draft, place: Place): Draft {
  const isCity = place.kind === "city" || place.kind === "other";
  const { id, name, countryCode, lng, lat } = place;
  const country = countryOf(place);
  return {
    ...draft,
    surprise: false,
    ideas: [],
    brief: { ...draft.brief, destination: name },
    bases: isCity ? [{ id, name, country, countryCode, days: draft.brief.days, lng, lat }] : [],
  };
}

type State = { key: number; draft: Draft } | { failed: string } | null;

/** Reads the saved trip in the browser, then opens the planner with it. */
export function PlanLoader({ token }: { token: string | undefined }) {
  const router = useRouter();
  const params = useSearchParams();
  const [state, setState] = useState<State>(null);
  const [attempt, setAttempt] = useState(0);
  const fresh = params.has("new");
  const to = params.get("to");
  // A hand-over from another page has to be read even if the planner is already open.
  const signal = fresh || to ? params.toString() : "";

  const opened = useRef(false);

  useEffect(() => {
    if (opened.current && !signal) return;
    let gone = false;
    const timer = setTimeout(async () => {
      if (fresh) clearDraft();
      const stored = loadDraft();
      try {
        let draft = stored ? await restoreDraft(stored) : emptyDraft();
        const place = placeFrom(to);
        if (place) draft = withDestination(draft, place);
        if (gone) return;
        opened.current = true;
        if (fresh || to) router.replace("/plan");
        setState({ key: Date.now(), draft });
      } catch (error) {
        if (!gone) setState({ failed: messageOf(error) });
      }
    }, 0);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
    // `signal` stands for `fresh` and `to`: it stays empty once they have been handled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, signal]);

  if (!state) return <Waiting text="Opening your planner" />;
  if ("failed" in state) {
    return (
      <main className="fail" style={{ paddingTop: "18vh" }}>
        <Toy name="rain" />
        <h1>Your trip is safe</h1>
        <p className="lead" role="alert">
          {state.failed} Your saved places couldn’t be put back on the map yet.
        </p>
        <div className="tools">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setState(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        </div>
      </main>
    );
  }
  return <PlanFlow key={state.key} initial={state.draft} token={token} />;
}
