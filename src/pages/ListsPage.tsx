import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { useHome } from "../lib/store";
import { Check } from "../components/TaskRow";
import Icon from "../components/Icon";

export default function ListsPage({ focus, go }: { focus: string | null; go: (r: string) => void }) {
  const key = useKey();
  const { today } = useHome();
  const data = useQuery(api.app.lists, { key });
  const add = useMutation(api.app.addListItem);
  const [newList, setNewList] = useState("");
  const [showDone, setShowDone] = useState(false);
  if (data === undefined) return <p className="loading">Loading lists...</p>;

  const groups = new Map<string, Doc<"list_items">[]>();
  for (const i of data.open) groups.set(i.list, [...(groups.get(i.list) ?? []), i]);
  const names = [...groups.keys()].sort();
  const shown = focus ? [focus] : names;
  const done = data.done.filter((d) => !focus || d.list === focus);

  return (
    <div className="page">
      <header className="page-top">
        <div>
          {focus && (
            <button className="back" onClick={() => go("lists")}>
              <Icon name="right" size={14} className="flip" /> All lists
            </button>
          )}
          <h1 className="page-title">{focus ?? "Lists"}</h1>
          <p className="page-sub">{focus ? `${groups.get(focus)?.length ?? 0} on the list` : "Gift ideas, groceries, things to buy or try"}</p>
        </div>
      </header>

      <div className={focus ? "" : "list-grid"}>
        {shown.map((name) => (
          <ListCard key={name} name={name} items={groups.get(name) ?? []} today={today} onOpen={focus ? undefined : () => go(`list/${encodeURIComponent(name)}`)} />
        ))}
      </div>

      {!focus && (
        <form
          className="new-list"
          onSubmit={(e) => {
            e.preventDefault();
            const [list, ...rest] = newList.split(":");
            if (!list.trim()) return;
            void add({ key, list: list.trim(), text: rest.join(":").trim() || "First item" });
            setNewList("");
            go(`list/${encodeURIComponent(list.trim())}`);
          }}
        >
          <Icon name="plus" size={16} />
          <input value={newList} onChange={(e) => setNewList(e.target.value)} placeholder="New list, like Groceries: milk" aria-label="New list" />
        </form>
      )}

      {done.length > 0 && (
        <div className="done-toggle">
          <button className="link-btn" onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
            {showDone ? "Hide" : "Show"} {done.length} checked off
          </button>
          {showDone && (
            <ul className="task-list">
              {done.map((i) => (
                <ItemRow key={i._id} item={i} today={today} showList={!focus} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function ListCard({ name, items, today, onOpen }: { name: string; items: Doc<"list_items">[]; today: string; onOpen?: () => void }) {
  const key = useKey();
  const add = useMutation(api.app.addListItem);
  const [text, setText] = useState("");
  return (
    <section className="card list-card">
      {onOpen && (
      <header className="card-head">
        {onOpen ? (
          <button className="card-title card-title-btn" onClick={onOpen}>
            {name}
            <Icon name="right" size={14} />
          </button>
        ) : (
          <h2 className="card-title">{name}</h2>
        )}
        <span className="section-count">{items.length}</span>
      </header>
      )}
      <ul className="task-list">
        {items.map((i) => (
          <ItemRow key={i._id} item={i} today={today} />
        ))}
      </ul>
      <form
        className="quick-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          void add({ key, list: name, text });
          setText("");
        }}
      >
        <Icon name="plus" size={16} />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Add to ${name}`} aria-label={`Add to ${name}`} />
      </form>
    </section>
  );
}

function ItemRow({ item, today, showList }: { item: Doc<"list_items">; today: string; showList?: boolean }) {
  const key = useKey();
  const set = useMutation(api.app.setListItem);
  const remove = useMutation(api.app.removeListItem);
  const done = item.status === "done";
  return (
    <li className={`task-row item-row${done ? " is-done" : ""}`}>
      <Check checked={done} onChange={() => void set({ key, id: item._id, done: !done, on: today })} label={`${done ? "Uncheck" : "Check off"} ${item.text}`} />
      <div className="task-main">
        <span className="task-title">{item.text}</span>
        {(item.notes || showList) && (
          <span className="task-meta">
            {showList && <span className="meta">{item.list}</span>}
            {item.notes && <span className="meta meta-quiet">{item.notes}</span>}
          </span>
        )}
      </div>
      <button
        className="icon-btn icon-btn-sm row-delete"
        aria-label={`Delete ${item.text}`}
        onClick={(e) => {
          e.stopPropagation();
          void remove({ key, id: item._id });
        }}
      >
        <Icon name="close" size={14} />
      </button>
    </li>
  );
}
