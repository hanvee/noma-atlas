"use client";

import dynamic from "next/dynamic";
import NextLink from "next/link";
import { useReducedMotion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/components/ui/Link";
import type { Place } from "@/lib/places";
import type { Trip } from "@/lib/trip";
import { PlannerPanel } from "./PlannerPanel";
import { SearchBox } from "./SearchBox";

const PLANNER_ID = "trip-planner";

const MapView = dynamic(() => import("./MapView"), { ssr: false });

function formatCoordinate(value: number, positive: string, negative: string) {
  return `${Math.abs(value).toFixed(4)}° ${value >= 0 ? positive : negative}`;
}

export function Explorer({ token }: { token: string | undefined }) {
  const reducedMotion = useReducedMotion() ?? false;
  const [selected, setSelected] = useState<Place | null>(null);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [focusedStop, setFocusedStop] = useState<string | null>(null);
  const onReady = useCallback(() => setReady(true), []);
  const onStopSelect = useCallback((key: string) => {
    setPlannerOpen(true);
    setFocusedStop(key);
  }, []);
  const onTrip = useCallback((next: Trip | null) => {
    setFocusedStop(null);
    setTrip(next);
  }, []);

  useEffect(() => {
    if (window.location.hash !== "#plan") return;
    const frame = requestAnimationFrame(() => setPlannerOpen(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-studio-mist">
      {token && !mapError ? (
        <MapView
          token={token}
          selected={selected}
          trip={trip}
          focusedStop={focusedStop}
          panelOpen={plannerOpen}
          reducedMotion={reducedMotion}
          onReady={onReady}
          onError={setMapError}
          onStopSelect={onStopSelect}
        />
      ) : null}

      {token && !ready && !mapError && (
        <p
          role="status"
          className="absolute inset-0 flex items-center justify-center text-body text-slate"
        >
          Loading the globe
        </p>
      )}

      {(!token || mapError) && (
        <div className="absolute inset-0 flex items-center justify-center px-6">
          <div className="w-full max-w-[520px] min-w-0 rounded-card bg-gallery-white p-8 md:p-10">
            <h1 className="font-display text-[28px] leading-[1.14] font-semibold">
              {mapError ? "The map could not load." : "Add a Mapbox token to see the globe."}
            </h1>
            <p className="mt-4 text-body">
              {mapError ??
                "The explorer draws its globe with Mapbox. Create a free public token, then add it to .env.local and restart the dev server."}
            </p>
            <pre className="mt-6 rounded-[18px] bg-studio-mist px-5 py-4 text-body-small break-all whitespace-pre-wrap">
              NEXT_PUBLIC_MAPBOX_TOKEN=pk.your-token
            </pre>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-body">
              <Link href="https://account.mapbox.com/access-tokens/">
                Get a Mapbox token
              </Link>
              <Link href="/">Back to Noma Atlas</Link>
            </div>
          </div>
        </div>
      )}

      {token && !mapError && (
        <>
          <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-3 p-4 md:flex-row md:items-start md:gap-6 md:p-6">
            <NextLink
              href="/"
              className="pointer-events-auto shrink-0 self-start rounded-nav whitespace-nowrap bg-gallery-white px-5 py-3 font-display text-product-nav-title font-semibold shadow-subtle"
            >
              Noma Atlas
            </NextLink>
            <div className="pointer-events-auto flex w-full items-start gap-2 md:max-w-[600px]">
              <h1 className="sr-only">Globe explorer</h1>
              <div className="min-w-0 flex-1">
                <SearchBox onSelect={setSelected} />
              </div>
              <button
                type="button"
                aria-expanded={plannerOpen}
                aria-controls={PLANNER_ID}
                onClick={() => setPlannerOpen((open) => !open)}
                className="h-12 shrink-0 rounded-button bg-pricing-blue px-5 text-body font-semibold text-gallery-white shadow-subtle-2 hover:bg-[#0077ed]"
              >
                Plan a trip
              </button>
            </div>
          </header>

          <PlannerPanel
            id={PLANNER_ID}
            open={plannerOpen}
            trip={trip}
            focusedStop={focusedStop}
            onTrip={onTrip}
            onFocusStop={setFocusedStop}
            onClose={() => setPlannerOpen(false)}
          />

          {selected && !plannerOpen && (
            <section
              aria-live="polite"
              className="absolute bottom-12 left-4 z-10 max-w-[calc(100%-5rem)] rounded-card bg-gallery-white px-6 py-5 shadow-subtle md:left-6"
            >
              <p className="font-display text-[24px] leading-[1.17] font-semibold">
                {selected.name}
              </p>
              {selected.context && (
                <p className="text-body-small text-slate">{selected.context}</p>
              )}
              <p className="mt-2 text-body-small text-launch-orange tabular-nums">
                {formatCoordinate(selected.lat, "N", "S")},{" "}
                {formatCoordinate(selected.lng, "E", "W")}
              </p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
