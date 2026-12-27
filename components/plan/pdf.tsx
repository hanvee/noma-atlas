"use client";

import { Font, pdf } from "@react-pdf/renderer";
import { TOY_SHEET, type Toy } from "@/lib/plan/toys";
import { tripName } from "@/lib/plan/trip";
import { Booklet, localNameOf, needsDrawing, type Drawn, type Trip } from "./Booklet";

// This file and the PDF library are only downloaded when somebody exports a trip.

Font.register({
  family: "Inter",
  fonts: [
    { src: "/fonts/inter-medium.ttf", fontWeight: 500 },
    { src: "/fonts/inter-semibold.ttf", fontWeight: 600 },
  ],
});
// Place names must never be split with a hyphen.
Font.registerHyphenationCallback((word) => [word]);

const COLUMNS = 8;
const CELL = 288;
const TOY_PIXELS = 200;

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't draw pictures.");
  return { canvas, context };
}

/** Cuts the toys a trip uses out of the sprite sheet. */
async function cutToys(names: Set<Toy>) {
  const sheet = new Image();
  sheet.src = "/toys.webp";
  await sheet.decode();
  return Object.fromEntries(
    [...names].map((name) => {
      const index = TOY_SHEET.indexOf(name);
      const { canvas, context } = canvasOf(TOY_PIXELS, TOY_PIXELS);
      context.drawImage(
        sheet,
        (index % COLUMNS) * CELL,
        Math.floor(index / COLUMNS) * CELL,
        CELL,
        CELL,
        0,
        0,
        TOY_PIXELS,
        TOY_PIXELS,
      );
      return [name, canvas.toDataURL("image/png")];
    }),
  );
}

/** Draws a name with the device's own fonts, which know Japanese, Thai, Arabic and the rest. */
function drawWords(text: string, color: string, weight: number): Drawn {
  const size = 56;
  const font = `${weight} ${size}px system-ui, sans-serif`;
  const probe = canvasOf(1, 1).context;
  probe.font = font;
  const width = probe.measureText(text).width + 4;
  const height = size * 1.4;
  const { canvas, context } = canvasOf(width, height);
  context.font = font;
  context.fillStyle = color;
  context.textBaseline = "middle";
  context.fillText(text, 2, height / 2);
  return { src: canvas.toDataURL("image/png"), ratio: canvas.width / canvas.height };
}

/** Makes the trip booklet in the browser. Nothing is sent anywhere. */
export async function makeBooklet(trip: Trip) {
  const stops = trip.visits.flat().map((visit) => visit.stop);
  const toys = await cutToys(
    new Set<Toy>(["balloon", "suitcase", "plane", ...stops.map((stop) => stop.toy)]),
  );
  const words = new Map<string, Drawn>();
  const add = (text: string, color: string, weight: number) => {
    if (text && !words.has(text) && needsDrawing(text)) {
      words.set(text, drawWords(text, color, weight));
    }
  };
  add(tripName(trip.draft), "#0a0d12", 600);
  for (const base of trip.draft.bases) add(base.name, "#535862", 500);
  for (const stop of stops) {
    add(stop.name, "#0a0d12", 600);
    add(localNameOf(stop), "#535862", 500);
  }
  return pdf(<Booklet {...trip} art={{ toys, words }} />).toBlob();
}
