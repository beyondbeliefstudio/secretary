import { useHome, views, type Todo } from "../lib/store";
import { addDays, dayLong, shortDate } from "../lib/dates";
import { usePlanDay } from "../lib/planDay";
import TaskRow, { QuickAdd, Section } from "../components/TaskRow";
import Icon from "../components/Icon";

export default function UpcomingPage() {
  const { todos, today, tomorrow, tomorrowPlan } = useHome();
  const v = views(todos, today);
  const { busy, run } = usePlanDay();
  const horizon = addDays(today, 14);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i + 1));
  const byDay = (d: string) => v.upcoming.filter((t) => t.when === d);
  const later = v.upcoming.filter((t) => t.when! > horizon);
  const deadlines = [...v.anytime, ...v.someday].filter((t) => t.due).sort((a, b) => a.due!.localeCompare(b.due!));

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">Upcoming</h1>
          <p className="page-sub">The next two weeks</p>
        </div>
      </header>

      {days.map((d) => {
        const list: Todo[] = byDay(d);
        const isTomorrow = d === tomorrow;
        if (!list.length && !isTomorrow) return null;
        return (
          <Section
            key={d}
            title={
              <span className="day-title">
                <span className="day-num">{Number(d.slice(8, 10))}</span>
                {isTomorrow ? "Tomorrow" : dayLong(d)}
                <span className="day-date">{shortDate(d)}</span>
              </span>
            }
            count={list.length}
            action={
              isTomorrow ? (
                <button className="btn btn-small btn-ai" onClick={() => void run(d, "Tomorrow")} disabled={!!busy}>
                  <Icon name="sparkle" size={14} />
                  {busy === d ? "Planning..." : tomorrowPlan ? "Replan" : "Plan"}
                </button>
              ) : undefined
            }
          >
            {isTomorrow && tomorrowPlan?.summary && <p className="day-summary">{tomorrowPlan.summary}</p>}
            <ul className="task-list">
              {list.map((t) => (
                <TaskRow key={t._id} task={t} />
              ))}
            </ul>
            {isTomorrow && <QuickAdd placeholder="Add to tomorrow" when={d} />}
          </Section>
        );
      })}

      {later.length > 0 && (
        <Section title="Later" count={later.length}>
          <ul className="task-list">
            {later.map((t) => (
              <TaskRow key={t._id} task={t} showWhen />
            ))}
          </ul>
        </Section>
      )}

      {deadlines.length > 0 && (
        <Section title="Deadlines, not scheduled yet" count={deadlines.length}>
          <p className="section-note">Claude pulls these into a day as the deadline gets close.</p>
          <ul className="task-list">
            {deadlines.map((t) => (
              <TaskRow key={t._id} task={t} />
            ))}
          </ul>
        </Section>
      )}

      {!v.upcoming.length && !deadlines.length && (
        <div className="empty">
          <Icon name="upcoming" size={28} />
          <p className="empty-title">Nothing scheduled ahead</p>
          <p className="muted">Say "next Tuesday" or "by Friday" when you add something and it shows up here.</p>
        </div>
      )}
    </div>
  );
}
