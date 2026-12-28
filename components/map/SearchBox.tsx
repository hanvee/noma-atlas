"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { geocodeResponseSchema, type Place } from "@/lib/places";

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
  other: "",
};

/** Finds cities and countries, only cities with `country`, or places around a city with `near`. */
export function SearchBox({
  onSelect,
  onEdit,
  near,
  country,
  initial = "",
  id,
  label,
  placeholder,
  clearOnSelect = false,
}: {
  onSelect: (place: Place) => void;
  /** The text no longer matches the chosen place. */
  onEdit?: () => void;
  near?: { lng: number; lat: number };
  country?: { name: string; code?: string };
  initial?: string;
  id?: string;
  /** Read out when there is no visible label pointing at `id`. */
  label?: string;
  placeholder: string;
  clearOnSelect?: boolean;
}) {
  const ownId = useId();
  const inputId = id ?? `${ownId}-input`;
  const listId = `${ownId}-list`;
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initial);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [retry, setRetry] = useState(0);
  const text = query.trim();
  const countryName = country?.name;
  const code = country?.code;
  const around = near && `${near.lng.toFixed(5)},${near.lat.toFixed(5)}`;

  useEffect(() => {
    if (!open || text.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus({ kind: "loading" });
      try {
        const params = new URLSearchParams({
          q: text,
          ...(around && { near: around }),
          ...(countryName && { country: countryName, ...(code && { code }) }),
        });
        const response = await fetch(`/api/geocode?${params}`, { signal: controller.signal });
        const body = (await response.json()) as { error?: string };
        if (!response.ok) {
          setStatus({ kind: "error", message: body.error ?? "Search failed." });
          return;
        }
        setStatus({ kind: "done", ...geocodeResponseSchema.parse(body) });
        setActive(-1);
      } catch (error) {
        if (controller.signal.aborted) return;
        setStatus({
          kind: "error",
          message:
            error instanceof TypeError
              ? "Can’t reach the search. Check your connection."
              : "Search returned something unexpected.",
        });
      }
    }, DEBOUNCE_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [text, retry, around, countryName, code, open]);

  const places = status.kind === "done" ? status.places : [];
  const showing = open && text.length >= 2 && status.kind !== "idle";

  function choose(place: Place) {
    setQuery(clearOnSelect ? "" : place.name);
    setStatus({ kind: "idle" });
    setOpen(false);
    setActive(-1);
    onSelect(place);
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
      event.preventDefault();
      const place = places[active] ?? places[0];
      if (showing && place) choose(place);
    } else if (event.key === "Escape" && showing) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div
      className="combo"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <input
        id={inputId}
        ref={input}
        className="inp"
        type="text"
        enterKeyHint="search"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        placeholder={placeholder}
        value={query}
        maxLength={120}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          onEdit?.();
          if (event.target.value.trim().length < 2) setStatus({ kind: "idle" });
        }}
        onKeyDown={onKeyDown}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Results"
        hidden={!showing}
        onMouseDown={(event) => event.preventDefault()}
      >
        {places.map((place, index) => (
          <li
            key={place.id}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            onClick={() => choose(place)}
            onMouseEnter={() => setActive(index)}
          >
            <span>
              {place.name}
              {place.context && <small className="mut block">{place.context}</small>}
            </span>
            <small className="mut">{kindLabel[place.kind]}</small>
          </li>
        ))}
        {status.kind === "loading" && (
          <li role="presentation" className="say">
            <span role="status">Searching for “{text}”</span>
          </li>
        )}
        {status.kind === "done" && places.length === 0 && (
          <li role="presentation" className="say">
            <span role="status">
              Nothing matches “{text}”. Check the spelling or try another name.
            </span>
          </li>
        )}
        {status.kind === "error" && (
          <li role="presentation" className="say">
            <span role="alert">{status.message}</span>
            <button type="button" className="lnk" onClick={() => setRetry((count) => count + 1)}>
              Try again
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}
