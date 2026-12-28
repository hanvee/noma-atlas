"use client";

import { useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { arrange, capacities, fitBases, settle, type Arrangement } from "@/lib/plan/arrange";
import { emptyDraft, matchPlaces, saveDraft, withDestination, type Draft } from "@/lib/plan/draft";
import { dayStart, schedule, type Visit } from "@/lib/plan/schedule";
import type { Base, Brief, City, Leg, Stop, TravelMode } from "@/lib/plan/schema";
import { estimateLeg, legId, legKey, recommend } from "@/lib/plan/travel";
import { basesKey } from "@/lib/plan/trip";
import type { Place } from "@/lib/places";
import { fetchLegs, messageOf, streamCities, streamSuggestions } from "./api";
import { flip, isWide, useCalm, useWide } from "./motion";

export const STEPS = ["basics", "route", "places", "days", "trip"] as const;
export type Step = (typeof STEPS)[number];
export type Sheet = "peek" | "half" | "full";
type Toast = { id: number; text: string; undo: boolean };
type Task = { status: "idle" | "busy" | "failed"; message: string };
const CITIES = 8;
const MORE_CITIES = 5;
const IDLE: Task = { status: "idle", message: "" };

/** How many stops the whole trip holds. */
export const roomFor = (brief: Brief) => capacities(brief).reduce((sum, fits) => sum + fits, 0);

/** Suggest more than fits, so there is something to choose from. */
export const suggestionCount = (brief: Brief) =>
  Math.min(32, Math.max(12, Math.round(roomFor(brief) * 1.5)));

const isStep = (value: string | null): value is Step => STEPS.includes(value as Step);

function keptStops(draft: Draft) {
  return draft.stops.filter((stop) => draft.marks[stop.id] === "keep");
}

/** Gives every kept place a day, or updates the days after changes in earlier steps. */
function matchDays(draft: Draft): Draft {
  const kept = keptStops(draft);
  if (!draft.plan) return { ...draft, plan: arrange(kept, draft.brief, draft.bases) };
  const plan = settle(draft.plan, kept, draft.brief, draft.bases);
  return JSON.stringify(plan) === JSON.stringify(draft.plan) ? draft : { ...draft, plan };
}

export function usePlannerState(initial: Draft) {
  const params = useSearchParams();
  const calm = useCalm();
  const wide = useWide();
  const [draft, setDraft] = useState(() => {
    const step = params.get("step");
    const laterStep = step === "days" || step === "trip";
    return laterStep && keptStops(initial).length ? matchDays(initial) : initial;
  });
  const [hot, setHot] = useState<string | null>(null);
  const [day, setDay] = useState<number | null>(() =>
    params.get("step") === "days" && !isWide() ? 0 : null,
  );
  const [sheet, setSheet] = useState<Sheet>("half");
  const [toastState, setToast] = useState<Toast | null>(null);
  const [undo, setUndo] = useState<Pick<Draft, "plan" | "marks" | "stops" | "legModes"> | null>(
    null,
  );
  const [search, setSearch] = useState<Task & { goal: number; from: number }>({
    ...IDLE,
    goal: 0,
    from: 0,
  });
  const [legs, setLegs] = useState<ReadonlyMap<string, Leg>>(new Map());
  const [playing, setPlaying] = useState<{ text: string; time: number | null } | null>(null);
  const [cityTask, setCityTask] = useState<Task>(IDLE);
  const searching = useRef<AbortController | null>(null);
  const touring = useRef<AbortController | null>(null);
  const toastId = useRef(0);

  useEffect(() => saveDraft(draft), [draft]);

  const byId = useMemo(
    () => Object.fromEntries(draft.stops.map((stop) => [stop.id, stop])) as Record<string, Stop>,
    [draft.stops],
  );
  const kept = useMemo(() => keptStops(draft), [draft]);
  const planned = draft.plan?.days.some((list) => list.length) ?? false;

  const can = useCallback(
    (step: Step) =>
      step === "basics" ||
      (step === "route" && draft.area !== null) ||
      (step === "places" && draft.bases.length > 0) ||
      (step === "days" && draft.bases.length > 0 && kept.length > 0) ||
      (step === "trip" && kept.length > 0 && planned),
    [draft.area, draft.bases.length, kept.length, planned],
  );
  const asked = params.get("step");
  const wanted: Step = isStep(asked) ? asked : "basics";
  const step: Step = can(wanted)
    ? wanted
    : wanted === "basics"
      ? "basics"
      : (["places", "route", "basics"] as const).find(can)!;

  const days = useMemo(
    () => (draft.plan?.days ?? []).map((list) => list.map((id) => byId[id]).filter(Boolean)),
    [draft.plan, byId],
  );
  const { transport, arrival } = draft.brief;
  const { legModes } = draft;
  /** The traveller's own choice for a leg, otherwise the best way for their preference. */
  const modeFor = useCallback(
    (from: Stop, to: Stop) => legModes[legId(from, to)] ?? recommend(from, to, transport).mode,
    [legModes, transport],
  );
  const legFor = useCallback(
    (from: Stop, to: Stop) => {
      const mode = modeFor(from, to);
      return legs.get(legKey(from, to, mode)) ?? estimateLeg(from, to, mode);
    },
    [legs, modeFor],
  );
  const visits: Visit[][] = useMemo(
    () => days.map((list, day) => schedule(list, legFor, dayStart({ arrival }, day))),
    [days, legFor, arrival],
  );

  // Real routes replace the estimates once a day has stopped changing.
  useEffect(() => {
    if (step !== "days" && step !== "trip") return;
    const unknown = days.filter((list) =>
      list.some(
        (stop, i) => i > 0 && !legs.has(legKey(list[i - 1], stop, modeFor(list[i - 1], stop))),
      ),
    );
    if (!unknown.length) return;
    const timer = setTimeout(async () => {
      const results = await Promise.all(
        unknown.map(async (list) => {
          const some = list.slice(0, 20);
          const modes = list.slice(1).map((stop, i) => modeFor(list[i], stop));
          const found = await fetchLegs({
            points: some.map((s) => [s.lng, s.lat]),
            modes: modes.slice(0, some.length - 1),
          }).catch(() => []);
          return list
            .slice(1)
            .map(
              (stop, i) =>
                [
                  legKey(list[i], stop, modes[i]),
                  found[i] ?? estimateLeg(list[i], stop, modes[i]),
                ] as const,
            );
        }),
      );
      setLegs((known) => new Map([...known, ...results.flat()]));
    }, 600);
    return () => clearTimeout(timer);
  }, [days, legs, modeFor, step]);

  const change = useCallback((next: (draft: Draft) => Draft) => setDraft(next), []);

  const toast = useCallback((text: string, canUndo = false) => {
    toastId.current += 1;
    setToast({ id: toastId.current, text, undo: canUndo });
  }, []);
  useEffect(() => {
    if (!toastState) return;
    const timer = setTimeout(() => setToast(null), toastState.undo ? 9000 : 4500);
    return () => clearTimeout(timer);
  }, [toastState]);

  /** A change to the plan that slides into place and can be taken back. */
  const edit = useCallback(
    (text: string, next: (draft: Draft) => Draft) => {
      const { plan, marks, stops, legModes } = draft;
      flip(".stop:not(.drag), .trip .s", () => {
        setUndo({ plan, marks, stops, legModes });
        setDraft(next);
      });
      toast(text, true);
    },
    [draft, toast],
  );
  const setPlan = useCallback(
    (text: string, plan: Arrangement) => edit(text, (d) => ({ ...d, plan })),
    [edit],
  );
  /** Chooses how to travel one leg. Null goes back to the recommendation. */
  const setLegMode = useCallback(
    (from: Stop, to: Stop, mode: TravelMode | null) =>
      edit(`Travel to ${to.name} changed.`, (d) => {
        const next = { ...d.legModes };
        if (mode) next[legId(from, to)] = mode;
        else delete next[legId(from, to)];
        return { ...d, legModes: next };
      }),
    [edit],
  );
  const takeBack = useCallback(() => {
    if (!undo) return;
    flip(".stop, .trip .s", () => {
      setDraft((d) => ({ ...d, ...undo }));
      setUndo(null);
    });
    toast("Undone.");
  }, [toast, undo]);

  const updateBrief = useCallback((patch: Partial<Brief>) => {
    setDraft((d) => {
      const brief = { ...d.brief, ...patch };
      if (brief.days === d.brief.days) return { ...d, brief };
      const bases = d.bases.length ? fitBases(d.bases, brief.days) : d.bases;
      // With several cities, each day belongs to one of them, so the days are arranged again.
      return {
        ...d,
        brief,
        bases,
        plan: d.bases.length > 1 ? null : d.plan,
      };
    });
  }, []);

  const chooseDestination = useCallback((place: Place) => {
    touring.current?.abort();
    setCityTask(IDLE);
    setDraft((d) => withDestination(d, place));
  }, []);

  /** Changes the cities, their order or their days. Days are arranged again afterwards. */
  const setRoute = useCallback((bases: Base[], several?: boolean) => {
    flip(".stop:not(.drag)", () =>
      setDraft((d) => ({ ...d, bases, plan: null, several: several ?? d.several })),
    );
  }, []);

  const addCities = useCallback(
    (areaId: string, found: City[]) =>
      setDraft((d) =>
        d.area?.id !== areaId
          ? d
          : {
              ...d,
              cities: [
                ...d.cities,
                ...found.filter((city) => !d.cities.some((other) => other.id === city.id)),
              ].sort((a, b) => a.rank - b.rank),
            },
      ),
    [],
  );

  const findCities = useCallback(
    async (from: Draft) => {
      const { area, brief, cities } = from;
      if (!area) return;
      touring.current?.abort();
      const controller = new AbortController();
      touring.current = controller;
      setCityTask({ status: "busy", message: "" });
      const { name, country, countryCode } = area;
      try {
        await streamCities(
          {
            brief,
            area: { name, country, countryCode },
            count: cities.length ? MORE_CITIES : CITIES,
            exclude: cities.map((city) => city.name).slice(-60),
          },
          (city) =>
            addCities(area.id, [
              {
                ...city,
                rank: cities.length + city.rank,
                recommended: city.recommended && !cities.length,
              },
            ]),
          controller.signal,
        );
        if (!controller.signal.aborted) setCityTask(IDLE);
      } catch (error) {
        if (!controller.signal.aborted)
          setCityTask({ status: "failed", message: messageOf(error) });
      }
    },
    [addCities],
  );

  const findPlaces = useCallback(async (from: Draft, count: number) => {
    searching.current?.abort();
    const controller = new AbortController();
    searching.current = controller;
    setSearch({
      status: "busy",
      message: "",
      goal: from.stops.length + count,
      from: from.stops.length,
    });
    const key = basesKey(from.bases);
    try {
      await streamSuggestions(
        {
          brief: from.brief,
          bases: from.bases,
          count,
          exclude: from.stops.map((stop) => stop.name).slice(-120),
          liked: keptStops(from)
            .map((stop) => stop.name)
            .slice(0, 60),
        },
        (stop) =>
          setDraft((d) =>
            d.placesFor !== key || d.stops.some((other) => other.id === stop.id)
              ? d
              : { ...d, stops: [...d.stops, stop] },
          ),
        controller.signal,
      );
      if (!controller.signal.aborted) setSearch((s) => ({ ...s, ...IDLE, goal: 0 }));
    } catch (error) {
      if (controller.signal.aborted) return;
      setSearch((s) => ({ ...s, status: "failed", message: messageOf(error), goal: 0 }));
    }
  }, []);

  // First visit to Route, or a reload before any city was found.
  const needsCities = step === "route" && draft.cities.length === 0 && cityTask.status === "idle";
  useEffect(() => {
    if (!needsCities) return;
    const timer = setTimeout(() => void findCities(draft), 0);
    return () => clearTimeout(timer);
  }, [needsCities, draft, findCities]);

  // First visit to Places, or a reload before any place was found.
  const needsPlaces =
    step === "places" &&
    draft.stops.length === 0 &&
    search.status === "idle" &&
    draft.bases.length > 0;
  useEffect(() => {
    if (!needsPlaces) return;
    const timer = setTimeout(() => void findPlaces(draft, suggestionCount(draft.brief)), 0);
    return () => clearTimeout(timer);
  }, [needsPlaces, draft, findPlaces]);

  // The browser's Back and Forward buttons need the same preparation as the step buttons.
  useEffect(() => {
    const onPop = () => {
      const next = new URLSearchParams(window.location.search).get("step");
      setHot(null);
      setSheet("half");
      setPlaying(null);
      setDay(next === "days" && !isWide() ? 0 : null);
      if (next === "days" || next === "trip") {
        setDraft((d) => (keptStops(d).length ? matchDays(d) : d));
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = useCallback(
    (next: Step) => {
      setHot(null);
      setSheet("half");
      setToast(null);
      setPlaying(null);
      setDay(next === "days" && !isWide() ? 0 : null);
      if (next !== "basics" && next !== "route") {
        const placed = matchPlaces(draft);
        if (placed !== draft) {
          searching.current?.abort();
          setSearch({ ...IDLE, goal: 0, from: 0 });
        }
        setDraft(next === "places" ? placed : matchDays(placed));
      }
      window.history.pushState(null, "", `/plan?step=${next}`);
    },
    [draft],
  );

  const restart = useCallback(() => {
    searching.current?.abort();
    touring.current?.abort();
    setCityTask(IDLE);
    setSearch({ ...IDLE, goal: 0, from: 0 });
    setUndo(null);
    setDraft(emptyDraft());
  }, []);

  return {
    draft,
    step,
    can,
    go,
    wide,
    calm,
    change,
    edit,
    setPlan,
    setLegMode,
    takeBack,
    toast,
    toastState,
    byId,
    kept,
    days,
    visits,
    legFor,
    updateBrief,
    chooseDestination,
    setRoute,
    addCities,
    findCities,
    cityTask,
    search,
    findPlaces,
    restart,
    hot,
    setHot,
    day,
    setDay,
    sheet,
    setSheet,
    playing,
    setPlaying,
  };
}

export type Planner = ReturnType<typeof usePlannerState>;

const PlannerContext = createContext<Planner | null>(null);
export const PlannerProvider = PlannerContext.Provider;

export function usePlanner() {
  const planner = useContext(PlannerContext);
  if (!planner) throw new Error("usePlanner needs a PlannerProvider.");
  return planner;
}
