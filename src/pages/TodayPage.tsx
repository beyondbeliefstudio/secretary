import { useState } from "react";
import { useHome, views } from "../lib/store";
import { longDate, minutes, nowHour } from "../lib/dates";
import { usePlanDay } from "../lib/planDay";
import AreaGroups from "../components/AreaGroups";
import TaskRow, { QuickAdd, Section } from "../components/TaskRow";
import Icon from "../components/Icon";

export default function TodayPage({ go }: { go: (r: string) => void }) {
  const { todos, doneToday, today, tomorrow, todayPlan, tomorrowPlan } = useHome();
  const v = views(todos, today);
  const { busy, run } = usePlanDay();
  const [showDone, setShowDone] = useState(false);
  const [showChanges, setShowChanges] = useState(false);

  const focus = v.today.filter((t) => t.focus).slice(0, 3);
  const rest = v.today.filter((t) => !focus.includes(t));
  const total = v.today.length + doneToday.length;
  const left = v.today.reduce((s, t) => s + t.estimate, 0);
  const evening = nowHour() >= 17;
  const tomorrowCount = todos.filter((t) => t.status === "open" && t.when === tomorrow).length;

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">Today</h1>
          <p className="page-sub">{longDate(today)}</p>
        </div>
        <button className={`btn ${todayPlan ? "" : "btn-primary"} btn-ai`} onClick={() => void run(today, "Today")} disabled={!!busy}>
          <Icon name="sparkle" size={16} />
          {busy === today ? "Planning..." : todayPlan ? "Replan" : "Plan my day"}
        </button>
      </header>

      {total > 0 && (
        <div className="progress-row" aria-label={`${doneToday.length} of ${total} done`}>
          <div className="progress">
            <span style={{ width: `${(doneToday.length / total) * 100}%` }} />
          </div>
          <span className="progress-text">
            {doneToday.length} of {total} done{left ? `, about ${minutes(left)} left` : ""}
          </span>
        </div>
      )}

      {todayPlan?.summary && (
        <div className="brief">
          <Icon name="sparkle" size={16} />
          <div>
            <p>{todayPlan.summary}</p>
            {!!todayPlan.changes.length && (
              <>
                <button className="link-btn" onClick={() => setShowChanges(!showChanges)} aria-expanded={showChanges}>
                  {showChanges ? "Hide changes" : `${todayPlan.changes.length} change${todayPlan.changes.length > 1 ? "s" : ""}`}
                </button>
                {showChanges && (
                  <ul className="brief-changes">
                    {todayPlan.changes.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {v.today.length === 0 && (
        <div className="empty">
          <Icon name={doneToday.length ? "logbook" : "today"} size={28} />
          <p className="empty-title">{doneToday.length ? "All done for today" : "Nothing on today yet"}</p>
          <p className="muted">
            {doneToday.length
              ? "Enjoy it, or pull something from your Inbox."
              : v.inbox.length
                ? "Let Claude pick from your list, or add something below."
                : "Add what's on your mind and Claude will sort it."}
          </p>
        </div>
      )}

      {focus.length > 0 && (
        <Section title={<><Icon name="star" size={15} fill /> Top 3</>}>
          <ul className="task-list task-card">
            {focus.map((t) => (
              <TaskRow key={t._id} task={t} />
            ))}
          </ul>
          {rest.length === 0 && <QuickAdd placeholder="Add to today" when={today} />}
        </Section>
      )}

      {rest.length > 0 && (
        <Section title={focus.length ? "Also today" : "Today"} count={rest.length}>
          <AreaGroups tasks={rest} />
          <QuickAdd placeholder="Add to today" when={today} />
        </Section>
      )}
      {v.today.length === 0 && <QuickAdd placeholder="Add to today" when={today} />}

      {v.inbox.length > 0 && (
        <button className="nudge" onClick={() => go("inbox")}>
          <Icon name="inbox" size={16} />
          {v.inbox.length} in Inbox {v.inbox.length === 1 ? "needs" : "need"} a day or area
          <Icon name="right" size={14} />
        </button>
      )}

      {evening && (
        <div className="tomorrow-card">
          <div>
            <p className="tomorrow-title">{tomorrowPlan ? "Tomorrow is planned" : "Plan tomorrow tonight"}</p>
            <p className="muted small">
              {tomorrowPlan?.summary ?? (tomorrowCount ? `${tomorrowCount} already on tomorrow. Claude can fill in the rest.` : "Claude picks what fits and sets your Top 3.")}
            </p>
          </div>
          <div className="row">
            {tomorrowPlan && (
              <button className="btn btn-small" onClick={() => go("upcoming")}>
                See it
              </button>
            )}
            <button className="btn btn-small btn-ai" onClick={() => void run(tomorrow, "Tomorrow")} disabled={!!busy}>
              <Icon name="sparkle" size={14} />
              {busy === tomorrow ? "Planning..." : tomorrowPlan ? "Replan" : "Plan tomorrow"}
            </button>
          </div>
        </div>
      )}

      {doneToday.length > 0 && (
        <Section
          quiet
          title="Done today"
          count={doneToday.length}
          action={
            <button className="link-btn" onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
              {showDone ? "Hide" : "Show"}
            </button>
          }
        >
          {showDone && (
            <ul className="task-list">
              {doneToday.map((t) => (
                <TaskRow key={t._id} task={t} />
              ))}
            </ul>
          )}
        </Section>
      )}
    </div>
  );
}
