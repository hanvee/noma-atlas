"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { Toy } from "@/components/toys/Toy";
import type { Brief } from "@/lib/plan/schema";
import type { Toy as ToyName } from "@/lib/plan/toys";
import { plural } from "@/lib/plan/trip";
import { canMove, useWide } from "./motion";

export const LIKE_TOYS: Record<Brief["likes"][number], ToyName> = {
  Design: "pencil",
  Food: "noodles",
  Nature: "tree",
  History: "temple",
  Technology: "robot",
  "Quiet places": "rocks",
  Nightlife: "moon",
};
export const WHO_TOYS: Record<Brief["who"], ToyName> = {
  "Just me": "one",
  "Two of us": "two",
  Family: "family",
  Friends: "friends",
};
export const PACE_TOYS: Record<Brief["pace"], ToyName> = {
  Relaxed: "tea",
  Balanced: "shoe",
  Packed: "rocket",
};
export const SPEND_TOYS: Record<Brief["spend"], ToyName> = {
  Low: "coin1",
  "Mid-range": "coin2",
  High: "coin3",
};

/** A suitcase that fills up with the traveller's answers. Decoration only. */
export function Suitcase({ brief, title }: { brief: Brief; title: string }) {
  const wide = useWide();
  const box = useRef<HTMLElement>(null);
  const seen = useRef<Set<string> | null>(null);

  const likes = brief.likes;
  const crowded = likes.length > 4;
  const items: Array<{ key: string; toy: ToyName; style: CSSProperties; className?: string }> = [
    ...likes.map((like, i) => {
      const left = likes.length < 2 ? 50 : 32 + (i * 36) / (likes.length - 1);
      const raised = crowded && i % 2 === 1;
      return {
        key: `like-${like}`,
        toy: LIKE_TOYS[like],
        style: {
          width: crowded ? "21%" : "25%",
          left: `calc(${left}% - ${crowded ? 10.5 : 12.5}%)`,
          bottom: `${wide ? (raised ? 23 : 16) : raised ? 36 : 26}%`,
          zIndex: raised ? 1 : 2,
        },
      };
    }),
    {
      key: `who-${brief.who}`,
      toy: WHO_TOYS[brief.who],
      style: { width: "27%", maxWidth: 150, left: "1%", bottom: "3%", zIndex: 4 },
    },
    {
      key: `pace-${brief.pace}`,
      toy: PACE_TOYS[brief.pace],
      style: { width: "19%", maxWidth: 96, right: "3%", bottom: "4%", zIndex: 4 },
    },
    {
      key: `spend-${brief.spend}`,
      toy: SPEND_TOYS[brief.spend],
      style: { width: "15%", maxWidth: 72, right: wide ? "24%" : "19%", bottom: "1%", zIndex: 5 },
    },
  ];
  const keys = items.map((item) => item.key).join("|");

  useLayoutEffect(() => {
    const now = new Set(keys.split("|"));
    const before = seen.current;
    seen.current = now;
    if (!before || !canMove()) return;
    for (const element of box.current?.querySelectorAll<HTMLElement>("[data-k]") ?? []) {
      if (before.has(element.dataset.k!)) continue;
      gsap.from(element, {
        y: -120,
        scale: 0.4,
        rotate: -30,
        duration: 0.8,
        ease: "bounce.out",
        clearProps: "transform",
      });
    }
  }, [keys]);

  return (
    <aside ref={box} className="pack" aria-hidden>
      <span className="floor" />
      <Toy name="cloud" style={{ width: "22%", maxWidth: 110, right: "5%", top: "7%" }} />
      <Toy
        name="cloud"
        style={{ width: "15%", maxWidth: 70, left: wide ? "12%" : "45%", top: wide ? "30%" : "9%" }}
      />
      <Toy name="suitcase" className="case" style={{ zIndex: 1 }} />
      {items.map((item) => (
        <Toy key={item.key} name={item.toy} style={item.style} data-k={item.key} />
      ))}
      <Toy name="suitcase" className="front" style={{ zIndex: 3 }} />
      <div className="tag">
        <b>{title}</b>
        <small className="mut">{plural(brief.days, "day")}</small>
      </div>
    </aside>
  );
}
