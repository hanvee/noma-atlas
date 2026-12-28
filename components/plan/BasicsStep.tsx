"use client";

import { SearchBox } from "@/components/map/SearchBox";
import { Toy } from "@/components/toys/Toy";
import { capacity } from "@/lib/plan/arrange";
import { LIKES, PACES, SPENDING, TRANSPORT, WHO, type Brief } from "@/lib/plan/schema";
import type { Toy as ToyName } from "@/lib/plan/toys";
import { plural, tripName } from "@/lib/plan/trip";
import type { Place } from "@/lib/places";
import { DatePicker, DayCount } from "./DatePicker";
import { bounce } from "./motion";
import { LIKE_TOYS, PACE_TOYS, SPEND_TOYS, Suitcase, WHO_TOYS } from "./Suitcase";
import { TimePicker } from "./TimePicker";
import { usePlanner } from "./usePlanner";

const city = (
  id: string,
  name: string,
  country: string,
  countryCode: string,
  lng: number,
  lat: number,
): Place => ({
  id,
  name,
  context: name === country ? "" : country,
  kind: "city",
  countryCode,
  lng,
  lat,
});
const KYOTO = city("R357794", "Kyoto", "Japan", "JP", 135.7681441, 35.0115754);
const LISBON = city("R5400890", "Lisbon", "Portugal", "PT", -9.1365919, 38.7077507);
const SINGAPORE = city("R17140517", "Singapore", "Singapore", "SG", 103.8519072, 1.2899175);
const JAPAN: Place = {
  id: "R382313",
  name: "Japan",
  context: "",
  kind: "country",
  countryCode: "JP",
  lng: 139.2394179,
  lat: 36.5748441,
};
const QUICK: Array<{ place: Place; toy: ToyName }> = [
  { place: KYOTO, toy: "gate" },
  { place: JAPAN, toy: "blossom" },
  { place: SINGAPORE, toy: "tree" },
];
const SURPRISES = [
  KYOTO,
  LISBON,
  SINGAPORE,
  city("R347950", "Barcelona", "Spain", "ES", 2.177073, 41.3825802),
  city("R41485", "Rome", "Italy", "IT", 12.4829321, 41.8933203),
  city("R109166", "Vienna", "Austria", "AT", 16.3725042, 48.2083537),
  city("R2799538", "Marrakesh", "Morocco", "MA", -7.9891608, 31.6258257),
  city("N32675806", "Cape Town", "South Africa", "ZA", 18.4172197, -33.9288301),
  city("R92277", "Bangkok", "Thailand", "TH", 100.4935089, 13.7524938),
  city("R2297418", "Seoul", "South Korea", "KR", 126.9782914, 37.5666791),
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
  const { draft, updateBrief, chooseDestination } = usePlanner();
  const { brief, area, bases } = draft;
  const where = tripName(draft) ? `in ${tripName(draft)}` : "away";

  /** Another city than the current one, chosen at random. */
  function surprise() {
    const others = SURPRISES.filter((place) => place.name !== brief.destination);
    chooseDestination(others[Math.floor(Math.random() * others.length)]);
  }

  return (
    <div className="bw">
      <Suitcase brief={brief} title={tripName(draft) || "Anywhere"} />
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
            key={area?.id ?? bases[0]?.id ?? "none"}
            id="destination"
            initial={area?.name ?? tripName(draft)}
            placeholder="City or country"
            onSelect={chooseDestination}
          />
          <div className="chips" style={{ marginTop: 10 }}>
            {QUICK.map(({ place, toy }) => (
              <button
                key={place.id}
                type="button"
                className="chip"
                aria-pressed={brief.destination === place.name}
                onClick={() => chooseDestination(place)}
              >
                <Toy name={toy} />
                {place.name}
              </button>
            ))}
            <button type="button" className="chip" onClick={surprise}>
              <Toy name="star" />
              Surprise me
            </button>
          </div>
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
          <fieldset>
            <TimePicker brief={brief} onArrival={(arrival) => updateBrief({ arrival })} />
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
