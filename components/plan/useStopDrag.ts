"use client";

import gsap from "gsap";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { canMove, isWide } from "./motion";

export type DropTarget = { day: number | "spare"; index: number | null };

type Drag = {
  id: string;
  source: HTMLElement;
  ghost: HTMLElement | null;
  startX: number;
  startY: number;
  grabX: number;
  grabY: number;
  x: number;
  y: number;
  tilt: number;
};

const same = (a: DropTarget | null, b: DropTarget | null) =>
  a?.day === b?.day && a?.index === b?.index;

/**
 * Drags a stop by mouse, finger or pen. Lists carry `data-list`, day tabs carry `data-tab`.
 * Fingers drag by the handle only, so the page can still be scrolled.
 */
export function useStopDrag(onDrop: (id: string, target: DropTarget) => void) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const drag = useRef<Drag | null>(null);
  const aim = useRef<DropTarget | null>(null);
  const drop = useRef(onDrop);
  useEffect(() => {
    drop.current = onDrop;
  });

  useEffect(() => {
    let scroller = 0;

    function aimAt(next: DropTarget | null) {
      if (same(aim.current, next)) return;
      aim.current = next;
      setTarget(next);
    }

    function look(now: Drag) {
      const under = document.elementsFromPoint(now.x, now.y);
      const tab = under.map((el) => el.closest<HTMLElement>("[data-tab]")).find(Boolean);
      if (tab) return aimAt({ day: Number(tab.dataset.tab), index: null });
      const zone = under.map((el) => el.closest<HTMLElement>(".day, .tray")).find(Boolean);
      const list = zone?.querySelector<HTMLElement>("[data-list]");
      if (!list) return aimAt(null);
      const stops = [...list.querySelectorAll<HTMLElement>(".stop:not(.drag)")];
      const grid = list.dataset.list === "spare" && isWide();
      const before = stops.findIndex((stop) => {
        const box = stop.getBoundingClientRect();
        return grid
          ? now.y < box.bottom && now.x < box.left + box.width / 2
          : now.y < box.top + box.height / 2;
      });
      aimAt({
        day: list.dataset.list === "spare" ? "spare" : Number(list.dataset.list),
        index: before < 0 ? stops.length : before,
      });
    }

    function scrollEdges() {
      const now = drag.current;
      if (!now?.ghost) return;
      const panel = isWide() ? document.scrollingElement : document.querySelector(".list");
      const top = isWide() ? 130 : (panel?.getBoundingClientRect().top ?? 0) + 10;
      const move = now.y < top ? -10 : now.y > innerHeight - 120 ? 10 : 0;
      if (move && panel) panel.scrollTop += move;
      const row = document.querySelector(".days");
      if (isWide() && row) {
        const box = row.getBoundingClientRect();
        if (now.x > box.right - 40 && now.x < box.right + 40) row.scrollLeft += 10;
        else if (now.x < box.left + 30) row.scrollLeft -= 10;
      }
      look(now);
      scroller = requestAnimationFrame(scrollEdges);
    }

    function onMove(event: PointerEvent) {
      const now = drag.current;
      if (!now) return;
      const turn = event.clientX - now.x;
      now.x = event.clientX;
      now.y = event.clientY;
      if (!now.ghost) {
        if (Math.hypot(now.x - now.startX, now.y - now.startY) < 6) return;
        const box = now.source.getBoundingClientRect();
        now.grabX = now.startX - box.left;
        now.grabY = now.startY - box.top;
        const ghost = now.source.cloneNode(true) as HTMLElement;
        ghost.removeAttribute("data-flip");
        ghost.setAttribute("aria-hidden", "true");
        ghost.inert = true;
        ghost.classList.add("ghost");
        ghost.style.cssText = `left:0;top:0;width:${box.width}px`;
        document.body.append(ghost);
        now.ghost = ghost;
        setDragging(now.id);
        scroller = requestAnimationFrame(scrollEdges);
      }
      event.preventDefault();
      now.tilt = now.tilt * 0.85 + Math.max(-7, Math.min(7, turn * 0.7)) * 0.15;
      now.ghost.style.transform = `translate(${now.x - now.grabX}px,${now.y - now.grabY}px) rotate(${(1 + now.tilt).toFixed(1)}deg) scale(1.02)`;
      look(now);
    }

    function finish(accept: boolean) {
      const now = drag.current;
      drag.current = null;
      if (!now?.ghost) return;
      cancelAnimationFrame(scroller);
      const from = now.ghost.getBoundingClientRect();
      now.ghost.remove();
      const goal = aim.current;
      aim.current = null;
      setTarget(null);
      setDragging(null);
      if (accept && goal) drop.current(now.id, goal);
      requestAnimationFrame(() => {
        const landed = document.querySelector<HTMLElement>(
          `.stop[data-stop="${CSS.escape(now.id)}"]`,
        );
        if (!landed?.offsetWidth || !canMove()) return;
        gsap.killTweensOf(landed);
        gsap.set(landed, { clearProps: "transform,opacity" });
        const to = landed.getBoundingClientRect();
        gsap.fromTo(
          landed,
          { x: from.left - to.left, y: from.top - to.top, rotate: 2, scale: 1.04 },
          {
            x: 0,
            y: 0,
            rotate: 0,
            scale: 1,
            duration: 0.55,
            ease: "back.out(1.6)",
            clearProps: "transform",
          },
        );
      });
    }
    const onUp = () => finish(true);
    const onCancel = () => finish(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish(false);
    };

    document.addEventListener("pointermove", onMove, { passive: false });
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onCancel);
    document.addEventListener("keydown", onKey);
    return () => {
      finish(false);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onCancel);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const start = useCallback((id: string, event: ReactPointerEvent<HTMLElement>) => {
    const from = event.target as HTMLElement;
    if (event.button !== 0 || from.closest(".mv, .legb, .count")) return;
    if (event.pointerType !== "mouse" && !from.closest(".grip")) return;
    drag.current = {
      id,
      source: event.currentTarget,
      ghost: null,
      startX: event.clientX,
      startY: event.clientY,
      grabX: 0,
      grabY: 0,
      x: event.clientX,
      y: event.clientY,
      tilt: 0,
    };
  }, []);

  return { dragging, target, start };
}
