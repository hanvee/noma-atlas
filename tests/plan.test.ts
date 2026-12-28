import assert from "node:assert/strict";
import { test } from "node:test";
import {
  arrange,
  baseOfDays,
  capacities,
  fitBases,
  moveStop,
  orderDay,
  reconcile,
  settle,
  shareByDays,
} from "../lib/plan/arrange";
import { objectReader } from "../lib/ai/partial";
import { applyChanges, ChangeError } from "../lib/plan/changes";
import {
  asDraft,
  deserialize,
  doubt,
  emptyDraft,
  fillDraft,
  matchPlaces,
  serialize,
  withDestination,
} from "../lib/plan/draft";
import { curve, cutLine } from "../lib/plan/lines";
import { groupPins, spreadPins } from "../lib/plan/pins";
import { sameName } from "../lib/plan/names";
import { dayStart, formatDuration, formatTime, isOverfull, schedule } from "../lib/plan/schedule";
import type { Base, City, Stop } from "../lib/plan/schema";
import { addDays, addMonths, monthWeeks, rangeLabel, weekendStart } from "../lib/plan/calendar";
import { estimateLeg, legId, recommend } from "../lib/plan/travel";
import {
  addCity,
  cityChoices,
  maxCities,
  moveCity,
  recommendRoute,
  removeCity,
  shiftDay,
  shortestRoute,
} from "../lib/plan/route";
import { pickPlace, SURE } from "../lib/geo/pick";
import { countryCodeOf, inSameCountry } from "../lib/geo/country";
import {
  exportFileName,
  googleMapsUrl,
  googlePlaceUrl,
  googleRouteUrl,
  tripText,
} from "../lib/plan/trip";
import { isCity, withoutDoubles, type Place } from "../lib/places";
import { sketch } from "../lib/plan/sketch";

const kyoto: Base = {
  id: "R1",
  name: "Kyoto",
  country: "Japan",
  days: 3,
  lng: 135.768,
  lat: 35.011,
};

function stop(id: string, lng: number, lat: number, extra: Partial<Stop> = {}): Stop {
  return {
    id,
    name: id,
    area: "",
    base: 0,
    category: "sight",
    toy: "temple",
    when: "any",
    minutes: 60,
    cost: 5,
    why: "",
    lng,
    lat,
    ...extra,
  };
}
const west = ["w1", "w2", "w3"].map((id, i) => stop(id, 135.67 + i * 0.002, 35.016));
const east = ["e1", "e2", "e3"].map((id, i) => stop(id, 135.785 + i * 0.003, 35.0 + i * 0.01));
const byId = (stops: Stop[]) => Object.fromEntries(stops.map((s) => [s.id, s]));

test("nearby stops share a day", () => {
  const { days, spare } = arrange([...west, ...east], { days: 2, pace: "Relaxed" }, [
    { ...kyoto, days: 2 },
  ]);
  assert.deepEqual(
    days.map((d) => [...d].sort()),
    [
      ["w1", "w2", "w3"],
      ["e1", "e2", "e3"],
    ],
  );
  assert.deepEqual(spare, []);
});

test("days never exceed the pace, and the rest is spare", () => {
  const many = Array.from({ length: 11 }, (_, i) => stop(`s${i}`, 135.7 + i * 0.005, 35));
  const { days, spare } = arrange(many, { days: 2, pace: "Balanced" }, [{ ...kyoto, days: 2 }]);
  assert.ok(days.every((d) => d.length <= 4));
  assert.equal(spare.length, 3);
  assert.equal(new Set([...days.flat(), ...spare]).size, 11);
});

test("one stop, no stops, and more days than stops", () => {
  assert.deepEqual(arrange([], { days: 3, pace: "Packed" }, [kyoto]).days, [[], [], []]);
  const { days } = arrange([west[0]], { days: 3, pace: "Packed" }, [kyoto]);
  assert.equal(days.flat().length, 1);
  assert.equal(days.length, 3);
});

test("stops stay in their own city", () => {
  const bases = [
    { ...kyoto, days: 2 },
    { ...kyoto, name: "Osaka", days: 1 },
  ];
  const osaka = ["o1", "o2"].map((id, i) => stop(id, 135.5 + i * 0.01, 34.69, { base: 1 }));
  const { days } = arrange([...osaka, ...west, ...east], { days: 3, pace: "Relaxed" }, bases);
  assert.deepEqual([...days[2]].sort(), ["o1", "o2"]);
  assert.ok(
    days
      .slice(0, 2)
      .flat()
      .every((id) => !id.startsWith("o")),
  );
});

