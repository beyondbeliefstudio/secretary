// Dev-only stand-in for convex/react so the UI can be previewed without a backend:  npm run mock
import { useSyncExternalStore, type ReactNode } from "react";
import { getFunctionName } from "convex/server";
import { fixtures } from "./fixtures";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let s: Any = structuredClone(fixtures);
const subs = new Set<() => void>();
let version = 0;
const emit = () => {
  version++;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => (subs.add(f), () => subs.delete(f));

function run(name: string, args: Any): Any {
  switch (name) {
    case "app:check":
      return { ok: true, configured: true };
    case "app:home":
      return {
        todos: s.todos,
        doneToday: s.done.filter((t: Any) => t.completed_on === args.today),
        areas: s.areas,
        lists: Object.entries(
          s.lists.reduce((m: Any, i: Any) => ((m[i.list] = (m[i.list] ?? 0) + 1), m), {}),
        ).map(([name, count]) => ({ name, count })),
        todayPlan: s.todayPlan,
        tomorrowPlan: null,
        transcription: true,
      };
    case "app:logbook":
      return s.done;
    case "app:lists":
      return { open: s.lists, done: s.listsDone };
    case "app:notes":
      return s.notes;
    case "app:captures":
      return s.captures;
    case "app:settings":
      return { ...s.settings, areas: s.areas };
    case "app:pushInfo":
      return { publicKey: "preview", devices: [{ endpoint: "x", device: "iPhone" }], notify: s.notify ?? { timed: true, lead: 15, nudge: true, nudge_at: "19:00", wrap: true, wrap_at: "22:00" } };
    default:
      return undefined;
  }
}

export function useQuery(ref: Any, args: Any) {
  useSyncExternalStore(subscribe, () => version);
  if (args === "skip") return undefined;
  return run(getFunctionName(ref), args);
}

const patchTodo = (id: string, p: Any) => {
  s.todos = s.todos.map((t: Any) => (t._id === id ? { ...t, ...p } : t));
};

export function useMutation(ref: Any) {
  const name = getFunctionName(ref);
  return async (a: Any) => {
    switch (name) {
      case "app:complete": {
        const t = s.todos.find((x: Any) => x._id === a.id);
        if (t) {
          s.todos = s.todos.filter((x: Any) => x._id !== a.id);
          s.done = [{ ...t, status: "done", completed_on: a.on }, ...s.done];
        }
        break;
      }
      case "app:reopen": {
        const t = s.done.find((x: Any) => x._id === a.id);
        if (t) {
          s.done = s.done.filter((x: Any) => x._id !== a.id);
          s.todos = [...s.todos, { ...t, status: "open", completed_on: undefined }];
        }
        break;
      }
      case "app:updateTodo": {
        const { key: _k, id, when, ...rest } = a;
        void _k;
        const p: Any = { ...rest };
        if (when !== undefined) Object.assign(p, when === "someday" ? { someday: true, when: undefined } : { someday: false, when: when ?? undefined });
        if (p.area) p.inbox = p.area === "inbox";
        patchTodo(id, p);
        break;
      }
      case "app:acceptSuggestion": {
        const t = s.todos.find((x: Any) => x._id === a.id);
        const g = t?.suggest;
        if (g) patchTodo(a.id, { suggest: undefined, ...(g.area ? { area: g.area, inbox: false } : {}), ...(g.when ? { when: g.when } : {}) });
        break;
      }
      case "app:saveNotify":
        s.notify = a.notify;
        break;
      case "app:dismissSuggestion":
        patchTodo(a.id, { suggest: undefined });
        break;
      case "app:setSteps":
        patchTodo(a.id, { steps: a.steps });
        break;
      case "app:removeTodo":
        s.todos = s.todos.filter((x: Any) => x._id !== a.id);
        break;
      case "app:addTodo":
        s.todos = [...s.todos, { ...s.todos[0], _id: `t${Date.now()}`, title: a.title, area: a.area ?? "inbox", inbox: !a.area, when: a.when === "someday" ? undefined : a.when, someday: a.when === "someday", focus: false, priority: "normal", steps: undefined, due: undefined, due_time: undefined, notes: "", order: 999, pushed: 0 }];
        break;
      case "app:addListItem":
        s.lists = [...s.lists, { _id: `l${Date.now()}`, list: a.list, text: a.text, notes: "", area: "family", status: "open", created_at: "" }];
        break;
      case "app:setListItem":
        s.lists = s.lists.filter((x: Any) => x._id !== a.id);
        break;
      case "app:removeListItem":
        s.lists = s.lists.filter((x: Any) => x._id !== a.id);
        break;
      case "app:addNote":
        s.notes = [{ _id: `n${Date.now()}`, text: a.text, area: a.area, pinned: false, created_at: new Date().toISOString() }, ...s.notes];
        break;
      case "app:updateNote":
        s.notes = s.notes.map((x: Any) => (x._id === a.id ? { ...x, ...a } : x));
        break;
      case "app:removeNote":
        s.notes = s.notes.filter((x: Any) => x._id !== a.id);
        break;
    }
    emit();
    return null;
  };
}

const actions = new Map<string, (a: Any) => Promise<Any>>();
export function useAction(ref: Any) {
  const name = getFunctionName(ref);
  if (!actions.has(name))
    actions.set(name, async (a: Any) => {
      await new Promise((r) => setTimeout(r, 600));
      if (name === "app:send") return { message: `Added (preview): ${String(a.text).slice(0, 50)}`, where: { today: 1, upcoming: 0, inbox: 0, someday: 0, lists: 0, notes: 0, other: 0 }, done: ["Today: Go food shopping at Aldi", "Changed: Call the HVAC company about the upstairs vent (set for Fri 1/1, high priority, +2 steps)", "Changed: Finish the Duda feature comparison deck (added to Top 3)", "Done: Order Rory's golf lesson package"] };
      if (name === "app:commitDump") return { done: ["a", "b", "c"], where: { today: 1, upcoming: 1, inbox: 1, someday: 0, lists: 0, notes: 0, other: 0 } };
      if (name === "app:planDay") return { summary: "Planned (preview)", count: 5 };
      if (name === "app:breakdown") return [];
      if (name === "app:suggestInbox") return 0;
      if (name === "app:editTask") return "Moved to Friday, high priority (preview)";
      if (name === "app:dump")
        return {
          summary: "Two tasks, a gift idea, and one thing you finished.",
          items: [
            { type: "task", title: "Schedule the gutter cleaning", area: "house", when: null, label: "Schedule the gutter cleaning" },
            { type: "task", title: "Follow up with the Northwind recruiter", area: "job_hunt", when: new Date().toISOString().slice(0, 10), label: "Follow up with the Northwind recruiter" },
            { type: "list_item", title: "Bluetooth speaker", list: "Christmas gifts for Lauren", area: "family", label: "Christmas gifts for Lauren: Bluetooth speaker" },
            { type: "done", task_id: "t5", title: "Order golf lessons", label: "Mark done: Order Rory's golf lesson package" },
          ],
        };
      return [];
    });
  return actions.get(name)!;
}

export function useConvex() {
  return { query: async (ref: Any, args: Any) => run(getFunctionName(ref), args) };
}

export class ConvexReactClient {
  constructor(_url: string) {
    void _url;
  }
}

export function ConvexProvider({ children }: { client: unknown; children: ReactNode }) {
  return <>{children}</>;
}
