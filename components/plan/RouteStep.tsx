"use client";

import { Fragment, type KeyboardEvent } from "react";
import { SearchBox } from "@/components/map/SearchBox";
import { Toy } from "@/components/toys/Toy";
import {
  addCity,
  cityChoices,
  maxCities,
  moveCity,
  recommendRoute,
  removeCity,
  routeKm,
  shiftDay,
  shortestRoute,
} from "@/lib/plan/route";
import type { Area, Base, City } from "@/lib/plan/schema";
import { straightLineKm } from "@/lib/plan/travel";
import { dayColor, listNames, plural } from "@/lib/plan/trip";
import { countryOf, type Place } from "@/lib/places";
import { DayCount } from "./DatePicker";
import { GripIcon } from "./icons";
import { Journey } from "./Journey";
import { bounce } from "./motion";
import { usePlanner } from "./usePlanner";
import { useStopDrag } from "./useStopDrag";

/** A shorter order is only worth offering when it saves this much. */
const WORTH_KM = 40;

const linesFor = (area: Area, days: number) => [
  `Looking at the map of ${area.name}`,
  `Finding cities that fit ${plural(days, "day")}`,
  "Checking which ones are easy to travel between",
  "Thinking about where to start",
];

/** Kilometres in a straight line, rounded so they don't look more exact than they are. */
const roughKm = (from: Base, to: Base) => {
  const km = straightLineKm(from, to);
  return `${km < 30 ? Math.round(km) : Math.round(km / 10) * 10}\u00a0km`;
};

