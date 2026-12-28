import {
  Circle,
  Document,
  Image,
  Link,
  Page,
  Path,
  StyleSheet,
  Svg,
  Text as PdfText,
  View,
} from "@react-pdf/renderer";
import type { ComponentProps, ReactNode } from "react";
import { baseOfDays } from "@/lib/plan/arrange";
import { rangeLabel } from "@/lib/plan/calendar";
import type { Draft } from "@/lib/plan/draft";
import { sameName } from "@/lib/plan/names";
import {
  arrivalLabel,
  dayLabel,
  formatCost,
  formatDuration,
  formatTime,
  sentence,
  travelMinutes,
  type Visit,
} from "@/lib/plan/schedule";
import { sketch } from "@/lib/plan/sketch";
import type { Toy } from "@/lib/plan/toys";
import {
  dayColor,
  googlePlaceUrl,
  googleRouteUrl,
  plural,
  totalCost,
  travelLabel,
  tripName,
} from "@/lib/plan/trip";

/** A line of text drawn as a picture, for scripts the PDF font doesn't have. */
export type Drawn = { src: string; ratio: number };
export type Art = { toys: Partial<Record<Toy, string>>; words: ReadonlyMap<string, Drawn> };
export type Trip = { draft: Draft; visits: Visit[][] };

type Style = Exclude<ComponentProps<typeof View>["style"], undefined | unknown[]>;

const INK = "#0a0d12";
const GRAY = "#535862";
const IRIS = "#0060cc";
const SKY = "#ebf5ff";
const LINE = "#cfdceb";
const MARGIN = 44;
const WIDTH = 595.28 - 2 * MARGIN;
const MAP = { width: WIDTH, height: 176, pad: 32, gap: 40 };
const PIN = 34;

const css = StyleSheet.create({
  page: {
    fontFamily: "Inter",
    fontWeight: 500,
    fontSize: 11,
    color: INK,
    paddingTop: 40,
    paddingBottom: 56,
    paddingHorizontal: MARGIN,
  },
  text: { fontSize: 11, lineHeight: 1.4 },
  bold: { fontWeight: 600 },
  mut: { color: GRAY },
  link: { color: IRIS, textDecoration: "none", fontSize: 10, lineHeight: 1.4 },
  row: { flexDirection: "row", alignItems: "center" },
  foot: {
    position: "absolute",
    bottom: 24,
    left: MARGIN,
    right: MARGIN,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8.5,
    color: GRAY,
  },
  h2: { fontSize: 26, fontWeight: 600, letterSpacing: -0.6, lineHeight: 1.15 },
  h3: { fontSize: 15, fontWeight: 600, letterSpacing: -0.2, marginBottom: 6 },
});

/**
 * Every text sets its own size and line height. The library works out an inherited line height
 * from the wrong font size, and one set on the page makes the page numbers disappear.
 */
function Text({ style, children }: { style?: Style | Style[]; children: ReactNode }) {
  const own = Array.isArray(style) ? style : style ? [style] : [];
  return <PdfText style={[css.text, ...own]}>{children}</PdfText>;
}

/** The PDF font covers Latin, Greek and Cyrillic. Everything else is drawn by the browser. */
const FOREIGN = /[^\u0000-\u04ff\u1e00-\u1eff\u2010-\u2027\u2030-\u203a\u20ac]+/g;
export const needsDrawing = (text: string) => text.normalize("NFC").search(FOREIGN) >= 0;

