"use client";

import { useRef } from "react";
import { SearchBox } from "@/components/map/SearchBox";
import { Toy } from "@/components/toys/Toy";
import { capacity } from "@/lib/plan/arrange";
import { LIKES, PACES, SPENDING, TRANSPORT, WHO, type Brief } from "@/lib/plan/schema";
import type { Toy as ToyName } from "@/lib/plan/toys";
import { basesKey, plural, tripName } from "@/lib/plan/trip";
import type { Place } from "@/lib/places";
import { DatePicker, DayCount } from "./DatePicker";
import { Journey } from "./Journey";
import { bounce } from "./motion";
import { LIKE_TOYS, PACE_TOYS, SPEND_TOYS, Suitcase, WHO_TOYS } from "./Suitcase";
import { usePlanner } from "./usePlanner";

const KYOTO: Place = {
  id: "R357794",
  name: "Kyoto",
  context: "Kyoto Prefecture, Japan",
  kind: "city",
  countryCode: "JP",
  lng: 135.7681441,
  lat: 35.0115754,
};
const JAPAN: Place = {
  id: "R382313",
  name: "Japan",
  context: "",
  kind: "country",
  lng: 139.2394179,
  lat: 36.5748441,
};
const QUICK: Array<{ label: string; toy: ToyName; value: Place | "surprise" }> = [
  { label: "Kyoto", toy: "gate", value: KYOTO },
  { label: "Japan", toy: "bamboo", value: JAPAN },
  { label: "Surprise me", toy: "star", value: "surprise" },
];
const FOR: Record<Brief["who"], string> = {
  "Just me": "for one",
  "Two of us": "for two",
  Family: "for the family",
  Friends: "with friends",
};

const TRANSPORT_TOYS: Record<Brief["transport"], ToyName> = {
  "Best mix": "star",
  "Public transport": "train",
  "Mostly walking": "walker",
  "Mostly taxi": "car",
};
const WAY_NOTES: Record<Brief["transport"], string> = {
  "Best mix": "Best value for your time",
  "Public transport": "Trains, metro and buses",
  "Mostly walking": "Up to an hour on foot",
  "Mostly taxi": "Walk only when it’s close",
};
const ideaLines = (brief: Brief) => [
  "Thinking of three trips for you",
  brief.destination ? `Looking around ${brief.destination}` : "Spinning the globe",
  `Fitting it into ${plural(brief.days, "day")}`,
  "Checking that each city is on the map",
];

