"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useCalm } from "@/components/plan/motion";

/** The live clay globe, over a still picture that stays when 3D isn't available. */
export function Globe() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<{ still: (value: boolean) => void; stop: () => void } | null>(null);
  const [ready, setReady] = useState(false);
  const calm = useCalm();
  const calmNow = useRef(calm);

  useEffect(() => {
    calmNow.current = calm;
    live.current?.still(calm);
  }, [calm]);

  useEffect(() => {
    let gone = false;
    const box = canvas.current?.parentElement;
    // A stopped WebGL canvas can't be reused, so each visit gets its own.
    const node = document.createElement("canvas");
    node.setAttribute("aria-hidden", "true");
    box?.append(node);
    import("@/components/toys/globe")
      .then(({ globe }) => (gone ? null : globe(node, { still: calmNow.current })))
      .then((globe) => {
        if (!globe) return;
        if (gone) return globe.stop();
        live.current = globe;
        setReady(true);
      })
      .catch(() => {
        // No WebGL: the still picture stays.
      });
    return () => {
      gone = true;
      live.current?.stop();
      live.current = null;
      node.remove();
      setReady(false);
    };
  }, []);

  return (
    <div className={`gl ${ready ? "on" : ""}`}>
      <Image
        src="/globe.webp"
        alt="A clay globe with a red gate on Japan, trees, boats and clouds."
        width={1200}
        height={1200}
        priority
        unoptimized
      />
      <canvas ref={canvas} hidden />
    </div>
  );
}