/** Longer sentences keep only what the font can write. */
export const writable = (text: string) =>
  text
    .normalize("NFC")
    .replace(FOREIGN, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

export const localNameOf = (stop: Visit["stop"]) =>
  stop.localName && !sameName(stop.localName, stop.name) ? stop.localName : "";

function Words({
  art,
  text,
  size,
  width,
  bold = false,
  color = INK,
  oneLine = false,
}: {
  art: Art;
  text: string;
  size: number;
  /** The most room a drawn name may take. */
  width: number;
  bold?: boolean;
  color?: string;
  oneLine?: boolean;
}) {
  const drawn = art.words.get(text);
  if (!drawn) {
    return (
      <Text
        style={{
          fontSize: size,
          color,
          fontWeight: bold ? 600 : 500,
          lineHeight: 1.25,
          ...(oneLine && { maxLines: 1, textOverflow: "ellipsis" }),
        }}
      >
        {text.normalize("NFC")}
      </Text>
    );
  }
  const height = Math.min(size * 1.4, width / drawn.ratio);
  // eslint-disable-next-line jsx-a11y/alt-text -- a PDF image has no alt text
  return <Image src={drawn.src} style={{ width: height * drawn.ratio, height }} />;
}

function Clay({ art, name, size }: { art: Art; name: Toy; size: number }) {
  const src = art.toys[name];
  // eslint-disable-next-line jsx-a11y/alt-text -- decorative, and a PDF image has no alt text
  return src ? <Image src={src} style={{ width: size, height: size }} /> : null;
}

function Foot() {
  return (
    <View style={css.foot} fixed>
      <PdfText>Made with Noma Atlas</PdfText>
      <PdfText render={({ pageNumber, totalPages }) => `${pageNumber} of ${totalPages}`} />
    </View>
  );
}

/** Toys from the trip along a dotted flight path. */
function Parade({ art, toys, low }: { art: Art; toys: Toy[]; low: boolean }) {
  const height = low ? 112 : 150;
  const at = (t: number) => ({
    x: 34 + (WIDTH - 68) * t,
    y: height - 38 - (low ? 34 : 62) * Math.sin(Math.PI * t),
  });
  const path = Array.from({ length: 31 }, (_, i) => at(i / 30))
    .map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" L");
  const all: Toy[] = ["suitcase", ...toys, "plane"];
  return (
    <View style={{ height, marginTop: low ? 4 : 18 }}>
      <Svg width={WIDTH} height={height} style={{ position: "absolute" }}>
        <Path
          d={`M${path}`}
          stroke="#8fc3f7"
          strokeWidth={2}
          strokeDasharray="1 7"
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
      {all.map((name, i) => {
        const { x, y } = at(all.length > 1 ? i / (all.length - 1) : 0.5);
        const size = i === 0 || i === all.length - 1 ? 68 : 62;
        return (
          <View key={i} style={{ position: "absolute", left: x - size / 2, top: y - size / 2 }}>
            <Clay art={art} name={name} size={size} />
          </View>
        );
      })}
    </View>
  );
}

function Cover({ draft, visits, art }: Trip & { art: Art }) {
  const { brief, bases } = draft;
  const stops = visits.flat().map((visit) => visit.stop);
  const toys = [...new Set(stops.map((stop) => stop.toy))].slice(0, 5);
  const dayBases = baseOfDays(bases, brief.days);
  const travel = visits.reduce((sum, list) => sum + travelMinutes(list), 0);
  const name = tripName(draft);
  /** Long trips use smaller rows, so ten days still fit on the cover. */
  const long = brief.days > 6;
  const facts = [
    [String(stops.length), stops.length === 1 ? "stop" : "stops"],
    [`$${Math.round(totalCost(stops))}`, "each, food and activities"],
    [formatDuration(travel), "getting around"],
  ];
  return (
    <Page size="A4" style={[css.page, { backgroundColor: SKY }]}>
      <View>
        <View style={[css.row, { gap: 6 }]}>
          <Clay art={art} name="balloon" size={28} />
          <Text style={[css.bold, { fontSize: 13 }]}>Noma Atlas</Text>
        </View>
        <View style={{ marginTop: 26 }}>
          <Text style={{ fontSize: 20, color: GRAY, lineHeight: 1.2 }}>
            {plural(brief.days, "day")} in
          </Text>
          <Words art={art} text={name} size={name.length > 24 ? 34 : 52} width={WIDTH} bold />
          <Text style={{ fontSize: 13, color: GRAY, marginTop: 8 }}>
            {[brief.startDate && rangeLabel(brief.startDate, brief.days), brief.who]
              .filter(Boolean)
              .join("  •  ")}
          </Text>
        </View>
        <Parade art={art} toys={toys} low={long} />
        <View style={[css.row, { gap: 10, marginTop: 10 }]}>
          {facts.map(([value, label]) => (
            <View
              key={label}
              style={{ flex: 1, backgroundColor: "#fff", borderRadius: 14, padding: 12 }}
            >
              <Text style={[css.bold, { fontSize: 18, lineHeight: 1.2 }]}>{value}</Text>
              <Text style={[css.mut, { fontSize: 9.5 }]}>{label}</Text>
            </View>
          ))}
        </View>
        <View style={{ backgroundColor: "#fff", borderRadius: 18, marginTop: 10, padding: 6 }}>
          {visits.map((list, i) => {
            const where = [
              dayLabel(brief.startDate, i),
              arrivalLabel(brief, i),
              bases.length > 1 && writable(bases[dayBases[i]].name),
            ].filter(Boolean);
            return (
              <View
                key={i}
                wrap={false}
                style={[css.row, { gap: 10, paddingHorizontal: 8, paddingVertical: long ? 3 : 5 }]}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: dayColor(i),
                    justifyContent: "center",
                  }}
                >
                  <Text style={[css.bold, { color: "#fff", fontSize: 10, textAlign: "center" }]}>
                    {i + 1}
                  </Text>
                </View>
                {where.length > 0 && (
                  <Text style={[css.bold, { width: 84, fontSize: 10, lineHeight: 1.25 }]}>
                    {sentence(where, "\n")}
                  </Text>
                )}
                <Names art={art} list={list} lines={long ? 1 : 2} />
              </View>
            );
          })}
        </View>
      </View>
      <Foot />
    </Page>
  );
}

