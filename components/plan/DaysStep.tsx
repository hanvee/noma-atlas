"use client";

import { Fragment, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Toy } from "@/components/toys/Toy";
import {
  arrange,
  baseOfDays,
  bestPosition,
  capacities,
  capacity,
  moveStop,
} from "@/lib/plan/arrange";
import {
  arrivalLabel,
  dayLabel,
  formatCost,
  formatDuration,
  formatTime,
  isOverfull,
  sentence,
  travelMinutes,
  type Visit,
} from "@/lib/plan/schedule";
import type { Stop } from "@/lib/plan/schema";
import { dayColor, googlePlaceUrl } from "@/lib/plan/trip";
import { AddPlace } from "./AddPlace";
import { DayTabs } from "./DayTabs";
import { DotsIcon, GripIcon, PlayIcon } from "./icons";
import { LegButton, LegDialog, type Hop } from "./LegDialog";
import { enter } from "./motion";
import { usePlanner } from "./usePlanner";
import { useStopDrag, type DropTarget } from "./useStopDrag";

type Where = number | "spare";

export function DaysStep({ onPlay }: { onPlay: (day: number) => void }) {
  const planner = usePlanner();
  const { draft, visits, byId, setPlan, edit, day, setDay, setHot, wide, go } = planner;
  const { brief, bases } = draft;
  const plan = draft.plan ?? { days: [], spare: [] };
  const [adding, setAdding] = useState(false);
  const [hop, setHop] = useState<Hop | null>(null);
  const spare = plan.spare.map((id) => byId[id]).filter(Boolean);
  const dayBases = baseOfDays(bases, brief.days);
  const fits = capacities(brief);

  const { dragging, target, start } = useStopDrag((id, goal) => move(id, goal));

  function move(id: string, { day: to, index }: DropTarget) {
    const stop = byId[id];
    const place =
      index === null && to !== "spare"
        ? bestPosition(
            plan.days[to].filter((other) => other !== id).map((other) => byId[other]),
            stop,
          )
        : (index ?? undefined);
    setPlan(
      to === "spare" ? `${stop.name} set aside.` : `${stop.name} is on day ${to + 1}.`,
      moveStop(plan, id, to, place),
    );
    if (wide) setDay(null);
  }

  function onArrow(event: KeyboardEvent, id: string, from: Where, index: number) {
    const list = from === "spare" ? plan.spare : plan.days[from];
    const last = plan.days.length - 1;
    let goal: DropTarget | null = null;
    if (event.key === "ArrowUp" && index > 0) goal = { day: from, index: index - 1 };
    if (event.key === "ArrowDown" && index < list.length - 1)
      goal = { day: from, index: index + 1 };
    if (event.key === "ArrowRight" && (from === "spare" || from < last)) {
      goal = { day: from === "spare" ? 0 : from + 1, index: null };
    }
    if (event.key === "ArrowLeft" && from !== "spare" && from > 0)
      goal = { day: from - 1, index: null };
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    if (!goal) return;
    move(id, goal);
    if (!wide && goal.day !== "spare") setDay(goal.day);
    // The stop is a new element after changing days, so focus has to follow it.
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`.stop[data-stop="${CSS.escape(id)}"] .grip`)?.focus(),
    );
  }

  function remove(stop: Stop) {
    edit(`${stop.name} removed.`, (d) => {
      const marks = { ...d.marks };
      delete marks[stop.id];
      const without = (list: string[]) => list.filter((id) => id !== stop.id);
      return {
        ...d,
        marks,
        plan: d.plan && { days: d.plan.days.map(without), spare: without(d.plan.spare) },
      };
    });
  }

  const row = (stop: Stop, from: Where, index: number, visit?: Visit) => (
    <li
      className={`stop ${dragging === stop.id ? "drag" : ""}`}
      data-stop={stop.id}
      data-flip={stop.id}
      onPointerDown={(event) => start(stop.id, event)}
      onMouseEnter={() => !dragging && setHot(stop.id)}
      onFocus={() => setHot(stop.id)}
    >
      {visit?.leg && from !== "spare" && (
        <LegButton
          short
          hop={{ from: visits[from][index - 1].stop, to: stop }}
          leg={visit.leg}
          onOpen={setHop}
        />
      )}
      <button
        type="button"
        className="grip"
        aria-label={`Move ${stop.name}. Arrow up and down change the order, left and right change the day.`}
        onKeyDown={(event) => onArrow(event, stop.id, from, index)}
      >
        <GripIcon />
        <Toy name={stop.toy} />
      </button>
      <div>
        <b>{stop.name}</b>
        <small className="num">
          {visit
            ? `${formatTime(visit.start)}, ${formatDuration(stop.minutes)}`
            : `${formatDuration(stop.minutes)}, ${formatCost(stop.cost)}`}
        </small>
      </div>
      <label className="mv" title="Move to">
        <DotsIcon />
        <select
          aria-label={`Move ${stop.name} to`}
          value=""
          onChange={(event) => {
            const { value } = event.target;
            if (value === "maps") window.open(googlePlaceUrl(stop, bases), "_blank", "noopener");
            else if (value === "remove") remove(stop);
            else if (value)
              move(stop.id, { day: value === "spare" ? "spare" : Number(value), index: null });
          }}
        >
          <option value="">Move to</option>
          {plan.days.map(
            (_, i) => i !== from && <option key={i} value={i}>{`Day ${i + 1}`}</option>,
          )}
          {from !== "spare" && <option value="spare">Not scheduled</option>}
          <option value="maps">Open in Google Maps</option>
          <option value="remove">Remove from trip</option>
        </select>
      </label>
    </li>
  );

  const list = (rows: Array<{ stop: Stop; visit?: Visit }>, from: Where, empty: string | null) => {
    const line = target?.day === from && target.index !== null ? target.index : -1;
    const still = rows.filter(({ stop }) => stop.id !== dragging);
    return (
      <ol data-list={from}>
        {rows.map(({ stop, visit }, i) => (
          <Fragment key={stop.id}>
            {still[line]?.stop.id === stop.id && <li className="drop" aria-hidden />}
            {row(stop, from, i, visit)}
          </Fragment>
        ))}
        {line >= still.length && <li className="drop" aria-hidden />}
        {!rows.length && line < 0 && empty && <li className="empty">{empty}</li>}
      </ol>
    );
  };

  return (
    <>
      <h1 tabIndex={-1}>Shape your days</h1>
      <p className="lead">Nearby places are grouped. Drag a stop to move it.</p>
      <div className="tools">
        <button
          type="button"
          className="btn alt sm"
          onClick={() => setPlan("Days arranged by distance.", arrange(planner.kept, brief, bases))}
        >
          Arrange for me
        </button>
        <button type="button" className="btn alt sm" onClick={() => setAdding(true)}>
          Add a place
        </button>
        <button type="button" className="lnk" onClick={() => go("places")}>
          Back to places
        </button>
      </div>
      <DayTabs
        target={target?.index === null ? target.day : null}
        onPick={(next) => {
          setDay(next);
          requestAnimationFrame(() => enter(".day.cur .stop"));
        }}
      />
      <div className="days">
        {visits.map((visit, i) => {
          const travel = travelMinutes(visit);
          const facts = [
            bases.length > 1 && bases[dayBases[i]].name,
            dayLabel(brief.startDate, i),
            arrivalLabel(brief, i),
            visit.length && `${formatTime(visit[0].start)} to ${formatTime(visit.at(-1)!.end)}`,
            travel && `${formatDuration(travel)} travel`,
          ].filter(Boolean);
          return (
            <section
              key={i}
              className={`day ${i === (day ?? 0) ? "cur" : ""} ${target?.day === i ? "hit" : ""}`}
              style={{ "--c": dayColor(i) } as CSSProperties}
              aria-label={`Day ${i + 1}`}
            >
              <header>
                <h2>Day {i + 1}</h2>
                <small className="mut num">
                  {sentence([...facts, !visit.length && "free day"])}
                </small>
                {visit.length > 0 && (
                  <button
                    type="button"
                    className="pl"
                    aria-label={`Play day ${i + 1} on the map`}
                    onClick={() => onPlay(i)}
                  >
                    <PlayIcon />
                  </button>
                )}
                {isOverfull(visit, fits[i]) && (
                  <p className="warn">
                    {fits[i] < capacity(brief.pace)
                      ? `Full after arriving at ${brief.arrival}.`
                      : `Full for a ${brief.pace.toLowerCase()} pace.`}{" "}
                    Move a stop if it feels rushed.
                  </p>
                )}
              </header>
              {list(
                visit.map((v) => ({ stop: v.stop, visit: v })),
                i,
                "Drop a place here",
              )}
            </section>
          );
        })}
      </div>
      <section
        className={`tray ${target?.day === "spare" ? "hit" : ""}`}
        aria-label="Not scheduled"
      >
        <header>
          <h2>Not scheduled</h2>
          <p className="sm">
            {spare.length
              ? "Drag these into a day, or keep them as backups."
              : "Everything you kept has a day."}
          </p>
        </header>
        {list(
          spare.map((stop) => ({ stop })),
          "spare",
          null,
        )}
      </section>
      {hop && <LegDialog {...hop} onClose={() => setHop(null)} />}
      {adding && <AddPlace onClose={() => setAdding(false)} />}
    </>
  );
}
