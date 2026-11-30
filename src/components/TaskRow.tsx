import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { areaClass } from "../lib/areas";
import { dueLabel, localDate } from "../lib/dates";
import Tag, { AreaTag } from "./Tag";

export type RowTask = {
  id: string;
  title: string;
  area: string;
  due_date?: string | null;
  due_time?: string | null;
  pushed_count?: number;
  repeats?: boolean;
  done?: boolean;
};

export function Check({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      className={`check${checked ? " is-checked" : ""}`}
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.5l3 3 6-7" />
      </svg>
    </button>
  );
}

const DUE_TONE = { late: "red", today: "blue", soon: "violet", later: "neutral", none: "neutral" } as const;

export default function TaskRow({ task, showDue = true, extra }: { task: RowTask; showDue?: boolean; extra?: React.ReactNode }) {
  const key = useKey();
  const complete = useMutation(api.app.complete);
  const reopen = useMutation(api.app.reopen);
  const today = localDate();
  const due = dueLabel(task.due_date, today);
  const toggle = () =>
    task.done
      ? reopen({ key, id: task.id as Id<"tasks"> })
      : complete({ key, id: task.id as Id<"tasks">, on: today });

  return (
    <li className={`row-item task ${areaClass(task.area)}${task.done ? " is-done" : ""}`}>
      <Check checked={!!task.done} onChange={() => void toggle()} label={`${task.done ? "Reopen" : "Complete"} ${task.title}`} />
      <span className="task-title">{task.title}</span>
      <span className="row-tags">
        <AreaTag area={task.area} />
        {showDue && task.due_date && <Tag tone={DUE_TONE[due.tone]}>{due.text}{task.due_time ? `, ${task.due_time}` : ""}</Tag>}
        {task.repeats && <Tag>Repeats</Tag>}
        {(task.pushed_count ?? 0) >= 2 && <Tag tone="amber">Pushed {task.pushed_count}x</Tag>}
      </span>
      {extra}
    </li>
  );
}