/** A day's stops in a line. Names that have to be drawn sit between the written ones. */
function Names({ art, list, lines }: { art: Art; list: Visit[]; lines: number }) {
  const names = list.map(({ stop }) => stop.name);
  if (!names.some((name) => art.words.has(name))) {
    return (
      <Text style={{ flex: 1, fontSize: 10, maxLines: lines, textOverflow: "ellipsis" }}>
        {names.join(", ") || "A free day"}
      </Text>
    );
  }
  return (
    <View
      style={{
        flex: 1,
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 10,
        maxHeight: 14 * lines,
        overflow: "hidden",
      }}
    >
      {names.map((name, i) => (
        <View key={i} style={{ height: 14, maxWidth: 330 }}>
          <Words art={art} text={name} size={10} width={330} oneLine />
        </View>
      ))}
    </View>
  );
}

function Sketch({ list, color, art }: { list: Visit[]; color: string; art: Art }) {
  const points = sketch(
    list.map(({ stop }) => stop),
    MAP,
  );
  return (
    <View style={{ height: MAP.height, backgroundColor: SKY, borderRadius: 20, marginTop: 14 }}>
      <Svg width={MAP.width} height={MAP.height} style={{ position: "absolute" }}>
        {points.slice(1).map((to, i) => (
          <Path
            key={i}
            d={`M${points[i].x} ${points[i].y} L${to.x} ${to.y}`}
            stroke={color}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray={list[i + 1].leg?.mode === "walk" ? "1 6" : undefined}
          />
        ))}
        {points.map((p, i) => (
          <Circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={PIN / 2}
            fill="#fff"
            stroke={color}
            strokeWidth={2}
          />
        ))}
      </Svg>
      {points.map((p, i) => (
        <View
          key={i}
          style={{ position: "absolute", left: p.x - PIN / 2 + 4, top: p.y - PIN / 2 + 4 }}
        >
          <Clay art={art} name={list[i].stop.toy} size={PIN - 8} />
        </View>
      ))}
      {points.map((p, i) => (
        <View key={i} style={{ position: "absolute", left: p.x + 6, top: p.y - PIN / 2 - 5 }}>
          <Dot n={i + 1} color={color} />
        </View>
      ))}
    </View>
  );
}

function Dot({ n, color }: { n: number; color: string }) {
  return (
    <View
      style={{
        width: 15,
        height: 15,
        borderRadius: 7.5,
        backgroundColor: color,
        justifyContent: "center",
      }}
    >
      <Text
        style={[css.bold, { color: "#fff", fontSize: 8, lineHeight: 1.2, textAlign: "center" }]}
      >
        {n}
      </Text>
    </View>
  );
}

