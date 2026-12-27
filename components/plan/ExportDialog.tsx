"use client";

import gsap from "gsap";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Toy } from "@/components/toys/Toy";
import { rangeLabel } from "@/lib/plan/calendar";
import { exportFileName, plural, tripName } from "@/lib/plan/trip";
import { Dialog } from "./Dialog";
import { canMove } from "./motion";
import { usePlanner } from "./usePlanner";

type Ready = { file: File; url: string; share: boolean };

/** Makes the PDF, then offers it. Sharing needs a fresh tap, so it can't start by itself. */
export function ExportDialog({ onCopy, onClose }: { onCopy: () => void; onClose: () => void }) {
  const { draft, visits, toast } = usePlanner();
  // The trip as it was when the dialog opened. It can't change while the dialog is up.
  const [trip] = useState({ draft, visits });
  const [ready, setReady] = useState<Ready | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const cover = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let url = "";
    let gone = false;
    (async () => {
      try {
        const { makeBooklet } = await import("./pdf");
        const blob = await makeBooklet(trip);
        if (gone) return;
        const file = new File([blob], exportFileName(trip.draft), { type: "application/pdf" });
        url = URL.createObjectURL(file);
        setReady({ file, url, share: navigator.canShare?.({ files: [file] }) ?? false });
      } catch (error) {
        console.error("The PDF could not be made:", error);
        if (!gone) setFailed(true);
      }
    })();
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [trip, attempt]);

  useLayoutEffect(() => {
    if (!ready || !cover.current || !canMove()) return;
    const pop = gsap.from(cover.current, {
      rotate: -9,
      y: 26,
      scale: 0.9,
      duration: 0.7,
      ease: "back.out(1.7)",
      clearProps: "transform",
    });
    return () => void pop.revert();
  }, [ready]);

  async function share({ file }: Ready) {
    try {
      await navigator.share({ files: [file], title: file.name });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast("Sharing didn’t work here. Download the PDF instead.");
      onClose();
    }
  }

  const { brief } = trip.draft;
  const toys = [...new Set(trip.visits.flat().map(({ stop }) => stop.toy))].slice(0, 3);
  return (
    <Dialog title="Take your trip with you" className="exp" onClose={onClose}>
      <p className="mut">
        A PDF with every day, route sketches and Google Maps links. You can read it offline or print
        it.
      </p>
      <div className={`stage ${ready ? "ready" : ""}`} aria-hidden>
        <div ref={cover} className="booklet">
          <small>{plural(brief.days, "day")} in</small>
          <b>{tripName(trip.draft)}</b>
          {brief.startDate && <small>{rangeLabel(brief.startDate, brief.days)}</small>}
          <span>
            {toys.map((toy) => (
              <Toy key={toy} name={toy} />
            ))}
          </span>
        </div>
      </div>
      <p className="sm" role="status">
        {failed
          ? "The PDF couldn’t be made. Your trip is still saved here."
          : ready
            ? `Ready. ${(ready.file.size / 1e6).toFixed(1)} MB.`
            : "Making your booklet"}
      </p>
      <div className="take">
        {failed ? (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        ) : ready ? (
          <a className="btn" href={ready.url} download={ready.file.name}>
            Download PDF
          </a>
        ) : (
          <button type="button" className="btn" disabled>
            Download PDF
          </button>
        )}
        {ready?.share && (
          <button type="button" className="btn alt" onClick={() => void share(ready)}>
            Share
          </button>
        )}
      </div>
      <div className="take">
        <button
          type="button"
          className="lnk"
          onClick={() => {
            onClose();
            onCopy();
          }}
        >
          Copy as text
        </button>
        <button type="button" className="lnk" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
