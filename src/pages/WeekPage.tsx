import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { AREAS, areaClass, areaLabel } from "../lib/areas";
import { addDays, hours, localDate, shortDate, weekdayShort } from "../lib/dates";
import PageHeader, { Status } from "../components/PageHeader";
import { AreaTag } from "../components/Tag";

export default function WeekPage() {
  const key = useKey();
  const end = localDate();
  const data = useQuery(api.app.week, { key, end });

  if (data === undefined) {
    return (
      <div className="page">
        <PageHeader title="This week" />
        <p className="loading">Loading your week...</p>
      </div>
    );
  }

  const minutes = Object.entries(data.planned_minutes_by_area).sort((a, b) => b[1] - a[1]);
  const maxMin = Math.max(1, ...minutes.map(([, m]) => m));
  const days = Array.from({ length: 7 }, (_, i) => addDays(data.start, i)).map((d) => ({
    date: d,
    done: data.days.find((x) => x.date === d)?.done_count ?? 0,
    logged: data.days.some((x) => x.date === d),
  }));
  const maxDone = Math.max(1, ...days.map((d) => d.done));
  const totalPlanned = minutes.reduce((s, [, m]) => s + m, 0);

  return (
    <div className="page">
      <PageHeader
        title="This week"
        status={
          <Status>
            {shortDate(data.start)} to {shortDate(data.end)}
          </Status>
        }
      />

      <div className="stats">
        <div className="stat-card">
          <span className="stat-label">Done</span>
          <span className="stat-value">{data.done_count}</span>
          <span className="stat-sub">tasks checked off</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Planned time</span>
          <span className="stat-value">{hours(totalPlanned)}</span>
          <span className="stat-sub">across all areas</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">BentoBox focus</span>
          <span className="stat-value">{data.bento_hours}h</span>
          <span className="stat-sub">deep work</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Keeps getting pushed</span>
          <span className="stat-value">{data.pushed.length}</span>
          <span className="stat-sub">pushed 3 or more times</span>
        </div>
      </div>

      <div className="split split-even">
        <section className="card">
          <h2 className="card-title">Where the planned time went</h2>
          {minutes.length === 0 ? (
            <p className="muted">This fills in each night at 9 p.m. once your days have plans.</p>
          ) : (
            <ul className="bars">
              {minutes.map(([area, m]) => (
                <li key={area} className={areaClass(area)}>
                  <span className="bar-label">{areaLabel(area)}</span>
                  <span className="bar-track">
                    <span className="bar-fill" style={{ width: `${(m / maxMin) * 100}%` }} />
                  </span>
                  <span className="bar-value">{hours(m)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">Done each day</h2>
          <div className="days">
            {days.map((d) => (
              <div key={d.date} className={`day-col${d.date === end ? " is-today" : ""}`}>
                <span className="day-num">{d.logged || d.done ? d.done : ""}</span>
                <span className="day-bar" style={{ height: `${(d.done / maxDone) * 100}%` }} />
                <span className="day-name">{weekdayShort(d.date)}</span>
              </div>
            ))}
          </div>
          {Object.keys(data.done_by_area).length > 0 && (
            <p className="legend">
              {AREAS.filter((a) => data.done_by_area[a.id]).map((a) => (
                <span key={a.id} className={`legend-item ${areaClass(a.id)}`}>
                  <span className="dot" aria-hidden="true" />
                  {a.label} {data.done_by_area[a.id]}
                </span>
              ))}
            </p>
          )}
        </section>
      </div>

      {data.pushed.length > 0 && (
        <section className="card card-flush group">
          <div className="card-head">
            <h2 className="card-title">Keeps getting pushed</h2>
            <span className="card-meta">{data.pushed.length}</span>
          </div>
          <ul className="rows">
            {data.pushed.map((p) => (
              <li key={p.title} className="row-item">
                <span className="task-title">{p.title}</span>
                <span className="row-tags">
                  <AreaTag area={p.area} />
                  <span className="tag tag-amber">Pushed {p.pushed_count}x</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