test("city days are made to add up", () => {
  const sum = (bases: Array<{ days: number }>) => bases.reduce((t, b) => t + b.days, 0);
  assert.equal(sum(fitBases([{ days: 5 }, { days: 5 }], 4)), 4);
  assert.equal(sum(fitBases([{ days: 1 }, { days: 1 }], 7)), 7);
  assert.equal(fitBases([{ days: 1 }, { days: 1 }, { days: 1 }], 2).length, 2);
  assert.deepEqual(
    baseOfDays(
      [
        { ...kyoto, days: 2 },
        { ...kyoto, days: 1 },
      ],
      3,
    ),
    [0, 0, 1],
  );
});

test("a day starts with a morning place, even when several are marked", () => {
  const day = west.map((s, i) => ({ ...s, when: i ? ("morning" as const) : ("any" as const) }));
  assert.deepEqual(
    orderDay(day).map((s) => s.id),
    ["w3", "w2", "w1"],
  );
});

test("items are read from an answer that is still being written", () => {
  const reader = objectReader();
  const text = '{"note":"a [ and {","places":[{"name":"A \\"q\\" }","in":{"x":[1]}},{"name":"B"}]}';
  const got = [...text].flatMap((char) => reader.push(char));
  assert.deepEqual(got, [{ name: 'A "q" }', in: { x: [1] } }, { name: "B" }]);
  assert.deepEqual(objectReader().push('{"places":[{"name":"A"},{"na'), [{ name: "A" }]);
});

test("evening stops come last and wait for the evening", () => {
  const dinner = stop("dinner", 135.671, 35.016, { category: "food", when: "evening" });
  const { days } = arrange([dinner, ...west], { days: 1, pace: "Balanced" }, [
    { ...kyoto, days: 1 },
  ]);
  assert.equal(days[0].at(-1), "dinner");
  const visits = schedule(days[0].map((id) => byId([dinner, ...west])[id]));
  assert.equal(formatTime(visits.at(-1)!.start), "18:30");
  assert.ok(visits.at(-1)!.free > 0);
});

test("a dinner dragged to the morning doesn't push the day into the night", () => {
  const dinner = stop("dinner", 135.671, 35.016, { category: "food", when: "evening" });
  const visits = schedule([dinner, ...west]);
  assert.equal(formatTime(visits[0].start), "09:00");
  assert.equal(isOverfull(visits, 4), false);
});

test("times include travel and never run backwards", () => {
  const visits = schedule([west[0], east[0], west[1]]);
  visits.slice(1).forEach((visit, i) => assert.ok(visit.start > visits[i].end));
  assert.equal(formatDuration(95), "1\u00a0hr\u00a035\u00a0min");
  assert.equal(formatDuration(0), "0\u00a0min");
});

test("long hops between cities have no invented time", () => {
  const tokyo = stop("t", 139.69, 35.68);
  assert.equal(estimateLeg(west[0], tokyo).minutes, null);
  assert.equal(estimateLeg(west[0], west[1]).mode, "walk");
  assert.equal(estimateLeg(west[0], east[0]).mode, "transit");
});

test("moving a stop changes only its place", () => {
  const plan = { days: [["a", "b"], ["c"]], spare: ["d"] };
  assert.deepEqual(moveStop(plan, "a", 1, 0), { days: [["b"], ["a", "c"]], spare: ["d"] });
  assert.deepEqual(moveStop(plan, "d", 0), { days: [["a", "b", "d"], ["c"]], spare: [] });
  assert.deepEqual(moveStop(plan, "c", "spare"), { days: [["a", "b"], []], spare: ["d", "c"] });
  assert.equal(moveStop(plan, "a", 9), plan);
});

test("reconcile keeps edits and follows what is kept", () => {
  const plan = { days: [["a", "b"], ["c"]], spare: [] };
  assert.deepEqual(reconcile(plan, ["a", "c", "n"], 1), { days: [["a"]], spare: ["c", "n"] });
  assert.deepEqual(reconcile(plan, ["a", "b", "c"], 3).days, [["a", "b"], ["c"], []]);
});

test("changes touch only what they name", () => {
  const stops = byId([...west, ...east]);
  const plan = {
    days: [
      ["w1", "w2"],
      ["e1", "e2"],
    ],
    spare: ["w3"],
  };
  const fresh = stop("new", 135.79, 35.01);
  const { plan: next, added } = applyChanges(
    plan,
    [{ type: "replace", id: "e1", stop: fresh }],
    stops,
  );
  assert.deepEqual(next, {
    days: [
      ["w1", "w2"],
      ["new", "e2"],
    ],
    spare: ["w3", "e1"],
  });
  assert.deepEqual(added, [fresh]);
  assert.deepEqual(plan.days[1], ["e1", "e2"], "the original is untouched");
});

