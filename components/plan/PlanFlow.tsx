"use client";

import dynamic from "next/dynamic";
import NextLink from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { Toy } from "@/components/toys/Toy";
import type { Draft } from "@/lib/plan/draft";
import { curve } from "@/lib/plan/lines";
import { formatCost, formatDuration, formatTime } from "@/lib/plan/schedule";
import { cityChoices } from "@/lib/plan/route";
import { dayColor, listNames, plural, shortTravelLabel, tripText } from "@/lib/plan/trip";
import { BasicsStep } from "./BasicsStep";
import { DaysStep } from "./DaysStep";
import { Dialog } from "./Dialog";
import { FrameIcon, PlayIcon, StopIcon } from "./icons";
import { ExportDialog } from "./ExportDialog";
import { MotionButton } from "./MotionButton";
import { confetti, enter } from "./motion";
import { PlaceLink } from "./PlaceLink";
import { PlacesStep } from "./PlacesStep";
import { RouteStep } from "./RouteStep";
import type { MapHandle, MapPin, MapRoute } from "./PlannerMap";
import { TripStep } from "./TripStep";
import {
  PlannerProvider,
  STEPS,
  roomFor,
  usePlannerState,
  type Planner,
  type Sheet,
  type Step,
} from "./usePlanner";

const PlannerMap = dynamic(() => import("./PlannerMap"), { ssr: false });
const NAMES: Record<Step, string> = {
  basics: "Basics",
  route: "Route",
  places: "Places",
  days: "Days",
  trip: "Trip",
};
const BAR = 76;

function StepNav({ planner }: { planner: Planner }) {
  const { draft, step, can, go, calm } = planner;
  // Choosing cities is only a step for trips to a country or region.
  const steps = STEPS.filter((name) => name !== "route" || draft.area);
  return (
    <header className="nav">
      <NextLink href="/" aria-label="Noma Atlas home">
        <Toy name="balloon" />
        <span className="wideonly">Noma Atlas</span>
      </NextLink>
      <nav className="steps" aria-label="Planning steps">
        {steps.map((name, i) => (
          <button
            key={name}
            type="button"
            disabled={!can(name)}
            aria-current={name === step ? "step" : undefined}
            className={i < steps.indexOf(step) ? "done" : ""}
            aria-label={`Step ${i + 1}, ${NAMES[name]}`}
            onClick={() => name !== step && go(name)}
          >
            <i>{i + 1}</i>
            <span>{NAMES[name]}</span>
          </button>
        ))}
      </nav>
      <MotionButton calm={calm} className="wideonly" />
    </header>
  );
}

