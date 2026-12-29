import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { useArea, useHome, views, type Todo } from "../lib/store";
import { useUI } from "../lib/ui";
import { addDays, friendlyDay, quickDays } from "../lib/dates";
import { areaStyle } from "../components/Tag";
import Icon from "../components/Icon";

/** One unfinished task with one-tap moves. */
function ReviewRow({ task }: { task: Todo }) {
  const key = useKey();
  const { today } = useHome();
  const { toast, openTask } = useUI();
  const area = useArea(task.area);
  const update = useMutation(api.app.updateTodo);
  const complete = useMutation(api.app.complete);
  const q = quickDays(today);
  const id = task._id as Id<"todos">;
  const move = (when: string) => {
    void update({ key, id, when });
    toast(`${task.title}: ${when === "someday" ? "Someday" : friendlyDay(when, today)}`);
  };
  return (
    <li className="review-row" style={areaStyle(area.color)}>
      <button className="review-title" onClick={() => openTask(task._id)}>
        <span>{task.title}</span>
        <span className="area-tag">{area.name}</span>
      </button>
      <div className="review-moves">
        <button className="chip chip-sm" onClick={() => move(q.tomorrow)}>
          Tomorrow
        </button>
        <label className="chip chip-sm chip-date">
          <Icon name="calendar" size={12} />
          Pick
          <input type="date" min={addDays(today, 1)} onChange={(e) => e.target.value && move(e.target.value)} />
        </label>
        <button className="chip chip-sm" onClick={() => move("someday")}>
          Someday
        </button>
        <button
          className="chip chip-sm"
          onClick={() => {
            void complete({ key, id, on: today });
            toast(`Done: ${task.title}`);
          }}
        >
          <Icon name="check" size={12} />
          Did it
        </button>
      </div>
    </li>
  );
}

/** The 10 pm wrap-up: whatever is still open from today, ready to move. */
export default function ReviewPage({ go }: { go: (r: string) => void }) {
  const key = useKey();
  const { todos, today } = useHome();
  const { toast } = useUI();
  const update = useMutation(api.app.updateTodo);
  const left = views(todos, today).today;
  const tomorrow = addDays(today, 1);

  return (
    <div className="page">
      <header className="page-top">
        <div>
          <h1 className="page-title">Wrap up today</h1>
          <p className="page-sub">{left.length ? `${left.length} still open. Move each one, or all of them at once.` : "Nothing left over. Nice work."}</p>
        </div>
      </header>

      {left.length > 0 ? (
        <>
          <button
            className="btn btn-primary review-all"
            onClick={() => {
              for (const t of left) void update({ key, id: t._id as Id<"todos">, when: tomorrow });
              toast(`Moved ${left.length} to tomorrow`);
            }}
          >
            Move all {left.length} to tomorrow
          </button>
          <ul className="review-list-moves">
            {left.map((t) => (
              <ReviewRow key={t._id} task={t} />
            ))}
          </ul>
        </>
      ) : (
        <div className="empty">
          <Icon name="logbook" size={28} />
          <p className="empty-title">All clear</p>
          <button className="btn btn-small" onClick={() => go("upcoming")}>
            See tomorrow
          </button>
        </div>
      )}
    </div>
  );
}
