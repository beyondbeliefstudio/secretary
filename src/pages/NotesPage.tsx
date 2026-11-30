import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useKey } from "../session";
import PageHeader, { makeTabs, Status } from "../components/PageHeader";
import { AreaTag } from "../components/Tag";

const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const SOURCE: Record<string, string> = { web: "App", "action-button": "Action button" };

export default function NotesPage() {
  const key = useKey();
  const notes = useQuery(api.app.notes, { key });
  const captures = useQuery(api.app.captures, { key });
  const remove = useMutation(api.app.removeNote);
  const [tab, setTab] = useState("notes");
  const [q, setQ] = useState("");

  const shown = (notes ?? []).filter((n) => n.text.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="page">
      <PageHeader
        title="Notes"
        status={notes ? <Status>{notes.length} saved</Status> : null}
        tabs={makeTabs(
          [
            { id: "notes", label: "Saved notes", count: notes?.length },
            { id: "requests", label: "Recent requests", count: captures?.length },
          ],
          tab,
          setTab,
        )}
      />

      {tab === "notes" ? (
        <>
          <div className="filter-bar">
            <label className="search">
              <span className="sr-only">Search notes</span>
              <input type="search" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
          </div>
          {notes === undefined ? (
            <p className="loading">Loading notes...</p>
          ) : shown.length === 0 ? (
            <section className="card empty-card">
              <p className="muted">{q ? "No notes match that." : "No notes yet. Try: \"Lauren's shoe size is 8.\""}</p>
            </section>
          ) : (
            <section className="card card-flush">
              <ul className="rows">
                {shown.map((n) => (
                  <li key={n._id} className="row-item note-row">
                    <span className="task-title">{n.text}</span>
                    <span className="row-tags">
                      <AreaTag area={n.area} />
                      <span className="row-date">{when(n.created_at)}</span>
                    </span>
                    <button
                      className="icon-btn"
                      aria-label="Delete note"
                      onClick={() => {
                        if (confirm("Delete this note?")) void remove({ key, id: n._id });
                      }}
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M4 4l8 8M12 4l-8 8" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <section className="card card-flush">
          {!captures || captures.length === 0 ? (
            <p className="muted card-pad">Nothing yet. Everything you send shows up here with how it was filed.</p>
          ) : (
            <ul className="rows">
              {captures.map((c) => (
                <li key={c._id} className="row-item request-row">
                  <div className="request-body">
                    <span className="task-title">{c.summary ?? c.result ?? "Still sorting, or sorting failed."}</span>
                    {c.summary && c.result && <span className="row-note">{c.result}</span>}
                    <details>
                      <summary>What you said</summary>
                      <p className="said">{c.note}</p>
                    </details>
                  </div>
                  <span className="row-tags">
                    <span className="tag tag-neutral">{SOURCE[c.source] ?? c.source}</span>
                    <span className="row-date">{when(c.at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