function BottomBar({
  planner,
  onPlay,
  onExport,
}: {
  planner: Planner;
  onPlay: () => void;
  onExport: () => void;
}) {
  const { draft, step, can, go, kept, wide, playing } = planner;
  const { brief, bases } = draft;

  const had = draft.placesFor.split("|");
  const replaces =
    draft.stops.length > 0 && bases.some((base) => !had.includes(base.name))
      ? `This replaces your ${listNames(had)} places.`
      : "";

  if (step === "basics") {
    const area = draft.area;
    const hint = area
      ? `Next, choose your cities in ${area.name}.`
      : bases.length
        ? replaces || "Next, choose places you like."
        : "Choose where to go first.";
    return (
      <div className="bar" role="region" aria-label="Next step">
        <span className="grow hint mut">{hint}</span>
        <button
          type="button"
          className="btn"
          disabled={!area && !can("places")}
          onClick={() => go(area ? "route" : "places")}
        >
          {area ? "Choose cities" : "Find places"}
        </button>
      </div>
    );
  }

  if (step === "route") {
    const plan = bases.map((base) => `${base.name} ${plural(base.days, "day")}`).join(", ");
    return (
      <div className="bar" role="region" aria-label="Next step">
        <span className="grow hint">
          {plan ? (
            <b className="num block">{plan}</b>
          ) : (
            <span className="mut">Choose a city first.</span>
          )}
          {replaces && <span className="mut">{replaces}</span>}
        </span>
        <button
          type="button"
          className="btn"
          disabled={!can("places")}
          onClick={() => go("places")}
        >
          Find places
        </button>
      </div>
    );
  }

  if (step === "places") {
    const target = roomFor(brief);
    const fits =
      kept.length < target
        ? `, about ${target} fits`
        : kept.length === target
          ? ", just right"
          : ", extras wait";
    return (
      <div className="bar" role="region" aria-label="Next step">
        {kept.length > 0 && (
          <span className="stack" aria-hidden>
            {kept.slice(wide ? -6 : -3).map((stop) => (
              <Toy key={stop.id} name={stop.toy} />
            ))}
          </span>
        )}
        <div className="grow hint" aria-live="polite">
          <b className="num">{kept.length} kept</b>
          <span className="mut num">{fits}</span>
        </div>
        <button type="button" className="btn" disabled={!can("days")} onClick={() => go("days")}>
          Arrange days
        </button>
      </div>
    );
  }

  const progress = playing && (
    <span className="grow hint" aria-live="polite">
      <b className="block">{playing.text}</b>
      <span className="mut num">
        {playing.time === null ? "On the way" : formatTime(playing.time)}
      </span>
    </span>
  );
  if (step === "days") {
    const spare = draft.plan?.spare.length ?? 0;
    return (
      <div className="bar" role="region" aria-label="Next step">
        {progress || (
          <span className="grow hint mut">
            {spare ? `${spare} not scheduled` : "Every place has a day"}
          </span>
        )}
        <button type="button" className="btn" disabled={!can("trip")} onClick={() => go("trip")}>
          See my trip
        </button>
      </div>
    );
  }
  return (
    <div className="bar" role="region" aria-label="Next step">
      {progress || <span className="grow hint mut">Saved in this browser</span>}
      {wide ? (
        <button type="button" className="btn" onClick={onExport}>
          Export PDF
        </button>
      ) : (
        <button type="button" className="btn" onClick={onPlay}>
          {playing ? "Stop" : "Play trip"}
        </button>
      )}
    </div>
  );
}

