import "server-only";
import type { Place } from "@/lib/places";
import { searchMapbox } from "./mapbox-search";
import { searchPhoton } from "./photon";
import { PlaceSearchError, type PlaceQuery } from "./query";

export { PlaceSearchError, type PlaceQuery };

const PHOTON_COOLDOWN_MS = 60 * 1000;
const RETRY_MS = 700;
let photonDownUntil = 0;

/**
 * Photon first, because its OSM results may be stored. Mapbox Search Box is the
 * fallback when Photon fails; its results are display-only under Mapbox terms,
 * so they are not cached.
 */
export async function searchPlaces(
  query: PlaceQuery,
): Promise<{ places: Place[]; source: "photon" | "mapbox" }> {
  let photonError: unknown;
  if (Date.now() >= photonDownUntil) {
    try {
      const places = await searchPhoton(query).catch(async () => {
        // One hiccup is common on a free service, so try again before switching.
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
        return searchPhoton(query);
      });
      return { places, source: "photon" };
    } catch (error) {
      photonError = error;
      photonDownUntil = Date.now() + PHOTON_COOLDOWN_MS;
      console.warn("Photon paused:", error instanceof Error ? error.message : error);
    }
  }

  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  if (token) {
    try {
      return { places: await searchMapbox(query, token), source: "mapbox" };
    } catch {
      // Report the place search as down below.
    }
  }

  throw photonError instanceof PlaceSearchError
    ? photonError
    : new PlaceSearchError("The place search service is unavailable right now.", 502);
}
