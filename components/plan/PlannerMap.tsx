"use client";

import gsap from "gsap";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import { Toy, toyStyle } from "@/components/toys/Toy";
import { cutLine } from "@/lib/plan/lines";
import { groupPins, spreadPins, type Spot } from "@/lib/plan/pins";
import type { Leg, LngLat } from "@/lib/plan/schema";
import type { PlaceToy } from "@/lib/plan/toys";
import { MODE_TOYS } from "./LegDialog";
import { canMove } from "./motion";

export type MapPin = {
  id: string;
  name: string;
  label: string;
  lng: number;
  lat: number;
  toy: PlaceToy;
  color: string;
  badge: string;
  /** Suggestions and unscheduled stops are drawn as small dots. */
  maybe: boolean;
};
export type MapLeg = { mode: Leg["mode"]; line: LngLat[]; label: string; seconds: number };
export type MapRoute = { day: number; color: string; legs: MapLeg[] };

export type MapHandle = {
  /** Shows every pin again. */
  fit: () => void;
  zoom: (step: number) => void;
  /** Moves the traveller along one leg. Resolves early when stopped. */
  travel: (day: number, leg: number) => Promise<void>;
  rewind: (day: number) => void;
  stopTravel: () => void;
};

type Props = {
  ref: Ref<MapHandle>;
  token: string;
  center: { lng: number; lat: number };
  pins: MapPin[];
  routes: MapRoute[];
  /** The camera frames the pins whenever this changes. */
  frame: string;
  hot: string | null;
  onHot: (id: string) => void;
  showLegLabels: boolean;
  traveling: boolean;
  grouping: boolean;
  /** Shows a whole country with its cities instead of one city. */
  country?: boolean;
  wide: boolean;
  calm: boolean;
  /** Height of the sheet that covers the bottom of the map. */
  covered: number;
  onError: (message: string) => void;
};

const SOURCE = "trip-routes";
const PITCH = 40;
const COUNTRY_ZOOM = 4;
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** Leaves out a few far-away places, so they don't make everything else tiny. */
function framed(pins: MapPin[]) {
  if (pins.length < 10) return pins;
  const middle = (key: "lng" | "lat") =>
    pins.map((pin) => pin[key]).sort((a, b) => a - b)[Math.floor(pins.length / 2)];
  const [lng, lat] = [middle("lng"), middle("lat")];
  const far = (pin: MapPin) => Math.hypot(pin.lng - lng, pin.lat - lat);
  return [...pins].sort((a, b) => far(a) - far(b)).slice(0, Math.ceil(pins.length * 0.9));
}

type Padding = { top: number; bottom: number; left: number; right: number };

const mercator = (lat: number) =>
  (1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) /
  2;
const latitude = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** The closest view that shows every pin in the part of the map that isn't covered. */
function viewOf(pins: MapPin[], map: mapboxgl.Map, padding: Padding, maxZoom: number) {
  const xs = pins.map((pin) => pin.lng / 360);
  const ys = pins.map((pin) => mercator(pin.lat));
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const { clientWidth, clientHeight } = map.getContainer();
  const width = Math.max(80, clientWidth - padding.left - padding.right);
  const height = Math.max(80, clientHeight - padding.top - padding.bottom);
  const tilt = Math.cos((PITCH * Math.PI) / 180);
  const zoom = Math.log2(
    Math.min(width / Math.max(right - left, 1e-7), height / Math.max((bottom - top) * tilt, 1e-7)) /
      512,
  );
  return {
    center: [((left + right) / 2) * 360, latitude((top + bottom) / 2)] as [number, number],
    zoom: Math.min(maxZoom, Math.max(1, zoom - 0.1)),
    pitch: PITCH,
    bearing: 0,
    padding,
  };
}

const isOnScreen = (x: number, y: number) => Math.abs(x) < 1e5 && Math.abs(y) < 1e5;

type Group = { key: string; ids: string[]; lng: number; lat: number };