test("changes with unknown stops or days are refused", () => {
  const stops = byId([...west, ...east]);
  const plan = { days: [["w1"], ["e1"]], spare: [] };
  assert.throws(() => applyChanges(plan, [{ type: "remove", id: "nope" }], stops), ChangeError);
  assert.throws(() => applyChanges(plan, [{ type: "move", id: "w1", day: 5 }], stops), ChangeError);
  assert.throws(
    () => applyChanges(plan, [{ type: "add", day: 0, stop: east[0] }], stops),
    ChangeError,
  );
});

test("names match the same place and reject different ones", () => {
  const same: Array<[string, string]> = [
    ["Fushimi Inari Taisha", "Fushimi Inari Shrine"],
    ["Kiyomizu-dera", "Kiyomizudera Temple"],
    ["Musée d'Orsay", "Musee d’Orsay"],
    ["Nishiki Market", "Nishiki Market"],
    ["Kyoto National Museum", "Kyoto National Museum"],
    ["The British Museum", "British Museum"],
  ];
  const different: Array<[string, string]> = [
    ["Kyoto National Museum", "National Museum"],
    ["Tenryu-ji Temple", "Nanzen-ji Temple"],
    ["Central Park", "Park Street"],
    ["", "Louvre"],
  ];
  for (const [a, b] of same) assert.ok(sameName(a, b), `${a} = ${b}`);
  for (const [a, b] of different) assert.ok(!sameName(a, b), `${a} != ${b}`);
});

test("drafts never store Mapbox coordinates, and get them back when resumed", () => {
  const mapbox = stop("mapbox:abc", 135.123456, 35.654321);
  const lost = stop("mapbox:lost", 135.2, 35.7);
  const draft = {
    ...emptyDraft(),
    bases: [{ ...kyoto, id: "mapbox:city", lng: 135.765432, lat: 35.012345 }],
    stops: [west[0], mapbox, lost],
    plan: { days: [["mapbox:abc", "mapbox:lost", "w1"]], spare: [] },
  };
  const text = serialize(draft);
  for (const secret of ["135.123456", "35.654321", "135.765432", "35.012345"]) {
    assert.ok(!text.includes(secret));
  }
  const stored = deserialize(text)!;
  assert.equal(asDraft(stored), null);
  const filled = fillDraft(stored, {
    bases: [{ lng: 1, lat: 2 }],
    stops: [{ id: "mapbox:abc", lng: 3, lat: 4 }],
  });
  assert.deepEqual(filled.stops, [west[0], { ...mapbox, lng: 3, lat: 4 }]);
  assert.equal(filled.bases[0].lng, 1);
  assert.deepEqual(filled.plan?.days, [["mapbox:abc", "w1"]]);
});

test("a draft without Mapbox places resumes unchanged", () => {
  const draft = { ...emptyDraft(), bases: [kyoto], stops: west };
  assert.deepEqual(asDraft(deserialize(serialize(draft))!), draft);
});

test("broken or outdated drafts are ignored", () => {
  assert.equal(deserialize(null), null);
  assert.equal(deserialize("{oops"), null);
  assert.equal(deserialize(JSON.stringify({ version: 0 })), null);
});

test("newly kept places join the nearest day with room", () => {
  const plan = {
    days: [
      ["w1", "w2"],
      ["e1", "e2"],
    ],
    spare: ["w3"],
  };
  const next = settle(plan, [...west, ...east], { days: 2, pace: "Relaxed" }, [
    { ...kyoto, days: 2 },
  ]);
  assert.ok(next.days[1].includes("e3"));
  assert.deepEqual(next.spare, ["w3"], "a stop the traveller set aside stays there");
});

test("pins are pushed apart and crowds are grouped", () => {
  const spots = [0, 1, 2, 3].map((i) => ({ id: `p${i}`, x: 200 + i * 4, y: 200, small: false }));
  const moved = spreadPins(spots, {
    radius: 26,
    smallRadius: 12,
    lift: 30,
    room: { left: 0, right: 400, top: 0, bottom: 400 },
  });
  const at = spots.map((s) => ({ x: s.x + moved.get(s.id)!.x, y: s.y + moved.get(s.id)!.y }));
  for (const a of at)
    for (const b of at) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 44);
  assert.equal(groupPins(spots, 30).length, 1);
  assert.equal(groupPins(spots.slice(0, 2), 30).length, 0);
});