/** Which cities, in which order, and how long in each. Only for trips to a country or region. */
export function RouteStep() {
  const { draft, setRoute, addCities, findCities, cityTask, updateBrief, toast, hot, setHot } =
    usePlanner();
  const { brief, bases, area } = draft;
  const cities = cityChoices(draft.cities, bases);
  const { days } = brief;
  const most = maxCities(days);
  const several = most > 1 && (draft.several ?? bases.length > 1);
  const asked = most > 1 && draft.several === null && bases.length < 2;
  const wantsMany = most > 1 && draft.several !== false;
  const busy = cityTask.status === "busy";
  const toyOf = (id: string) => cities.find((city) => city.id === id)?.toy ?? "oldtown";

  const { dragging, target, start } = useStopDrag((id, { index }) => {
    if (index !== null) setRoute(moveCity(bases, id, index));
  });

  if (!area) return null;

  function choose(city: City) {
    if (bases.some((base) => base.id === city.id)) {
      setRoute(removeCity(bases, city.id, days));
    } else if (!wantsMany) {
      setRoute(addCity([], city, days));
    } else if (bases.length >= most) {
      toast(
        `${plural(days, "day")} fit up to ${plural(most, "city", "cities")}. Remove one first, or make the trip longer.`,
      );
    } else {
      setRoute(addCity(bases, city, days));
    }
  }

  function answer(wants: boolean) {
    // Going back to one city keeps the starting point.
    const kept = wants ? bases : bases.slice(0, 1).map((base) => ({ ...base, days }));
    setRoute(kept, wants);
  }

  function addOwn(place: Place) {
    const { id, name, countryCode, lng, lat } = place;
    const known = cities.find((city) => city.id === id || city.name === name);
    const city: City = known ?? {
      id,
      name,
      country: area!.country || countryOf(place),
      countryCode,
      days: Math.max(1, Math.round(days / most)),
      lng,
      lat,
      why: "You added this one.",
      toy: "oldtown",
      recommended: false,
      rank: cities.length,
    };
    if (!known) addCities(area!.id, [city]);
    if (!bases.some((base) => base.id === city.id)) choose(city);
  }

  function shift(base: Base, by: 1 | -1) {
    const next = shiftDay(bases, base.id, by);
    if (!next) return;
    setRoute(next.bases);
    toast(
      by > 0
        ? `${base.name} takes a day from ${next.other.name}.`
        : `${next.other.name} gets the extra day.`,
    );
  }

  function onArrow(event: KeyboardEvent, id: string, index: number) {
    const to = { ArrowUp: index - 1, ArrowDown: index + 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    if (to < 0 || to >= bases.length) return;
    setRoute(moveCity(bases, id, to));
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`.stop[data-stop="${CSS.escape(id)}"] .grip`)?.focus(),
    );
  }

  const shorter = shortestRoute(bases);
  const saved = routeKm(bases) - routeKm(shorter);
  const line = target ? (target.index ?? -1) : -1;
  const still = bases.filter((base) => base.id !== dragging);

  return (
    <>
      <h1 tabIndex={-1}>Your route in {area.name}</h1>
      <p className="lead">Choose where to stay. Next, we’ll find places to visit there.</p>

      {most > 1 && (
        <fieldset className="many">
          <legend>One city, or a few?</legend>
          <div className="pickt" style={{ "--n": 2 } as React.CSSProperties}>
            {[false, true].map((wants) => (
              <button
                key={String(wants)}
                type="button"
                className="sel"
                aria-pressed={!asked && several === wants}
                onClick={(event) => {
                  bounce(event.currentTarget.querySelector(".toy"));
                  answer(wants);
                }}
              >
                <Toy name={wants ? "train" : "oldtown"} />
                {wants ? "Visit a few cities" : "Stay in one city"}
                <small>
                  {wants ? `Up to ${most} in ${plural(days, "day")}` : "Unpack only once"}
                </small>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {several && (
        <section className="day cur tour" aria-labelledby="tour">
          <header>
            <h2 id="tour">Your cities</h2>
            <small className="mut">
              {bases.length > 1
                ? "The first one is your starting point. Drag to change the order."
                : bases.length
                  ? "This is your starting point. Add another city below."
                  : "Tap a city below to start your route, or let us recommend one."}
            </small>
          </header>
          <ol data-list={0}>
            {bases.map((base, i) => (
              <Fragment key={base.id}>
                {still[line]?.id === base.id && <li className="drop" aria-hidden />}
                <li
                  className={`stop ${dragging === base.id ? "drag" : ""}`}
                  data-stop={base.id}
                  data-flip={base.id}
                  style={{ "--c": dayColor(i) } as React.CSSProperties}
                  onPointerDown={(event) => start(base.id, event)}
                  onMouseEnter={() => !dragging && setHot(base.id)}
                >
                  <button
                    type="button"
                    className="grip"
                    aria-label={`Move ${base.name}, city ${i + 1} of ${bases.length}. Arrow up and down change the order.`}
                    onKeyDown={(event) => onArrow(event, base.id, i)}
                  >
                    <GripIcon />
                    <Toy name={toyOf(base.id)} />
                  </button>
                  <div>
                    <b>{base.name}</b>
                    <small className="num">
                      {i
                        ? `${roughKm(bases[i - 1], base)} from ${bases[i - 1].name}`
                        : "Start here"}
                    </small>
                  </div>
                  <div className="count" role="group" aria-label={`Days in ${base.name}`}>
                    <button
                      type="button"
                      aria-label={`One day less in ${base.name}`}
                      disabled={!shiftDay(bases, base.id, -1)}
                      onClick={() => shift(base, -1)}
                    >
                      −
                    </button>
                    <b className="num" aria-live="polite">
                      {plural(base.days, "day")}
                    </b>
                    <button
                      type="button"
                      aria-label={`One day more in ${base.name}`}
                      disabled={!shiftDay(bases, base.id, 1)}
                      onClick={() => shift(base, 1)}
                    >
                      +
                    </button>
                  </div>
                </li>
              </Fragment>
            ))}
            {!bases.length && <li className="empty">No cities yet</li>}
            {line >= still.length && <li className="drop" aria-hidden />}
          </ol>
          <footer>
            <span>Whole trip</span>
            <DayCount days={days} onDays={(next) => updateBrief({ days: next })} />
          </footer>
          {saved > WORTH_KM && (
            <button type="button" className="lnk sm" onClick={() => setRoute(shorter)}>
              Shorter order: {listNames(shorter.map((base) => base.name))}
            </button>
          )}
        </section>
      )}

      <section aria-labelledby="cities" className="cities">
        <h2 id="cities">{several ? "Cities to choose from" : "Choose a city"}</h2>
        <div className="own">
          <SearchBox
            id="own-city"
            label={`Add another city in ${area.country || area.name}`}
            country={{ name: area.country || area.name, code: area.countryCode }}
            placeholder={several ? "Add a city you have in mind" : "Type a city, or pick one below"}
            clearOnSelect
            onSelect={addOwn}
          />
        </div>
        <Journey
          active={busy}
          found={cities}
          goal={0}
          small={cities.length > 0}
          what="cities"
          lines={linesFor(area, days)}
          status={`Looking for cities in ${area.name}. This can take up to half a minute.`}
        />
        {cityTask.status === "failed" && (
          <p role="alert" className="warn">
            {cityTask.message}{" "}
            <button type="button" className="lnk" onClick={() => void findCities(draft)}>
              Try again
            </button>
          </p>
        )}
        {cities.length > 0 && (
          <>
            {!busy && (
              <button
                type="button"
                className="btn alt sm"
                onClick={() =>
                  setRoute(
                    recommendRoute(cities, days, wantsMany),
                    most > 1 ? wantsMany : undefined,
                  )
                }
              >
                {wantsMany ? "Recommend a route for me" : "Recommend a city for me"}
              </button>
            )}
            <div className="citycards">
              {cities.map((city) => {
                const at = bases.findIndex((base) => base.id === city.id);
                return (
                  <button
                    key={city.id}
                    type="button"
                    className={`sel ${hot === city.id ? "hot" : ""}`}
                    data-place={city.id}
                    aria-pressed={at >= 0}
                    onMouseEnter={() => setHot(city.id)}
                    onClick={(event) => {
                      bounce(event.currentTarget.querySelector(".toy"));
                      choose(city);
                    }}
                  >
                    <Toy name={city.toy} />
                    <span>
                      <b>{city.name}</b>
                      <small>{city.why}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            {!busy && (
              <button type="button" className="lnk" onClick={() => void findCities(draft)}>
                Show more cities
              </button>
            )}
          </>
        )}
      </section>
    </>
  );
}
