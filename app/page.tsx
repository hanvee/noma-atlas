import NextLink from "next/link";
import { Hero } from "@/components/landing/Hero";
import { Toy } from "@/components/toys/Toy";
import type { Toy as ToyName } from "@/lib/plan/toys";

const STEPS: Array<{ toy: ToyName; title: string; text: string }> = [
  { toy: "suitcase", title: "Basics", text: "Where, how long and who’s coming." },
  { toy: "gate", title: "Places", text: "Keep what you like, skip the rest." },
  { toy: "walker", title: "Days", text: "Drag stops until each day feels right." },
  { toy: "car", title: "Trip", text: "Play it on the map, then take it with you." },
];
const PARADE: ToyName[] = ["pagoda", "lighthouse", "train", "blossom", "castle", "bath"];

export default function Home() {
  return (
    <>
      <a className="skiplink" href="#main">
        Skip to content
      </a>
      <main id="main" tabIndex={-1}>
        <Hero />
        <section className="sect">
          <h2>Four small steps</h2>
          <ol className="tiles">
            {STEPS.map(({ toy, title, text }) => (
              <li key={title}>
                <Toy name={toy} />
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="last">
          <div className="parade" aria-hidden>
            {PARADE.map((toy) => (
              <Toy key={toy} name={toy} />
            ))}
          </div>
          <h2>Where to first?</h2>
          <NextLink href="/plan" className="btn">
            Plan a trip
          </NextLink>
        </section>
      </main>
      <footer className="foot">
        <p>
          A portfolio project by hanvee.{" "}
          <a href="https://github.com/hanvee/noma-atlas">Source on GitHub</a>
        </p>
        <p>
          Map data © OpenStreetMap contributors. Maps © Mapbox. Search by Photon and Mapbox. Photos
          from Wikimedia Commons.
        </p>
      </footer>
    </>
  );
}
