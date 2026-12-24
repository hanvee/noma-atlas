"use client";

import gsap from "gsap";
import NextLink from "next/link";
import { useLayoutEffect, useRef } from "react";
import { canMove, useCalm } from "@/components/plan/motion";
import { MotionButton } from "@/components/plan/MotionButton";
import { Toy } from "@/components/toys/Toy";
import type { Toy as ToyName } from "@/lib/plan/toys";
import { Globe } from "./Globe";
import { ResumeCard } from "./ResumeCard";

const FLOATING: Array<{ toy: ToyName; width: number; left: number; top: number }> = [
  { toy: "plane", width: 150, left: 3, top: 250 },
  { toy: "star", width: 84, left: 90, top: 96 },
  { toy: "noodles", width: 120, left: 82, top: 410 },
  { toy: "moon", width: 90, left: 9, top: 450 },
];

function Cloud({ side, bottom, width }: { side: "left" | "right"; bottom: number; width: string }) {
  return (
    <span className="cl" style={{ [side]: "-9%", bottom, width }}>
      <svg viewBox="0 0 400 190" width="100%" aria-hidden>
        <defs>
          <linearGradient id={`cloud-${side}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset=".25" stopColor="#fff" />
            <stop offset="1" stopColor="#d9edff" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#cloud-${side})`}
          d="M60 190a60 60 0 0 1-6-119A86 86 0 0 1 206 44a62 62 0 0 1 96 40 54 54 0 1 1 38 106z"
        />
      </svg>
    </span>
  );
}

export function Hero() {
  const section = useRef<HTMLElement>(null);
  const calm = useCalm();

  useLayoutEffect(() => {
    if (!canMove()) return;
    const context = gsap.context(() => {
      gsap.from(".hero h1 .w", {
        yPercent: 60,
        opacity: 0,
        rotate: 4,
        duration: 0.8,
        stagger: 0.07,
        ease: "back.out(1.5)",
        clearProps: "all",
      });
      gsap.from(".gl", { y: 140, duration: 1.2, ease: "expo.out" });
      gsap.from(".fl", {
        scale: 0,
        duration: 0.8,
        delay: 0.4,
        stagger: 0.08,
        ease: "back.out(1.6)",
      });
      gsap.utils.toArray<HTMLElement>(".fl .toy").forEach((toy, i) =>
        gsap.to(toy, {
          y: i % 2 ? 14 : -16,
          rotate: i % 2 ? 6 : -5,
          duration: 2.4 + i * 0.4,
          yoyo: true,
          repeat: -1,
          ease: "sine.inOut",
        }),
      );
    }, section);
    return () => context.revert();
  }, [calm]);

  return (
    <>
      <header className="nav">
        <NextLink href="/" aria-label="Noma Atlas home">
          <Toy name="balloon" />
          <span>Noma Atlas</span>
        </NextLink>
        <span className="right" />
        <MotionButton calm={calm} />
        <NextLink href="/plan" className="btn sm">
          Plan a trip
        </NextLink>
      </header>
      <section className="hero" ref={section}>
        {FLOATING.map(({ toy, width, left, top }) => (
          <span
            key={toy}
            className="fl"
            data-t={toy}
            style={{
              width: `clamp(${width / 2}px,${width / 12}vw,${width}px)`,
              left: `${left}%`,
              top,
            }}
          >
            <Toy name={toy} />
          </span>
        ))}
        <h1>
          <span className="w">Explore.</span>{" "}
          <span className="w">
            <Toy name="gate" />
          </span>{" "}
          <span className="w">Discover.</span>
          <br />
          <span className="w">
            <Toy name="train" />
          </span>{" "}
          <span className="w">Go.</span>{" "}
          <span className="w">
            <Toy name="boat" />
          </span>
        </h1>
        <p>Pick places you like. We’ll turn them into days that make sense on a map.</p>
        <div className="cta">
          <NextLink href="/plan" className="btn">
            Plan a trip
          </NextLink>
          <NextLink href="/explore" className="lnk">
            Open the globe
          </NextLink>
        </div>
        <ResumeCard />
        <Globe />
        <Cloud side="left" bottom={-40} width="min(46%,480px)" />
        <Cloud side="right" bottom={-56} width="min(54%,560px)" />
      </section>
    </>
  );
}
