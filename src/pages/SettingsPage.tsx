import { useEffect, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { friendlyError } from "../lib/errors";
import { areaLabel } from "../lib/areas";
import PageHeader from "../components/PageHeader";
import { addDays, localDate } from "../lib/dates";

const inboxUrl = () => (import.meta.env.VITE_CONVEX_URL as string).replace(".convex.cloud", ".convex.site") + "/inbox";

export default function SettingsPage({ onSignOut }: { onSignOut: () => void }) {
  const key = useKey();
  const data = useQuery(api.app.settings, { key });
  const saveSchedule = useMutation(api.app.saveSchedule);
  const setRule = useMutation(api.app.setRule);
  const removeName = useMutation(api.app.removeName);
  const runMorning = useAction(api.app.runMorning);
  const runEvening = useAction(api.app.runEvening);
  const [schedule, setSchedule] = useState("");
  const [saved, setSaved] = useState(false);
  const [running, setRunning] = useState("");
  const [runMsg, setRunMsg] = useState("");

  useEffect(() => {
    if (data) setSchedule(data.base_schedule);
  }, [data?.base_schedule]); // eslint-disable-line react-hooks/exhaustive-deps

  if (data === undefined) return <p className="loading">Loading settings...</p>;

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setRunning(label);
    setRunMsg("");
    try {
      await fn();
      setRunMsg(`${label} finished. Check the Today page.`);
    } catch (e) {
      setRunMsg(friendlyError(e, `${label} failed.`));
    } finally {
      setRunning("");
    }
  };

  return (
    <div className="page">
      <PageHeader title="Settings" />

      <section className="card">
        <h2 className="card-title">Your base schedule</h2>
        <p className="muted small">
          Your typical day. The planner follows it closely, keeps your block names, and only moves things when your calendar or tasks require it.
        </p>
        <textarea className="schedule" rows={10} value={schedule} onChange={(e) => (setSchedule(e.target.value), setSaved(false))} />
        <div className="row">
          <button
            className="btn btn-primary"
            disabled={schedule === data.base_schedule}
            onClick={() => void saveSchedule({ key, text: schedule }).then(() => setSaved(true))}
          >
            Save schedule
          </button>
          {schedule !== data.default_schedule && (
            <button className="btn" onClick={() => (setSchedule(data.default_schedule), setSaved(false))}>
              Use my standard day
            </button>
          )}
          {saved && <span className="muted">Saved. Tomorrow's plan will use it.</span>}
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">Rules you've taught it</h2>
        {data.rules.length === 0 ? (
          <p className="muted small">None yet. Say something like “never schedule job hunt after 9 pm.”</p>
        ) : (
          <ul className="kv">
            {data.rules.map((r) => (
              <li key={r._id}>
                <span>{r.rule}</span>
                <button className="link-btn" onClick={() => void setRule({ key, id: r._id, active: false })}>
                  Turn off
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Names it knows</h2>
        {data.names.length === 0 ? (
          <p className="muted small">None yet. Say something like “Lambo's is a Beyond Belief prospect.”</p>
        ) : (
          <ul className="kv">
            {data.names.map((n) => (
              <li key={n._id}>
                <span>
                  {n.name} <span className="muted">files under {areaLabel(n.area)}</span>
                </span>
                <button className="link-btn" onClick={() => void removeName({ key, id: n._id })}>
                  Forget
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Run things now</h2>
        <p className="muted small">These run on their own at 6:15 a.m. and 9 p.m. Use these to test or catch up.</p>
        <div className="row wrap" style={{ marginTop: 10 }}>
          <button className="btn" disabled={!!running} onClick={() => void run("Morning plan", () => runMorning({ key }))}>
            {running === "Morning plan" ? "Building..." : "Rebuild today's plan"}
          </button>
          <button
            className="btn"
            disabled={!!running}
            onClick={() => void run("Tomorrow's plan", () => runMorning({ key, date: addDays(localDate(), 1) }))}
          >
            {running === "Tomorrow's plan" ? "Planning..." : "Plan tomorrow"}
          </button>
          <button className="btn" disabled={!!running} onClick={() => void run("Evening recap", () => runEvening({ key }))}>
            {running === "Evening recap" ? "Writing..." : "Run evening recap"}
          </button>
          <button
            className="btn"
            disabled={!!running}
            onClick={() => void run("Weekly review", () => runEvening({ key, weekly: true }))}
          >
            {running === "Weekly review" ? "Writing..." : "Run weekly review"}
          </button>
        </div>
        <p className="muted small">The evening recap also moves unfinished tasks to tomorrow.</p>
        {runMsg && <p className="small">{runMsg}</p>}
      </section>

      <section className="card">
        <h2 className="card-title">iPhone Action button</h2>
        <p className="muted small">Your Shortcut posts notes to this address, with your inbox key in the X-Capture-Key header.</p>
        <code className="copy">{inboxUrl()}</code>
      </section>

      <button className="btn" onClick={onSignOut}>
        Sign out on this device
      </button>
    </div>
  );
}
