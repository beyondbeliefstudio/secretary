import { useHome, groupByArea, type Todo } from "../lib/store";
import { areaStyle } from "./Tag";
import TaskRow from "./TaskRow";

/** Tasks split under small area headings, so each part of life reads as its own block. */
export default function AreaGroups({ tasks, showWhen = false }: { tasks: Todo[]; showWhen?: boolean }) {
  const { areas } = useHome();
  const groups = groupByArea(tasks, areas);
  return (
    <div className="area-groups">
      {groups.map((g) => (
        <div key={g.area.key} className="area-group" style={areaStyle(g.area.color)}>
          <p className="area-group-head">
            <span className="dot" aria-hidden="true" />
            {g.area.name}
            <span className="area-group-count">{g.items.length}</span>
          </p>
          <ul className="task-list">
            {g.items.map((t) => (
              <TaskRow key={t._id} task={t} showArea={false} showWhen={showWhen} />
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
