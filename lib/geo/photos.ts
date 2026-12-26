import "server-only";
import { cacheLife } from "next/cache";
import { z } from "zod";
import { sameName } from "@/lib/plan/names";
import type { Photo } from "@/lib/plan/schema";
import { straightLineKm } from "@/lib/plan/travel";

const WIKIPEDIA = "https://en.wikipedia.org/w/api.php";
const COMMONS = "https://commons.wikimedia.org/w/api.php";
const MAX_KM = 2;

const pagesSchema = z.object({
  query: z
    .object({
      pages: z.array(
        z.object({
          title: z.string(),
          index: z.number().default(0),
          pageimage: z.string().optional(),
          thumbnail: z.object({ source: z.url() }).optional(),
          coordinates: z.array(z.object({ lat: z.number(), lon: z.number() })).optional(),
        }),
      ),
    })
    .optional(),
});

const creditSchema = z.object({
  query: z.object({
    pages: z.array(
      z.object({
        imageinfo: z
          .array(
            z.object({
              descriptionurl: z.url(),
              extmetadata: z.object({
                Artist: z.object({ value: z.string() }).optional(),
                LicenseShortName: z.object({ value: z.string() }).optional(),
              }),
            }),
          )
          .optional(),
      }),
    ),
  }),
});

const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

// Wikipedia refuses bursts, so lookups wait their turn and pause when it asks them to.
const AT_ONCE = 2;
const waiting: Array<() => void> = [];
let running = 0;
let pausedUntil = 0;

/** Seconds until Wikipedia accepts lookups again; 0 when it does now. */
export const photoPause = () => Math.max(0, Math.ceil((pausedUntil - Date.now()) / 1000));

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>((next) => waiting.push(next));
  else running += 1;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}

async function query(base: string, params: Record<string, string>) {
  const url = new URL(base);
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    ...params,
  }).toString();
  return inTurn(async () => {
    for (let attempt = 0; ; attempt += 1) {
      const pause = pausedUntil - Date.now();
      if (pause > 2500) throw new Error("Photo search is paused");
      if (pause > 0) await sleep(pause);
      const response = await fetch(url, {
        headers: { "User-Agent": "TripPlanner/1.0" },
        signal: AbortSignal.timeout(6000),
      });
      if (response.ok) return (await response.json()) as unknown;
      if (response.status === 429) {
        const wait = Math.min(120, Number(response.headers.get("retry-after")) || 2);
        pausedUntil = Math.max(pausedUntil, Date.now() + wait * 1000);
        if (attempt < 2) continue;
      }
      throw new Error(`Photo search failed with status ${response.status}`);
    }
  });
}

/**
 * A photo from the Wikipedia article about a place. The article must be located near the
 * place, so a similarly named place elsewhere never supplies the picture.
 */
export async function findPhoto(name: string, lng: number, lat: number): Promise<Photo | null> {
  "use cache";
  cacheLife("weeks");

  const found = pagesSchema.parse(
    await query(WIKIPEDIA, {
      generator: "search",
      gsrsearch: name,
      gsrlimit: "6",
      prop: "pageimages|coordinates",
      piprop: "thumbnail|name",
      pithumbsize: "500",
      pilimit: "6",
      colimit: "6",
    }),
  );
  const page = (found.query?.pages ?? [])
    .sort((a, b) => a.index - b.index)
    .find((candidate) => {
      const at = candidate.coordinates?.[0];
      return (
        candidate.thumbnail &&
        candidate.pageimage &&
        at &&
        straightLineKm({ lng: at.lon, lat: at.lat }, { lng, lat }) <= MAX_KM &&
        sameName(candidate.title.replace(/\s*\(.*\)$/, ""), name)
      );
    });
  if (!page?.thumbnail || !page.pageimage) return null;

  const credit = creditSchema.safeParse(
    await query(COMMONS, {
      titles: `File:${page.pageimage}`,
      prop: "imageinfo",
      iiprop: "extmetadata|url",
      iiextmetadatafilter: "Artist|LicenseShortName",
    }),
  );
  const info = credit.success ? credit.data.query.pages[0]?.imageinfo?.[0] : undefined;
  // Without a known licence the photo can't be credited, so it isn't shown.
  if (!info?.extmetadata.LicenseShortName) return null;
  return {
    src: page.thumbnail.source.split("?")[0],
    credit: plain(info.extmetadata.Artist?.value ?? "") || "Unknown author",
    license: plain(info.extmetadata.LicenseShortName.value),
    page: info.descriptionurl,
  };
}
