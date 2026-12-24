import type { Metadata } from "next";
import { Explorer } from "@/components/map/Explorer";

export const metadata: Metadata = {
  title: "Globe explorer · Noma Atlas",
  description: "Search any city or country, fly to it and start a trip there.",
};

export default function ExplorePage() {
  return <Explorer token={process.env.NEXT_PUBLIC_MAPBOX_TOKEN || undefined} />;
}
