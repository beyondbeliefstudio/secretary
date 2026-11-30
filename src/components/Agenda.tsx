import { useState } from "react";
import type { Block } from "../lib/types";
import { areaClass, areaLabel } from "../lib/areas";
import { clock, toMin } from "../lib/dates";
import { Check } from "./TaskRow";

const duration = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);
const ampm = (hhmm: string) => (Number(hhmm.split(":")[0]) < 12 ? "am" : "pm");
const PARTS = [
  { id: "morning", label: "Morning", test: (m: number) => m < 12 * 60 },
  { id: "afternoon", label: "Afternoon", test: (m: number) => m >= 12 * 60 && m < 17 * 60 },
  { id: "evening", label: "Evening", test: (m: number) => m >= 17 * 60 },
];

/** Phone layout for a plan: a calm agenda grouped by part of the day. */
export default function Agenda({
  blocks,
  now,
  taskState,
  onToggleTask,
}: {
  blocks: Block[];
  now: number; // minutes since midnight, or -1 for a future day
  taskState: (id: string) => "open" | "done" | "unknown";
  onToggleTask: (id: string, done: boolean) => void;
}) {
  const [showEarlier, setShowEarlier] = useState(false);
  const sorted = [...blocks].sort((a, b) => toMin(a.start) - toMin(b.start));
  const isPast = (b: Block) => now >= 0 && now >= toMin(b.end);
  const earlier = sorted.filter(isPast);
  const visible = showEarlier ? sorted : sorted.filter((b) => !isPast(b));

  return (
    <div className="agenda">
      {earlier.length > 0 && (
        <button className="agenda-earlier" onClick={() => setShowEarlier(!showEarlier)} aria-expanded={showEarlier}>
          {showEarlier ? "Hide earlier" : `Earlier today (${earlier.length})`}
        </button>
      )}
      {PARTS.map((part) => {
        const rows = visible.filter((b) => part.test(toMin(b.start)));
        if (!rows.length) return null;
        return (
          <section key={part.id} className="agenda-part" aria-label={part.label}>
            <h3 className="agenda-heading">{part.label}</h3>
            <ol className="agenda-list">
              {rows.map((b, i) => {
                const start = toMin(b.start);
                const end = Math.max(toMin(b.end), start + 5);
                const current = now >= start && now < end;
                const past = isPast(b);
                const state = b.task_id ? taskState(b.task_id) : "unknown";
                const left = end - now;
                return (
                  <li
                    key={`${b.start}-${i}`}
                    className={`ag-row ${areaClass(b.area)}${current ? " is-now" : ""}${past ? " is-past" : ""}${state === "done" ? " is-done" : ""}`}
                  >
                    <div className="ag-time">
                      <span className="ag-start">{clock(b.start)}</span>
                      <span className="ag-ampm">{ampm(b.start)}</span>
                    </div>
                    <span className="ag-dot" aria-hidden="true" />
                    <div className="ag-body">
                      <span className="ag-title">{b.title}</span>
                      <span className="ag-meta">
                        {current ? (
                          <strong className="ag-now">Now, {left >= 60 ? `${Math.floor(left / 60)}h ${left % 60}m` : `${left} min`} left</strong>
                        ) : (
                          <>
                            {areaLabel(b.area)}, {duration(end - start)}
                          </>
                        )}
                        {b.fixed && <span className="ag-cal">Calendar</span>}
                      </span>
                      {b.note && <span className="ag-note">{b.note}</span>}
                      {current && (
                        <span className="ag-progress" aria-hidden="true">
                          <span style={{ width: `${Math.min(100, Math.max(3, ((now - start) / (end - start)) * 100))}%` }} />
                        </span>
                      )}
                    </div>
                    {state !== "unknown" && b.task_id && (
                      <Check
                        checked={state === "done"}
                        onChange={() => onToggleTask(b.task_id!, state === "done")}
                        label={`${state === "done" ? "Reopen" : "Complete"} ${b.title}`}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
