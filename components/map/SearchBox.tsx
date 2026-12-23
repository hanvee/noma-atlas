"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { geocodeResponseSchema } from "@/lib/places";
import type { Place } from "@/lib/places";

const DEBOUNCE_MS = 250;

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; places: Place[] }
  | { kind: "error"; message: string };

const kindLabel: Record<Place["kind"], string> = {
  country: "Country",
  state: "Region",
  city: "City",
  other: "Place",
};

export function SearchBox({ onSelect }: { onSelect: (place: Place) => void }) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [retry, setRetry] = useState(0);

  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus({ kind: "loading" });
      try {
        const response = await fetch(
          `/api/geocode?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        const body: unknown = await response.json();
        if (!response.ok) {
          const message =
            typeof body === "object" && body && "error" in body
              ? String(body.error)
              : "Search failed.";
          setStatus({ kind: "error", message });
          return;
        }
        setStatus({
          kind: "done",
          places: geocodeResponseSchema.parse(body).places,
        });
        setActive(-1);
      } catch (error) {
        if (controller.signal.aborted) return;
        setStatus({
          kind: "error",
          message:
            error instanceof TypeError
              ? "Could not reach place search. Check your connection."
              : "Search returned something unexpected.",
        });
      }
    }, DEBOUNCE_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [trimmed, retry]);

  const places = status.kind === "done" ? status.places : [];
  const showPanel = open && trimmed.length >= 2 && status.kind !== "idle";

  function choose(place: Place) {
    setQuery(place.name);
    setOpen(false);
    setActive(-1);
    onSelect(place);
    inputRef.current?.blur();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && places.length) {
      event.preventDefault();
      setOpen(true);
      setActive((index) => (index + 1) % places.length);
    } else if (event.key === "ArrowUp" && places.length) {
      event.preventDefault();
      setActive((index) => (index <= 0 ? places.length - 1 : index - 1));
    } else if (event.key === "Enter") {
      const place = places[active] ?? places[0];
      if (place) {
        event.preventDefault();
        choose(place);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div
      className="relative w-full"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={`${listId}-input`} className="sr-only">
        Search for a city or country
      </label>
      <input
        id={`${listId}-input`}
        ref={inputRef}
        type="search"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        placeholder="Search a city or country"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          if (event.target.value.trim().length < 2) setStatus({ kind: "idle" });
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-12 w-full rounded-input bg-gallery-white px-6 text-body text-ink shadow-subtle-2 outline-none placeholder:text-slate focus-visible:shadow-[0_0_0_2px_var(--color-apple-blue)]"
      />

      {showPanel && (
        <div
          className="absolute inset-x-0 top-full mt-2 overflow-hidden rounded-[22px] bg-gallery-white shadow-subtle"
          onMouseDown={(event) => event.preventDefault()}
        >
          {status.kind === "loading" && (
            <p className="px-6 py-4 text-body-small text-slate" role="status">
              Searching places for “{trimmed}”
            </p>
          )}
          {status.kind === "error" && (
            <div className="flex items-center justify-between gap-4 px-6 py-4" role="alert">
              <p className="text-body-small">{status.message}</p>
              <button
                type="button"
                onClick={() => setRetry((count) => count + 1)}
                className="shrink-0 rounded-link text-body-small text-apple-blue hover:underline"
              >
                Try again
              </button>
            </div>
          )}
          {status.kind === "done" && places.length === 0 && (
            <p className="px-6 py-4 text-body-small" role="status">
              No places match “{trimmed}”. Try a city or country name.
            </p>
          )}
          <ul id={listId} role="listbox" aria-label="Places">
            {places.map((place, index) => (
              <li
                key={place.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                onClick={() => choose(place)}
                onMouseEnter={() => setActive(index)}
                className={[
                  "flex cursor-pointer items-baseline justify-between gap-4 px-6 py-3",
                  index === active ? "bg-studio-mist" : "",
                ].join(" ")}
              >
                <span className="min-w-0">
                  <span className="block truncate text-body font-semibold">
                    {place.name}
                  </span>
                  {place.context && (
                    <span className="block truncate text-body-small text-slate">
                      {place.context}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-compact-control text-slate">
                  {kindLabel[place.kind]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
