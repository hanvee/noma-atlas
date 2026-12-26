import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanLoader } from "@/components/plan/PlanLoader";

export const metadata: Metadata = {
  title: "Plan a trip · Noma Atlas",
  description: "Pick places you like and turn them into days that make sense on a map.",
};

export default function PlanPage() {
  return (
    <Suspense>
      <PlanLoader token={process.env.NEXT_PUBLIC_MAPBOX_TOKEN || undefined} />
    </Suspense>
  );
}
