"use client";

import { useRef, useState, type ReactNode } from "react";
import { Toy } from "@/components/toys/Toy";
import { applyChanges, ChangeError } from "@/lib/plan/changes";
import { formatCost } from "@/lib/plan/schedule";
import type { Change } from "@/lib/plan/schema";
import { fetchChanges, messageOf } from "./api";
import { usePlanner } from "./usePlanner";

export function ChangeBox() {
  const { draft, days, byId, edit } = usePlanner();
  const [request, setRequest] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<{ summary: string; changes: Change[] } | null>(null);
  const asked = useRef(0);

  const examples = ["Make day 2 cheaper", "Slow down day 1", "Add a good dinner to day 3"].filter(
    (text) => Number(text.match(/\d/)?.[0]) <= days.length,
  );

  async function ask(text: string) {
    setRequest(text);
    setPreview(null);
    if (text.trim().length < 3) {
      setNote("Describe a change first, like “Make day 2 cheaper”.");
      return;
    }
    setNote("");
    setBusy(true);
    asked.current += 1;
    const turn = asked.current;
    try {
      const answer = await fetchChanges({
        request: text.trim(),
        brief: draft.brief,
        bases: draft.bases,
        days,
      });
      if (turn !== asked.current) return;
      if (answer.changes.length) setPreview(answer);
      else setNote(answer.summary || "Nothing to change for that request.");
    } catch (error) {
      if (turn === asked.current) setNote(messageOf(error));
    }
    setBusy(false);
  }

  function describe(change: Change): ReactNode {
    if (change.type === "add") {
      return (
        <>
          <ins>
            {change.stop.name}, {formatCost(change.stop.cost)}
          </ins>{" "}
          joins day {change.day + 1}
        </>
      );
    }
    const stop = byId[change.id];
    if (!stop) return null;
    if (change.type === "remove")
      return (
        <>
          <ins>{stop.name}</ins> moves to Not scheduled
        </>
      );
    if (change.type === "move")
      return (
        <>
          <ins>{stop.name}</ins> moves to day {change.day + 1}
        </>
      );
    return (
      <>
        <del>
          {stop.name}, {formatCost(stop.cost)}
        </del>{" "}
        becomes{" "}
        <ins>
          {change.stop.name}, {formatCost(change.stop.cost)}
        </ins>
      </>
    );
  }

  function apply() {
    if (!preview || !draft.plan) return;
    try {
      const { plan, added } = applyChanges(draft.plan, preview.changes, byId);
      edit("Change applied.", (d) => ({
        ...d,
        plan,
        stops: [...d.stops, ...added.filter((stop) => !byId[stop.id])],
        marks: {
          ...d.marks,
          ...Object.fromEntries(added.map((stop) => [stop.id, "keep" as const])),
        },
      }));
      setRequest("");
    } catch (error) {
      if (!(error instanceof ChangeError)) throw error;
      setNote("The trip has changed since this preview. Ask again to get a new one.");
    }
    setPreview(null);
  }

  return (
    <section className="ask" style={{ marginTop: 28 }}>
      <Toy name="robot" />
      <h2>Want something different?</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void ask(request);
        }}
      >
        <input
          className="inp"
          aria-label="Describe a change"
          placeholder="Make day 2 cheaper"
          maxLength={300}
          value={request}
          onChange={(event) => setRequest(event.target.value)}
        />
        <button className="btn" disabled={busy}>
          Preview
        </button>
      </form>
      <div className="chips">
        {examples.map((text) => (
          <button
            key={text}
            type="button"
            className="chip"
            disabled={busy}
            onClick={() => ask(text)}
          >
            {text}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {busy && (
          <p className="sm" style={{ marginTop: 12 }}>
            Working on it. You’ll see the change before anything moves.
          </p>
        )}
        {note && (
          <p className="sm" style={{ marginTop: 12 }}>
            {note}
          </p>
        )}
        {preview && (
          <div className="pv">
            <b>{preview.summary || "Here’s what would change"}</b>
            <ul>
              {preview.changes.map((change, i) => (
                <li key={i} className="sm">
                  {describe(change)}
                </li>
              ))}
            </ul>
            <p className="sm mut">Everything else stays the same.</p>
            <div className="tools" style={{ margin: "12px 0 0" }}>
              <button type="button" className="btn sm" onClick={apply}>
                Apply
              </button>
              <button
                type="button"
                className="btn alt sm"
                style={{ background: "var(--sky)" }}
                onClick={() => setPreview(null)}
              >
                Discard
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
