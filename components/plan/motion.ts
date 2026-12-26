import gsap from "gsap";
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

const KEY = "noma-calm";
const listeners = new Set<() => void>();
let calm: boolean | null = null;

function readCalm() {
  if (calm === null) {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      // Storage may be blocked; the system setting still counts.
    }
    calm = saved === null ? matchMedia("(prefers-reduced-motion: reduce)").matches : saved === "1";
  }
  return calm;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Whether animation is paused, by the system setting or the pause button. */
export const useCalm = () => useSyncExternalStore(subscribe, readCalm, () => true);

export function setCalm(next: boolean) {
  calm = next;
  try {
    localStorage.setItem(KEY, next ? "1" : "0");
  } catch {
    // The choice still holds until the tab closes.
  }
  if (next) gsap.globalTimeline.getChildren().forEach((tween) => tween.progress(1).kill());
  listeners.forEach((listener) => listener());
}

export const canMove = () => typeof window !== "undefined" && !readCalm();

const WIDE = "(min-width: 1000px)";
export const isWide = () => matchMedia(WIDE).matches;
export const useWide = () =>
  useSyncExternalStore(
    (listener) => {
      const query = matchMedia(WIDE);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    isWide,
    () => false,
  );

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];

/** Runs a state change and slides the matching elements from their old place to the new one. */
export function flip(selector: string, change: () => void) {
  if (!canMove()) return change();
  const before = new Map(
    all(selector)
      .filter((el) => el.offsetWidth)
      .map((el) => [el.dataset.flip, el.getBoundingClientRect()]),
  );
  flushSync(change);
  for (const el of all(selector)) {
    if (!el.offsetWidth) continue;
    const old = before.get(el.dataset.flip);
    const now = el.getBoundingClientRect();
    if (!old) {
      gsap.from(el, { opacity: 0, scale: 0.92, duration: 0.35, clearProps: "opacity,transform" });
      continue;
    }
    const x = old.left - now.left;
    const y = old.top - now.top;
    if (Math.abs(x) + Math.abs(y) > 2) {
      gsap.from(el, { x, y, duration: 0.5, ease: "power3.out", clearProps: "transform" });
    }
  }
}

export function enter(selector: string) {
  const targets = all(selector);
  if (!canMove() || !targets.length) return;
  gsap.from(targets, {
    y: 26,
    opacity: 0,
    duration: 0.55,
    stagger: 0.05,
    ease: "expo.out",
    clearProps: "opacity,transform",
  });
}

export function bounce(target: Element | null | undefined) {
  if (!target || !canMove()) return;
  gsap.fromTo(
    target,
    { scale: 0.72, rotate: -14 },
    { scale: 1, rotate: 0, duration: 0.85, ease: "elastic.out(1.1,.45)", clearProps: "transform" },
  );
}

/** Sends a copy of a toy from one place to another. */
export function fly(from: DOMRect | undefined, toy: HTMLElement | null, to: HTMLElement | null) {
  const target = to?.getBoundingClientRect();
  if (!canMove() || !from || !toy || !to || !target?.width) return;
  const copy = document.createElement("i");
  copy.className = "toy fc";
  copy.style.cssText = `${toy.style.cssText};width:${from.width}px`;
  document.body.append(copy);
  gsap.set(to, { opacity: 0 });
  gsap
    .timeline({
      onComplete() {
        copy.remove();
        gsap.set(to, { clearProps: "opacity" });
        gsap.from(to, { scale: 1.5, duration: 0.4, ease: "back.out(3)", clearProps: "transform" });
      },
    })
    .set(copy, { x: from.left, y: from.top, transformOrigin: "0 0" })
    .to(copy, { x: target.left, duration: 0.6, ease: "power1.in" }, 0)
    .to(
      copy,
      { y: target.top, scale: target.width / from.width, duration: 0.6, ease: "back.in(1.4)" },
      0,
    );
}

export function confetti() {
  const box = document.querySelector(".card0")?.getBoundingClientRect();
  if (!box || !canMove()) return;
  const colors = ["#0069e0", "#ffd45c", "#ff7350", "#9fe8bf", "#c9a8ff"];
  const x = box.left + box.width / 2;
  const y = box.top + Math.min(box.height, 240) * 0.7;
  for (let i = 0; i < 44; i += 1) {
    const bit = document.createElement("i");
    const size = 7 + Math.random() * 8;
    bit.className = "bit";
    bit.style.cssText = `width:${size}px;height:${size * (i % 3 ? 1 : 0.5)}px;background:${colors[i % 5]};border-radius:${i % 2 ? "50%" : "3px"}`;
    document.body.append(bit);
    gsap
      .timeline({ onComplete: () => bit.remove() })
      .set(bit, { x, y })
      .to(bit, {
        x: x + (Math.random() - 0.5) * box.width * 1.05,
        y: y - 60 - Math.random() * 200,
        rotate: Math.random() * 360,
        duration: 0.7,
        ease: "power3.out",
      })
      .to(bit, { y: "+=260", rotate: "+=200", opacity: 0, duration: 1.1, ease: "power1.in" });
  }
}
