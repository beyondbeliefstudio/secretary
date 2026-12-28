import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { useHome } from "../lib/store";
import { friendlyDay, longDate } from "../lib/dates";
import TaskRow, { Section } from "../components/TaskRow";
import Icon from "../components/Icon";

export default function LogbookPage() {
  const key = useKey();
  const { today } = useHome();
  const done = useQuery(api.app.logbook, { key });
  if (done === undefined) return <p className="loading">Loading...</p>;
  const days = [...new Set(done.map((t) => t.completed_on!))];
  const week = done.filter((t) => t.completed_on! > friendlyCutoff(today)).length;

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">Logbook</h1>
          <p className="page-sub">{week} done in the last 7 days</p>
        </div>
      </header>
      {!done.length && (
        <div className="empty">
          <Icon name="logbook" size={28} />
          <p className="empty-title">Finished things land here</p>
        </div>
      )}
      {days.map((d) => {
        const list = done.filter((t) => t.completed_on === d);
        const label = friendlyDay(d, today);
        return (
          <Section key={d} title={label === "Today" || label === "Yesterday" ? label : longDate(d)} count={list.length}>
            <ul className="task-list">
              {list.map((t) => (
                <TaskRow key={t._id} task={t} />
              ))}
            </ul>
          </Section>
        );
      })}
    </div>
  );
}

function friendlyCutoff(today: string) {
  const d = new Date(today + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
}
