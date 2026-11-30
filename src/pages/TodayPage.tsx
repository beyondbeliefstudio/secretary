import { useEffect, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { addDays, clock, localDate, longDate, meridiem, nowMinutes, toMin } from "../lib/dates";
import { areaClass } from "../lib/areas";
import type { Block, Plan } from "../lib/types";
import Timeline from "../components/Timeline";
import Agenda from "../components/Agenda";
import { useNarrow } from "../lib/useNarrow";
import TaskRow from "../components/TaskRow";
import Icon from "../components/Icon";
import PageHeader, { makeTabs, Status } from "../components/PageHeader";
import { AreaTag } from "../components/Tag";
import CheckinDialog, { type Answers } from "../components/CheckinDialog";

function useNow() {
  const [now, setNow] = useState(nowMinutes);
  useEffect(() => {
    const t = setInterval(() => setNow(nowMinutes()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const left = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : `${m} min left`);

export default function TodayPage({
  which,
  setWhich,
}: {
  which: "today" | "tomorrow";
  setWhich: (d: "today" | "tomorrow") => void;
}) {
  const key = useKey();
  const today = localDate();
  const now = useNow();
  const isToday = which === "today";
  const date = isToday ? today : addDays(today, 1);
  const data = useQuery(api.app.today, { key, date });
  const complete = useMutation(api.app.complete);
  const reopen = useMutation(api.app.reopen);
  const [checkin, setCheckin] = useState(false);
  const narrow = useNarrow();
  const building = false;
  const buildError = "";

  const plan = (data?.plan ?? null) as Plan | null;
  const saved = data?.checkin ? ((JSON.parse(data.checkin) as { answers?: Answers }).answers ?? null) : null;
  const build = () => setCheckin(true);

  const header = (
    <PageHeader
      title={longDate(date)}
      status={
        data === undefined ? null : plan ? (
          <Status tone="good">Planned</Status>
        ) : (
          <Status>Not planned</Status>
        )
      }
      actions={
        <button className={`btn ${plan ? "" : "btn-primary"}`} onClick={build} disabled={building || data === undefined}>
          <Icon name="bolt" size={15} />
          {building ? "Planning..." : plan ? "Rebuild plan" : isToday ? "Plan today" : "Plan tomorrow"}
        </button>
      }
      tabs={makeTabs(
        [
          { id: "today", label: "Today" },
          { id: "tomorrow", label: "Tomorrow" },
        ],
        which,
        (id) => setWhich(id as "today" | "tomorrow"),
      )}
    />
  );

  if (data === undefined) {
    return (
      <div className="page">
        {header}
        <p className="loading">Loading...</p>
      </div>
    );
  }

  const openIds = new Set(data.due.map((t) => t.id as string));
  const doneIds = new Set(data.done.map((t) => t.id as string));
  const inPlan = new Set((plan?.blocks ?? []).map((b) => b.task_id).filter(Boolean) as string[]);
  const unplanned = data.due.filter((t) => !inPlan.has(t.id));
  const evening = isToday && now >= 20 * 60 + 55;
  const toggle = (id: string, done: boolean) =>
    void (done ? reopen({ key, id: id as Id<"tasks"> }) : complete({ key, id: id as Id<"tasks">, on: today }));

  return (
    <div className="page">
      {checkin && (
        <CheckinDialog
          date={date}
          dayWord={which}
          initial={saved}
          onClose={() => setCheckin(false)}
          onDone={() => setCheckin(false)}
        />
      )}
      {header}
      {buildError && <p className="error page-error">{buildError}</p>}
      {plan?.greeting && <p className="page-lede">{plan.greeting}</p>}

      <div className="stats">
        {plan ? <NowNext blocks={plan.blocks} now={isToday ? now : -1} isToday={isToday} /> : null}
        <div className="stat-card">
          <span className="stat-label">{isToday ? "Due today" : "Due by tomorrow"}</span>
          <span className="stat-value">{data.due.length}</span>
          <span className="stat-sub">{isToday ? `${data.done.length} done so far` : "including anything rolling over"}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">BentoBox focus</span>
          <span className="stat-value">{data.bento_hours ? `${data.bento_hours}h` : "None"}</span>
          <span className="stat-sub">{data.bento_confirmed ? "Confirmed" : "Estimate. Say \"bento 3h\" to set it"}</span>
        </div>
      </div>

      {(data.recap || data.weekly) && evening && <Recaps recap={data.recap} weekly={data.weekly} />}

      {plan ? (
        <div className="split">
          <section className={narrow ? "plan-mobile" : "card card-flush"} aria-labelledby="plan-h">
            <div className={narrow ? "sr-only" : "card-head"}>
              <h2 className="card-title" id="plan-h">
                {isToday ? "Plan" : "Tomorrow's plan"}
              </h2>
              <span className="card-meta">{plan.blocks.length} blocks</span>
            </div>
            {narrow ? (
              <Agenda
                blocks={plan.blocks}
                now={isToday ? now : -1}
                taskState={(id) => (doneIds.has(id) ? "done" : openIds.has(id) ? "open" : "unknown")}
                onToggleTask={toggle}
              />
            ) : (
              <Timeline
                blocks={plan.blocks}
                now={isToday ? now : -1}
                taskState={(id) => (doneIds.has(id) ? "done" : openIds.has(id) ? "open" : "unknown")}
                onToggleTask={toggle}
              />
            )}
          </section>

          <aside className="side-col">
            {data.checkin && (
              <section className="card">
                <div className="card-row">
                  <h2 className="card-title">Your check-in</h2>
                  <button className="btn btn-small" onClick={build}>
                    Edit and replan
                  </button>
                </div>
                <ul className="checkin-summary">
                  {((JSON.parse(data.checkin) as { summary?: string }).summary ?? "").split("\n").filter(Boolean).map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </section>
            )}
            {plan.top3.length > 0 && (
              <section className="card">
                <h2 className="card-title">{isToday ? "Today is a win if" : "Tomorrow is a win if"}</h2>
                <ol className="numbered">
                  {plan.top3.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ol>
              </section>
            )}

            {(plan.heads_up.length > 0 || plan.bento_note) && (
              <section className="tint tint-warn">
                <p className="tint-label">Heads up</p>
                <ul className="bullets">
                  {plan.heads_up.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                  {plan.bento_note && <li>{plan.bento_note}</li>}
                </ul>
              </section>
            )}

            {unplanned.length > 0 && (
              <section className="card card-flush">
                <div className="card-head">
                  <h2 className="card-title">Also due</h2>
                  <span className="card-meta">{unplanned.length}</span>
                </div>
                <ul className="rows">
                  {unplanned.map((t) => (
                    <TaskRow key={t.id} task={t} />
                  ))}
                </ul>
              </section>
            )}

            {plan.push.length > 0 && (
              <section className="card">
                <h2 className="card-title">Push or drop</h2>
                <ul className="kv">
                  {plan.push.map((p, i) => (
                    <li key={i}>
                      <span>{p.title}</span>
                      <span className="muted">{p.suggest}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {isToday && data.done.length > 0 && (
              <section className="card card-flush">
                <div className="card-head">
                  <h2 className="card-title">Done today</h2>
                  <span className="card-meta">{data.done.length}</span>
                </div>
                <ul className="rows">
                  {data.done.map((t) => (
                    <TaskRow key={t.id} task={{ ...t, done: true }} showDue={false} />
                  ))}
                </ul>
              </section>
            )}

            {(data.recap || data.weekly) && !evening && <Recaps recap={data.recap} weekly={data.weekly} />}
          </aside>
        </div>
      ) : (
        <div className="split">
          <div className="side-col">
            <section className="card empty-card">
              <h2 className="card-title">{isToday ? "No plan for today yet" : "Plan tomorrow tonight"}</h2>
              <p className="muted">
                {isToday
                  ? "It builds itself at 6:15 a.m. from your calendars, tasks and standard day. You can build it now."
                  : "Build it now and it will be waiting at your 6:30 check-in. You can still change it with a quick note."}
              </p>
              <button className="btn btn-primary" onClick={build} disabled={building}>
                <Icon name="bolt" size={15} />
                {building ? "Planning..." : isToday ? "Plan today" : "Plan tomorrow"}
              </button>
            </section>
            {data.due.length > 0 && (
              <section className="card card-flush">
                <div className="card-head">
                  <h2 className="card-title">{isToday ? "Due today" : "Due by tomorrow"}</h2>
                  <span className="card-meta">{data.due.length}</span>
                </div>
                <ul className="rows">
                  {data.due.map((t) => (
                    <TaskRow key={t.id} task={t} />
                  ))}
                </ul>
              </section>
            )}
          </div>
          <DayCalendar date={date} />
        </div>
      )}
    </div>
  );
}

function NowNext({ blocks, now, isToday }: { blocks: Block[]; now: number; isToday: boolean }) {
  const sorted = [...blocks].sort((a, b) => toMin(a.start) - toMin(b.start));
  const current = sorted.find((b) => now >= toMin(b.start) && now < toMin(b.end));
  const next = sorted.find((b) => toMin(b.start) > now);
  const pct = current ? ((now - toMin(current.start)) / (toMin(current.end) - toMin(current.start))) * 100 : 0;

  return (
    <>
      <div className={`stat-card stat-wide ${current ? areaClass(current.area) : ""}`}>
        <span className="stat-label">{current ? "Now" : isToday ? "Now" : "First up"}</span>
        {current ? (
          <>
            <span className="stat-title">{current.title}</span>
            <span className="progress" aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.max(2, pct))}%` }} />
            </span>
            <span className="stat-sub">
              <AreaTag area={current.area} /> {left(toMin(current.end) - now)}
            </span>
          </>
        ) : !isToday && sorted[0] ? (
          <>
            <span className="stat-title">{sorted[0].title}</span>
            <span className="stat-sub">
              <AreaTag area={sorted[0].area} /> {clock(sorted[0].start)} {meridiem(sorted[0].start)}
            </span>
          </>
        ) : (
          <>
            <span className="stat-title">{next ? "Open time" : "That's a wrap"}</span>
            <span className="stat-sub">{next ? "Nothing scheduled right now" : "Nothing else planned today"}</span>
          </>
        )}
      </div>
      {isToday && next && (
        <div className="stat-card">
          <span className="stat-label">Next</span>
          <span className="stat-title stat-title-sm">{next.title}</span>
          <span className="stat-sub">
            {clock(next.start)} {meridiem(next.start)}
          </span>
        </div>
      )}
    </>
  );
}

type CalEvent = { start: string; end: string; allDay: boolean; title: string; calendar: string; location: string };
const CAL_AREA: Record<string, string> = { personal: "personal", beyond_belief: "beyond_belief", bentobox: "bentobox" };

/** The day's Google Calendar events, shown before a plan exists. */
function DayCalendar({ date }: { date: string }) {
  const key = useKey();
  const fetchEvents = useAction(api.app.events);
  const [events, setEvents] = useState<CalEvent[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setEvents(null);
    fetchEvents({ key, date })
      .then((e) => !cancelled && setEvents(e))
      .catch(() => !cancelled && setEvents([]));
    return () => {
      cancelled = true;
    };
  }, [key, date, fetchEvents]);

  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });

  // Only worth a card when a calendar actually has something on it
  if (events !== null && events.length === 0) return null;

  return (
    <section className="card card-flush">
      <div className="card-head">
        <h2 className="card-title">On the calendar</h2>
        {events && <span className="card-meta">{events.length}</span>}
      </div>
      {events === null ? (
        <p className="muted card-pad">Checking your calendars...</p>
      ) : events.length === 0 ? (
        <p className="muted card-pad">Nothing on your calendars, or Google Calendar isn't connected yet.</p>
      ) : (
        <ul className="rows">
          {events.map((e, i) => (
            <li key={i} className="row-item event-row">
              <span className="plan-time">{e.allDay ? "All day" : time(e.start)}</span>
              <span className="task-title">{e.title}</span>
              <span className="row-tags">
                <AreaTag area={CAL_AREA[e.calendar] ?? "personal"} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Recaps({ recap, weekly }: { recap: string | null; weekly: string | null }) {
  return (
    <div className="recaps">
      {recap && (
        <section className="card">
          <h2 className="card-title">Tonight's recap</h2>
          <div className="prose">{recap}</div>
        </section>
      )}
      {weekly && (
        <section className="card">
          <h2 className="card-title">Weekly review</h2>
          <div className="prose">{weekly}</div>
        </section>
      )}
    </div>
  );
}