test("lines can be drawn part of the way", () => {
  const { part, end } = cutLine(
    [
      [0, 0],
      [10, 0],
      [10, 10],
    ],
    0.75,
  );
  assert.deepEqual(end, [10, 5]);
  assert.equal(part.length, 3);
  const line = curve(west[0], east[0], kyoto);
  assert.ok(
    Math.abs(line[0][0] - west[0].lng) < 1e-9 && Math.abs(line.at(-1)![0] - east[0].lng) < 1e-9,
  );
});

test("places are shared between cities by days", () => {
  const share = (days: number[], count: number) =>
    shareByDays(
      days.map((d) => ({ days: d })),
      count,
    );
  assert.deepEqual(share([3], 18), [18]);
  assert.deepEqual(share([3, 1], 20), [15, 5]);
  assert.deepEqual(share([1, 1, 1], 20), [7, 7, 6]);
  assert.deepEqual(share([9, 1], 4), [3, 1]);
});

test("calendar months, leap years and year ends", () => {
  const weeks = monthWeeks("2027-02");
  assert.equal(weeks.length, 4, "February 2027 starts on a Monday and fills four weeks");
  assert.equal(weeks[0][0], "2027-02-01");
  assert.deepEqual(monthWeeks("2027-01")[0].slice(3, 6), [null, "2027-01-01", "2027-01-02"]);
  assert.equal(monthWeeks("2028-02").flat().filter(Boolean).length, 29);
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2027-01-15", -1), "2026-12-15");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(rangeLabel("2026-12-31", 3), "Thu, Dec 31 to Sat, Jan 2");
  assert.equal(rangeLabel("2027-01-09", 1), "Sat, Jan 9");
});

test("weekends start in the future", () => {
  assert.equal(weekendStart("2026-12-29", 2), "2027-01-02");
  assert.equal(weekendStart("2026-12-29", 3), "2027-01-01");
  assert.equal(weekendStart("2026-12-26", 3), "2026-12-26", "Saturday: leave today");
  assert.equal(weekendStart("2026-12-27", 3), "2026-12-27", "Sunday: leave today");
  assert.equal(weekendStart("2026-12-26", 3, 1), "2027-01-01");
});

/** A point this many road kilometres north of the first stop. */
const kmAway = (km: number) => ({ lng: 135.7, lat: 35 + km / 1.3 / 111.195 });
const here = { lng: 135.7, lat: 35 };
const way = (km: number, preference?: Parameters<typeof recommend>[2]) =>
  recommend(here, kmAway(km), preference).mode;

test("the best way to travel follows distance and preference", () => {
  assert.deepEqual(
    [1.9, 2.1, 10, 20, 31].map((km) => way(km)),
    ["walk", "transit", "transit", "drive", "transit"],
  );
  assert.deepEqual(
    [0.9, 1.1, 20].map((km) => way(km, "Public transport")),
    ["walk", "transit", "transit"],
  );
  assert.deepEqual(
    [3.9, 4.1].map((km) => way(km, "Mostly walking")),
    ["walk", "transit"],
  );
  assert.deepEqual(
    [0.9, 1.1].map((km) => way(km, "Mostly taxi")),
    ["walk", "drive"],
  );
  assert.equal(way(500, "Mostly taxi"), "far");
  assert.match(recommend(here, kmAway(20)).reason, /saves about (1[5-9]|2\d)/);
});

test("travel choices are saved, and older trips still open", () => {
  const id = legId(west[0], east[0]);
  const draft = {
    ...emptyDraft(),
    bases: [kyoto],
    stops: [west[0], east[0]],
    legModes: { [id]: "walk" as const },
  };
  assert.deepEqual(asDraft(deserialize(serialize(draft))!)?.legModes, { [id]: "walk" });
  const old = JSON.parse(serialize(draft));
  delete old.legModes;
  delete old.brief.transport;
  const opened = asDraft(deserialize(JSON.stringify(old))!);
  assert.deepEqual(opened?.legModes, {});
  assert.equal(opened?.brief.transport, "Best mix");
});

test("Google Maps gets both places and the way of travelling", () => {
  const url = new URL(googleMapsUrl(west[0], east[0]));
  assert.equal(url.origin + url.pathname, "https://www.google.com/maps/dir/");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    api: "1",
    origin: "35.016,135.67",
    destination: "35,135.785",
    travelmode: "transit",
  });
});

test("the copied trip says how to travel", () => {
  const draft = { ...emptyDraft(), bases: [kyoto] };
  assert.match(
    tripText(draft, [schedule([west[0], east[0]])]),
    /About \d+ min by public transport/,
  );
});

