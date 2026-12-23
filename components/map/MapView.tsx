"use client";

import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useEffect, useRef } from "react";
import type { Place } from "@/lib/places";
import { dayColor, stopKey, type Trip } from "@/lib/trip";

const SPIN_MAX_ZOOM = 3;
const DEGREES_PER_SECOND = 6;
const ROUTE_SOURCE = "trip-routes";

type MapViewProps = {
  token: string;
  selected: Place | null;
  trip: Trip | null;
  focusedStop: string | null;
  panelOpen: boolean;
  reducedMotion: boolean;
  onReady: () => void;
  onError: (message: string) => void;
  onStopSelect: (key: string) => void;
};

function routeData(trip: Trip | null): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: (trip?.locations ?? []).flatMap((day, dayIndex) => {
      const coordinates = day
        .filter((stop) => stop !== null)
        .map((stop) => [stop.lng, stop.lat]);
      if (coordinates.length < 2) return [];
      return [
        {
          type: "Feature" as const,
          properties: { color: dayColor(dayIndex) },
          geometry: { type: "LineString" as const, coordinates },
        },
      ];
    }),
  };
}

function framePadding(map: mapboxgl.Map, panelOpen: boolean): mapboxgl.PaddingOptions {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  if (!panelOpen) return { top: 120, bottom: 60, left: 60, right: 60 };
  if (width >= 768) return { top: 110, bottom: 60, left: 460, right: 70 };
  return { top: 150, bottom: Math.round(height * 0.55) + 24, left: 40, right: 40 };
}

export default function MapView({
  token,
  selected,
  trip,
  focusedStop,
  panelOpen,
  reducedMotion,
  onReady,
  onError,
  onStopSelect,
}: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markerRef = useRef<mapboxgl.Marker | null>(null);
  const stopMarkers = useRef(new Map<string, mapboxgl.Marker>());
  const spinning = useRef(!reducedMotion);
  const callbacks = useRef({ onReady, onError, onStopSelect });
  const panel = useRef(panelOpen);

  useEffect(() => {
    callbacks.current = { onReady, onError, onStopSelect };
    panel.current = panelOpen;
  }, [onReady, onError, onStopSelect, panelOpen]);

  useEffect(() => {
    if (!container.current) return;
    mapboxgl.accessToken = token;
    const map = new mapboxgl.Map({
      container: container.current,
      style: "mapbox://styles/mapbox/standard",
      config: { basemap: { lightPreset: "day" } },
      projection: "globe",
      center: [112, 12],
      zoom: 1.6,
      attributionControl: true,
    });
    mapRef.current = map;
    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), "bottom-right");

    function spin() {
      if (!spinning.current || map.getZoom() > SPIN_MAX_ZOOM) return;
      const center = map.getCenter();
      center.lng -= DEGREES_PER_SECOND;
      map.easeTo({ center, duration: 1000, easing: (t) => t });
    }

    function stopSpinning() {
      spinning.current = false;
    }

    map.on("load", () => {
      map.addSource(ROUTE_SOURCE, { type: "geojson", data: routeData(null) });
      map.addLayer({
        id: "trip-routes-casing",
        type: "line",
        source: ROUTE_SOURCE,
        slot: "top",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#ffffff", "line-width": 6 },
      });
      map.addLayer({
        id: "trip-routes",
        type: "line",
        source: ROUTE_SOURCE,
        slot: "top",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 3,
          "line-dasharray": [1, 1.6],
        },
      });
      callbacks.current.onReady();
      spin();
    });
    map.on("moveend", spin);
    map.on("mousedown", stopSpinning);
    map.on("touchstart", stopSpinning);
    map.on("wheel", stopSpinning);
    map.on("dragstart", stopSpinning);
    map.on("error", (event) => {
      const status = (event.error as { status?: number } | undefined)?.status;
      if (status === 401 || status === 403) {
        callbacks.current.onError(
          "Mapbox rejected the access token. Check NEXT_PUBLIC_MAPBOX_TOKEN in .env.local.",
        );
      }
    });

    const markers = stopMarkers.current;
    return () => {
      markers.clear();
      map.remove();
      mapRef.current = null;
    };
  }, [token]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selected) return;
    spinning.current = false;
    map.stop();

    markerRef.current?.remove();
    markerRef.current = new mapboxgl.Marker({ color: "#b64400" })
      .setLngLat([selected.lng, selected.lat])
      .addTo(map);

    // Mapbox turns these camera animations into jumps under prefers-reduced-motion.
    if (selected.bbox && selected.kind !== "city") {
      map.fitBounds(selected.bbox, {
        padding: { top: 140, bottom: 80, left: 60, right: 60 },
        maxZoom: 9,
      });
    } else {
      map.flyTo({
        center: [selected.lng, selected.lat],
        zoom: 13,
        pitch: 55,
        bearing: -20,
        padding: framePadding(map, panel.current),
      });
    }
  }, [selected]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    function draw(map: mapboxgl.Map) {
      const source = map.getSource<mapboxgl.GeoJSONSource>(ROUTE_SOURCE);
      source?.setData(routeData(trip));

      for (const marker of stopMarkers.current.values()) marker.remove();
      stopMarkers.current.clear();
      if (!trip) return;

      markerRef.current?.remove();
      markerRef.current = null;
      const bounds = new mapboxgl.LngLatBounds();

      trip.locations.forEach((day, dayIndex) => {
        let number = 0;
        day.forEach((stop, activityIndex) => {
          if (!stop) return;
          number += 1;
          const key = stopKey(dayIndex, activityIndex);
          const activity = trip.itinerary.days[dayIndex].activities[activityIndex];
          const element = document.createElement("button");
          element.type = "button";
          element.className = "trip-stop";
          element.style.setProperty("--stop-color", dayColor(dayIndex));
          element.textContent = String(number);
          element.setAttribute(
            "aria-label",
            `Day ${dayIndex + 1}, stop ${number}: ${activity.title}`,
          );
          element.addEventListener("click", (event) => {
            event.stopPropagation();
            callbacks.current.onStopSelect(key);
          });
          stopMarkers.current.set(
            key,
            new mapboxgl.Marker({ element }).setLngLat([stop.lng, stop.lat]).addTo(map),
          );
          bounds.extend([stop.lng, stop.lat]);
        });
      });

      if (!bounds.isEmpty()) {
        spinning.current = false;
        map.stop();
        map.fitBounds(bounds, { padding: framePadding(map, panel.current), maxZoom: 14, pitch: 0, bearing: 0 });
      }
    }

    if (map.getSource(ROUTE_SOURCE)) {
      draw(map);
      return;
    }
    const onLoad = () => draw(map);
    map.once("load", onLoad);
    return () => {
      map.off("load", onLoad);
    };
  }, [trip]);

  useEffect(() => {
    const map = mapRef.current;
    for (const [key, marker] of stopMarkers.current) {
      marker.getElement().toggleAttribute("data-active", key === focusedStop);
    }
    if (!map || !focusedStop) return;
    const marker = stopMarkers.current.get(focusedStop);
    if (!marker) return;
    map.flyTo({
      center: marker.getLngLat(),
      zoom: Math.max(map.getZoom(), 15),
      pitch: 50,
      padding: framePadding(map, panel.current),
    });
  }, [focusedStop, trip]);

  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" />
    </div>
  );
}
