export type PlaceQuery = {
  q: string;
  lang?: "en" | "de" | "fr";
  limit?: number;
  layers?: Array<"country" | "state" | "city">;
  near?: { lng: number; lat: number };
};

export class PlaceSearchError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