test("a place across the border is refused, even with the right name", () => {
  const singapore = { name: "Singapore", country: "", countryCode: undefined };
  const at = (context: string, countryCode?: string) => ({ context, countryCode });
  assert.equal(inSameCountry(at("Riau Islands, Indonesia", "ID"), singapore), false);
  assert.equal(inSameCountry(at("80300, Malaysia", "MY"), singapore), false);
  assert.equal(inSameCountry(at("Singapore", "SG"), singapore), true);
  assert.equal(inSameCountry(at("Kallang, Singapore 208893"), singapore), true);
  assert.equal(inSameCountry(at("29416, Indonesia"), singapore), false);
  const rome = { name: "Rome", country: "Italy" };
  assert.equal(inSameCountry(at("Vatican City", "VA"), rome), true);
  assert.equal(inSameCountry(at("Lazio, Italy", "IT"), rome), true);
  assert.equal(countryCodeOf("Japan"), "JP");
  assert.equal(countryCodeOf("Nowhere"), undefined);
});

test("every place links to its own page in Google Maps", () => {
  const query = (name: string, base: Base) =>
    new URL(googlePlaceUrl({ name, base: 0 }, [base])).searchParams.get("query");
  assert.equal(query("Kinkaku-ji", kyoto), "Kinkaku-ji, Kyoto, Japan");
  const singapore = { ...kyoto, name: "Singapore", country: "Singapore" };
  assert.equal(query("Lau Pa Sat", singapore), "Lau Pa Sat, Singapore");
});

test("the right namesake wins: country, then name, then the search order", () => {
  const place = (id: string, name: string, lng: number, lat: number, countryCode: string) => ({
    id,
    name,
    lng,
    lat,
    countryCode,
    context: "",
    kind: "other" as const,
  });
  const singapore = { name: "Singapore", country: "Singapore", lng: 103.8519, lat: 1.2899 };
  const mosques = [
    place("island", "Sultan Mosque", 104.42, 0.925, "ID"),
    place("right", "Masjid Sultan (Sultan Mosque)", 103.859, 1.3023, "SG"),
  ];
  assert.equal(pickPlace(mosques, { name: "Sultan Mosque" }, singapore)?.place.id, "right");
  assert.equal(pickPlace(mosques.slice(0, 1), { name: "Sultan Mosque" }, singapore), null);

  const rome = { name: "Rome", country: "Italy", countryCode: "IT", lng: 12.4964, lat: 41.9028 };
  const churches = [
    place("chains", "Saint Peter in Chains", 12.4932, 41.8938, "IT"),
    place("basilica", "Saint Peter’s Basilica", 12.4534, 41.9022, "VA"),
  ];
  assert.equal(pickPlace(churches, { name: "Saint Peter's Basilica" }, rome)?.place.id, "basilica");

  const paris = { name: "Paris", country: "France", countryCode: "FR", lng: 2.3522, lat: 48.8566 };
  const wanted = { name: "Notre-Dame Cathedral", localName: "Cathédrale Notre-Dame de Paris" };
  const vague = pickPlace([place("church", "notre dame", 2.351, 48.846, "FR")], wanted, paris)!;
  const exact = pickPlace(
    [place("real", "Notre-Dame de Paris", 2.35, 48.853, "FR")],
    wanted,
    paris,
  )!;
  assert.ok(vague.score < SURE, "a name with a missing word is not certain");
  assert.ok(exact.score > vague.score);

  const bouillons = [
    {
      ...place("suburb", "Bouillon Chartier", 2.438, 48.879, "FR"),
      context: "Romainville, France",
    },
    { ...place("city", "Le Bouillon Chartier", 2.343, 48.872, "FR"), context: "Paris, France" },
  ];
  assert.equal(pickPlace(bouillons, { name: "Bouillon Chartier" }, paris)?.place.id, "city");

  const arenas = [
    place("landmark", "Colosseum", 12.4922, 41.8902, "IT"),
    place("hotel", "Colosseum", 12.4965, 41.9027, "IT"),
  ];
  assert.equal(pickPlace(arenas, { name: "Colosseum" }, rome)?.place.id, "landmark");

  const kyotoCity = { ...kyoto, countryCode: "JP" };
  const twins = [
    place("far", "Hachiman Shrine", 135.768, 35.5, "JP"),
    place("near", "Hachiman Shrine", 135.77, 35.02, "JP"),
  ];
  assert.equal(pickPlace(twins, { name: "Hachiman Shrine" }, kyotoCity)?.place.id, "near");
});

