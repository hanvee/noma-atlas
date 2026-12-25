"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import {
  dayColor,
  planEventSchema,
  stopKey,
  straightLineKm,
  type StopLocation,
  type Trip,
} from "@/lib/trip";

const EXAMPLES = [
  "Find me beautiful destinations in Japan for a 5-day trip with a budget of $700. I love architecture, technology, and unique experiences.",
  "Create a 3-day itinerary around Switzerland.",
  "I want a relaxing trip with beautiful nature.",
];

type RequestState =
  | { kind: "idle" }
  | { kind: "running"; message: string }
  | { kind: "error"; message: string; prompt: string };

type PlannerPanelProps = {
  id: string;
  open: boolean;
  trip: Trip | null;
  focusedStop: string | null;
  onTrip: (trip: Trip | null) => void;
  onFocusStop: (key: string) => void;
  onClose: () => void;
};

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

function formatKm(km: number) {
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

async function readPlan(
  response: Response,
  onStatus: (message: string) => void,
): Promise<Trip> {
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "The planner could not start. Try again.");
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buffer += value;
    const lines = buffer.split("\n");
    buffer = done ? "" : (lines.pop() ?? "");
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = planEventSchema.parse(JSON.parse(line));
      if (event.type === "status") onStatus(event.message);
      if (event.type === "error") throw new Error(event.message);
      if (event.type === "trip") return event.trip;
    }
    if (done) break;
  }
  throw new Error("The planner stopped before finishing. Try again.");
}

