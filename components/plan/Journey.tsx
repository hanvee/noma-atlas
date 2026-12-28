"use client";

import gsap from "gsap";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Toy } from "@/components/toys/Toy";
import type { Brief, Stop } from "@/lib/plan/schema";
import { canMove, useCalm } from "./motion";

/** Where the plane waits until there is real progress to show. */
const START = 0.14;
const LINE_MS = 3600;
const SLOW_MS = 20_000;

const ARC = 46;
/** The strip is too low for a full arc. */
const FLAT_ARC = 22;
/** A point on the route, in percent of the scene. */
const along = (t: number, arc: number) => ({
  x: 13 + 74 * t,
  y: 74 - arc * Math.sin(Math.PI * t),
});
const route = (arc: number) =>
  `M${Array.from({ length: 41 }, (_, i) => along(i / 40, arc))
    .map(({ x, y }) => `${x.toFixed(2)} ${y.toFixed(2)}`)
    .join("L")}`;
const ROUTES = { big: route(ARC), flat: route(FLAT_ARC) };

const LIKED: Record<Brief["likes"][number], string> = {
  Design: "good design",
  Food: "good food",
  Nature: "green places",
  History: "places with a past",
  Technology: "clever technology",
  "Quiet places": "quiet places",
  Nightlife: "somewhere for the evening",
};
const FOR: Record<Brief["who"], string> = {
  "Just me": "you",
  "Two of us": "the two of you",
  Family: "the whole family",
  Friends: "you and your friends",
};

/** What the search is doing, in the traveller's own terms. */
export function placeLines(brief: Brief, where: string) {
  return [
    ...brief.likes.map((like) => `Looking for ${LIKED[like]} in ${where}`),
    ...(brief.likes.length ? [] : [`Looking around ${where}`]),
    `Choosing places for a ${brief.pace.toLowerCase()} pace`,
    `Thinking about what suits ${FOR[brief.who]}`,
    "Checking that each place is on the map",
  ];
}

/**
 * A plane on its way while the AI works. It moves only when places have really been found.
 * Stays for the landing after `active` ends, then closes by itself.
 */
export function Journey({
  active,
  found = [],
  goal = 0,
  lines,
  status,
  small = false,
  what = "places",
}: {
  active: boolean;
  /** Places found by this search. */
  found?: Array<Pick<Stop, "id" | "toy">>;
  goal?: number;
  lines: string[];
  /** Said to screen readers. Should change only with real progress. */
  status: string;
  small?: boolean;
  /** What is being found, in the plural. */
  what?: string;
}) {
  const calm = useCalm();
  const [open, setOpen] = useState(active);
  if (active && !open) setOpen(true);
  const box = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const spot = useRef({ t: START });
  const [line, setLine] = useState(0);
  const [slow, setSlow] = useState(false);

  const strip = small || found.length > 0;
  const arc = strip ? FLAT_ARC : ARC;
  const progress = found.length && goal ? Math.min(1, found.length / goal) : 0;
  const goalT = active ? Math.max(START, progress * 0.94) : 1;

  useEffect(() => {
    if (!active) return;
    const talk = setInterval(() => setLine((n) => n + 1), LINE_MS);
    const late = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearInterval(talk);
      clearTimeout(late);
      setSlow(false);
      setLine(0);
    };
  }, [active]);

  useLayoutEffect(() => {
    const node = plane.current;
    if (!node) return;
    const place = () => {
      const { x, y } = along(spot.current.t, arc);
      node.style.left = `${x}%`;
      node.style.top = `${y}%`;
    };
    if (!canMove()) {
      spot.current.t = goalT;
      place();
      const timer = active ? undefined : setTimeout(() => setOpen(false), 0);
      return () => clearTimeout(timer);
    }
    place();
    const flight = gsap.timeline({
      onComplete: () => {
        if (!active) setOpen(false);
      },
    });
    flight.to(spot.current, {
      t: goalT,
      duration: active ? 1.4 : 0.9,
      ease: active ? "power2.out" : "power2.in",
      onUpdate: place,
    });
    if (!active && box.current) {
      flight.to(box.current, { height: 0, opacity: 0, margin: 0, duration: 0.35, delay: 0.35 });
    }
    return () => void flight.kill();
  }, [active, arc, goalT, open, calm]);

  function loop() {
    const toy = plane.current?.firstElementChild;
    if (!toy || !canMove()) return;
    gsap.fromTo(
      toy,
      { rotate: 0, y: 0 },
      { rotate: -360, duration: 0.95, ease: "power1.inOut", clearProps: "transform" },
    );
    gsap.to(toy, { y: -26, duration: 0.47, yoyo: true, repeat: 1, ease: "sine.out" });
  }

  if (!open) return null;
  const say = slow && !found.length ? "Still working. This can take up to a minute." : null;
  return (
    <div ref={box} className={`journey ${strip ? "strip" : ""}`}>
      <div className="air" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="drift" style={{ "--n": i } as CSSProperties}>
            <Toy name="cloud" />
          </span>
        ))}
        {!strip && <Toy name="balloon" className="bal" />}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d={strip ? ROUTES.flat : ROUTES.big} />
        </svg>
        <Toy name="suitcase" className="end" style={{ left: "11%", top: "78%" }} />
        <Toy name="mountain" className="end" style={{ left: "89%", top: "76%" }} />
        {found.map((stop, i) => {
          const { x, y } = along(((i + 1) / Math.max(goal, found.length)) * 0.94, arc);
          return (
            <Toy
              key={stop.id}
              name={stop.toy}
              className="got"
              style={{ left: `${x}%`, top: `${y}%` }}
            />
          );
        })}
        <div ref={plane} className="jet" onClick={loop}>
          <Toy name="plane" />
        </div>
      </div>
      <p className="talk" aria-hidden>
        <span key={say ?? (found.length ? "found" : line)}>
          {say ??
            (found.length
              ? goal
                ? `${found.length} of ${Math.max(goal, found.length)} ${what} found`
                : `${found.length} ${what} found`
              : lines[line % lines.length])}
        </span>
      </p>
      <p className="sr-only" role="status">
        {active ? (say ?? status) : ""}
      </p>
    </div>
  );
}
