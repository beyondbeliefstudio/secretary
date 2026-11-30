import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { AREAS, areaLabel } from "../lib/areas";
import { addDays, localDate, shortDate } from "../lib/dates";
import TaskRow from "../components/TaskRow";
import Icon from "../components/Icon";
import PageHeader, { makeTabs, Status } from "../components/PageHeader";

type Bucket = { id: string; label: string; test: (t: Doc<"tasks">, today: string) => boolean };

const BUCKETS: Bucket[] = [
  { id: "late", label: "Overdue", test: (t, d) => !!t.due_date && t.due_date < d },
  { id: "today", label: "Today", test: (t, d) => t.due_date === d },
  { id: "tomorrow", label: "Tomorrow", test: (t, d) => t.due_date === addDays(d, 1) },
  { id: "week", label: "Next 7 days", test: (t, d) => !!t.due_date && t.due_date > addDays(d, 1) && t.due_date <= addDays(d, 7) },
  { id: "later", label: "Later", test: (t, d) => !!t.due_date && t.due_date > addDays(d, 7) },
  { id: "none", label: "No date", test: (t) => !t.due_date },
];

export default function TasksPage({ area, setArea }: { area: string; setArea: (a: string) => void }) {
  const key = useKey();
  const tasks = useQuery(api.app.tasks, { key });
  const [when, setWhen] = useState("all");
  const [view, setView] = useState<"open" | "done">("open");
  const done = useQuery(api.app.completed, view === "done" ? { key } : "skip");
  const today = localDate();

  if (tasks === undefined) {
    return (
      <div className="page">
        <PageHeader title="Tasks" />
        <p className="loading">Loading tasks...</p>
      </div>
    );
  }

  const shown = tasks
    .filter((t) => area === "all" || t.area === area)
    .filter((t) => when === "all" || BUCKETS.find((b) => b.id === when)!.test(t, today))
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || (a.due_time ?? "").localeCompare(b.due_time ?? ""));
  const overdue = tasks.filter((t) => (area === "all" || t.area === area) && t.due_date && t.due_date < today).length;

  return (
    <div className="page">
      <PageHeader
        title={area === "all" ? "Tasks" : areaLabel(area)}
        status={overdue ? <Status tone="warn">{overdue} overdue</Status> : <Status tone="good">On track</Status>}
        tabs={makeTabs(
          [
            { id: "open", label: "Open", count: tasks.filter((t) => area === "all" || t.area === area).length },
            { id: "done", label: "Completed" },
          ],
          view,
          (id) => setView(id as "open" | "done"),
        )}
      />

      <div className="filter-bar">
        <label className="select">
          <span>Area</span>
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="all">All areas</option>
            {AREAS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
          <Icon name="chevron" size={14} className="select-chevron" />
        </label>
        {view === "open" && (
        <label className="select">
          <span>Due</span>
          <select value={when} onChange={(e) => setWhen(e.target.value)}>
            <option value="all">Any time</option>
            {BUCKETS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          <Icon name="chevron" size={14} className="select-chevron" />
        </label>
        )}
        {view === "open" && <span className="filter-count">{shown.length} shown</span>}
      </div>

      {view === "done" && <CompletedList tasks={done} area={area} today={today} />}
      {view === "open" && (
      <>

      {shown.length === 0 && (
        <section className="card empty-card">
          <p className="muted">Nothing here. Press the Action button or type above to add something.</p>
        </section>
      )}

      {BUCKETS.map((b) => {
        const list = shown.filter((t) => b.test(t, today));
        if (!list.length) return null;
        return (
          <section key={b.id} className="card card-flush group">
            <div className="card-head">
              <h2 className={`card-title${b.id === "late" ? " is-late" : ""}`}>{b.label}</h2>
              <span className="card-meta">{list.length}</span>
            </div>
            <ul className="rows">
              {list.map((t) => (
                <TaskRow
                  key={t._id}
                  task={{ id: t._id, title: t.title, area: t.area, due_date: t.due_date, due_time: t.due_time, pushed_count: t.pushed_count, repeats: !!t.recurrence }}
                  extra={<TaskMenu task={t} />}
                />
              ))}
            </ul>
          </section>
        );
      })}
      </>
      )}
    </div>
  );
}

function CompletedList({ tasks, area, today }: { tasks: Doc<"tasks">[] | undefined; area: string; today: string }) {
  if (tasks === undefined) return <p className="loading">Loading completed tasks...</p>;
  const shown = tasks.filter((t) => area === "all" || t.area === area);
  if (!shown.length) {
    return (
      <section className="card empty-card">
        <p className="muted">Nothing completed yet{area === "all" ? "" : " in this area"}. Check something off and it shows up here.</p>
      </section>
    );
  }
  const days = [...new Set(shown.map((t) => t.completed_on!))];
  const label = (d: string) => (d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : shortDate(d));
  return (
    <>
      {days.map((d) => {
        const list = shown.filter((t) => t.completed_on === d);
        return (
          <section key={d} className="card card-flush group">
            <div className="card-head">
              <h2 className="card-title">{label(d)}</h2>
              <span className="card-meta">{list.length}</span>
            </div>
            <ul className="rows">
              {list.map((t) => (
                <TaskRow key={t._id} task={{ id: t._id, title: t.title, area: t.area, done: true }} showDue={false} />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function TaskMenu({ task }: { task: Doc<"tasks"> }) {
  const key = useKey();
  const reschedule = useMutation(api.app.reschedule);
  const remove = useMutation(api.app.removeTask);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const today = localDate();
  const open = pos !== null;

  const toggle = () => {
    if (open || !btn.current) return setPos(null);
    // The menu floats above the page so the card around the row can't clip it
    const r = btn.current.getBoundingClientRect();
    const width = 272;
    const height = 176;
    const below = r.bottom + 6 + height < window.innerHeight;
    setPos({
      top: below ? r.bottom + 6 : Math.max(8, r.top - height - 6),
      left: Math.min(window.innerWidth - width - 8, Math.max(8, r.right - width)),
    });
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e.type === "keydown" && (e as KeyboardEvent).key !== "Escape") return;
      if (e.type === "mousedown" && (menu.current?.contains(e.target as Node) || btn.current?.contains(e.target as Node))) return;
      setPos(null);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const move = (due_date?: string) => {
    void reschedule(due_date ? { key, id: task._id, due_date } : { key, id: task._id });
    setPos(null);
  };

  return (
    <div className="task-menu">
      <button ref={btn} className="icon-btn" aria-expanded={open} aria-haspopup="true" aria-label={`Edit ${task.title}`} onClick={toggle}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="3" cy="8" r="1.3" />
          <circle cx="8" cy="8" r="1.3" />
          <circle cx="13" cy="8" r="1.3" />
        </svg>
      </button>
      {pos && (
        <div ref={menu} className="menu" role="group" aria-label="Task options" style={{ top: pos.top, left: pos.left }}>
          <p className="menu-title">{task.title}</p>
          <label className="field field-inline">
            <span>Due</span>
            <input type="date" value={task.due_date ?? ""} onChange={(e) => void reschedule({ key, id: task._id, due_date: e.target.value || undefined })} />
          </label>
          <div className="row">
            <button className="btn btn-small" onClick={() => move(today)}>
              Today
            </button>
            <button className="btn btn-small" onClick={() => move(addDays(today, 1))}>
              Tomorrow
            </button>
            <button className="btn btn-small" onClick={() => move()}>
              No date
            </button>
          </div>
          <button
            className="btn btn-small btn-danger"
            onClick={() => {
              if (confirm(`Delete "${task.title}"? This can't be undone.`)) void remove({ key, id: task._id });
              setPos(null);
            }}
          >
            Delete task
          </button>
        </div>
      )}
    </div>
  );
}
