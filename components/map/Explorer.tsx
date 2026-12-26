"use client";

import dynamic from "next/dynamic";
import NextLink from "next/link";
import { useCallback, useState } from "react";
import { useCalm } from "@/components/plan/motion";
import { Toy } from "@/components/toys/Toy";
import type { Place } from "@/lib/places";
import { SearchBox } from "./SearchBox";

const MapView = dynamic(() => import("./MapView"), { ssr: false });

export function Explorer({ token }: { token: string | undefined }) {
  const calm = useCalm();
  const [selected, setSelected] = useState<Place | null>(null);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const onReady = useCallback(() => setReady(true), []);
  const usable = token && !mapError;

  return (
    <div className="explore">
      {usable && (
        <MapView
          token={token}
          selected={selected}
          reducedMotion={calm}
          onReady={onReady}
          onError={setMapError}
        />
      )}
      <header className="nav">
        <NextLink href="/" aria-label="Noma Atlas home">
          <Toy name="balloon" />
          <span>Noma Atlas</span>
        </NextLink>
        <span className="right" />
        <NextLink href="/plan" className="btn sm">
          Plan a trip
        </NextLink>
      </header>
      <main>
        <h1 className="sr-only">Globe explorer</h1>
        {usable ? (
          <>
            <div className="find">
              <SearchBox
                label="Search for a city or country"
                placeholder="Search a city or country"
                onSelect={setSelected}
              />
            </div>
            {!ready && (
              <p role="status" className="nomap mut">
                Loading the globe
              </p>
            )}
            <div aria-live="polite">
              {selected && (
                <section className="found">
                  <h2>{selected.name}</h2>
                  {selected.context && <p className="mut">{selected.context}</p>}
                  <NextLink
                    className="btn"
                    style={{ marginTop: 10 }}
                    href={`/plan?to=${encodeURIComponent(JSON.stringify(selected))}`}
                  >
                    Plan a trip here
                  </NextLink>
                </section>
              )}
            </div>
          </>
        ) : (
          <div className="nomap">
            <Toy name="mountain" />
            <b>The globe can’t load</b>
            <p className="mut">
              {mapError ?? "Add NEXT_PUBLIC_MAPBOX_TOKEN to .env.local and restart."}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
