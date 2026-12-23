import { Hero } from "@/components/landing/Hero";
import { Reveal } from "@/components/landing/Reveal";
import { RouteArc } from "@/components/landing/RouteArc";
import { SiteNav } from "@/components/landing/SiteNav";
import { ButtonLink } from "@/components/ui/Button";
import { Link } from "@/components/ui/Link";
import { MediaFrame } from "@/components/ui/MediaFrame";
import { Section } from "@/components/ui/Section";

const plannerSteps = [
  "A day-by-day plan, checked against a strict schema before you see it.",
  "Each day drawn as its own route, with distance and travel time from a routing service.",
  "A budget estimate you can push down by asking for cheaper swaps.",
];

export default function Home() {
  return (
    <>
      <SiteNav />
      <main>
        <Hero />

        <Section tone="mist" aria-labelledby="search-heading">
          <div className="mx-auto max-w-[1024px] px-6">
            <Reveal className="flex flex-wrap items-end justify-between gap-4">
              <h2
                id="search-heading"
                className="font-display text-[32px] leading-[1.1] font-semibold md:text-feature-heading"
              >
                Search, then fly.
              </h2>
              <Link href="/explore" className="text-body">
                Open the globe
              </Link>
            </Reveal>

            <div className="mt-10 grid gap-5 md:grid-cols-12">
              <Reveal className="md:col-span-7">
                <MediaFrame className="flex h-full flex-col p-7 md:p-10">
                  <p className="font-display text-[24px] leading-[1.17] font-semibold">
                    Type a city. The camera takes you there.
                  </p>
                  <p className="mt-3 text-body text-slate">
                    Suggestions come from OpenStreetMap as you type. Pick one and
                    the globe turns and zooms to it.
                  </p>
                  <div
                    aria-hidden
                    className="mt-10 rounded-[22px] bg-studio-mist p-5 md:mt-auto"
                  >
                    <p className="rounded-input bg-gallery-white px-6 py-3 text-body shadow-subtle-2">
                      Kyoto
                    </p>
                    <div className="mt-3 rounded-[18px] bg-gallery-white px-6 py-4">
                      <p className="text-body font-semibold">Kyoto</p>
                      <p className="text-body-small text-slate">
                        Kyoto Prefecture, Japan
                      </p>
                      <p className="mt-2 text-body-small text-launch-orange tabular-nums">
                        35.0116° N, 135.7681° E
                      </p>
                    </div>
                  </div>
                </MediaFrame>
              </Reveal>

              <Reveal className="md:col-span-5" delay={0.1}>
                <MediaFrame className="flex h-full flex-col p-7 md:p-10">
                  <p className="font-display text-[24px] leading-[1.17] font-semibold">
                    Countries frame themselves.
                  </p>
                  <p className="mt-3 text-body text-slate">
                    Pick a country and the view fits its full extent, outlying
                    islands included.
                  </p>
                  <dl className="mt-10 grid grid-cols-2 gap-4 md:mt-auto">
                    <div>
                      <dt className="text-body-small text-slate">North edge</dt>
                      <dd className="font-display text-[28px] font-semibold tabular-nums">
                        45.7° N
                      </dd>
                    </div>
                    <div>
                      <dt className="text-body-small text-slate">South edge</dt>
                      <dd className="font-display text-[28px] font-semibold tabular-nums">
                        20.2° N
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-compact-control text-slate">
                    Japan&apos;s bounds as returned by Photon.
                  </p>
                </MediaFrame>
              </Reveal>
            </div>
          </div>
        </Section>

        <Section aria-labelledby="pins-heading" className="overflow-hidden">
          <div className="mx-auto grid max-w-[1024px] items-center gap-12 px-6 md:grid-cols-2">
            <Reveal>
              <p className="font-display text-product-kicker font-semibold">
                Where pins come from
              </p>
              <h2
                id="pins-heading"
                className="mt-4 font-display text-[32px] leading-[1.1] font-semibold md:text-feature-heading"
              >
                Every pin comes from a map, not a guess.
              </h2>
              <p className="mt-6 text-body">
                Places are looked up in OpenStreetMap, so a pin lands where the
                place really is. When the trip planner arrives, the AI picks
                places by name and the map services decide where they sit.
              </p>
            </Reveal>
            <div className="md:-mr-6 xl:-mr-24">
              <RouteArc />
            </div>
          </div>
        </Section>

        <Section tone="mist" id="planner" aria-labelledby="planner-heading">
          <div className="mx-auto max-w-[1024px] px-6">
            <Reveal className="max-w-[720px]">
              <p className="text-compact-control font-semibold text-launch-orange">
                In development
              </p>
              <h2
                id="planner-heading"
                className="mt-3 font-display text-[32px] leading-[1.1] font-semibold md:text-feature-heading"
              >
                Describe a trip. Watch it land on the globe.
              </h2>
            </Reveal>

            <div className="mt-10 grid gap-10 md:grid-cols-12 md:gap-5">
              <Reveal className="md:col-span-7">
                <MediaFrame className="p-7 md:p-10">
                  <p className="text-body-small text-slate">
                    A prompt the planner is being built to handle
                  </p>
                  <blockquote className="mt-4 font-display text-[24px] leading-[1.25] font-semibold md:text-[28px]">
                    “Find me beautiful destinations in Japan for a 5-day trip
                    with a budget of $700. I love architecture, technology, and
                    unique experiences.”
                  </blockquote>
                </MediaFrame>
              </Reveal>
              <Reveal className="md:col-span-5 md:pl-6" delay={0.1}>
                <ul className="divide-y divide-hairline-silver">
                  {plannerSteps.map((step) => (
                    <li key={step} className="py-5 text-body first:pt-0">
                      {step}
                    </li>
                  ))}
                </ul>
                <div className="mt-6">
                  <ButtonLink href="/explore" variant="outlined">
                    Try the globe while you wait
                  </ButtonLink>
                </div>
              </Reveal>
            </div>
          </div>
        </Section>
      </main>

      <footer className="border-t border-hairline-silver bg-studio-mist">
        <div className="mx-auto flex max-w-[1024px] flex-col gap-4 px-6 py-10 text-body-small text-slate md:flex-row md:items-start md:justify-between">
          <div>
            <p className="font-semibold text-ink">Noma Atlas</p>
            <p className="mt-1">A portfolio project by hanvee.</p>
          </div>
          <div className="flex flex-col gap-2 md:items-end">
            <Link href="https://github.com/hanvee/noma-atlas">
              Source on GitHub
            </Link>
            <p>
              Map data © OpenStreetMap contributors. Maps © Mapbox. Search by
              Photon.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