test("older trips look up places far from their city again", () => {
  const far = stop("W1", 136.3, 35.3);
  const draft = { ...emptyDraft(), bases: [kyoto], stops: [west[0], far] };
  const checked = doubt(deserialize(serialize(draft))!);
  assert.deepEqual(
    checked.stops.map((s) => s.lng),
    [west[0].lng, null],
  );
  const filled = fillDraft(checked, {
    bases: [{ lng: 0, lat: 0, countryCode: "JP" }],
    stops: [{ id: "W1", lng: 135.7, lat: 35 }],
  });
  assert.equal(filled.bases[0].lng, kyoto.lng, "known cities stay where they are");
  assert.equal(filled.stops[1].lng, 135.7);
  assert.equal(doubt(deserialize(serialize(filled))!).stops[1].lng, 135.7, "only once");
});

test("the route sketch keeps directions, stays in its box and never overlaps", () => {
  const box = { width: 500, height: 176, pad: 32, gap: 40 };
  const [west, east, north] = sketch(
    [
      { lng: 135.7, lat: 35 },
      { lng: 135.8, lat: 35 },
      { lng: 135.75, lat: 35.05 },
    ],
    box,
  );
  assert.ok(west.x < north.x && north.x < east.x);
  assert.ok(north.y < west.y, "north is up");

  // Crowded, identical and far apart stops, the last ones across the date line.
  const crowds = [
    Array.from({ length: 12 }, (_, i) => ({ lng: 103.85 + (i % 3) * 1e-5, lat: 1.3 })),
    [...Array(6)].map((_, i) => ({ lng: i < 5 ? 135.7 : 139.7, lat: i < 5 ? 35 : 35.6 })),
    [
      { lng: 179.99, lat: -17 },
      { lng: -179.99, lat: -17 },
    ],
  ];
  for (const stops of crowds) {
    const points = sketch(stops, box);
    points.forEach((a, i) => {
      assert.ok(a.x >= 31 && a.x <= 469 && a.y >= 31 && a.y <= 145, JSON.stringify(a));
      for (const b of points.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 30);
    });
  }
  assert.ok(sketch(crowds[2], box)[0].x < sketch(crowds[2], box)[1].x);
  assert.deepEqual(sketch([], box), []);
  assert.deepEqual(sketch([{ lng: 1, lat: 2 }], box), [{ x: 250, y: 88 }]);
});

test("exported files have safe names and links without coordinates", () => {
  const draft = emptyDraft();
  const named = (name: string, days: number) =>
    exportFileName({
      ...draft,
      brief: { ...draft.brief, days },
      bases: [{ ...kyoto, name }],
    });
  assert.equal(named("Kyoto", 3), "noma-atlas-kyoto-3-days.pdf");
  assert.equal(named("São Paulo / Río", 1), "noma-atlas-sao-paulo-rio-1-day.pdf");
  assert.equal(named("東京", 2), "noma-atlas-東京-2-days.pdf");
  const url = new URL(googleRouteUrl(stop("a", 1, 2), stop("b", 3, 4), "transit", [kyoto]));
  assert.equal(url.searchParams.get("travelmode"), "transit");
  assert.equal(url.searchParams.get("origin"), `${stop("a", 1, 2).name}, Kyoto, Japan`);
  assert.doesNotMatch(url.search, /1%2C2|2%2C1/);
});

test("day 1 waits for the arrival and holds fewer stops", () => {
  const brief = (arrival: string, days = 3) => ({ days, pace: "Balanced" as const, arrival });
  assert.equal(formatTime(dayStart(brief("14:10"), 0)), "15:15");
  assert.equal(formatTime(dayStart(brief("14:10"), 1)), "09:00");
  assert.equal(
    formatTime(dayStart(brief("06:00"), 0)),
    "09:00",
    "an early arrival changes nothing",
  );
  assert.deepEqual(capacities(brief("")), [4, 4, 4]);
  assert.deepEqual(capacities(brief("14:00")), [2, 4, 4]);
  assert.deepEqual(capacities(brief("22:00")), [0, 4, 4]);
  assert.deepEqual(capacities(brief("23:45", 1)), [1], "a one-day trip keeps a stop");

  const visits = schedule(west, estimateLeg, dayStart(brief("14:00"), 0));
  assert.equal(formatTime(visits[0].start), "15:00");
  assert.equal(isOverfull(visits, capacities(brief("14:00"))[0]), true);
});

