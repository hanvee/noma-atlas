"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Toy } from "@/components/toys/Toy";
import {
  addDays,
  addMonths,
  longDate,
  monthOf,
  monthTitle,
  monthWeeks,
  rangeLabel,
  today,
  weekday,
  weekendStart,
} from "@/lib/plan/calendar";
import { MAX_DAYS } from "@/lib/plan/schema";
import { plural } from "@/lib/plan/trip";
import { Dialog } from "./Dialog";
import { useWide } from "./motion";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS_AHEAD = 24;

export function DayCount({ days, onDays }: { days: number; onDays: (days: number) => void }) {
  return (
    <div className="count">
      <button
        type="button"
        aria-label="One day fewer"
        disabled={days <= 1}
        onClick={() => onDays(days - 1)}
      >
        −
      </button>
      <b className="num" aria-live="polite">
        {plural(days, "day")}
      </b>
      <button
        type="button"
        aria-label="One day more"
        disabled={days >= MAX_DAYS}
        onClick={() => onDays(days + 1)}
      >
        +
      </button>
    </div>
  );
}

type Props = {
  start: string;
  days: number;
  onStart: (start: string) => void;
  onDays: (days: number) => void;
};

export function DatePicker(props: Props) {
  const { start, days } = props;
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const valueId = useId();
  return (
    <>
      <span className="lab" id={labelId}>
        Starting when? <span className="opt1">Optional</span>
      </span>
      <button
        type="button"
        className="inp when"
        aria-haspopup="dialog"
        aria-labelledby={`${labelId} ${valueId}`}
        onClick={() => setOpen(true)}
      >
        <span id={valueId} className={start ? "" : "none"}>
          {start ? rangeLabel(start, days) : "Pick a date"}
        </span>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
          <path
            d="M7 3v4M17 3v4M4 10h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open && (
        <Dialog title="When does it start?" className="cal" onClose={() => setOpen(false)}>
          <Calendar {...props} onDone={() => setOpen(false)} />
        </Dialog>
      )}
    </>
  );
}

function Calendar({ start, days, onStart, onDays, onDone }: Props & { onDone: () => void }) {
  const wide = useWide();
  const [now] = useState(today);
  const lastDay = addDays(`${monthOf(addMonths(now, MONTHS_AHEAD))}-01`, -1);
  // The one day that Tab reaches; the arrow keys move it.
  const [cursor, setCursor] = useState(start > now ? start : now);
  const [month, setMonth] = useState(monthOf(cursor));
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const months = wide ? [month, monthOf(addMonths(`${month}-01`, 1))] : [month];
  const end = start && addDays(start, days - 1);

  // Runs after the dialog has opened and moved focus to its first button.
  useEffect(() => {
    grid.current?.querySelector<HTMLElement>('[data-date][tabindex="0"]')?.focus();
  }, []);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-date="${cursor}"]`)?.focus();
  }, [cursor, month]);

  function show(date: string) {
    const target = date < now ? now : date > lastDay ? lastDay : date;
    setCursor(target);
    if (!months.includes(monthOf(target))) setMonth(monthOf(target));
  }

  function turn(by: number) {
    const next = monthOf(addMonths(`${month}-01`, by));
    setMonth(next);
    setCursor(next === monthOf(now) ? now : `${next}-01`);
  }

  function pick(date: string) {
    onStart(date);
    show(date);
  }

  function onKey(event: KeyboardEvent) {
    const steps: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => addDays(cursor, -weekday(cursor)),
      End: () => addDays(cursor, 6 - weekday(cursor)),
      PageUp: () => addMonths(cursor, -1),
      PageDown: () => addMonths(cursor, 1),
    };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    moved.current = true;
    show(step());
  }

  const shortcuts: Array<[string, string]> = [
    ["This weekend", weekendStart(now, days)],
    ["Next weekend", weekendStart(now, days, 1)],
    ["Not sure yet", ""],
  ];

  return (
    <>
      <div className="chips">
        {shortcuts.map(([label, date]) => (
          <button
            key={label}
            type="button"
            className="chip"
            aria-pressed={start === date}
            onClick={() => (date ? pick(date) : onStart(""))}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="months" ref={grid} onKeyDown={onKey}>
        <button
          type="button"
          className="turn"
          aria-label="Earlier month"
          disabled={month <= monthOf(now)}
          onClick={() => turn(-1)}
        >
          ‹
        </button>
        <button
          type="button"
          className="turn next"
          aria-label="Later month"
          disabled={months.at(-1)! >= monthOf(lastDay)}
          onClick={() => turn(1)}
        >
          ›
        </button>
        {months.map((name) => (
          <section key={name}>
            <h3 id={`month-${name}`} aria-live="polite">
              {monthTitle(name)}
            </h3>
            <table role="grid" aria-labelledby={`month-${name}`}>
              <thead>
                <tr>
                  {WEEKDAYS.map((label) => (
                    <th key={label} scope="col" abbr={label}>
                      {label.slice(0, 2)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {monthWeeks(name).map((week, w) => (
                  <tr key={w}>
                    {week.map((date, d) => {
                      if (!date) return <td key={d} />;
                      const inTrip = Boolean(start) && date >= start && date <= end;
                      const edge = date === start ? "from" : date === end ? "to" : "";
                      return (
                        <td
                          key={d}
                          className={inTrip ? `in ${edge} ${days === 1 ? "to" : ""}` : ""}
                          aria-selected={inTrip}
                        >
                          <button
                            type="button"
                            data-date={date}
                            tabIndex={date === cursor ? 0 : -1}
                            disabled={date < now}
                            aria-current={date === now ? "date" : undefined}
                            aria-label={`${longDate(date)}${date === start ? ", first day of your trip" : ""}`}
                            onClick={() => pick(date)}
                          >
                            {Number(date.slice(8))}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
      <div className="calend">
        <Toy name="suitcase" />
        <div>
          <DayCount days={days} onDays={onDays} />
          <small className="mut" role="status">
            {start ? rangeLabel(start, days) : "No date yet. You can add one later."}
          </small>
        </div>
        <button type="button" className="btn" onClick={onDone}>
          Done
        </button>
      </div>
    </>
  );
}