export function PlannerPanel({
  id,
  open,
  trip,
  focusedStop,
  onTrip,
  onFocusStop,
  onClose,
}: PlannerPanelProps) {
  const inputId = useId();
  const [prompt, setPrompt] = useState("");
  const [request, setRequest] = useState<RequestState>({ kind: "idle" });
  const controller = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const running = request.kind === "running";

  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    if (!focusedStop) return;
    listRef.current
      ?.querySelector(`[data-stop="${focusedStop}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [focusedStop]);

  async function submit(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3 || running) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setRequest({ kind: "running", message: "Sending your request" });
    try {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: trimmed, current: trip?.itinerary }),
        signal: abort.signal,
      });
      const next = await readPlan(response, (message) =>
        setRequest({ kind: "running", message }),
      );
      onTrip(next);
      setPrompt("");
      setRequest({ kind: "idle" });
    } catch (error) {
      if (abort.signal.aborted) return;
      setRequest({
        kind: "error",
        prompt: trimmed,
        message:
          error instanceof TypeError
            ? "Could not reach the planner. Check your connection."
            : error instanceof Error
              ? error.message
              : "Something went wrong while planning. Try again.",
      });
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(prompt);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit(prompt);
    }
  }

  const missing = trip
    ? trip.locations.flat().filter((location) => location === null).length
    : 0;

  return (
    <section
      id={id}
      aria-label="Trip planner"
      hidden={!open}
      className={`${open ? "flex" : "hidden"} pointer-events-auto absolute inset-x-3 bottom-3 z-20 max-h-[55dvh] flex-col overflow-hidden rounded-card bg-gallery-white shadow-subtle md:inset-x-auto md:top-24 md:bottom-auto md:left-6 md:max-h-[calc(100dvh-7.5rem)] md:w-[400px]`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-hairline-silver px-6 py-4">
        <h2 className="font-display text-product-nav-title font-semibold">Trip planner</h2>
        <div className="flex items-center gap-4">
          {trip && !running && (
            <button
              type="button"
              onClick={() => {
                onTrip(null);
                setRequest({ kind: "idle" });
              }}
              className="rounded-link text-body-small text-apple-blue hover:underline"
            >
              New trip
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trip planner"
            className="grid size-8 place-items-center rounded-full text-slate hover:bg-studio-mist hover:text-ink"
          >
            <svg aria-hidden viewBox="0 0 16 16" className="size-4">
              <path d="M3.5 3.5l9 9m0-9l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {trip ? (
          <TripDetails trip={trip} missing={missing} focusedStop={focusedStop} onFocusStop={onFocusStop} />
        ) : (
          <div className="px-6 py-5">
            <p className="text-body">
              Describe a trip in your own words. The AI writes the plan, then every
              place is looked up on the map before it gets a pin.
            </p>
            <p className="mt-5 text-body-small text-slate">Try one of these</p>
            <ul className="mt-2 flex flex-col gap-2">
              {EXAMPLES.map((example) => (
                <li key={example}>
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => {
                      setPrompt(example);
                      void submit(example);
                    }}
                    className="w-full rounded-[18px] bg-studio-mist px-4 py-3 text-left text-body-small text-ink hover:bg-control-gray disabled:opacity-50"
                  >
                    {example}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <form onSubmit={onSubmit} className="border-t border-hairline-silver px-4 pt-3 pb-4">
        {request.kind === "running" && (
          <p role="status" className="flex items-center gap-2 px-2 pb-3 text-body-small text-slate">
            <span aria-hidden className="size-2 animate-pulse rounded-full bg-launch-orange motion-reduce:animate-none" />
            {request.message}
          </p>
        )}
        {request.kind === "error" && (
          <div role="alert" className="flex items-start justify-between gap-4 px-2 pb-3">
            <p className="text-body-small">{request.message}</p>
            <button
              type="button"
              onClick={() => void submit(request.prompt)}
              className="shrink-0 rounded-link text-body-small text-apple-blue hover:underline"
            >
              Try again
            </button>
          </div>
        )}
        <label htmlFor={inputId} className="sr-only">
          {trip ? "Ask for a change to this trip" : "Describe your trip"}
        </label>
        <div className="flex items-end gap-2 rounded-[22px] bg-studio-mist p-2 focus-within:shadow-[0_0_0_2px_var(--color-apple-blue)]">
          <textarea
            id={inputId}
            rows={2}
            maxLength={600}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={
              trip ? "Swap the museum for something free" : "5 days in Japan under $700"
            }
            className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-3 py-2 text-body text-ink outline-none placeholder:text-slate"
          />
          <button
            type="submit"
            disabled={running || prompt.trim().length < 3}
            className="h-9 shrink-0 rounded-button bg-pricing-blue px-4 text-compact-control font-semibold text-gallery-white disabled:bg-control-gray disabled:text-slate"
          >
            {trip ? "Update" : "Plan"}
          </button>
        </div>
      </form>
    </section>
  );
}

function TripDetails({
  trip,
  missing,
  focusedStop,
  onFocusStop,
}: {
  trip: Trip;
  missing: number;
  focusedStop: string | null;
  onFocusStop: (key: string) => void;
}) {
  const { itinerary } = trip;

  return (
    <div className="px-6 py-5">
      <h3 className="font-display text-[24px] leading-[1.17] font-semibold">{itinerary.title}</h3>
      <p className="mt-2 text-body">{itinerary.summary}</p>
      <p className="mt-3 text-body-small text-slate">
        {itinerary.days.length} {itinerary.days.length === 1 ? "day" : "days"}, about{" "}
        <span className="font-semibold text-ink tabular-nums">
          {usd.format(itinerary.estimatedBudgetUsd)}
        </span>{" "}
        per person. Costs are AI estimates.
      </p>
      {missing > 0 && (
        <p className="mt-3 rounded-[14px] bg-studio-mist px-4 py-3 text-body-small">
          {missing === 1 ? "1 place" : `${missing} places`} could not be found on the map, so{" "}
          {missing === 1 ? "it has" : "they have"} no pin.
        </p>
      )}

      {itinerary.days.map((day, dayIndex) => {
        const stops = trip.locations[dayIndex] ?? [];
        const located = stops.filter((stop): stop is StopLocation => stop !== null);
        const dayKm = located
          .slice(1)
          .reduce((sum, stop, index) => sum + straightLineKm(located[index], stop), 0);
        let number = 0;
        let previous: StopLocation | null = null;

        return (
          <section key={day.day} className="mt-7" aria-labelledby={`day-${dayIndex}`}>
            <div className="flex items-baseline justify-between gap-3">
              <h4 id={`day-${dayIndex}`} className="min-w-0">
                <span
                  className="block text-compact-control font-semibold"
                  style={{ color: dayColor(dayIndex) }}
                >
                  Day {day.day}
                </span>
                <span className="block font-display text-[19px] leading-[1.25] font-semibold">
                  {day.title}
                </span>
              </h4>
              {located.length > 1 && (
                <span className="shrink-0 text-compact-control text-slate tabular-nums">
                  {formatKm(dayKm)}
                </span>
              )}
            </div>

            <ol className="mt-3 flex flex-col gap-1">
              {day.activities.map((activity, activityIndex) => {
                const stop = stops[activityIndex] ?? null;
                const key = stopKey(dayIndex, activityIndex);
                const leg = stop && previous ? straightLineKm(previous, stop) : null;
                if (stop) {
                  number += 1;
                  previous = stop;
                }
                const details = [
                  activity.startTime,
                  activity.place.name,
                  activity.estimatedCostUsd !== undefined
                    ? activity.estimatedCostUsd === 0
                      ? "Free"
                      : usd.format(activity.estimatedCostUsd)
                    : undefined,
                ].filter(Boolean);
                const content = (
                  <>
                    <span
                      aria-hidden
                      className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold tabular-nums"
                      style={
                        stop
                          ? { background: dayColor(dayIndex), color: "#fff" }
                          : { boxShadow: "inset 0 0 0 1.5px var(--color-hairline-silver)" }
                      }
                    >
                      {stop ? number : ""}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-body font-semibold">{activity.title}</span>
                      <span className="block text-body-small text-slate">
                        {details.join(" · ")}
                      </span>
                      {leg !== null && (
                        <span className="block text-compact-control text-steel tabular-nums">
                          {formatKm(leg)} from the last stop
                        </span>
                      )}
                      {!stop && (
                        <span className="block text-compact-control text-steel">
                          Not found on the map
                        </span>
                      )}
                    </span>
                  </>
                );

                return (
                  <li key={key} data-stop={key}>
                    {stop ? (
                      <button
                        type="button"
                        onClick={() => onFocusStop(key)}
                        aria-current={focusedStop === key ? "true" : undefined}
                        className={[
                          "-mx-3 flex w-[calc(100%+1.5rem)] gap-3 rounded-[14px] px-3 py-2 text-left hover:bg-studio-mist",
                          focusedStop === key ? "bg-studio-mist" : "",
                        ].join(" ")}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className="-mx-3 flex gap-3 px-3 py-2">{content}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}

      <p className="mt-7 text-compact-control text-steel">
        Distances are straight lines between stops, not road routes. Places from
        Photon (OpenStreetMap) or Mapbox. Written by {trip.model}.
      </p>
    </div>
  );
}
