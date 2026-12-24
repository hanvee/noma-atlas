"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Toy } from "@/components/toys/Toy";
import { arrange, capacity } from "@/lib/plan/arrange";
import type { Category } from "@/lib/plan/schema";
import { AddPlace } from "./AddPlace";
import { bounce, flip, fly } from "./motion";
import { PlaceCard } from "./PlaceCard";
import { suggestionCount, usePlanner } from "./usePlanner";

type Filter = "all" | Category | "kept" | "skipped";
const CATEGORIES: Array<[Category, string]> = [
  ["sight", "Sights"],
  ["food", "Food"],
  ["nature", "Nature"],
  ["design", "Design"],
  ["experience", "Experiences"],
];

export function PlacesStep() {
  const planner = usePlanner();
  const { draft, change, search, findPlaces, kept, hot, setHot, toast, wide, sheet } = planner;
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  const cards = useRef<HTMLDivElement>(null);
  const { stops, marks } = draft;
  const busy = search.status === "busy" || (stops.length === 0 && search.status === "idle");
  const firstRun = busy && search.goal <= suggestionCount(draft.brief);
  const skipped = stops.filter((stop) => marks[stop.id] === "skip").length;

  const shown = stops.filter((stop) => {
    const mark = marks[stop.id];
    if (filter === "skipped") return mark === "skip";
    if (filter === "kept") return mark === "keep";
    return mark !== "skip" && (filter === "all" || stop.category === filter);
  });

  const onKeep = useCallback(
    (id: string) => {
      const toy = document.querySelector<HTMLElement>(`[data-place="${CSS.escape(id)}"] .toy`);
      const from = toy?.getBoundingClientRect();
      const keeping = marks[id] !== "keep";
      change((d) => {
        const next = { ...d.marks };
        if (keeping) next[id] = "keep";
        else delete next[id];
        return { ...d, marks: next };
      });
      if (!keeping) return;
      requestAnimationFrame(() => {
        bounce(toy);
        fly(from, toy, document.querySelector<HTMLElement>(".stack .toy:last-child"));
      });
    },
    [change, marks],
  );
  const onSkip = useCallback(
    (id: string) => {
      const skipping = marks[id] !== "skip";
      flip(".card", () =>
        change((d) => {
          const next = { ...d.marks };
          if (skipping) next[id] = "skip";
          else delete next[id];
          return { ...d, marks: next };
        }),
      );
      if (skipping) toast("Skipped. Find it again under Skipped.");
    },
    [change, marks, toast],
  );

  // On phones the cards are a row to swipe; the map follows the card in front.
  useEffect(() => {
    const row = cards.current;
    if (!row || wide || sheet === "full") return;
    let timer: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const left = row.getBoundingClientRect().left + 60;
        const front = [...row.querySelectorAll<HTMLElement>("[data-place]")].find(
          (card) => card.getBoundingClientRect().right > left,
        );
        if (front) setHot(front.dataset.place!);
      }, 90);
    };
    row.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      row.removeEventListener("scroll", onScroll);
    };
  }, [wide, sheet, setHot]);

  function pickForMe() {
    const { days } = arrange(stops, draft.brief, draft.bases);
    // The list is in the AI's order of preference, so take a mix from the top of each city.
    const picked = new Set<string>();
    draft.bases.forEach((base, i) => {
      const local = stops.filter((stop) => stop.base === i);
      const room = Math.min(local.length, base.days * capacity(draft.brief.pace));
      const meals = local.filter((stop) => stop.category === "food").slice(0, Math.ceil(room / 4));
      const rest = local.filter((stop) => stop.category !== "food").slice(0, room - meals.length);
      [...meals, ...rest].forEach((stop) => picked.add(stop.id));
    });
    if (!picked.size) days.flat().forEach((id) => picked.add(id));
    change((d) => ({
      ...d,
      marks: { ...d.marks, ...Object.fromEntries([...picked].map((id) => [id, "keep" as const])) },
    }));
    toast(`${picked.size} places packed. Change any you like.`);
  }

  if (search.status === "failed" && stops.length === 0) {
    return (
      <div className="fail">
        <Toy name="rain" />
        <h1 tabIndex={-1}>No places yet</h1>
        <p className="lead" role="alert">
          {search.message} Your answers are saved.
        </p>
        <div className="tools">
          <button
            type="button"
            className="btn"
            onClick={() => findPlaces(draft, suggestionCount(draft.brief))}
          >
            Try again
          </button>
          <button type="button" className="btn alt" onClick={() => setAdding(true)}>
            Add a place
          </button>
        </div>
        {adding && <AddPlace onClose={() => setAdding(false)} />}
      </div>
    );
  }

  const filters: Array<[Filter, string]> = [
    ["all", "All"],
    ...CATEGORIES.filter(([key]) => stops.some((stop) => stop.category === key)),
    ...(kept.length ? [["kept", "Kept"] as [Filter, string]] : []),
    ...(skipped ? [["skipped", "Skipped"] as [Filter, string]] : []),
  ];
  const left = Math.max(1, search.goal - stops.length);

  return (
    <>
      <h1 tabIndex={-1}>Which would you enjoy?</h1>
      {busy && (
        <p className="lead" role="status">
          {stops.length === 0 ? (
            "Choosing places for you"
          ) : (
            <>
              Finding places on the map: <span className="num">{stops.length}</span>
              {search.goal > 0 && ` of ${search.goal}`}
            </>
          )}
        </p>
      )}
      {firstRun && (
        <div className="fly" aria-hidden>
          <Toy name="cloud" style={{ width: 70, left: "12%", top: 12 }} />
          <Toy name="cloud" style={{ width: 54, left: "52%", top: 4 }} />
          <Toy name="cloud" style={{ width: 80, left: "80%", top: 8 }} />
          <Toy name="plane" className="p" />
        </div>
      )}
      {stops.length > 0 && (
        <div className="tools filters" role="group" aria-label="Filter places">
          {filters.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="chip"
              aria-pressed={filter === key}
              onClick={() => {
                flip(".card", () => setFilter(key));
                if (cards.current) cards.current.scrollLeft = 0;
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {!busy && kept.length === 0 && (
        <div className="note">
          <Toy name="suitcase" />
          <p className="sm">
            Short on time? We’ll pack a good mix and you change what you don’t like.
          </p>
          <button type="button" className="btn sm" onClick={pickForMe}>
            Pick for me
          </button>
        </div>
      )}
      <div className="cards" ref={cards}>
        {shown.map((stop) => (
          <PlaceCard
            key={stop.id}
            stop={stop}
            mark={marks[stop.id]}
            hot={hot === stop.id}
            onKeep={onKeep}
            onSkip={onSkip}
            onHot={setHot}
          />
        ))}
        {busy &&
          filter === "all" &&
          Array.from({ length: Math.min(3, left) }, (_, i) => (
            <div key={i} className="sk" aria-hidden />
          ))}
      </div>
      {!busy && shown.length === 0 && (
        <p className="empty">Nothing here yet. Choose another filter.</p>
      )}
      {search.status === "failed" && (
        <p className="warn" role="alert">
          {search.message}
        </p>
      )}
      {stops.length > 0 && (
        <>
          <div className="tools">
            <button
              type="button"
              className="btn alt sm"
              disabled={busy}
              onClick={() => findPlaces(draft, 6)}
            >
              Suggest more
            </button>
            <button type="button" className="btn alt sm" onClick={() => setAdding(true)}>
              Add a place
            </button>
          </div>
          <p className="sm mut">Costs are AI estimates per person.</p>
        </>
      )}
      {adding && <AddPlace onClose={() => setAdding(false)} />}
    </>
  );
}
