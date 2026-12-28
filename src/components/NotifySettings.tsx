import { useEffect, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { useUI } from "../lib/ui";
import { friendlyError } from "../lib/errors";
import { clock } from "../lib/dates";
import { pushState, subscribe, unsubscribe, type PushState } from "../lib/push";
import Icon from "./Icon";

type Notify = { timed: boolean; lead: number; nudge: boolean; nudge_at: string; wrap: boolean; wrap_at: string };

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch${on ? " is-on" : ""}`} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

/** Settings > Notifications: turn push on for this device, and pick what to hear about. */
export default function NotifySettings() {
  const key = useKey();
  const { toast } = useUI();
  const info = useQuery(api.app.pushInfo, { key });
  const getKey = useAction(api.app.pushKey);
  const save = useMutation(api.app.subscribePush);
  const drop = useMutation(api.app.unsubscribePush);
  const saveNotify = useMutation(api.app.saveNotify);
  const test = useAction(api.app.testPush);
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void pushState().then((s) => setState(s.state));
  }, []);

  if (!info || !state) return null;
  const n: Notify = info.notify;
  const set = (patch: Partial<Notify>) => void saveNotify({ key, notify: { ...n, ...patch } });

  const turnOn = async () => {
    setBusy(true);
    try {
      const pk = info.publicKey ?? (await getKey({ key }));
      await save({ key, ...(await subscribe(pk)) });
      setState("on");
      toast("Notifications are on");
    } catch (e) {
      toast(friendlyError(e, "Couldn't turn on notifications."), undefined, true);
      void pushState().then((s) => setState(s.state));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    try {
      const endpoint = await unsubscribe();
      if (endpoint) await drop({ key, endpoint });
      setState("off");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card settings-card">
      <h2 className="card-title">Notifications</h2>

      {state === "needs-home-screen" && (
        <div className="notify-help">
          <p>iPhone only sends notifications to apps on your Home Screen. To set it up:</p>
          <ol>
            <li>
              Tap <Icon name="send" size={13} /> Share in Safari's toolbar
            </li>
            <li>Choose <b>Add to Home Screen</b>, then Add</li>
            <li>Open Secretary from your Home Screen and come back here</li>
          </ol>
        </div>
      )}
      {state === "unsupported" && <p className="muted small">This browser can't receive notifications. Open Secretary from your iPhone's Home Screen.</p>}
      {state === "blocked" && <p className="muted small">Notifications are blocked. Turn them on in iPhone Settings &gt; Notifications &gt; Secretary.</p>}

      {(state === "off" || state === "on") && (
        <div className="notify-status">
          <span className={`notify-dot${state === "on" ? " is-on" : ""}`} aria-hidden="true" />
          <span>{state === "on" ? "On for this device" : "Off on this device"}</span>
          {state === "on" ? (
            <>
              <button className="btn btn-small" disabled={busy} onClick={() => void test({ key }).then((k) => toast(k ? "Test sent" : "No device took it. Try turning it off and on."))}>
                Send a test
              </button>
              <button className="link-btn" disabled={busy} onClick={() => void turnOff()}>
                Turn off
              </button>
            </>
          ) : (
            <button className="btn btn-primary btn-small" disabled={busy} onClick={() => void turnOn()}>
              {busy ? "Turning on..." : "Turn on"}
            </button>
          )}
        </div>
      )}

      <div className="notify-list">
        <div className="notify-row">
          <div>
            <p className="notify-name">Before timed tasks</p>
            <p className="muted small">For anything with a time, like a call at 2 pm</p>
          </div>
          <select value={n.lead} disabled={!n.timed} onChange={(e) => set({ lead: Number(e.target.value) })} aria-label="How long before">
            {[5, 10, 15, 30, 60].map((m) => (
              <option key={m} value={m}>
                {m === 60 ? "1 hour" : `${m} min`} before
              </option>
            ))}
          </select>
          <Toggle on={n.timed} onChange={(timed) => set({ timed })} label="Before timed tasks" />
        </div>
        <div className="notify-row">
          <div>
            <p className="notify-name">Evening nudge</p>
            <p className="muted small">The one thing still worth finishing today</p>
          </div>
          <input type="time" value={n.nudge_at} disabled={!n.nudge} onChange={(e) => e.target.value && set({ nudge_at: e.target.value })} aria-label="Evening nudge time" />
          <Toggle on={n.nudge} onChange={(nudge) => set({ nudge })} label="Evening nudge" />
        </div>
        <div className="notify-row">
          <div>
            <p className="notify-name">Night wrap-up</p>
            <p className="muted small">What didn't get done, with a tap to move it</p>
          </div>
          <input type="time" value={n.wrap_at} disabled={!n.wrap} onChange={(e) => e.target.value && set({ wrap_at: e.target.value })} aria-label="Night wrap-up time" />
          <Toggle on={n.wrap} onChange={(wrap) => set({ wrap })} label="Night wrap-up" />
        </div>
      </div>
      <p className="muted small">
        Times are New York time. Right now: reminders {n.timed ? `${n.lead} min before` : "off"}, nudge {n.nudge ? `at ${clock(n.nudge_at)}` : "off"}, wrap-up {n.wrap ? `at ${clock(n.wrap_at)}` : "off"}.
      </p>
    </section>
  );
}