function Lines({ count }: { count: number }) {
  return (
    <View>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ height: 26, borderBottomWidth: 0.8, borderColor: LINE }} />
      ))}
    </View>
  );
}

function Day({
  draft,
  list,
  index,
  art,
}: {
  draft: Draft;
  list: Visit[];
  index: number;
  art: Art;
}) {
  const { brief, bases } = draft;
  const color = dayColor(index);
  const base = bases[baseOfDays(bases, brief.days)[index]];
  const travel = travelMinutes(list);
  const walks = list.some(({ leg }) => leg?.mode === "walk");
  const rides = list.some(({ leg }) => leg && leg.mode !== "walk");
  const cost = Math.round(totalCost(list.map(({ stop }) => stop)));
  const facts = [
    arrivalLabel(brief, index),
    list.length ? plural(list.length, "stop") : "free day",
    cost > 0 && `about $${cost} each`,
    travel > 0 && `${formatDuration(travel)} getting around`,
  ].filter(Boolean);
  return (
    <Page size="A4" style={css.page}>
      <View>
        <View style={[css.row, { justifyContent: "space-between" }]}>
          <View>
            <Text style={[css.h2, { color, marginBottom: 3 }]}>Day {index + 1}</Text>
            <Text style={css.mut}>{sentence(facts, "  •  ")}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[css.bold, { fontSize: 13 }]}>{dayLabel(brief.startDate, index)}</Text>
            {base && <Words art={art} text={base.name} size={11} width={180} color={GRAY} />}
          </View>
        </View>
        {list.length > 1 && (
          <>
            <Sketch list={list} color={color} art={art} />
            <Text style={[css.mut, { fontSize: 8.5, marginTop: 5 }]}>
              Route sketch, north is up, distances are approximate.
              {walks && " Dotted lines are walks."}
              {rides && " Solid lines are rides."}
            </Text>
          </>
        )}
        <View style={{ marginTop: 14 }}>
          {list.map(({ stop, leg, start, free }, n) => {
            const local = localNameOf(stop);
            return (
              <View key={stop.id} wrap={false}>
                {leg && (
                  <View style={[css.row, { marginLeft: 64, paddingVertical: 5, gap: 10 }]}>
                    <View
                      style={{ width: 2, height: 16, borderRadius: 1, backgroundColor: color }}
                    />
                    <Text style={[css.mut, { fontSize: 10 }]}>{travelLabel(leg)}</Text>
                    <Link
                      style={css.link}
                      src={googleRouteUrl(list[n - 1].stop, stop, leg.mode, bases)}
                    >
                      Directions
                    </Link>
                    {free > 45 && (
                      <Text style={{ fontSize: 10 }}>Free time until {formatTime(start)}</Text>
                    )}
                  </View>
                )}
                <View
                  style={{
                    flexDirection: "row",
                    gap: 10,
                    backgroundColor: "#f6f9fc",
                    borderRadius: 14,
                    padding: 10,
                  }}
                >
                  <View style={{ width: 34, paddingTop: 1 }}>
                    <Text style={[css.bold, { fontSize: 12 }]}>{formatTime(start)}</Text>
                  </View>
                  <View style={{ width: 40 }}>
                    <Clay art={art} name={stop.toy} size={40} />
                    <View style={{ position: "absolute", left: -4, top: -4 }}>
                      <Dot n={n + 1} color={color} />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Words art={art} text={stop.name} size={13} width={300} bold />
                    {local !== "" && (
                      <View style={{ marginTop: 2 }}>
                        <Words art={art} text={local} size={11} width={300} color={GRAY} />
                      </View>
                    )}
                    {writable(stop.why) !== "" && (
                      <Text style={{ fontSize: 10, marginTop: 2 }}>{writable(stop.why)}</Text>
                    )}
                    <Link style={[css.link, { marginTop: 2 }]} src={googlePlaceUrl(stop, bases)}>
                      Open in Google Maps
                    </Link>
                  </View>
                  <View style={{ width: 74, alignItems: "flex-end" }}>
                    <Text style={{ fontSize: 10 }}>{formatDuration(stop.minutes)}</Text>
                    <Text style={[css.mut, { fontSize: 10 }]}>{formatCost(stop.cost)}</Text>
                  </View>
                </View>
              </View>
            );
          })}
          {!list.length && <Lines count={14} />}
        </View>
      </View>
      <Foot />
    </Page>
  );
}