function Tiles<T extends string>({
  legend,
  options,
  value,
  toys,
  note,
  four = false,
  onPick,
}: {
  legend: string;
  options: readonly T[];
  value: T;
  toys: Record<T, ToyName>;
  note?: (option: T) => string;
  four?: boolean;
  onPick: (option: T) => void;
}) {
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div
        className={`pickt ${four ? "four" : ""}`}
        style={four ? undefined : ({ "--n": options.length } as React.CSSProperties)}
      >
        {options.map((option) => (
          <button
            key={option}
            type="button"
            className="sel"
            aria-pressed={value === option}
            onClick={(event) => {
              bounce(event.currentTarget.querySelector(".toy"));
              onPick(option);
            }}
          >
            <Toy name={toys[option]} />
            {option}
            {note && <small>{note(option)}</small>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function BasicsStep() {
  const { draft, updateBrief, chooseDestination, ideas, findIdeas, chooseIdea } = usePlanner();
  const { brief, bases, surprise } = draft;
  const ideasTop = useRef<HTMLDivElement>(null);
  const hasGoal = surprise || brief.destination !== "";
  const wide = surprise || (hasGoal && (bases.length === 0 || draft.ideas.length > 0));
  const where = bases.length
    ? `in ${tripName(draft)}`
    : surprise
      ? "somewhere new"
      : brief.destination
        ? `in ${brief.destination}`
        : "away";

  return (
    <div className="bw">
      <Suitcase brief={brief} title={tripName(draft) || (surprise ? "A surprise" : "Anywhere")} />
      <div className="basics">
        <h1 tabIndex={-1}>
          {plural(brief.days, `${brief.pace.toLowerCase()} day`)} {where} {FOR[brief.who]}
        </h1>
        <p className="mut">Pack your trip. You can change all of this later.</p>

        <fieldset>
          <label className="lab" htmlFor="destination">
            Where to?
          </label>
          <SearchBox
            key={surprise ? "surprise" : brief.destination || "none"}
            id="destination"
            initial={brief.destination}
            placeholder="City, region or country"
            onSelect={chooseDestination}
          />
          <div className="chips" style={{ marginTop: 10 }}>
            {QUICK.map(({ label, toy, value }) => (
              <button
                key={label}
                type="button"
                className="chip"
                aria-pressed={
                  value === "surprise" ? surprise : !surprise && brief.destination === label
                }
                onClick={() => chooseDestination(value)}
              >
                <Toy name={toy} />
                {label}
              </button>
            ))}
          </div>

          {wide && (
            <div ref={ideasTop} className="ideabox" style={{ marginTop: 22 }}>
              <Journey
                active={ideas.status === "busy"}
                lines={ideaLines(brief)}
                status="Thinking of three trips for you. This can take up to half a minute."
              />
              {ideas.status === "busy" ? null : draft.ideas.length > 0 ? (
                <>
                  <p>
                    <b>Pick a starting point.</b>{" "}
                    <span className="mut">Ideas that fit your answers.</span>
                  </p>
                  <div className="ideas">
                    {draft.ideas.map((idea) => (
                      <button
                        key={idea.title}
                        type="button"
                        className="sel"
                        aria-pressed={basesKey(idea.bases) === basesKey(bases)}
                        onClick={() => chooseIdea(idea)}
                      >
                        <Toy name={idea.toy} />
                        <b>{idea.title}</b>
                        <span className="sm">{idea.pitch}</span>
                        <small className="mut">
                          {idea.bases.length === 1
                            ? `${plural(idea.bases[0].days, "day")} in one place`
                            : idea.bases
                                .map((base) => `${base.name} ${plural(base.days, "day")}`)
                                .join(", ")}
                        </small>
                      </button>
                    ))}
                  </div>
                  <button type="button" className="lnk" onClick={findIdeas}>
                    Show other ideas
                  </button>
                </>
              ) : (
                <p className="mut">
                  {ideas.status === "failed" ? (
                    <span role="alert" className="warn">
                      {ideas.message}
                    </span>
                  ) : (
                    "Answer what you like below, then we’ll suggest three trips."
                  )}
                </p>
              )}
            </div>
          )}
        </fieldset>

        <div className="two">
          <fieldset>
            <legend>How long?</legend>
            <DayCount days={brief.days} onDays={(days) => updateBrief({ days })} />
          </fieldset>
          <fieldset>
            <DatePicker
              start={brief.startDate}
              days={brief.days}
              onStart={(startDate) => updateBrief({ startDate })}
              onDays={(days) => updateBrief({ days })}
            />
          </fieldset>
        </div>

        <Tiles
          legend="Who’s going?"
          four
          options={WHO}
          value={brief.who}
          toys={WHO_TOYS}
          onPick={(who) => updateBrief({ who })}
        />
        <Tiles
          legend="What pace?"
          options={PACES}
          value={brief.pace}
          toys={PACE_TOYS}
          note={(pace) => `${capacity(pace)} stops a day`}
          onPick={(pace) => updateBrief({ pace })}
        />
        <Tiles
          legend="How do you like to get around?"
          four
          options={TRANSPORT}
          value={brief.transport}
          toys={TRANSPORT_TOYS}
          note={(way) => WAY_NOTES[way]}
          onPick={(transport) => updateBrief({ transport })}
        />
        <fieldset>
          <legend>What do you like?</legend>
          <div className="chips">
            {LIKES.map((like) => {
              const on = brief.likes.includes(like);
              return (
                <button
                  key={like}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  onClick={(event) => {
                    bounce(event.currentTarget.querySelector(".toy"));
                    updateBrief({
                      likes: on ? brief.likes.filter((l) => l !== like) : [...brief.likes, like],
                    });
                  }}
                >
                  <Toy name={LIKE_TOYS[like]} />
                  {like}
                </button>
              );
            })}
          </div>
        </fieldset>
        <Tiles
          legend="Spending"
          options={SPENDING}
          value={brief.spend}
          toys={SPEND_TOYS}
          onPick={(spend) => updateBrief({ spend })}
        />

        <div className="two">
          <fieldset>
            <label className="lab" htmlFor="budget">
              Activity budget each <span className="opt1">Optional, USD</span>
            </label>
            <input
              id="budget"
              className="inp"
              inputMode="numeric"
              placeholder="150"
              value={brief.budget ?? ""}
              onChange={(event) => {
                const amount = Number(event.target.value.replace(/\D/g, "").slice(0, 5));
                updateBrief({ budget: amount || null });
              }}
            />
          </fieldset>
          <fieldset>
            <label className="lab" htmlFor="note">
              Anything else? <span className="opt1">Optional</span>
            </label>
            <textarea
              id="note"
              className="inp"
              rows={2}
              maxLength={300}
              placeholder="We don’t eat meat"
              value={brief.note}
              onChange={(event) => updateBrief({ note: event.target.value })}
            />
          </fieldset>
        </div>
      </div>
    </div>
  );
}
