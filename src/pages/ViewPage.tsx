import { useHome, views, type Todo } from "../lib/store";
import TaskRow, { QuickAdd, Section } from "../components/TaskRow";
import Icon from "../components/Icon";

const COPY = {
  someday: {
    title: "Someday",
    sub: "Ideas and nice-to-haves, out of the way until you want them",
    empty: "No someday ideas yet. Say \"someday\" when you add one.",
    icon: "someday",
  },
} as const;

export default function ViewPage({ view }: { view: "someday" }) {
  const { todos, today, areas } = useHome();
  const list = views(todos, today)[view];
  const c = COPY[view];

  const groups: { key: string; name: string; items: Todo[] }[] = areas
    .map((a) => ({ key: a.key, name: a.name, items: list.filter((t) => t.area === a.key) }))
    .filter((g) => g.items.length);

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">{c.title}</h1>
          <p className="page-sub">{c.sub}</p>
        </div>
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
      <QuickAdd placeholder="Add a someday idea" when="someday" />
    </div>
  );
}
