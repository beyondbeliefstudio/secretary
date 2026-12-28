import { useHome, views, type Todo } from "../lib/store";
import { addDays, dayLong, shortDate } from "../lib/dates";
import { usePlanDay } from "../lib/planDay";
import TaskRow, { QuickAdd, Section } from "../components/TaskRow";
import AreaGroups from "../components/AreaGroups";
import Icon from "../components/Icon";

/** Tomorrow, the day after, then everything else with a date, so the whole runway is on one screen. */
export default function UpcomingPage({ go }: { go: (r: string) => void }) {
  const { todos, today, tomorrow, tomorrowPlan } = useHome();
  const v = views(todos, today);
  const { busy, run } = usePlanDay();
  const after = addDays(today, 2);
  const on = (d: string) => v.upcoming.filter((t) => t.when === d);
  const later = v.upcoming.filter((t) => t.when! > after);

  // Everything else, one small heading per date
  const dates = [...new Set(later.map((t) => t.when!))];

  const dayTitle = (d: string, label: string) => (
    <span className="day-title">
      <span className="day-num">{Number(d.slice(8, 10))}</span>
      {label}
      <span className="day-date">{shortDate(d)}</span>
    </span>
  );

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">Upcoming</h1>
          <p className="page-sub">
            {v.upcoming.length} scheduled after today
          </p>
        </div>
      </header>

      {v.inbox.length > 0 && (
        <button className="nudge nudge-strong" onClick={() => go("inbox")}>
          <Icon name="inbox" size={16} />
          {v.inbox.length} {v.inbox.length === 1 ? "task needs" : "tasks need"} a day. Claude has suggestions
          <Icon name="right" size={14} />
        </button>
      )}

      <Section
        title={dayTitle(tomorrow, "Tomorrow")}
        count={on(tomorrow).length}
        action={
          <button className="btn btn-small btn-ai" onClick={() => void run(tomorrow, "Tomorrow")} disabled={!!busy}>
            <Icon name="sparkle" size={14} />
            {busy === tomorrow ? "Planning..." : tomorrowPlan ? "Replan" : "Plan"}
          </button>
        }
      >
        {tomorrowPlan?.summary && <p className="day-summary">{tomorrowPlan.summary}</p>}
        {on(tomorrow).length ? <AreaGroups tasks={on(tomorrow)} /> : <p className="section-empty">Nothing yet</p>}
        <QuickAdd placeholder="Add to tomorrow" when={tomorrow} />
      </Section>

      <Section title={dayTitle(after, dayLong(after))} count={on(after).length}>
        {on(after).length ? <AreaGroups tasks={on(after)} /> : <p className="section-empty">Nothing yet</p>}
        <QuickAdd placeholder={`Add to ${dayLong(after)}`} when={after} />
      </Section>

      <Section title="Everything else" count={later.length}>
        {later.length === 0 ? (
          <p className="section-empty">Nothing scheduled further out</p>
        ) : (
          dates.map((d) => {
            const list: Todo[] = later.filter((t) => t.when === d);
            return (
              <div key={d} className="date-group">
                <p className="date-group-head">
                  {dayLong(d)} <span className="muted">{shortDate(d)}</span>
                </p>
                <ul className="task-list">
                  {list.map((t) => (
                    <TaskRow key={t._id} task={t} />
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </Section>

      {v.someday.length > 0 && (
        <button className="nudge" onClick={() => go("someday")}>
          <Icon name="someday" size={16} />
          {v.someday.length} someday {v.someday.length === 1 ? "idea" : "ideas"}
          <Icon name="right" size={14} />
        </button>
      )}
    </div>
  );
}
