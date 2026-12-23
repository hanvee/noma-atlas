"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";
import type { MotionValue } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { StaticGlobe } from "./StaticGlobe";

const GlobeScene = dynamic(() => import("./GlobeScene"), {
  ssr: false,
  loading: () => <StaticGlobe />,
});

let webglSupport: boolean | undefined;

function supportsWebGL() {
  if (webglSupport === undefined) {
    try {
      const canvas = document.createElement("canvas");
      webglSupport = Boolean(
        canvas.getContext("webgl2") ?? canvas.getContext("webgl"),
      );
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

const subscribeNever = () => () => {};

export function HeroGlobe({
  scrollProgress,
}: {
  scrollProgress?: MotionValue<number>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion() ?? false;
  const webgl = useSyncExternalStore(subscribeNever, supportsWebGL, () => null);
  const [active, setActive] = useState(true);

  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) =>
      setActive(entry.isIntersecting),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={container} className="h-full w-full">
      {webgl === false ? (
        <StaticGlobe label="Globe with a travel route between two cities" />
      ) : webgl ? (
        <GlobeScene
          scrollProgress={scrollProgress}
          reducedMotion={reducedMotion}
          active={active}
        />
      ) : (
        <StaticGlobe />
      )}
    </div>
  );
}
