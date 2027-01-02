import { useEffect, useRef, useState } from "react";
import { useAction, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { INBOX_AREA, useHome, type Todo } from "../lib/store";
import { useUI } from "../lib/ui";
import { friendlyDay, quickDays, shortDate, weekday } from "../lib/dates";
import { friendlyError } from "../lib/errors";
import { Check } from "./TaskRow";
import { areaStyle } from "./Tag";
import Icon from "./Icon";

const ESTIMATES = [15, 30, 60, 120, 180];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Chip({ on, onClick, children }: { on?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={`chip${on ? " is-on" : ""}`} aria-pressed={!!on} onClick={onClick}>
      {children}
    </button>
  );
}

/** Grows with its text. */
function AutoText(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={1} {...props} className={`autotext ${props.className ?? ""}`} />;
}

export default function TaskSheet() {
  const { taskId, openTask } = useUI();
  const { todos, doneToday } = useHome();
  const task = [...todos, ...doneToday].find((t) => t._id === taskId);

  useEffect(() => {
    if (!taskId) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && openTask(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [taskId, openTask]);

  if (!taskId) return null;
  return (
    <div className="sheet-overlay" onMouseDown={(e) => e.target === e.currentTarget && openTask(null)}>
      <aside className="sheet" role="dialog" aria-modal="true" aria-label="Task">
        {task ? (
          <Editor task={task} key={task._id} />
        ) : (
          <div className="sheet-empty">
            <p>This task is done or was removed.</p>
            <button className="btn" onClick={() => openTask(null)}>
              Close
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

function Editor({ task }: { task: Todo }) {
  const key = useKey();
  const { today, areas } = useHome();
  const { openTask, toast } = useUI();
  const update = useMutation(api.app.updateTodo);
  const setSteps = useMutation(api.app.setSteps);
  const complete = useMutation(api.app.complete);
  const reopen = useMutation(api.app.reopen);
  const remove = useMutation(api.app.removeTodo);
  const breakdown = useAction(api.app.breakdown);
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [step, setStep] = useState("");
  const [busy, setBusy] = useState(false);
  const id = task._id as Id<"todos">;
  // When Claude edits the task, show its new title and notes
  useEffect(() => setTitle(task.title), [task.title]);
  useEffect(() => setNotes(task.notes), [task.notes]);
  const q = quickDays(today);
  const area = areas.find((a) => a.key === task.area) ?? INBOX_AREA;
  const done = task.status === "done";
  const steps = task.steps ?? [];

  const save = (patch: Omit<Parameters<typeof update>[0], "key" | "id">) => void update({ key, id, ...patch });
  // A due date also schedules the task, unless it's already planned for an earlier day
  const setDue = (due: string | null) => {
    const w = task.someday ? "someday" : task.when ?? null;
    if (due && (!w || w === "someday" || w > due)) {
      save({ due, when: due < today ? today : due });
      toast(`Due ${friendlyDay(due, today)}, so it's on your list for then too`);
    } else save({ due });
  };
  const when = task.someday ? "someday" : task.when ?? null;
  const repeatValue = !task.recurrence
    ? "none"
    : task.recurrence.every === "day"
      ? "daily"
      : task.recurrence.every === "month"
        ? "monthly"
        : task.recurrence.weekdays?.length === 5
          ? "weekdays"
          : "weekly";

  return (
    <div className="editor" style={areaStyle(area.color)}>
      <div className="editor-top">
        <Check
          checked={done}
          color={area.color}
          label={done ? "Reopen" : "Complete"}
          onChange={() => {
            if (done) void reopen({ key, id });
            else {
              void complete({ key, id, on: today });
              toast(`Done: ${task.title}`, { label: "Undo", run: () => void reopen({ key, id }) });
              openTask(null);
            }
          }}
        />
        <AutoText
          className="editor-title"
          value={title}
          aria-label="Title"
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title !== task.title && save({ title: title.trim() })}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), (e.target as HTMLTextAreaElement).blur())}
        />
        <button className="icon-btn" aria-label="Close" onClick={() => openTask(null)}>
          <Icon name="close" />
        </button>
      </div>

      <div className="editor-body">
        <div className="field-row">
          <span className="field-label">
            When <span className="field-hint">the day you'll work on it</span>
          </span>
          <div className="chips">
            <Chip on={when === q.today || (!!when && when !== "someday" && when < today)} onClick={() => save({ when: q.today })}>
              Today
            </Chip>
            <Chip on={when === q.tomorrow} onClick={() => save({ when: q.tomorrow })}>
              Tomorrow
            </Chip>
            <Chip on={when === q.weekend} onClick={() => save({ when: q.weekend })}>
              {weekday(today) >= 6 ? "Next weekend" : "Weekend"}
            </Chip>
            <Chip on={when === q.nextWeek} onClick={() => save({ when: q.nextWeek })}>
              Next week
            </Chip>
            <Chip on={when === "someday"} onClick={() => save({ when: "someday" })}>
              Someday
            </Chip>
            <Chip on={when === null} onClick={() => save({ when: null })}>
              No day
            </Chip>
            <label className="chip chip-date">
              <Icon name="calendar" size={14} />
              {when && when !== "someday" && ![q.today, q.tomorrow, q.weekend, q.nextWeek].includes(when) ? friendlyDay(when, today) : "Pick"}
              <input type="date" value={when && when !== "someday" ? when : ""} onChange={(e) => e.target.value && save({ when: e.target.value })} />
            </label>
          </div>
          {task.due && when && when !== "someday" && when > task.due && (
            <p className="field-warn">That's after it's due ({friendlyDay(task.due, today)}). Move it earlier, or change the due date.</p>
          )}
        </div>

        <div className="field-row">
          <span className="field-label">
            Due by <span className="field-hint">the day it has to be done</span>
          </span>
          <div className="inline-fields">
            <input type="date" value={task.due ?? ""} onChange={(e) => setDue(e.target.value || null)} aria-label="Due date" />
            <input type="time" value={task.due_time ?? ""} onChange={(e) => save({ due_time: e.target.value || null })} aria-label="Time" />
            {(task.due || task.due_time) && (
              <button className="link-btn" onClick={() => save({ due: null, due_time: null })}>
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="field-grid">
          <label className="field-row">
            <span className="field-label">Area</span>
            <select value={task.area} onChange={(e) => save({ area: e.target.value })}>
              {areas.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.name}
                </option>
              ))}
              <option value="inbox">Inbox (unsorted)</option>
            </select>
          </label>
          <label className="field-row">
            <span className="field-label">Repeat</span>
            <select
              value={repeatValue}
              onChange={(e) => {
                const v = e.target.value;
                const base = task.when ?? today;
                save({
                  recurrence:
                    v === "none"
                      ? null
                      : v === "daily"
                        ? { every: "day" }
                        : v === "weekdays"
                          ? { every: "week", weekdays: [1, 2, 3, 4, 5] }
                          : v === "weekly"
                            ? { every: "week", weekdays: [weekday(base)] }
                            : { every: "month", monthday: Number(base.slice(8, 10)) },
                });
              }}
            >
              <option value="none">Never</option>
              <option value="daily">Every day</option>
              <option value="weekdays">Every weekday</option>
              <option value="weekly">Every {WEEKDAYS[weekday(task.when ?? today) - 1]}</option>
              <option value="monthly">Every month on the {Number((task.when ?? today).slice(8, 10))}</option>
            </select>
          </label>
        </div>

        <div className="field-row">
          <span className="field-label">Size</span>
          <div className="chips">
            {ESTIMATES.map((m) => (
              <Chip key={m} on={task.estimate === m} onClick={() => save({ estimate: m })}>
                {m >= 60 ? `${m / 60}h` : `${m}m`}
              </Chip>
            ))}
          </div>
        </div>

        <div className="field-row">
          <span className="field-label">Priority</span>
          <div className="chips">
            {(["high", "normal", "low"] as const).map((p) => (
              <Chip key={p} on={task.priority === p} onClick={() => save({ priority: p })}>
                {p === "high" ? "High" : p === "normal" ? "Normal" : "Low"}
              </Chip>
            ))}
            {task.when === today && (
              <Chip on={task.focus} onClick={() => save({ focus: !task.focus })}>
                <Icon name="star" size={14} fill={task.focus} /> Top 3
              </Chip>
            )}
          </div>
        </div>

        <div className="steps">
          <div className="steps-head">
            <span className="field-label">Steps</span>
            <button
              className="btn btn-small btn-ai"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await breakdown({ key, id });
                } catch (e) {
                  toast(friendlyError(e, "Couldn't break it down."), undefined, true);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Icon name="sparkle" size={14} />
              {busy ? "Thinking..." : steps.length ? "Suggest more" : "Break it down"}
            </button>
          </div>
          <ul className="step-list">
            {steps.map((s, i) => (
              <li key={i} className={s.done ? "is-done" : ""}>
                <Check
                  checked={s.done}
                  color={area.color}
                  label={s.text}
                  onChange={() => void setSteps({ key, id, steps: steps.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })}
                />
                <span>{s.text}</span>
                <button className="icon-btn icon-btn-sm" aria-label={`Remove ${s.text}`} onClick={() => void setSteps({ key, id, steps: steps.filter((_, j) => j !== i) })}>
                  <Icon name="close" size={14} />
                </button>
              </li>
            ))}
          </ul>
          <form
            className="quick-add quick-add-sm"
            onSubmit={(e) => {
              e.preventDefault();
              if (!step.trim()) return;
              void setSteps({ key, id, steps: [...steps, { text: step.trim(), done: false }] });
              setStep("");
            }}
          >
            <Icon name="plus" size={14} />
            <input value={step} onChange={(e) => setStep(e.target.value)} placeholder="Add a step" aria-label="Add a step" />
          </form>
        </div>

        <label className="field-row field-stack">
          <span className="field-label">Notes</span>
          <AutoText
            className="editor-notes"
            value={notes}
            placeholder="Links, details, anything worth keeping"
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== task.notes && save({ notes })}
          />
        </label>
      </div>

      <footer className="editor-foot">
        <span className="muted small">
          Added {shortDate(task.created_at.slice(0, 10))}
          {task.pushed > 0 ? `, moved ${task.pushed}x` : ""}
        </span>
        <button
          className="btn btn-small btn-danger"
          onClick={() => {
            if (!confirm(`Delete "${task.title}"? This can't be undone.`)) return;
            void remove({ key, id });
            openTask(null);
          }}
        >
          <Icon name="trash" size={14} />
          Delete
        </button>
      </footer>
      {!done && <AskClaude id={id} />}
    </div>
  );
}

/** The floating Claude button: say (or dictate with Wispr Flow) what to change about this task. */
function AskClaude({ id }: { id: Id<"todos"> }) {
  const key = useKey();
  const { toast } = useUI();
  const edit = useAction(api.app.editTask);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);

  const send = async () => {
    const say = text.trim();
    if (!say || busy) return;
    setBusy(true);
    try {
      const reply = await edit({ key, id, text: say });
      toast(reply);
      setText("");
      setOpen(false);
    } catch (e) {
      toast(friendlyError(e, "Couldn't reach Claude."), undefined, true);
    } finally {
      setBusy(false);
    }
  };

  if (!open)
    return (
      <div className="ask-fab-wrap">
        <button className="ask-fab" onClick={() => setOpen(true)} aria-label="Tell Claude what to change">
          <Icon name="sparkle" size={18} />
          Tell Claude
        </button>
      </div>
    );

  return (
    <div className="ask-fab-wrap">
      <div className="ask-panel">
        <div className="ask-panel-head">
          <Icon name="sparkle" size={15} />
          <span>What should change?</span>
          <button className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}>
            <Icon name="close" size={16} />
          </button>
        </div>
        <textarea
          ref={box}
          className="ask-input"
          rows={3}
          value={text}
          disabled={busy}
          placeholder={'"Move this to Friday, make it high priority, and add a step to email Tony"'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <div className="ask-panel-foot">
          <span className="muted small">Dictate with Wispr Flow, then send</span>
          <button className="btn btn-primary btn-small btn-ai" onClick={() => void send()} disabled={!text.trim() || busy}>
            <Icon name="send" size={14} />
            {busy ? "Updating..." : "Update task"}
          </button>
        </div>
      </div>
    </div>
  );
}
