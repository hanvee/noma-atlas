"use client";

import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useEffect, useRef } from "react";
import type { Place } from "@/lib/places";

const SPIN_MAX_ZOOM = 3;
const DEGREES_PER_SECOND = 6;

type MapViewProps = {
  token: string;
  selected: Place | null;
  reducedMotion: boolean;
  onReady: () => void;
  onError: (message: string) => void;
};

export default function MapView({
  token,
  selected,
  reducedMotion,
  onReady,
  onError,
}: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markerRef = useRef<mapboxgl.Marker | null>(null);
  const spinning = useRef(!reducedMotion);
  const callbacks = useRef({ onReady, onError });

  useEffect(() => {
    callbacks.current = { onReady, onError };
  }, [onReady, onError]);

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

    return () => {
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
      });
    }
  }, [selected]);

  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" />
    </div>
  );
}