export default function PlannerMap(props: Props) {
  const { ref, token, center, pins, routes, frame, hot, onHot, showLegLabels, traveling } = props;
  const { grouping, country = false, wide, calm, covered } = props;
  const holder = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const stems = useRef<SVGSVGElement>(null);
  const traveler = useRef<HTMLElement>(null);
  const [map, setMap] = useState<mapboxgl.Map | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [first] = useState({ ...center, zoom: country ? COUNTRY_ZOOM : 11 });
  const grouped = useMemo(() => new Set(groups.flatMap((group) => group.ids)), [groups]);

  // Values the drawing loop reads. They are refreshed after every render.
  const live = useRef({ ...props, grouped, groups });
  useLayoutEffect(() => {
    live.current = { ...props, grouped, groups };
  });
  const offsets = useRef(new Map<string, { x: number; y: number; toX: number; toY: number }>());
  const progress = useRef(new Map<number, number>());
  const travel = useRef<{ at: LngLat; left: boolean; mode: Leg["mode"] } | null>(null);
  const tween = useRef<{ kill: () => void; done: () => void } | null>(null);
  const engine = useRef<{ layout: () => void; paint: () => void; lines: () => void } | null>(null);

  useEffect(() => {
    if (!holder.current) return;
    mapboxgl.accessToken = token;
    const instance = new mapboxgl.Map({
      container: holder.current,
      style: "mapbox://styles/mapbox/standard",
      config: {
        basemap: {
          lightPreset: "day",
          theme: "faded",
          showPointOfInterestLabels: false,
          showTransitLabels: false,
          showPedestrianRoads: false,
        },
      },
      center: [first.lng, first.lat],
      zoom: first.zoom,
      pitch: PITCH,
      maxPitch: 60,
      attributionControl: false,
      logoPosition: "top-left",
      cooperativeGestures: false,
    });
    instance.addControl(new mapboxgl.AttributionControl({ compact: true }), "top-right");
    instance.keyboard.enable();

    let frameId = 0;
    let lastZoom = -1;

    function layout() {
      const { pins, wide, grouping, hot, covered, showLegLabels } = live.current;
      const { clientWidth: width, clientHeight: height } = instance.getContainer();
      const spots = pins
        .map((pin): Spot => {
          const { x, y } = instance.project([pin.lng, pin.lat]);
          return { id: pin.id, small: pin.maybe, x, y };
        })
        .filter(({ x, y }) => isOnScreen(x, y));

      let next: Group[] = [];
      if (grouping && instance.getZoom() < 15.5) {
        next = groupPins(
          spots.filter((spot) => !spot.small && spot.id !== hot),
          34,
        ).map((crowd) => {
          const members = crowd.map((spot) => pins.find((pin) => pin.id === spot.id)!);
          const mean = (key: "lng" | "lat") =>
            members.reduce((sum, pin) => sum + pin[key], 0) / members.length;
          return {
            key: members
              .map((pin) => pin.id)
              .sort()
              .join(),
            ids: members.map((pin) => pin.id),
            lng: mean("lng"),
            lat: mean("lat"),
          };
        });
      }
      const key = (list: Group[]) =>
        list
          .map((group) => group.key)
          .sort()
          .join("|");
      if (key(next) !== key(live.current.groups)) setGroups(next);
      const hidden = new Set(next.flatMap((group) => group.ids));

      const moved = spreadPins(
        [
          ...spots.filter((spot) => !hidden.has(spot.id)),
          ...next.map((group): Spot => {
            const { x, y } = instance.project([group.lng, group.lat]);
            return { id: group.key, x, y, small: false, fixed: true };
          }),
        ],
        {
          radius: wide ? 32 : showLegLabels ? 26 : 21,
          smallRadius: wide ? 15 : 11,
          lift: wide ? 44 : showLegLabels ? 38 : 30,
          room: {
            left: 6,
            right: width - 6,
            top: wide ? 70 : 20,
            bottom: height - (wide ? 90 : covered + 64),
          },
        },
      );
      for (const [id, { x, y }] of moved) {
        const old = offsets.current.get(id);
        offsets.current.set(id, { x: old?.x ?? x, y: old?.y ?? y, toX: x, toY: y });
      }
      lastZoom = instance.getZoom();
    }

    function paint() {
      frameId = 0;
      const { pins, calm, grouped, groups, routes, showLegLabels, traveling } = live.current;
      const box = overlay.current;
      if (!box || !stems.current) return;
      let settled = true;
      let lines = "";
      const heads: Array<{ x: number; y: number }> = [];

      for (const pin of pins) {
        const element = box.querySelector<HTMLElement>(`[data-pin="${CSS.escape(pin.id)}"]`);
        const offset = offsets.current.get(pin.id);
        if (!element) continue;
        const { x, y } = instance.project([pin.lng, pin.lat]);
        // A city on the far side of the globe has no place on the screen.
        element.hidden = !isOnScreen(x, y);
        if (element.hidden) continue;
        if (offset) {
          const step = calm ? 1 : 0.22;
          offset.x += (offset.toX - offset.x) * step;
          offset.y += (offset.toY - offset.y) * step;
          if (Math.abs(offset.toX - offset.x) + Math.abs(offset.toY - offset.y) > 0.4)
            settled = false;
        }
        const px = x + (offset?.x ?? 0);
        const py = y + (offset?.y ?? 0);
        element.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
        element.style.zIndex = String(Math.max(1, Math.round(py) + 10));
        if (grouped.has(pin.id)) continue;
        heads.push({ x: px, y: py }, { x, y });
        if (!pin.maybe) {
          lines += `<path d="M${x} ${y}L${px} ${py}" stroke="${pin.color}" stroke-width="3"/><circle cx="${x}" cy="${y}" r="7" fill="${pin.color}" stroke="#fff" stroke-width="3"/>`;
        }
      }
      stems.current.innerHTML = lines;

      for (const group of groups) {
        const element = box.querySelector<HTMLElement>(`[data-group="${CSS.escape(group.key)}"]`);
        const { x, y } = instance.project([group.lng, group.lat]);
        if (element) element.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      }

      box.querySelectorAll<HTMLElement>("[data-leg]").forEach((element) => {
        const [day, index] = element.dataset.leg!.split(":").map(Number);
        const line = routes.find((route) => route.day === day)?.legs[index]?.line;
        if (!line || !showLegLabels || traveling) {
          element.style.visibility = "hidden";
          return;
        }
        const at = (t: number) => instance.project(cutLine(line, t).end);
        const [a, b] = [at(0), at(1)];
        const room = (t: number) => {
          const p = at(t);
          return Math.min(...heads.map((head) => Math.hypot((p.x - head.x) * 0.6, p.y - head.y)));
        };
        const best = [0.5, 0.4, 0.6, 0.3, 0.7].reduce((m, t) => (room(t) > room(m) + 5 ? t : m));
        const p = at(best);
        const crowded = Math.hypot(a.x - b.x, a.y - b.y) < 96 || room(best) < 34;
        element.style.visibility = crowded ? "hidden" : "";
        element.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`;
      });

      if (traveler.current) {
        const now = travel.current;
        traveler.current.hidden = !now;
        if (now) {
          const { x, y } = instance.project(now.at);
          const { style } = traveler.current;
          for (const [name, value] of Object.entries(toyStyle(MODE_TOYS[now.mode]))) {
            style.setProperty(name, String(value));
          }
          style.transform = `translate(${x}px,${y}px) scaleX(${now.left ? -1 : 1})`;
        }
      }
      if (!settled) schedule();
    }
    const schedule = () => {
      if (!frameId) frameId = requestAnimationFrame(paint);
    };

    function lines() {
      const source = instance.getSource<mapboxgl.GeoJSONSource>(SOURCE);
      if (!source) return;
      const { routes, traveling } = live.current;
      const features = routes.flatMap((route) =>
        route.legs.flatMap((leg, i): GeoJSON.Feature[] => {
          const done = Math.max(
            0,
            Math.min(1, (progress.current.get(route.day) ?? route.legs.length) - i),
          );
          const shape = (coordinates: LngLat[], dim: boolean): GeoJSON.Feature => ({
            type: "Feature",
            properties: { color: route.color, mode: leg.mode, dim },
            geometry: { type: "LineString", coordinates },
          });
          return [
            ...(traveling ? [shape(leg.line, true)] : []),
            ...(done > 0 ? [shape(cutLine(leg.line, done).part, false)] : []),
          ];
        }),
      );
      source.setData({ type: "FeatureCollection", features });
    }

    engine.current = {
      layout() {
        layout();
        schedule();
      },
      paint: schedule,
      lines,
    };

    instance.on("load", () => {
      instance.addSource(SOURCE, { type: "geojson", data: EMPTY });
      const round = { "line-join": "round", "line-cap": "round" } as const;
      const opacity: mapboxgl.ExpressionSpecification = ["case", ["get", "dim"], 0.3, 1];
      const add = (
        id: string,
        paint: mapboxgl.LineLayerSpecification["paint"],
        filter?: mapboxgl.FilterSpecification,
      ) =>
        instance.addLayer({
          id,
          type: "line",
          source: SOURCE,
          slot: "top",
          layout: round,
          paint: { "line-emissive-strength": 1, ...paint },
          ...(filter && { filter }),
        });
      add("route-edge", { "line-color": "#ffffff", "line-width": 11 });
      add(
        "route-drive",
        { "line-color": ["get", "color"], "line-width": 5.5, "line-opacity": opacity },
        ["!=", ["get", "mode"], "walk"],
      );
      add(
        "route-walk",
        {
          "line-color": ["get", "color"],
          "line-width": 6.5,
          "line-opacity": opacity,
          "line-dasharray": [0, 1.6],
        },
        ["==", ["get", "mode"], "walk"],
      );
      // Sleepers on the line, like a railway on a paper map.
      add(
        "route-transit",
        {
          "line-color": "#ffffff",
          "line-width": 2.5,
          "line-opacity": opacity,
          "line-dasharray": [1.6, 2.4],
        },
        ["==", ["get", "mode"], "transit"],
      );
      setMap(instance);
      layout();
      schedule();
    });
    instance.on("move", () => {
      if (Math.abs(instance.getZoom() - lastZoom) > 0.12) layout();
      schedule();
    });
    instance.on("moveend", () => {
      layout();
      schedule();
    });
    instance.on("error", (event) => {
      const status = (event.error as { status?: number } | undefined)?.status;
      if (status === 401 || status === 403) {
        live.current.onError(
          "Mapbox refused the access token. Check NEXT_PUBLIC_MAPBOX_TOKEN in .env.local.",
        );
      }
    });
    const resize = new ResizeObserver(() => {
      if (!holder.current?.clientWidth) return;
      instance.resize();
      layout();
      schedule();
    });
    resize.observe(holder.current);

    return () => {
      cancelAnimationFrame(frameId);
      resize.disconnect();
      tween.current?.kill();
      engine.current = null;
      instance.remove();
      setMap(null);
    };
  }, [token, first]);

  // Pins, the open pin or the visible area changed.
  useEffect(() => {
    for (const id of offsets.current.keys()) {
      if (!pins.some((pin) => pin.id === id)) offsets.current.delete(id);
    }
    engine.current?.layout();
  }, [pins, hot, covered, grouping, showLegLabels, map]);
  useEffect(() => engine.current?.paint(), [groups, traveling, routes]);

  const look = useRef<(shown: MapPin[], maxZoom: number) => void>(() => {});
  const fit = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    look.current = (shown, maxZoom) => {
      if (!map) return;
      const { clientHeight: height } = map.getContainer();
      const side = wide ? 70 : 44;
      const padding = {
        top: wide ? 130 : 88,
        bottom: wide ? 110 : Math.max(20, Math.min(covered + 74, height - 170)),
        left: side,
        right: side,
      };
      const duration = calm ? 0 : 900;
      if (shown.length) map.easeTo({ ...viewOf(shown, map, padding, maxZoom), duration });
      else
        map.easeTo({
          center: [center.lng, center.lat],
          zoom: country ? COUNTRY_ZOOM : 11,
          pitch: PITCH,
          padding,
          duration,
        });
    };
    fit.current = () => {
      if (country) return look.current(pins, 8);
      const stops = pins.filter((pin) => !pin.maybe);
      const shown = framed(routes.length && stops.length ? stops : pins);
      // One or two places say little about a city, so keep its surroundings in view.
      look.current(shown, shown.length < 3 ? 12.5 : 15);
    };
  });

  useEffect(() => {
    if (map) fit.current();
  }, [map, frame]);

  // Draw each day's route from its first stop to its last.
  const drawn = useRef("");
  useEffect(() => {
    if (!map) return;
    const shape = routes
      .map((route) => `${route.day}:${route.legs.map((leg) => leg.label + leg.line[0]).join()}`)
      .join("|");
    if (traveling || drawn.current === shape || calm) {
      drawn.current = shape;
      if (!traveling) progress.current.clear();
      engine.current?.lines();
      return;
    }
    drawn.current = shape;
    const reached = progress.current;
    const tweens = routes.map((route, i) => {
      const state = { t: 0 };
      progress.current.set(route.day, 0);
      return gsap.to(state, {
        t: route.legs.length,
        duration: 0.5 + 0.3 * route.legs.length,
        delay: 0.35 + i * 0.18,
        ease: "power1.inOut",
        onUpdate() {
          progress.current.set(route.day, state.t);
          engine.current?.lines();
        },
        onComplete: () => void progress.current.delete(route.day),
      });
    });
    engine.current?.lines();
    return () => {
      tweens.forEach((item) => item.kill());
      reached.clear();
      engine.current?.lines();
    };
  }, [map, routes, traveling, calm]);

  // Bring the open pin into view when it's hidden behind something.
  useEffect(() => {
    const pin = live.current.pins.find((item) => item.id === hot);
    if (!map || !pin) return;
    const element = overlay.current?.querySelector(`[data-pin="${CSS.escape(pin.id)}"]`);
    element?.classList.add("hop");
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const { covered, wide, calm } = live.current;
    const bottom = height - (wide ? 100 : covered + 60);
    const { x, y } = map.project([pin.lng, pin.lat]);
    if (x < 50 || x > width - 50 || y < 90 || y > bottom) {
      map.easeTo({
        center: [pin.lng, pin.lat],
        duration: calm ? 0 : 500,
      });
    }
    return () => element?.classList.remove("hop");
  }, [hot, map]);

  useImperativeHandle(ref, () => ({
    fit: () => fit.current(),
    zoom: (step) => void map?.zoomTo(map.getZoom() + step, { duration: calm ? 0 : 350 }),
    rewind(day) {
      progress.current.set(day, 0);
      engine.current?.lines();
    },
    travel(day, index) {
      const leg = routes.find((route) => route.day === day)?.legs[index];
      if (!leg) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const state = { t: 0 };
        const step = () => {
          const { end } = cutLine(leg.line, state.t);
          const ahead = leg.line[leg.line.length - 1];
          travel.current = { at: end, left: ahead[0] < leg.line[0][0], mode: leg.mode };
          progress.current.set(day, index + state.t);
          engine.current?.lines();
          engine.current?.paint();
        };
        if (!canMove()) {
          state.t = 1;
          step();
          resolve();
          return;
        }
        const animation = gsap.to(state, {
          t: 1,
          duration: leg.seconds,
          ease: "power1.inOut",
          onUpdate: step,
          onComplete: resolve,
        });
        tween.current = { kill: () => animation.kill(), done: resolve };
      });
    },
    stopTravel() {
      tween.current?.kill();
      tween.current?.done();
      tween.current = null;
      travel.current = null;
      progress.current.clear();
      engine.current?.lines();
      engine.current?.paint();
    },
  }));

  const openGroup = (group: Group) =>
    look.current(
      pins.filter((pin) => group.ids.includes(pin.id)),
      16.5,
    );

  return (
    <>
      <div ref={holder} className="mapcanvas" />
      <svg ref={stems} className="stems" aria-hidden />
      <div ref={overlay} className="pins">
        <div className="legs" aria-hidden>
          {showLegLabels &&
            routes.flatMap((route) =>
              route.legs.map((leg, i) => (
                <span
                  key={`${route.day}:${i}`}
                  data-leg={`${route.day}:${i}`}
                  className="num"
                  style={{ visibility: "hidden" }}
                >
                  {leg.label}
                </span>
              )),
            )}
        </div>
        {pins.map((pin) => (
          <button
            key={pin.id}
            type="button"
            data-pin={pin.id}
            data-grouped={grouped.has(pin.id) || undefined}
            className={`pin ${pin.maybe ? "maybe" : ""} ${hot === pin.id ? "on" : ""}`}
            style={{ "--c": pin.color } as CSSProperties}
            aria-label={pin.label}
            onClick={() => onHot(pin.id)}
          >
            <span className="bub">
              <Toy name={pin.toy} />
            </span>
            {pin.badge && <b className="num">{pin.badge}</b>}
          </button>
        ))}
        {groups.map((group) => (
          <button
            key={group.key}
            type="button"
            data-group={group.key}
            className="group num"
            aria-label={`${group.ids.length} places close together. Zoom in.`}
            onClick={() => openGroup(group)}
          >
            {group.ids.length}
          </button>
        ))}
        <i ref={traveler} className="toy trav" hidden aria-hidden />
      </div>
    </>
  );
}
