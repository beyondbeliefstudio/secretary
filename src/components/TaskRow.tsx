import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { useArea, useHome, type Todo } from "../lib/store";
import { useUI } from "../lib/ui";
import { clock, friendlyDay, minutes } from "../lib/dates";
import { areaStyle } from "./Tag";
import Icon from "./Icon";

export function Check({ checked, onChange, label, color }: { checked: boolean; onChange: () => void; label: string; color?: string }) {
  return (
    <button
      type="button"
      className={`check${checked ? " is-checked" : ""}`}
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      style={color ? areaStyle(color) : undefined}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.5l3 3 6-7" />
      </svg>
    </button>
  );
}

/** One task. Tapping it opens the detail sheet; the circle completes it (with Undo). */
export default function TaskRow({
  task,
  showWhen = false,
  showArea = true,
  index,
}: {
  task: Todo;
  showWhen?: boolean;
  showArea?: boolean;
  index?: number;
}) {
  const key = useKey();
  const { today } = useHome();
  const { openTask, toast } = useUI();
  const area = useArea(task.area);
  const complete = useMutation(api.app.complete);
  const reopen = useMutation(api.app.reopen);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<number | null>(null);
  const done = task.status === "done";

  const toggle = () => {
    const id = task._id as Id<"todos">;
    if (done) {
      void reopen({ key, id });
      return;
    }
    setLeaving(true);
    // A beat so the check registers before the row leaves
    timer.current = window.setTimeout(() => {
      void complete({ key, id, on: today });
      toast(`Done: ${task.title}`, { label: "Undo", run: () => void reopen({ key, id }) });
    }, 350);
  };

  const overdue = task.due && task.due < today;
  const dueToday = task.due === today;
  const stepsDone = task.steps?.filter((s) => s.done).length ?? 0;

  return (
    <li
      className={`task-row${leaving ? " is-leaving" : ""}${done ? " is-done" : ""}${task.focus && !done ? " is-focus" : ""}`}
      style={areaStyle(area.color)}
      onClick={() => openTask(task._id)}
    >
      <Check checked={done || leaving} onChange={toggle} label={`${done ? "Reopen" : "Complete"} ${task.title}`} color={area.color} />
      <div className="task-main">
        <span className="task-title">
          {index !== undefined && <span className="focus-num">{index + 1}</span>}
          {task.title}
        </span>
        <span className="task-meta">
          {task.due_time && (
            <span className="meta meta-strong">
              <Icon name="clock" size={13} />
              {clock(task.due_time)}
            </span>
          )}
          {showArea && (
            <span className="meta">
              <span className="dot" aria-hidden="true" />
              {area.name}
            </span>
          )}
          {showWhen && task.when && <span className="meta">{friendlyDay(task.when, today)}</span>}
          {task.due && !task.due_time && (
            <span className={`meta${overdue ? " meta-red" : dueToday ? " meta-amber" : ""}`}>
              <Icon name="flag" size={13} />
              {overdue ? "Overdue" : `Due ${friendlyDay(task.due, today).replace(/^(Today|Tomorrow)$/, (m) => m.toLowerCase())}`}
            </span>
          )}
          {!!task.steps?.length && (
            <span className="meta">
              <Icon name="steps" size={13} />
              {stepsDone}/{task.steps.length}
            </span>
          )}
          {task.recurrence && (
            <span className="meta" title="Repeats">
              <Icon name="repeat" size={13} />
            </span>
          )}
          {task.pushed >= 2 && !done && <span className="meta meta-amber">Moved {task.pushed}x</span>}
          {task.notes && <span className="meta meta-quiet">{task.notes.split("\n")[0].slice(0, 60)}</span>}
        </span>
      </div>
      {task.priority === "high" && !done && (
        <span className="prio" title="High priority" aria-label="High priority">
          !
        </span>
      )}
      <span className="est">{minutes(task.estimate)}</span>
    </li>
  );
}

/** A titled group of tasks. */
export function Section({
  title,
  count,
  action,
  children,
  quiet,
}: {
  title: React.ReactNode;
  count?: number;
  action?: React.ReactNode;
  children: React.ReactNode;
  quiet?: boolean;
}) {
  return (
    <section className={`section${quiet ? " is-quiet" : ""}`}>
      <header className="section-head">
        <h2 className="section-title">{title}</h2>
        {count !== undefined && <span className="section-count">{count}</span>}
        {action && <span className="section-action">{action}</span>}
      </header>
      {children}
    </section>
  );
}

/** Inline add at the bottom of a group: plain add, no Claude, so it's instant. */
export function QuickAdd({ placeholder, area, when }: { placeholder: string; area?: string; when?: string }) {
  const key = useKey();
  const add = useMutation(api.app.addTodo);
  const [text, setText] = useState("");
  return (
    <form
      className="quick-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        void add({ key, title: text, ...(area ? { area } : {}), ...(when ? { when } : {}) });
        setText("");
      }}
    >
      <Icon name="plus" size={16} />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </form>
  );
}
