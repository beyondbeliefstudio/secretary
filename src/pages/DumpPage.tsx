import { useState } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import { useHome } from "../lib/store";
import { useUI } from "../lib/ui";
import { routeLabel, whereText } from "../lib/where";
import { friendlyError } from "../lib/errors";
import { friendlyDay } from "../lib/dates";
import { useRecorder } from "../lib/useRecorder";
import { Check } from "../components/TaskRow";
import Icon from "../components/Icon";

type Proposal = Record<string, unknown> & { type: string; label: string };

const TYPE: Record<string, string> = {
  task: "Task",
  list_item: "List",
  note: "Note",
  done: "Done",
  update: "Change",
  drop: "Remove",
  name: "Name",
  rule: "Rule",
};

export default function DumpPage() {
  const key = useKey();
  const { today, areas, transcription } = useHome();
  const { toast } = useUI();
  const dump = useAction(api.app.dump);
  const commit = useAction(api.app.commitDump);
  const captures = useQuery(api.app.captures, { key });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"sort" | "save" | null>(null);
  const [result, setResult] = useState<{ summary: string; items: Proposal[] } | null>(null);
  const [keep, setKeep] = useState<boolean[]>([]);
  const [saved, setSaved] = useState<{ count: number; text: string; route: string | null } | null>(null);
  const rec = useRecorder((t) => setText((x) => (x.trim() ? `${x.trim()}\n${t}` : t)), transcription);
  const areaName = (k: unknown) => areas.find((a) => a.key === k)?.name ?? (k === "inbox" ? "Inbox" : "");

  const sort = async () => {
    setSaved(null);
    setBusy("sort");
    try {
      const r = await dump({ key, text });
      setResult(r);
      setKeep(r.items.map(() => true));
    } catch (e) {
      toast(friendlyError(e, "Couldn't sort that."), undefined, true);
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!result) return;
    setBusy("save");
    try {
      const r = await commit({ key, text, summary: result.summary, items: result.items.filter((_, i) => keep[i]) });
      const w = whereText(r.where);
      setSaved({ count: r.done.length, ...w });
      setResult(null);
      setText("");
    } catch (e) {
      toast(friendlyError(e, "Couldn't save."), undefined, true);
    } finally {
      setBusy(null);
    }
  };

  const count = keep.filter(Boolean).length;

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">Brain dump</h1>
          <p className="page-sub">Get everything out of your head. Claude sorts it, you approve it.</p>
        </div>
      </header>

      {saved && !result && (
        <div className="saved-card" role="status">
          <Icon name="check" size={16} />
          <div>
            <p className="saved-title">
              Saved {saved.count} {saved.count === 1 ? "item" : "items"}
            </p>
            {saved.text && <p className="muted small">{saved.text}</p>}
          </div>
          {saved.route && (
            <button className="btn btn-small" onClick={() => (window.location.hash = saved.route!)}>
              {routeLabel[saved.route]}
            </button>
          )}
        </div>
      )}

      {!result ? (
        <section className="dump">
          <textarea
            className="dump-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              rec.state === "recording"
                ? `Listening... ${rec.seconds}s`
                : "Talk or type freely. Work stuff, house stuff, gifts, things you finished, things to move. Run-on sentences are fine."
            }
            aria-label="Brain dump"
          />
          {rec.error && <p className="capture-error">{rec.error}</p>}
          <div className="dump-actions">
            {rec.supported && (
              <button className={`btn btn-record${rec.state === "recording" ? " is-recording" : ""}`} onClick={rec.toggle} disabled={rec.state === "working"}>
                <Icon name={rec.state === "recording" ? "stop" : "mic"} size={16} />
                {rec.state === "recording" ? `Stop (${rec.seconds}s)` : rec.state === "working" ? "Transcribing..." : text ? "Keep talking" : "Talk it out"}
              </button>
            )}
            <button className="btn btn-primary btn-ai" onClick={() => void sort()} disabled={!text.trim() || !!busy || rec.state !== "idle"}>
              <Icon name="sparkle" size={16} />
              {busy === "sort" ? "Sorting..." : "Sort it out"}
            </button>
          </div>
        </section>
      ) : (
        <section className="review">
          <div className="brief">
            <Icon name="sparkle" size={16} />
            <p>{result.summary || "Here's how Claude would file it."}</p>
          </div>
          {result.items.length === 0 ? (
            <p className="muted">Nothing to file in that one.</p>
          ) : (
            <ul className="task-list review-list">
              {result.items.map((it, i) => {
                const when = typeof it.when === "string" ? (it.when === "someday" ? "Someday" : friendlyDay(it.when, today)) : null;
                const due = typeof it.due === "string" ? `Due ${friendlyDay(it.due, today).replace(/^(Today|Tomorrow)$/, (m) => m.toLowerCase())}` : null;
                return (
                  <li key={i} className={`task-row${keep[i] ? "" : " is-skipped"}`} onClick={() => setKeep(keep.map((k, j) => (j === i ? !k : k)))}>
                    <Check checked={keep[i]} onChange={() => setKeep(keep.map((k, j) => (j === i ? !k : k)))} label={`Keep ${it.label}`} />
                    <div className="task-main">
                      <span className="task-title">{it.label}</span>
                      <span className="task-meta">
                        <span className={`type-badge type-${it.type}`}>{TYPE[it.type] ?? it.type}</span>
                        {areaName(it.area) && <span className="meta">{areaName(it.area)}</span>}
                        {when && <span className="meta">{when}</span>}
                        {due && <span className="meta meta-amber">{due}</span>}
                        {typeof it.notes === "string" && it.notes && <span className="meta meta-quiet">{it.notes}</span>}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="dump-actions">
            <button className="btn" onClick={() => setResult(null)} disabled={!!busy}>
              Back to edit
            </button>
            <button className="btn btn-primary" onClick={() => void save()} disabled={!count || !!busy}>
              <Icon name="check" size={16} />
              {busy === "save" ? "Saving..." : `Save ${count} item${count === 1 ? "" : "s"}`}
            </button>
          </div>
        </section>
      )}

      {!!captures?.length && (
        <section className="section is-quiet">
          <header className="section-head">
            <h2 className="section-title">Recent captures</h2>
          </header>
          <ul className="capture-log">
            {captures.slice(0, 15).map((c) => (
              <li key={c._id}>
                <p className="capture-summary">{c.summary ?? c.result ?? "Sorting..."}</p>
                <details>
                  <summary>
                    {new Date(c.at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })} from{" "}
                    {c.source === "action-button" ? "the Action button" : c.source === "claude" ? "Claude" : c.source === "dump" ? "a brain dump" : "the app"}
                  </summary>
                  <p className="said">{c.text}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
