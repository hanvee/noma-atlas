import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { geoContains } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";

const SAMPLES = 16000;
const OUTPUT = new URL("../public/land-dots.json", import.meta.url);

const require = createRequire(import.meta.url);
const topology = JSON.parse(
  await readFile(require.resolve("world-atlas/land-50m.json"), "utf8"),
) as Topology<{ land: GeometryCollection }>;
const land = feature(topology, topology.objects.land);

const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const dots: number[] = [];

for (let i = 0; i < SAMPLES; i++) {
  const y = 1 - (i / (SAMPLES - 1)) * 2;
  const theta = goldenAngle * i;
  const lat = (Math.asin(y) * 180) / Math.PI;
  const lng = (((((theta * 180) / Math.PI) % 360) + 540) % 360) - 180;
  if (lat < -60) continue;
  if (geoContains(land, [lng, lat])) {
    dots.push(Math.round(lat * 100) / 100, Math.round(lng * 100) / 100);
  }
}

await writeFile(OUTPUT, JSON.stringify(dots));
console.log(`Wrote ${dots.length / 2} land dots to public/land-dots.json`);