test("arranging respects a late arrival", () => {
  const all = [...west, ...east].map((s) =>
    s.id === "w1" ? { ...s, when: "morning" as const } : s,
  );
  const bases = [{ ...kyoto, days: 2 }];
  const late = arrange(all, { days: 2, pace: "Balanced", arrival: "22:00" }, bases);
  assert.deepEqual(late.days[0], []);
  assert.equal(late.days[1].length, 4);
  assert.equal(late.spare.length, 2);

  const noon = arrange(all, { days: 2, pace: "Balanced", arrival: "14:00" }, bases);
  assert.equal(noon.days[0].length, 2);
  assert.ok(!noon.days[0].includes("w1"), "a morning place isn't put on an afternoon");
  assert.equal(new Set([...noon.days.flat(), ...noon.spare]).size, 6);

  const full = settle(
    late,
    [...all, stop("new", 135.7, 35)],
    { days: 2, pace: "Balanced", arrival: "22:00" },
    bases,
  );
  assert.deepEqual(full.days[0], [], "new places don't land on the arrival night");
});

test("a place is a city or a country by size, and nothing is listed twice", () => {
  const at = (
    name: string,
    kind: Place["kind"],
    countryCode: string,
    bbox?: Place["bbox"],
  ): Place => ({
    id: `${kind}-${name}`,
    name,
    kind,
    countryCode,
    bbox,
    context: "",
    lng: 0,
    lat: 0,
  });
  const ids = (places: Place[]) => withoutDoubles(places).map((place) => place.id);
  const japan = at("Japan", "country", "JP", [122.7, 20.2, 154.2, 45.7]);
  assert.ok(!isCity(japan));
  assert.ok(!isCity(at("Tuscany", "state", "IT", [9.6, 42.2, 12.4, 44.5])));
  assert.ok(isCity(at("Istanbul", "state", "TR", [27.97, 40.74, 29.96, 41.67])));
  assert.ok(isCity(at("Bali", "state", "ID", [114.41, -9.05, 115.83, -7.46])));

  const singapore = at("Singapore", "country", "SG", [103.56, 1.13, 104.57, 1.51]);
  assert.deepEqual(ids([singapore, at("Singapore", "city", "SG")]), ["city-Singapore"]);
  const panama = at("Panama", "country", "PA", [-83, 7, -77, 9.7]);
  assert.equal(ids([panama, at("Panama", "city", "PA")]).length, 2, "a real country stays");
});

const city = (
  name: string,
  lng: number,
  lat: number,
  rank: number,
  extra: Partial<City> = {},
): City => ({
  id: name,
  name,
  country: "Japan",
  countryCode: "JP",
  days: 2,
  lng,
  lat,
  why: "",
  toy: "oldtown",
  recommended: false,
  rank,
  ...extra,
});
const tokyo = city("Tokyo", 139.69, 35.69, 0, { recommended: true, days: 3 });
const osaka = city("Osaka", 135.5, 34.69, 1, { recommended: true });
const kyotoCity = city("Kyoto", 135.77, 35.01, 2, { recommended: true });
const sapporo = city("Sapporo", 141.35, 43.06, 3);
const order = (bases: Base[]) => bases.map((base) => base.name).join();
const total = (bases: Base[]) => bases.reduce((sum, base) => sum + base.days, 0);

test("a route grows with the trip and always fills it", () => {
  assert.deepEqual([1, 2, 4, 5, 6, 7, 10].map(maxCities), [1, 2, 2, 3, 3, 4, 4]);
  const all = [tokyo, osaka, kyotoCity, sapporo];
  for (let days = 1; days <= 10; days += 1) {
    const route = recommendRoute(all, days, true);
    assert.equal(total(route), days);
    assert.ok(route.length <= maxCities(days) && route.every((base) => base.days >= 1));
    assert.equal(route[0].name, "Tokyo");
  }
  assert.equal(order(recommendRoute(all, 6, true)), "Tokyo,Kyoto,Osaka", "no doubling back");
  assert.equal(order(recommendRoute(all, 6, false)), "Tokyo");
  const plain = all.map((c) => ({ ...c, recommended: false }));
  assert.equal(recommendRoute(plain, 6, true).length, 2, "several cities even without advice");
});

