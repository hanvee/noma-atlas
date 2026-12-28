"use client";

import { Fragment, useState, type CSSProperties } from "react";
import { Toy } from "@/components/toys/Toy";
import { baseOfDays } from "@/lib/plan/arrange";
import {
  arrivalLabel,
  dayLabel,
  formatCost,
  formatDuration,
  formatTime,
  sentence,
  travelMinutes,
} from "@/lib/plan/schedule";
import type { Stop } from "@/lib/plan/schema";
import { dayColor, plural, totalCost, tripName } from "@/lib/plan/trip";
import { ChangeBox } from "./ChangeBox";
import { DayTabs } from "./DayTabs";
import { LegButton, LegDialog, MapsLink, type Hop } from "./LegDialog";
import { PlayIcon } from "./icons";
import { PlaceLink } from "./PlaceLink";
import { SwapDialog } from "./SwapDialog";
import { usePlanner } from "./usePlanner";

export function TripStep({
  onPlay,
  onExport,
}: {
  onPlay: (day: number) => void;
  onExport: () => void;
}) {
  const { draft, visits, hot, setHot, day, setDay, go, calm } = usePlanner();
  const [swapping, setSwapping] = useState<Stop | null>(null);
  const [hop, setHop] = useState<Hop | null>(null);
  const { brief, bases } = draft;
  const stops = visits.flat().map((visit) => visit.stop);
  const cost = totalCost(stops);
  const unknown = stops.filter((stop) => stop.cost === null).length;
  const travel = visits.reduce((sum, list) => sum + travelMinutes(list), 0);
  const estimated = visits.flat().some((visit) => visit.leg?.estimated);
  const between = visits.flat().some((visit) => visit.leg?.minutes === null);
  const dayBases = baseOfDays(bases, brief.days);
  const step = Math.ceil(stops.length / 6);

  return (
    <>
      <div className="card0">
        <h1 tabIndex={-1}>
          {plural(brief.days, "day")} in {tripName(draft)}
        </h1>
        <div className="sum">
          <div>
            <b className="num">{stops.length}</b>
            <small className="mut">{stops.length === 1 ? "stop" : "stops"}</small>
          </div>
          <div>
            <b className="num">${cost}</b>
            <small className="mut">
              each{brief.budget ? `, of $${brief.budget}` : ", activities and food"}
            </small>
          </div>
          <div>
            <b className="num">{formatDuration(travel)}</b>
            <small className="mut">{estimated ? "travel, estimated" : "travel"}</small>
          </div>
        </div>
        {brief.budget !== null && cost > brief.budget && (
          <p className="warn">That is ${cost - brief.budget} over your activity budget.</p>
        )}
        <div className="parade" aria-hidden>
          {stops
            .filter((_, i) => i % step === 0)
            .slice(0, 6)
            .map((stop) => (
              <Toy key={stop.id} name={stop.toy} />
            ))}
        </div>
      </div>
      <div className="tools">
        <button type="button" className="btn sm" onClick={onExport}>
          Export PDF
        </button>
        <button type="button" className="lnk" onClick={() => go("days")}>
          Rearrange
        </button>
      </div>
      <DayTabs
        onPick={(next) => {
          setDay(day === next ? null : next);
          if (day !== next) {
            document
              .getElementById(`day-${next}`)
              ?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
          }
        }}
      />
      {visits.map((list, i) => {
        const facts = [
          bases.length > 1 && bases[dayBases[i]].name,
          dayLabel(brief.startDate, i),
          arrivalLabel(brief, i),
        ].filter(Boolean);
        return (
          <section
            key={i}
            id={`day-${i}`}
            className="trip"
            style={{ "--c": dayColor(i) } as CSSProperties}
          >
            <header>
              <h2>
                Day {i + 1} {facts.length > 0 && <small>{sentence(facts)}</small>}
              </h2>
              {list.length > 0 && (
                <button
                  type="button"
                  className="pl"
                  aria-label={`Play day ${i + 1} on the map`}
                  onClick={() => onPlay(i)}
                >
                  <PlayIcon />
                </button>
              )}
            </header>
            <ol style={{ marginTop: 10 }}>
              {list.map((visit, n) => {
                const { stop, leg, start, free } = visit;
                return (
                  <Fragment key={stop.id}>
                    {leg && (
                      <li className={`leg num ${leg.mode}`}>
                        <LegButton
                          hop={{ from: list[n - 1].stop, to: stop }}
                          leg={leg}
                          onOpen={setHop}
                        />
                        {(leg.mode === "transit" || leg.mode === "far") && (
                          <MapsLink from={list[n - 1].stop} to={stop} />
                        )}
                        {free > 45 && (
                          <span className="block">Free time until {formatTime(start)}</span>
                        )}
                      </li>
                    )}
                    <li
                      className={`s ${hot === stop.id ? "hot" : ""}`}
                      data-flip={stop.id}
                      data-place={stop.id}
                      onMouseEnter={() => setHot(stop.id)}
                      onFocus={() => setHot(stop.id)}
                    >
                      <span className="t">
                        <Toy name={stop.toy} />
                        <span className="n">{n + 1}</span>
                      </span>
                      <div>
                        <small className="mut num">
                          {formatTime(start)}, {formatDuration(stop.minutes)},{" "}
                          {formatCost(stop.cost)}
                        </small>
                        <b>{stop.name}</b>
                        <PlaceLink stop={stop} />
                      </div>
                      <button
                        type="button"
                        className="lnk sm"
                        aria-label={`Swap ${stop.name}`}
                        onClick={() => setSwapping(stop)}
                      >
                        Swap
                      </button>
                    </li>
                  </Fragment>
                );
              })}
              {!list.length && <li className="mut">A free day.</li>}
            </ol>
          </section>
        );
      })}
      <ChangeBox />
      <p className="sm mut" style={{ marginTop: 22 }}>
        Costs are AI estimates without stays or transport
        {unknown > 0 &&
          `, and ${plural(unknown, "stop")} ${unknown === 1 ? "has" : "have"} no estimate`}
        . Opening hours aren’t checked, so look them up before you go.
        {estimated && " Travel times are estimated from the distance."}
        {between && " Travel between cities isn’t counted."}
      </p>
      {hop && <LegDialog {...hop} onClose={() => setHop(null)} />}
      {swapping && <SwapDialog stop={swapping} onClose={() => setSwapping(null)} />}
    </>
  );
}
