import type { Block } from "../lib/types";
import { areaClass } from "../lib/areas";
import { clock, meridiem, toMin } from "../lib/dates";
import { Check } from "./TaskRow";
import Icon from "./Icon";
import Tag, { AreaTag } from "./Tag";

const duration = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

/** The day as a table: time, block, tags, length. */
export default function Timeline({
  blocks,
  now,
  taskState,
  onToggleTask,
}: {
  blocks: Block[];
  now: number;
  taskState: (id: string) => "open" | "done" | "unknown";
  onToggleTask: (id: string, done: boolean) => void;
}) {
  const sorted = [...blocks].sort((a, b) => toMin(a.start) - toMin(b.start));

  return (
    <div className="table plan-table" role="table" aria-label="Plan">
      <div className="table-head" role="row">
        <span role="columnheader">Time</span>
        <span role="columnheader">Block</span>
        <span role="columnheader" className="col-tags">Area</span>
        <span role="columnheader" className="col-dur">Length</span>
        <span role="columnheader" className="sr-only">Done</span>
      </div>
      {sorted.map((b, i) => {
        const start = toMin(b.start);
        const end = Math.max(toMin(b.end), start + 5);
        const past = now >= end;
        const current = now >= start && now < end;
        const state = b.task_id ? taskState(b.task_id) : "unknown";
        return (
          <div
            key={`${b.start}-${i}`}
            role="row"
            className={`table-row plan-row ${areaClass(b.area)}${past ? " is-past" : ""}${current ? " is-now" : ""}${state === "done" ? " is-done" : ""}`}
          >
            <span className="plan-time" role="cell">
              {clock(b.start)} <span className="ampm">{meridiem(b.start)}</span>
            </span>
            <span className="plan-block" role="cell">
              <span className="plan-icon" aria-hidden="true">
                <Icon name={b.fixed ? "calendar" : b.area} size={15} />
              </span>
              <span className="plan-text">
                <span className="plan-title">{b.title}</span>
                {b.note && <span className="plan-note">{b.note}</span>}
              </span>
            </span>
            <span className="row-tags col-tags" role="cell">
              <AreaTag area={b.area} />
              {b.fixed && <Tag>Calendar</Tag>}
              {current && <Tag tone="green">Now</Tag>}
            </span>
            <span className="col-dur" role="cell">
              {duration(end - start)}
            </span>
            <span className="col-check" role="cell">
              {state !== "unknown" && b.task_id && (
                <Check
                  checked={state === "done"}
                  onChange={() => onToggleTask(b.task_id!, state === "done")}
                  label={`${state === "done" ? "Reopen" : "Complete"} ${b.title}`}
                />
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
