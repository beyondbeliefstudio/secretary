import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { areaClass } from "../lib/areas";
import { localDate } from "../lib/dates";
import { Check } from "../components/TaskRow";
import PageHeader, { makeTabs, Status } from "../components/PageHeader";
import { AreaTag } from "../components/Tag";

export default function ListsPage({ focus, setFocus }: { focus: string | null; setFocus: (name: string | null) => void }) {
  const key = useKey();
  const data = useQuery(api.app.lists, { key });
  const [showDone, setShowDone] = useState(false);

  if (data === undefined) {
    return (
      <div className="page">
        <PageHeader title={focus ?? "Lists"} />
        <p className="loading">Loading lists...</p>
      </div>
    );
  }

  const groups = new Map<string, Doc<"list_items">[]>();
  for (const item of data.open) groups.set(item.list, [...(groups.get(item.list) ?? []), item]);
  const names = [...groups.keys()].sort();
  // A list that just got finished off has no open items; fall back to showing all
  const selected = focus && (groups.has(focus) || data.done.some((d) => d.list === focus)) ? focus : null;
  const shown = selected ? [selected] : names;
  const doneShown = data.done.filter((d) => !selected || d.list === selected);
  const openCount = selected ? (groups.get(selected)?.length ?? 0) : data.open.length;

  return (
    <div className="page">
      <PageHeader
        title={selected ?? "Lists"}
        status={<Status>{openCount} open</Status>}
        tabs={
          names.length > 1
            ? makeTabs(
                [{ id: "__all", label: "All lists", count: data.open.length }, ...names.map((n) => ({ id: n, label: n, count: groups.get(n)!.length }))],
                selected ?? "__all",
                (id) => setFocus(id === "__all" ? null : id),
              )
            : undefined
        }
      />
      {!selected && <p className="page-lede">Gift ideas, shopping and things to try. Say "put it on the list" to add one.</p>}

      {names.length === 0 && (
        <section className="card empty-card">
          <p className="muted">No lists yet. Try: "Lauren wants rain boots for Christmas, put it on her list."</p>
        </section>
      )}

      <div className={selected ? "" : "grid-2"}>
        {shown.map((name) => {
          const items = groups.get(name) ?? [];
          return (
            <section key={name} className="card card-flush">
              <div className="card-head">
                <h2 className="card-title">{name}</h2>
                {items[0] && <AreaTag area={items[0].area} />}
                <span className="card-meta">{items.length}</span>
              </div>
              {items.length ? (
                <ul className="rows">
                  {items.map((item) => (
                    <ListRow key={item._id} item={item} />
                  ))}
                </ul>
              ) : (
                <p className="muted card-pad">Everything on this list is checked off.</p>
              )}
            </section>
          );
        })}
      </div>

      {doneShown.length > 0 && (
        <section className="group">
          <button className="link-btn" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? "Hide" : "Show"} {doneShown.length} checked off
          </button>
          {showDone && (
            <div className="card card-flush" style={{ marginTop: 10 }}>
              <ul className="rows">
                {doneShown.map((item) => (
                  <ListRow key={item._id} item={item} showList={!selected} />
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function ListRow({ item, showList }: { item: Doc<"list_items">; showList?: boolean }) {
  const key = useKey();
  const set = useMutation(api.app.setListItem);
  const remove = useMutation(api.app.removeListItem);
  const done = item.status === "done";
  return (
    <li className={`row-item task ${areaClass(item.area)}${done ? " is-done" : ""}`}>
      <Check checked={done} onChange={() => void set({ key, id: item._id, done: !done, on: localDate() })} label={`${done ? "Uncheck" : "Check off"} ${item.text}`} />
      <span className="task-title">
        {item.text}
        {item.notes && <span className="row-note">{item.notes}</span>}
      </span>
      <span className="row-tags">{showList && <span className="tag tag-neutral">{item.list}</span>}</span>
      <button
        className="icon-btn"
        aria-label={`Delete ${item.text}`}
        onClick={() => {
          if (confirm(`Delete "${item.text}"?`)) void remove({ key, id: item._id });
        }}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </li>
  );
}
