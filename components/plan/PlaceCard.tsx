"use client";

import Image from "next/image";
import { memo, useEffect, useRef, useState } from "react";
import { Toy } from "@/components/toys/Toy";
import { formatCost, formatDuration } from "@/lib/plan/schedule";
import type { Photo, Stop } from "@/lib/plan/schema";
import { fetchPhoto } from "./api";
import { PlaceLink } from "./PlaceLink";

type Props = {
  stop: Stop;
  mark: "keep" | "skip" | undefined;
  hot: boolean;
  onKeep: (id: string) => void;
  onSkip: (id: string) => void;
  onHot: (id: string) => void;
};

export const PlaceCard = memo(function PlaceCard({
  stop,
  mark,
  hot,
  onKeep,
  onSkip,
  onHot,
}: Props) {
  const card = useRef<HTMLElement>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);

  // Look for a photo only when the card is about to be seen.
  useEffect(() => {
    const node = card.current;
    if (!node) return;
    let gone = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void fetchPhoto(stop).then((found) => {
          if (!gone) setPhoto(found);
        });
      },
      { rootMargin: "300px" },
    );
    observer.observe(node);
    return () => {
      gone = true;
      observer.disconnect();
    };
  }, [stop]);

  const kept = mark === "keep";
  const skipped = mark === "skip";
  return (
    <article
      ref={card}
      data-flip={stop.id}
      data-place={stop.id}
      className={`card ${kept ? "kept" : ""} ${skipped ? "skip" : ""} ${hot ? "hot" : ""}`}
      onMouseEnter={() => onHot(stop.id)}
      onFocus={() => onHot(stop.id)}
      onClick={() => onHot(stop.id)}
    >
      <span className={`top ${photo ? "photo" : ""}`}>
        {photo && <Image src={photo.src} alt="" fill unoptimized onError={() => setPhoto(null)} />}
        <Toy name={stop.toy} />
      </span>
      <div>
        <h2>{stop.name}</h2>
        <small className="mut">
          {[stop.area, formatDuration(stop.minutes), formatCost(stop.cost)]
            .filter(Boolean)
            .join(", ")}
        </small>
        <p className="sm">{stop.why}</p>
        <PlaceLink stop={stop} />
        {photo && (
          <a className="credit" href={photo.page} target="_blank" rel="noreferrer">
            Photo: {photo.credit}, {photo.license}
          </a>
        )}
        <div className="acts">
          <button
            type="button"
            className="k"
            aria-pressed={kept}
            aria-label={`Keep ${stop.name}`}
            onClick={() => onKeep(stop.id)}
          >
            {kept ? "Kept" : "Keep"}
          </button>
          <button
            type="button"
            aria-label={`${skipped ? "Bring back" : "Skip"} ${stop.name}`}
            onClick={() => onSkip(stop.id)}
          >
            {skipped ? "Bring back" : "Skip"}
          </button>
        </div>
      </div>
    </article>
  );
});
