"use client";

import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import { useRef } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Link } from "@/components/ui/Link";
import { HeroGlobe } from "./HeroGlobe";

const ease = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  const section = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion() ?? false;
  const { scrollYProgress } = useScroll({
    target: section,
    offset: ["start start", "end start"],
  });
  const globeY = useTransform(
    scrollYProgress,
    [0, 1],
    [0, reducedMotion ? 0 : 120],
  );

  const enter = (delay: number) => ({
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: reducedMotion
      ? { duration: 0 }
      : { duration: 0.8, ease, delay },
  });

  return (
    <section
      ref={section}
      className="overflow-hidden bg-gallery-white pt-16 md:pt-20"
    >
      <div className="mx-auto max-w-[980px] px-6 text-center">
        <motion.p
          {...enter(0)}
          className="font-display text-product-kicker font-semibold"
        >
          Noma Atlas
        </motion.p>
        <motion.h1
          {...enter(0.08)}
          className="mt-4 font-display text-hero-display-sm font-semibold text-balance md:text-hero-display"
        >
          Explore. Discover. Go.
        </motion.h1>
        <motion.p
          {...enter(0.16)}
          className="mx-auto mt-6 max-w-[560px] text-body text-pretty"
        >
          Turn the globe, search any city or country, and fly straight to it.
          Trip plans that draw themselves on the map come next.
        </motion.p>
        <motion.div
          {...enter(0.24)}
          className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-4"
        >
          <ButtonLink href="/explore">Open the globe</ButtonLink>
          <Link href="#planner" className="text-body">
            Read about the trip planner
          </Link>
        </motion.div>
      </div>

      <motion.div
        style={{ y: globeY }}
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={
          reducedMotion ? { duration: 0 } : { duration: 1.2, ease, delay: 0.2 }
        }
        className="relative mx-auto mt-6 h-[min(118vw,560px)] max-w-[1100px] px-2 md:mt-2 md:h-[min(78vh,760px)]"
      >
        <HeroGlobe scrollProgress={scrollYProgress} />
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-6 md:bottom-10">
          <p className="rounded-card bg-gallery-white px-5 py-3 text-body-small shadow-subtle">
            <span className="font-semibold">Drag to turn it.</span>{" "}
            <span className="text-slate">Arrow keys work too.</span>
          </p>
        </div>
      </motion.div>
    </section>
  );
}
