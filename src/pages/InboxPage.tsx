import { useEffect, useRef, useState } from "react";
import { useAction, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { useArea, useHome, views, type Todo } from "../lib/store";
import { useUI } from "../lib/ui";
import { friendlyDay, quickDays } from "../lib/dates";
import { friendlyError } from "../lib/errors";
import TaskRow, { Section } from "../components/TaskRow";
import Icon from "../components/Icon";

/** One inbox task with Claude's question under it and one-tap answers. */
function InboxCard({ task, thinking }: { task: Todo; thinking: boolean }) {
  const key = useKey();
  const { today } = useHome();
  const { openTask, toast } = useUI();
  const accept = useMutation(api.app.acceptSuggestion);
  const dismiss = useMutation(api.app.dismissSuggestion);
  const update = useMutation(api.app.updateTodo);
  const s = task.suggest;
  const area = useArea(s?.area ?? task.area);
  const q = quickDays(today);
  const id = task._id as Id<"todos">;

  const pick = (when: string) => {
    void update({ key, id, when });
    toast(`Moved to ${when === "someday" ? "Someday" : friendlyDay(when, today)}`);
  };

  const parts = [
    s?.when ? (s.when === "someday" ? "Someday" : friendlyDay(s.when, today)) : null,
    s?.area ? area.name : null,
  ].filter(Boolean);

  return (
    <div className="inbox-card">
      <ul className="task-list">
        <TaskRow task={task} showWhen />
      </ul>
      <div className="ask">
        <Icon name="sparkle" size={14} />
        <div className="ask-body">
          <p className="ask-q">{s ? s.question : thinking ? "Claude is looking at this..." : "When do you want to do this?"}</p>
          {s?.title && s.title !== task.title && <p className="ask-note">Rename to "{s.title}"</p>}
          <div className="ask-actions">
            {s && parts.length > 0 && (
              <button
                className="chip chip-yes"
                onClick={() => {
                  void accept({ key, id });
                  toast(`Filed: ${parts.join(", ")}`);
                }}
              >
                <Icon name="check" size={13} />
                {parts.join(" · ")}
              </button>
            )}
            {s?.when !== q.today && <button className="chip" onClick={() => pick(q.today)}>Today</button>}
            {s?.when !== q.tomorrow && <button className="chip" onClick={() => pick(q.tomorrow)}>Tomorrow</button>}
            <button className="chip" onClick={() => openTask(task._id)}>
              Edit
            </button>
            {s && (
              <button className="chip chip-quiet" aria-label="Dismiss Claude's question" onClick={() => void dismiss({ key, id })}>
                <Icon name="close" size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function InboxPage() {
  const key = useKey();
  const { todos, today } = useHome();
  const { toast } = useUI();
  const ask = useAction(api.app.suggestInbox);
  const [busy, setBusy] = useState(false);
  const list = views(todos, today).inbox;
  const noDay = list.filter((t) => !t.when);
  const noArea = list.filter((t) => t.when && t.inbox);
  const missing = list.filter((t) => !t.suggest).length;

  // Ask Claude about new arrivals once when the inbox opens
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !missing) return;
    asked.current = true;
    setBusy(true);
    ask({ key, missingOnly: true })
      .catch(() => {})
      .finally(() => setBusy(false));
  }, [missing, ask, key]);

  const again = async () => {
    setBusy(true);
    try {
      await ask({ key });
    } catch (e) {
      toast(friendlyError(e, "Couldn't reach Claude."), undefined, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">Inbox</h1>
          <p className="page-sub">Tasks that still need a day or an area. Answer Claude and they move into place.</p>
        </div>
        {list.length > 0 && (
          <button className="btn btn-small btn-ai" disabled={busy} onClick={() => void again()}>
            <Icon name="sparkle" size={14} />
            {busy ? "Thinking..." : "Ask again"}
          </button>
        )}
      </header>

      {list.length === 0 ? (
        <div className="empty">
          <Icon name="inbox" size={28} />
          <p className="empty-title">Inbox zero</p>
          <p className="muted">Everything has a day and a home.</p>
        </div>
      ) : (
        <>
          {noDay.length > 0 && (
            <Section title="Needs a day" count={noDay.length}>
              {noDay.map((t) => (
                <InboxCard key={t._id} task={t} thinking={busy} />
              ))}
            </Section>
          )}
          {noArea.length > 0 && (
            <Section title="Needs an area" count={noArea.length}>
              {noArea.map((t) => (
                <InboxCard key={t._id} task={t} thinking={busy} />
              ))}
            </Section>
          )}
        </>
      )}
    </div>
  );
}