test("cities are added on the way, and days move between them", () => {
  let route = addCity([], tokyo, 6);
  assert.equal(total(route), 6);
  route = addCity(route, osaka, 6);
  route = addCity(route, kyotoCity, 6);
  assert.equal(order(route), "Tokyo,Kyoto,Osaka");
  assert.equal(total(route), 6);
  assert.equal(addCity(route, osaka, 6), route, "never twice");

  assert.deepEqual(
    cityChoices([tokyo], route).map((c) => c.name),
    ["Tokyo", "Kyoto", "Osaka"],
    "cities in the route are always on offer",
  );

  const more = shiftDay(route, "Kyoto", 1)!;
  assert.equal(total(more.bases), 6);
  assert.equal(more.bases[1].days, route[1].days + 1);
  assert.equal(shiftDay([{ ...tokyo, days: 6 }], "Tokyo", 1), null, "nowhere to take a day from");
  const ones = [tokyo, osaka].map((base) => ({ ...base, days: 1 }));
  assert.equal(shiftDay(ones, "Tokyo", 1), null);
  assert.equal(shiftDay(ones, "Tokyo", -1), null);

  const moved = moveCity(route, "Osaka", 0);
  assert.equal(order(moved), "Osaka,Tokyo,Kyoto");
  assert.equal(order(shortestRoute(moved)), "Osaka,Kyoto,Tokyo", "the starting point stays");
  assert.equal(total(removeCity(route, "Tokyo", 6)), 6);
  assert.deepEqual(removeCity([tokyo], "Tokyo", 6), []);
});

test("places survive a new order or fewer cities, but not a new city", () => {
  const bases = [tokyo, kyotoCity];
  const draft = {
    ...emptyDraft(),
    bases,
    placesFor: "Tokyo|Kyoto",
    stops: [stop("t", 139.7, 35.7), stop("k", 135.7, 35, { base: 1 })],
    marks: { t: "keep" as const, k: "keep" as const },
  };
  assert.equal(matchPlaces(draft), draft);
  const turned = matchPlaces({ ...draft, bases: [kyotoCity, tokyo] });
  assert.deepEqual(
    turned.stops.map((s) => [s.id, s.base]),
    [
      ["t", 1],
      ["k", 0],
    ],
  );
  assert.deepEqual(
    matchPlaces({ ...draft, bases: [kyotoCity] }).stops.map((s) => [s.id, s.base]),
    [["k", 0]],
  );
  assert.equal(matchPlaces({ ...draft, bases: [tokyo, osaka] }).stops.length, 0);
});

test("a country asks for cities, a city doesn't, and Mapbox points aren't saved", () => {
  const japan: Place = {
    id: "mapbox:japan",
    name: "Japan",
    context: "",
    kind: "country",
    countryCode: "JP",
    lng: 139.246813,
    lat: 36.135791,
    bbox: [122.7, 20.2, 154.2, 45.7],
  };
  const draft = withDestination(emptyDraft(), japan);
  assert.equal(draft.area?.name, "Japan");
  assert.equal(draft.area?.country, "Japan");
  assert.deepEqual(draft.bases, []);
  const chosen = { ...draft, bases: [tokyo], cities: [tokyo, { ...osaka, id: "mapbox:o" }] };
  assert.equal(withDestination(chosen, japan), chosen, "choosing the same country keeps the route");
  const text = serialize(chosen);
  assert.ok(!text.includes("139.246813") && !text.includes("mapbox:o"));
  const opened = asDraft(deserialize(text)!)!;
  assert.equal(opened.area?.name, "Japan");
  assert.equal(opened.brief.destination, "Japan");
  const moved = withDestination(chosen, { ...japan, id: "R1", name: "Kyoto", kind: "city" });
  assert.equal(moved.area, null);
  assert.deepEqual(moved.cities, []);
});

test("trips from before the city question still open", () => {
  const old = JSON.parse(serialize({ ...emptyDraft(), bases: [kyoto], stops: west }));
  delete old.brief.arrival;
  const opened = asDraft(deserialize(JSON.stringify({ ...old, surprise: true, ideas: [] }))!);
  assert.equal(opened?.brief.arrival, "");
  assert.equal(opened?.stops.length, 3);

  const country = { ...old, bases: [], stops: [], brief: { ...old.brief, destination: "Japan" } };
  assert.equal(
    deserialize(JSON.stringify(country))?.brief.destination,
    "",
    "the city is asked again",
  );
  assert.equal(
    deserialize(JSON.stringify({ ...old, brief: { ...old.brief, arrival: "25:00" } })),
    null,
  );

  const moved = withDestination(emptyDraft(), {
    id: "R2",
    name: "Lisbon",
    context: "Portugal",
    kind: "city",
    lng: -9.1,
    lat: 38.7,
  });
  assert.deepEqual(
    [moved.bases[0].name, moved.bases[0].country, moved.bases[0].days],
    ["Lisbon", "Portugal", 3],
  );
});

test("the copied trip says when they arrive", () => {
  const empty = emptyDraft();
  const draft = { ...empty, brief: { ...empty.brief, arrival: "14:00" }, bases: [kyoto] };
  const text = tripText(draft, [schedule(west, estimateLeg, dayStart(draft.brief, 0)), []]);
  assert.match(text, /Day 1, arriving 14:00\n15:00 /);
  assert.match(text, /Day 2\nFree day/);
});
