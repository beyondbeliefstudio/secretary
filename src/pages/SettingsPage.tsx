import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { useUI } from "../lib/ui";
import Icon from "../components/Icon";
import NotifySettings from "../components/NotifySettings";

const SWATCHES = ["#5146e5", "#059669", "#ea580c", "#b45309", "#db2777", "#0891b2", "#7c3aed", "#dc2626", "#52525b"];
const HOURS = [1, 1.5, 2, 3, 4, 5, 6];

function Copy({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copy-row">
      <code>{value}</code>
      <button
        className="btn btn-small"
        onClick={() => {
          void navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
      >
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export default function SettingsPage({ onSignOut }: { onSignOut: () => void }) {
  const key = useKey();
  const s = useQuery(api.app.settings, { key });
  const saveSettings = useMutation(api.app.saveSettings);
  const addRule = useMutation(api.app.addRule);
  const setRule = useMutation(api.app.setRule);
  const removeName = useMutation(api.app.removeName);
  const { toast } = useUI();
  const [about, setAbout] = useState("");
  const [rule, setRuleText] = useState("");

  useEffect(() => {
    if (s) setAbout(s.about);
  }, [s?.about]); // eslint-disable-line react-hooks/exhaustive-deps

  if (s === undefined) return <p className="loading">Loading settings...</p>;

  const cap = (field: "capacity" | "weekend_capacity", hours: number) =>
    void saveSettings({ key, capacity: s.capacity, weekend_capacity: s.weekend_capacity, about: s.about, [field]: hours * 60 });

  return (
    <div className="page page-narrow">
      <header className="page-top">
        <div>
          <h1 className="page-title">Settings</h1>
        </div>
      </header>

      <NotifySettings />

      <section className="card settings-card">
        <h2 className="card-title">Areas</h2>
        <p className="muted small">Your categories. The description teaches Claude what belongs in each one.</p>
        <div className="area-editor">
          {s.areas.map((a) => (
            <AreaRow key={a.key} area={a} />
          ))}
          <AreaRow />
        </div>
      </section>

      <section className="card settings-card">
        <h2 className="card-title">Planning</h2>
        <p className="muted small">How much task work Claude plans into a day, on top of meetings and routines.</p>
        <div className="field-grid">
          <label className="field-row">
            <span className="field-label">Weekdays</span>
            <select value={s.capacity / 60} onChange={(e) => cap("capacity", Number(e.target.value))}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </label>
          <label className="field-row">
            <span className="field-label">Weekends</span>
            <select value={s.weekend_capacity / 60} onChange={(e) => cap("weekend_capacity", Number(e.target.value))}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field-row field-stack">
          <span className="field-label">What Claude should know about your life</span>
          <textarea
            rows={4}
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            placeholder="e.g. Work is 8 to 4:30. Family time 4:30 to 8. I do Beyond Belief work after the kids are down. Mondays are meeting-heavy."
          />
        </label>
        <button
          className="btn btn-small"
          disabled={about === s.about}
          onClick={() => {
            void saveSettings({ key, capacity: s.capacity, weekend_capacity: s.weekend_capacity, about });
            toast("Saved");
          }}
        >
          Save
        </button>
      </section>

      <section className="card settings-card">
        <h2 className="card-title">Rules</h2>
        <p className="muted small">Lasting instructions for filing and planning. You can also say them: "gift shopping goes under family".</p>
        <ul className="kv-list">
          {s.rules.map((r) => (
            <li key={r._id}>
              <span>{r.rule}</span>
              <button className="link-btn" onClick={() => void setRule({ key, id: r._id, active: false })}>
                Remove
              </button>
            </li>
          ))}
        </ul>
        <form
          className="quick-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (!rule.trim()) return;
            void addRule({ key, rule });
            setRuleText("");
          }}
        >
          <Icon name="plus" size={16} />
          <input value={rule} onChange={(e) => setRuleText(e.target.value)} placeholder="Add a rule" aria-label="Add a rule" />
        </form>
      </section>

      {s.names.length > 0 && (
        <section className="card settings-card">
          <h2 className="card-title">Names Claude knows</h2>
          <ul className="kv-list">
            {s.names.map((n) => (
              <li key={n._id}>
                <span>
                  {n.name} <span className="muted">({s.areas.find((a) => a.key === n.area)?.name ?? n.area})</span>
                </span>
                <button className="link-btn" onClick={() => void removeName({ key, id: n._id })}>
                  Forget
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card settings-card">
        <h2 className="card-title">iPhone Action button</h2>
        <p className="muted small">
          {s.transcription
            ? "Transcription is on. Use the audio address so recording stops only when you tap."
            : "Transcription isn't set up yet, so use the text address with Dictate Text. Add an OpenAI or ElevenLabs key to switch to recordings."}
        </p>
        <span className="field-label">Audio (Record Audio, send the file)</span>
        <Copy value={s.audioUrl} />
        <span className="field-label">Text (Dictate Text, send JSON with a note field)</span>
        <Copy value={s.inboxUrl} />
      </section>

      <section className="card settings-card">
        <h2 className="card-title">Claude connector</h2>
        {s.connectorUrl ? (
          <>
            <p className="muted small">
              Add this in Claude under Settings, Connectors, Add custom connector, named <strong>Secretary</strong>. Then any Claude chat, and your iPhone widget, can read and update your list. Keep this address private.
            </p>
            <Copy value={s.connectorUrl} />
          </>
        ) : (
          <p className="muted small">Not set up yet. Run: npx convex env set MCP_SECRET followed by a long random string.</p>
        )}
      </section>

      <button className="btn" onClick={onSignOut}>
        Sign out on this device
      </button>
    </div>
  );
}

function AreaRow({ area }: { area?: { _id: string | null; key: string; name: string; color: string; about: string } }) {
  const key = useKey();
  const save = useMutation(api.app.saveArea);
  const remove = useMutation(api.app.removeArea);
  const [name, setName] = useState(area?.name ?? "");
  const [color, setColor] = useState(area?.color ?? SWATCHES[5]);
  const [about, setAbout] = useState(area?.about ?? "");
  const [open, setOpen] = useState(false);
  const dirty = !area || name !== area.name || color !== area.color || about !== area.about;
  const id = (area?._id ?? undefined) as Id<"areas"> | undefined;

  if (!area && !open) {
    return (
      <button className="btn btn-small add-area" onClick={() => setOpen(true)}>
        <Icon name="plus" size={14} /> Add an area
      </button>
    );
  }

  return (
    <div className="area-row" style={{ "--area": color } as React.CSSProperties}>
      <div className="area-row-top">
        <div className="swatches" role="radiogroup" aria-label="Color">
          {SWATCHES.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={c} className={`swatch${color === c ? " is-on" : ""}`} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
        </div>
        <input className="area-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Area name" aria-label="Area name" />
      </div>
      <textarea rows={2} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="What belongs here" aria-label="What belongs here" />
      <div className="row">
        <button
          className="btn btn-small btn-primary"
          disabled={!dirty || !name.trim()}
          onClick={() => {
            void save({ key, ...(id ? { id } : {}), name, color, about });
            if (!area) {
              setName("");
              setAbout("");
              setOpen(false);
            }
          }}
        >
          {area ? "Save" : "Add area"}
        </button>
        {area && id && (
          <button
            className="link-btn"
            onClick={() => {
              if (confirm(`Remove ${area.name}? Its open tasks move to the Inbox.`)) void remove({ key, id });
            }}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
