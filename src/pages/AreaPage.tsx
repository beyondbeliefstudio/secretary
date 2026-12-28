import { useHome, views } from "../lib/store";
import TaskRow, { QuickAdd, Section } from "../components/TaskRow";
import { areaStyle } from "../components/Tag";

export default function AreaPage({ areaKey, go }: { areaKey: string; go: (r: string) => void }) {
  const { todos, today, areas } = useHome();
  const area = areas.find((a) => a.key === areaKey);
  if (!area) return <p className="loading">That area doesn't exist anymore.</p>;
  const mine = todos.filter((t) => t.area === areaKey);
  const v = views(mine, today);
  const noDay = v.inbox.filter((t) => !t.when);
  const total = v.today.length + v.upcoming.length + noDay.length + v.someday.length;

  return (
    <div className="page" style={areaStyle(area.color)}>
      <header className="page-top">
        <div>
          <h1 className="page-title area-title">
            <span className="area-swatch" aria-hidden="true" />
            {area.name}
          </h1>
          <p className="page-sub">{total} open</p>
        </div>
        <button className="btn btn-small" onClick={() => go("settings")}>
          Edit area
        </button>
      </header>

      {v.today.length > 0 && (
        <Section title="Today" count={v.today.length}>
          <ul className="task-list">
            {v.today.map((t) => (
              <TaskRow key={t._id} task={t} showArea={false} />
            ))}
          </ul>
        </Section>
      )}
      {v.upcoming.length > 0 && (
        <Section title="Upcoming" count={v.upcoming.length}>
          <ul className="task-list">
            {v.upcoming.map((t) => (
              <TaskRow key={t._id} task={t} showArea={false} showWhen />
            ))}
          </ul>
        </Section>
      )}
      <Section title="No day yet" count={noDay.length}>
        <ul className="task-list">
          {noDay.map((t) => (
            <TaskRow key={t._id} task={t} showArea={false} />
          ))}
        </ul>
        <QuickAdd placeholder={`Add to ${area.name}`} area={area.key} />
      </Section>
      {v.someday.length > 0 && (
        <Section title="Someday" count={v.someday.length} quiet>
          <ul className="task-list">
            {v.someday.map((t) => (
              <TaskRow key={t._id} task={t} showArea={false} />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