const CHECKS = [
  "Check opening hours. Noma Atlas doesn’t check them.",
  "Book places that need a ticket or a table",
  "Save an offline map of each city",
  "Check passports, visas and travel insurance",
];

function Bookings({ draft, visits, art }: Trip & { art: Art }) {
  const stops = visits.flat();
  const estimated = stops.some(({ leg }) => leg?.estimated);
  const unknown = stops.filter(({ stop }) => stop.cost === null).length;
  const between = stops.some(({ leg }) => leg?.minutes === null);
  const { bases } = draft;
  return (
    <Page size="A4" style={css.page}>
      <View>
        <View style={[css.row, { justifyContent: "space-between" }]}>
          <View>
            <Text style={[css.h2, { marginBottom: 3 }]}>Bookings and notes</Text>
            <Text style={css.mut}>Space to write in the details once they’re booked.</Text>
          </View>
          <Clay art={art} name="suitcase" size={56} />
        </View>
        {[
          { key: "there", title: "Getting there", hint: "Date, time, booking number" },
          { key: "back", title: "Getting back", hint: "Date, time, booking number" },
        ].map(({ key, title, hint }) => (
          <Blank key={key} art={art} title={title} hint={hint} />
        ))}
        {bases.map((base, i) => (
          <Blank
            key={`stay-${i}`}
            art={art}
            title="Staying in"
            place={base.name}
            hint={`${plural(base.days, "day")}. Name, address, booking number`}
          />
        ))}
        <View wrap={false} style={{ marginTop: 20 }}>
          <Text style={css.h3}>Before you go</Text>
          {CHECKS.map((text) => (
            <View key={text} style={[css.row, { gap: 8, paddingVertical: 3 }]}>
              <View
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 3,
                  borderWidth: 1.2,
                  borderColor: GRAY,
                }}
              />
              <Text>{text}</Text>
            </View>
          ))}
        </View>
        <View wrap={false} style={{ marginTop: 20 }}>
          <Text style={css.h3}>Notes</Text>
          <Lines count={4} />
        </View>
        <Text style={[css.mut, { fontSize: 9, marginTop: 18 }]}>
          Costs are AI estimates per person, without stays or transport
          {unknown > 0 &&
            `, and ${plural(unknown, "stop")} ${unknown === 1 ? "has" : "have"} no estimate`}
          .{estimated && " Travel times are estimated from the distance."}
          {between && " Travel between cities isn’t counted."} Place data © OpenStreetMap
          contributors and © Mapbox.
        </Text>
      </View>
      <Foot />
    </Page>
  );
}

function Blank({
  art,
  title,
  place,
  hint,
}: {
  art: Art;
  title: string;
  place?: string;
  hint: string;
}) {
  return (
    <View wrap={false} style={{ marginTop: 18 }}>
      <View style={[css.row, { justifyContent: "space-between" }]}>
        <View style={[css.row, { gap: 4 }]}>
          <Text style={[css.h3, { marginBottom: 0, lineHeight: 1.25 }]}>{title}</Text>
          {place && <Words art={art} text={place} size={15} width={220} bold />}
        </View>
        <Text style={[css.mut, { fontSize: 9 }]}>{hint}</Text>
      </View>
      <Lines count={2} />
    </View>
  );
}

/** The whole trip as a PDF: a cover, a page for each day, and room for bookings. */
export function Booklet({ draft, visits, art }: Trip & { art: Art }) {
  const title = `${plural(draft.brief.days, "day")} in ${tripName(draft)}`;
  return (
    <Document title={title} creator="Noma Atlas" producer="Noma Atlas" language="en">
      <Cover draft={draft} visits={visits} art={art} />
      {visits.map((list, i) => (
        <Day key={i} draft={draft} list={list} index={i} art={art} />
      ))}
      <Bookings draft={draft} visits={visits} art={art} />
    </Document>
  );
}
