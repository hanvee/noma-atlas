"use client";

import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";

export function RouteArc() {
  const figure = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: figure,
    offset: ["start end", "center center"],
  });
  const pathLength = useTransform(scrollYProgress, [0.1, 1], [0, 1]);
  const endOpacity = useTransform(scrollYProgress, [0.9, 1], [0, 1]);

  return (
    <div ref={figure} className="relative">
      <svg
        viewBox="0 0 640 420"
        className="h-auto w-full"
        role="img"
        aria-label="A route arc from Jakarta to Tokyo"
      >
        <circle cx="96" cy="330" r="7" fill="#b64400" />
        <text
          x="96"
          y="378"
          textAnchor="middle"
          className="fill-ink font-display text-[28px] font-semibold"
        >
          Jakarta
        </text>
        <motion.path
          d="M96 330 C 180 80, 430 40, 560 150"
          fill="none"
          stroke="#b64400"
          strokeWidth="3"
          strokeLinecap="round"
          style={{ pathLength }}
          className="motion-reduce:[stroke-dasharray:none]"
        />
        <motion.g
          style={{ opacity: endOpacity }}
          className="motion-reduce:!opacity-100"
        >
          <circle cx="560" cy="150" r="7" fill="#b64400" />
          <text
            x="560"
            y="198"
            textAnchor="middle"
            className="fill-ink font-display text-[28px] font-semibold"
          >
            Tokyo
          </text>
        </motion.g>
      </svg>
    </div>
  );
}