/** The pull-up list on phones and tablets. On wide screens it is a normal column. */
function useSheet(planner: Planner) {
  const { sheet, setSheet, wide } = planner;
  const flow = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(600);
  const [pull, setPull] = useState<number | null>(null);
  const grab = useRef<{ y: number; h: number; t: number; moved: boolean } | null>(null);
  const dragged = useRef(false);

  useLayoutEffect(() => {
    const node = flow.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setHeight(node.clientHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const size: Record<Sheet, number> = { peek: BAR + 96, half: height * 0.6, full: height - 6 };
  const now = pull ?? size[sheet];

  const handle = {
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      grab.current = { y: event.clientY, h: now, t: event.timeStamp, moved: false };
      dragged.current = false;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent) {
      const g = grab.current;
      if (!g) return;
      if (Math.abs(event.clientY - g.y) > 5) g.moved = true;
      if (g.moved) setPull(Math.max(150, Math.min(height - 6, g.h + g.y - event.clientY)));
    },
    onPointerUp(event: PointerEvent) {
      const g = grab.current;
      grab.current = null;
      setPull(null);
      if (!g?.moved) return;
      dragged.current = true;
      const speed = (g.y - event.clientY) / Math.max(1, event.timeStamp - g.t);
      const end = (g.h + g.y - event.clientY + Math.max(-110, Math.min(110, speed * 140))) / height;
      setSheet(end > 0.76 ? "full" : end < 0.4 ? "peek" : "half");
    },
    onPointerCancel() {
      grab.current = null;
      setPull(null);
    },
    onClick() {
      if (dragged.current) dragged.current = false;
      else setSheet(sheet === "full" ? "half" : "full");
    },
  };
  return {
    flow,
    handle,
    pulling: pull !== null,
    height: now,
    covered: wide ? 0 : Math.min(now, height * 0.62),
  };
}

export function PlanFlow({ initial, token }: { initial: Draft; token: string | undefined }) {
  const planner = usePlannerState(initial);
  const {
    draft,
    step,
    days,
    visits,
    legFor,
    day,
    setDay,
    hot,
    setHot,
    wide,
    calm,
    sheet,
    setSheet,
  } = planner;
  const { playing, setPlaying, toast, toastState, takeBack, kept } = planner;
  const [mapError, setMapError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [copyText, setCopyText] = useState("");
  const map = useRef<MapHandle>(null);
  const run = useRef(0);
  const last = useRef<Step | null>(null);
  const onMapStep = step !== "basics";
  const { flow, handle, pulling, height, covered } = useSheet(planner);

  // Each step starts at the top with its heading focused, so screen readers announce it.
  useEffect(() => {
    const from = last.current;
    last.current = step;
    if (from === step) return;
    window.scrollTo(0, 0);
    document.querySelector(".list")?.scrollTo(0, 0);
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
    enter(step === "basics" ? ".basics > *, .pack" : ".list > *");
    if (from === "days" && step === "trip") setTimeout(confetti, 350);
  }, [step]);

  const pins = useMemo((): MapPin[] => {
    const point = ({
      id,
      name,
      lng,
      lat,
      toy,
    }: Omit<MapPin, "label" | "color" | "badge" | "maybe">) => ({
      id,
      name,
      lng,
      lat,
      toy,
    });
    if (step === "route") {
      return cityChoices(draft.cities, draft.bases).map((city) => {
        const at = draft.bases.findIndex((base) => base.id === city.id);
        return {
          ...point(city),
          maybe: at < 0,
          color: at < 0 ? "#5d6878" : dayColor(at),
          badge: at < 0 ? "" : String(at + 1),
          label: at < 0 ? `Suggested: ${city.name}` : `City ${at + 1}: ${city.name}`,
        };
      });
    }
    if (step === "places") {
      return draft.stops
        .filter((stop) => draft.marks[stop.id] !== "skip")
        .map((stop) => {
          const isKept = draft.marks[stop.id] === "keep";
          return {
            ...point(stop),
            maybe: !isKept,
            color: isKept ? dayColor(0) : "#5d6878",
            badge: isKept ? "✓" : "",
            label: `${isKept ? "Kept" : "Suggested"}: ${stop.name}`,
          };
        });
    }
    const planned = days.flatMap((list, d) =>
      day !== null && day !== d
        ? []
        : list.map((stop, i) => ({
            ...point(stop),
            maybe: false,
            color: dayColor(d),
            badge: String(i + 1),
            label: `Day ${d + 1}, stop ${i + 1}: ${stop.name}`,
          })),
    );
    const placed = new Set(days.flat().map((stop) => stop.id));
    const spare =
      step === "days" && day === null
        ? kept
            .filter((stop) => !placed.has(stop.id))
            .map((stop) => ({
              ...point(stop),
              maybe: true,
              color: "#5d6878",
              badge: "",
              label: `Not scheduled: ${stop.name}`,
            }))
        : [];
    return [...planned, ...spare];
  }, [draft, step, days, day, kept]);

  const routes = useMemo((): MapRoute[] => {
    if (step === "places") return [];
    if (step === "route") {
      const { bases } = draft;
      if (bases.length < 2) return [];
      return [
        {
          day: 0,
          color: "#181d27",
          legs: bases.slice(1).map((base, i) => ({
            mode: "far",
            line: curve(bases[i], base, bases[i]),
            label: "",
            seconds: 1,
          })),
        },
      ];
    }
    return days.flatMap((list, d) => {
      if ((day !== null && day !== d) || list.length < 2) return [];
      const middle = {
        lng: list.reduce((sum, stop) => sum + stop.lng, 0) / list.length,
        lat: list.reduce((sum, stop) => sum + stop.lat, 0) / list.length,
      };
      return [
        {
          day: d,
          color: dayColor(d),
          legs: list.slice(1).map((stop, i) => {
            const leg = legFor(list[i], stop);
            return {
              mode: leg.mode,
              line: leg.line && leg.line.length > 1 ? leg.line : curve(list[i], stop, middle),
              label: shortTravelLabel(leg),
              seconds: Math.max(1, Math.min(2.6, leg.km * 0.4 + 0.6)),
            };
          }),
        },
      ];
    });
  }, [draft, days, day, legFor, step]);

  const stopPlay = useCallback(() => {
    run.current += 1;
    map.current?.stopTravel();
    setPlaying(null);
  }, [setPlaying]);

  async function play(only: number | null) {
    if (playing) {
      stopPlay();
      return;
    }
    const me = (run.current += 1);
    const alive = () => run.current === me;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const before = { day, sheet };
    const list = only === null ? days.flatMap((stops, i) => (stops.length ? [i] : [])) : [only];
    setPlaying({ text: "Starting", time: null });
    if (!wide) setSheet("peek");
    for (const d of list) {
      setDay(d);
      setHot(null);
      // Let the new day render before clearing its route.
      await wait(60);
      if (!alive()) return;
      map.current?.rewind(d);
      await wait(calm ? 200 : 1040);
      for (let i = 0; i < visits[d].length; i += 1) {
        if (!alive()) return;
        const { stop, leg, start } = visits[d][i];
        if (leg) {
          setHot(null);
          setPlaying({
            text: leg.minutes === null ? "To the next city" : shortTravelLabel(leg),
            time: null,
          });
          await map.current?.travel(d, i - 1);
          if (!alive()) return;
        }
        setHot(stop.id);
        setPlaying({ text: stop.name, time: start });
        if (wide) reveal(stop.id);
        await wait(1300);
      }
    }
    if (!alive()) return;
    stopPlay();
    setDay(before.day);
    setSheet(before.sheet);
    toast(list.length > 1 ? "That’s your whole trip." : `That’s day ${list[0] + 1}.`);
  }

  // Leaving the page or changing step ends the tour.
  useEffect(() => () => void (run.current += 1), [step]);
  useEffect(() => {
    if (!playing) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && stopPlay();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, stopPlay]);

  function reveal(id: string) {
    const card = document.querySelector(
      `.list [data-place="${CSS.escape(id)}"], .list [data-stop="${CSS.escape(id)}"]`,
    );
    card?.scrollIntoView({
      behavior: calm ? "auto" : "smooth",
      block: card.closest(".cards") && !wide ? "nearest" : "center",
      inline: "start",
    });
  }

  async function copy() {
    const text = tripText(draft, visits);
    try {
      await navigator.clipboard.writeText(text);
      toast("Trip copied as text.");
    } catch {
      setCopyText(text);
    }
  }

  const onRoute = step === "route";
  const planning = step === "days" || step === "trip";
  const { area } = draft;
  const center: { lng: number; lat: number } =
    onRoute && area
      ? { lng: area.lng ?? draft.cities[0]?.lng ?? 0, lat: area.lat ?? draft.cities[0]?.lat ?? 20 }
      : (draft.bases[0] ?? { lng: 0, lat: 20 });
  const loading = step === "places" && planner.search.status === "busy" && draft.stops.length > 0;
  const frame = [
    step,
    day,
    onRoute
      ? draft.cities.length
      : step === "places"
        ? loading
          ? "loading"
          : draft.stops.length
        : JSON.stringify(draft.plan?.days),
    playing ? "" : sheet === "peek" ? "peek" : "",
  ].join("|");
  const open = hot && !wide ? undefined : planner.byId[hot ?? ""];
  const openDay = days.findIndex((list) => list.some((stop) => stop.id === hot));
  const openVisit = visits[openDay]?.find((visit) => visit.stop.id === hot);
  const canPlay = planning && (day === null ? days.some((d) => d.length) : days[day]?.length > 0);

  return (
    <PlannerProvider value={planner}>
      <div className={calm ? "calm" : undefined}>
        <a className="skiplink" href="#main">
          Skip to content
        </a>
        <StepNav planner={planner} />
        <main id="main" tabIndex={-1}>
          {step === "basics" && <BasicsStep />}
          <div
            ref={flow}
            className={`flow ${pulling ? "drag" : ""}`}
            hidden={!onMapStep}
            data-s={sheet}
            data-step={step}
            data-all={planning && day === null ? "" : undefined}
            style={{ "--sh": `${height}px` } as CSSProperties}
          >
            <section className="mapw" aria-label="Trip map">
              {token && !mapError && onMapStep ? (
                <PlannerMap
                  ref={map}
                  token={token}
                  key={onRoute ? "country" : "city"}
                  country={onRoute}
                  center={center}
                  pins={pins}
                  routes={routes}
                  frame={frame}
                  hot={hot}
                  onHot={(id) => {
                    setHot(id);
                    if (sheet === "peek" && !playing) setSheet("half");
                    requestAnimationFrame(() => reveal(id));
                  }}
                  showLegLabels={planning && day !== null}
                  traveling={playing !== null}
                  grouping={!wide && (step === "places" || day === null)}
                  wide={wide}
                  calm={calm}
                  covered={covered}
                  onError={setMapError}
                />
              ) : (
                <div className="nomap">
                  <Toy name="mountain" />
                  <b>The map can’t load</b>
                  <p className="sm mut">
                    {mapError ||
                      "Add NEXT_PUBLIC_MAPBOX_TOKEN to .env.local and restart. Planning still works."}
                  </p>
                </div>
              )}
              <div className="haze" aria-hidden />
              {planning && days.length > 1 && (
                <div className="mapdays" role="group" aria-label="Show on map">
                  {[null, ...days.keys()].map((d) => (
                    <button
                      key={d ?? "all"}
                      type="button"
                      aria-pressed={day === d}
                      style={d === null ? undefined : ({ "--c": dayColor(d) } as CSSProperties)}
                      onClick={() => {
                        stopPlay();
                        setDay(d);
                      }}
                    >
                      {d === null ? "All days" : `Day ${d + 1}`}
                    </button>
                  ))}
                </div>
              )}
              <div className="ctl">
                <div className="row">
                  {canPlay && (
                    <button type="button" className="btn sm" onClick={() => play(day)}>
                      {playing ? <StopIcon /> : <PlayIcon size={13} />}
                      {playing ? "Stop" : `Play ${day === null ? "trip" : `day ${day + 1}`}`}
                    </button>
                  )}
                  <span className="zoom">
                    <button
                      type="button"
                      aria-label="Zoom in"
                      onClick={() => map.current?.zoom(0.8)}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      aria-label="Zoom out"
                      onClick={() => map.current?.zoom(-0.8)}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      aria-label={onRoute ? "Show every city" : "Show every stop"}
                      onClick={() => map.current?.fit()}
                    >
                      <FrameIcon />
                    </button>
                  </span>
                </div>
                {open && (
                  <div className="tip">
                    <Toy name={open.toy} />
                    <div>
                      <b>{open.name}</b>
                      <small className="mut block num">
                        {openVisit
                          ? `Day ${openDay + 1}, ${formatTime(openVisit.start)}`
                          : open.area}
                        , {formatDuration(open.minutes)}, {formatCost(open.cost)}
                      </small>
                      <PlaceLink stop={open} />
                    </div>
                  </div>
                )}
              </div>
            </section>
            <div className="sheet">
              <button
                type="button"
                className="grab"
                aria-expanded={sheet === "full"}
                aria-label={sheet === "full" ? "Shrink the list to see the map" : "Expand the list"}
                {...handle}
              >
                <i />
              </button>
              <section className="list" aria-label={NAMES[step]}>
                {step === "route" && <RouteStep />}
                {step === "places" && <PlacesStep />}
                {step === "days" && <DaysStep onPlay={play} />}
                {step === "trip" && <TripStep onPlay={play} onExport={() => setExporting(true)} />}
              </section>
            </div>
          </div>
        </main>
        <BottomBar
          planner={planner}
          onPlay={() => play(null)}
          onExport={() => setExporting(true)}
        />
        <div className="toast" role="status" hidden={!toastState}>
          {toastState && (
            <>
              <span>{toastState.text}</span>
              {toastState.undo ? (
                <button type="button" onClick={takeBack}>
                  Undo
                </button>
              ) : (
                <span />
              )}
            </>
          )}
        </div>
        {exporting && <ExportDialog onCopy={copy} onClose={() => setExporting(false)} />}
        {copyText && (
          <Dialog title="Copy your trip" onClose={() => setCopyText("")}>
            <p>Your browser didn’t allow copying. Select the text below instead.</p>
            <div className="paper">{copyText}</div>
            <button type="button" className="btn" onClick={() => setCopyText("")}>
              Done
            </button>
          </Dialog>
        )}
      </div>
    </PlannerProvider>
  );
}
