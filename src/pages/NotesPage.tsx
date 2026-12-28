import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { useHome } from "../lib/store";
import { shortDate } from "../lib/dates";
import { AreaTag } from "../components/Tag";
import Icon from "../components/Icon";

export default function NotesPage() {
  const key = useKey();
  const notes = useQuery(api.app.notes, { key });
  const add = useMutation(api.app.addNote);
  const { areas } = useHome();
  const [q, setQ] = useState("");
  const [text, setText] = useState("");
  const [area, setArea] = useState(areas[0]?.key ?? "personal");
  if (notes === undefined) return <p className="loading">Loading notes...</p>;
  const shown = notes
    .filter((n) => n.text.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">Notes</h1>
          <p className="page-sub">Facts worth keeping: sizes, codes, preferences, ideas</p>
        </div>
      </header>

      <form
        className="note-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          void add({ key, text, area });
          setText("");
        }}
      >
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a note" rows={2} aria-label="New note" />
        <div className="row">
          <select value={area} onChange={(e) => setArea(e.target.value)} aria-label="Area">
            {areas.map((a) => (
              <option key={a.key} value={a.key}>
                {a.name}
              </option>
            ))}
          </select>
          <button className="btn btn-primary btn-small" disabled={!text.trim()}>
            Save note
          </button>
        </div>
      </form>

      <label className="search">
        <Icon name="search" size={16} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes" aria-label="Search notes" />
      </label>

      {shown.length === 0 ? (
        <div className="empty">
          <Icon name="notes" size={28} />
          <p className="empty-title">{q ? "No notes match that" : "No notes yet"}</p>
          <p className="muted">Say something like "Lauren's shoe size is 8" and it lands here.</p>
        </div>
      ) : (
        <div className="note-grid">
          {shown.map((n) => (
            <Note key={n._id} note={n} />
          ))}
        </div>
      )}
    </div>
  );
}

function Note({ note }: { note: Doc<"notes"> }) {
  const key = useKey();
  const update = useMutation(api.app.updateNote);
  const remove = useMutation(api.app.removeNote);
  const [text, setText] = useState(note.text);
  return (
    <article className={`card note${note.pinned ? " is-pinned" : ""}`}>
      <textarea
        className="autotext note-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() && text !== note.text && void update({ key, id: note._id, text })}
        aria-label="Note"
      />
      <footer className="note-foot">
        <AreaTag area={note.area} />
        <span className="muted small">{shortDate(note.created_at.slice(0, 10))}</span>
        <span className="note-actions">
          <button className={`icon-btn icon-btn-sm${note.pinned ? " is-on" : ""}`} aria-label={note.pinned ? "Unpin" : "Pin"} aria-pressed={note.pinned} onClick={() => void update({ key, id: note._id, pinned: !note.pinned })}>
            <Icon name="pin" size={14} />
          </button>
          <button
            className="icon-btn icon-btn-sm"
            aria-label="Delete note"
            onClick={() => {
              if (confirm("Delete this note?")) void remove({ key, id: note._id });
            }}
          >
            <Icon name="trash" size={14} />
          </button>
        </span>
      </footer>
    </article>
  );
}
