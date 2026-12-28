import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { useHome, views, type Todo } from "../lib/store";
import { useUI } from "../lib/ui";
import { friendlyError } from "../lib/errors";
import TaskRow, { QuickAdd, Section } from "../components/TaskRow";
import Icon from "../components/Icon";

const COPY = {
  inbox: {
    title: "Inbox",
    sub: "Things Claude wasn't sure where to file",
    empty: "Inbox zero. Everything has a home.",
    icon: "inbox",
  },
  anytime: {
    title: "Anytime",
    sub: "No day yet. Claude pulls from here when it plans your days.",
    empty: "Nothing waiting without a day.",
    icon: "anytime",
  },
  someday: {
    title: "Someday",
    sub: "Ideas and nice-to-haves, out of the way until you want them",
    empty: "No someday ideas yet. Say \"someday\" when you add one.",
    icon: "someday",
  },
} as const;

export default function ViewPage({ view }: { view: "inbox" | "anytime" | "someday" }) {
  const key = useKey();
  const { todos, today, areas } = useHome();
  const { toast } = useUI();
  const organize = useAction(api.app.organizeInbox);
  const [busy, setBusy] = useState(false);
  const list = views(todos, today)[view];
  const c = COPY[view];

  const groups: { key: string; name: string; items: Todo[] }[] =
    view === "inbox"
      ? [{ key: "inbox", name: "", items: list }]
      : areas.map((a) => ({ key: a.key, name: a.name, items: list.filter((t) => t.area === a.key) })).filter((g) => g.items.length);

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">{c.title}</h1>
          <p className="page-sub">{c.sub}</p>
        </div>
        {view === "inbox" && list.length > 0 && (
          <button
            className="btn btn-primary btn-ai"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const n = await organize({ key });
                toast(n ? `Sorted ${n} into areas` : "Nothing Claude could sort with confidence");
              } catch (e) {
                toast(friendlyError(e, "Couldn't sort the inbox."), undefined, true);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Icon name="sparkle" size={16} />
            {busy ? "Sorting..." : "Sort with Claude"}
          </button>
        )}
      </header>

      {list.length === 0 ? (
        <div className="empty">
          <Icon name={c.icon} size={28} />
          <p className="empty-title">{c.empty}</p>
        </div>
      ) : (
        groups.map((g) => (
          <Section key={g.key} title={g.name || `${list.length} to sort`} count={g.name ? g.items.length : undefined}>
            <ul className="task-list">
              {g.items.map((t) => (
                <TaskRow key={t._id} task={t} showArea={false} showWhen />
              ))}
            </ul>
          </Section>
        ))
      )}
      {view !== "inbox" && <QuickAdd placeholder={view === "someday" ? "Add a someday idea" : "Add a task with no day"} when={view === "someday" ? "someday" : undefined} />}
    </div>
  );
}
