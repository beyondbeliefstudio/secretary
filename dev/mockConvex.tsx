// Dev-only stand-in for convex/react so the UI can be previewed without a backend:
//   npm run mock
import { useSyncExternalStore, type ReactNode } from "react";
import { getFunctionName } from "convex/server";
import { fixtures } from "./fixtures";

type State = typeof fixtures;
let state: State = structuredClone(fixtures);
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => (subs.add(f), () => subs.delete(f));
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  emit();
};

function run(name: string, args: any): any {
  const s = state;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  const slim = (t: any) => ({ id: t._id, title: t.title, area: t.area, due_date: t.due_date ?? null, due_time: t.due_time ?? null, duration_minutes: t.duration_minutes, priority: t.priority, pushed_count: t.pushed_count, repeats: !!t.recurrence });
  switch (name) {
    case "app:check":
      return { ok: true, configured: true };
    case "app:today":
      if (args.date !== today)
        return { plan: null, bento_hours: null, bento_confirmed: false, recap: null, weekly: null, updated_at: null, due: s.tasks.filter((t: any) => t.due_date && t.due_date <= args.date).map(slim), done: [] };
      return {
        plan: s.plan,
        bento_hours: 3,
        bento_confirmed: false,
        recap: null,
        weekly: null,
        updated_at: null,
        due: s.tasks.filter((t: any) => t.due_date && t.due_date <= today).map(slim),
        done: s.done.filter((t: any) => t.completed_on === today).map((t: any) => ({ id: t._id, title: t.title, area: t.area })),
      };
    case "app:counts": {
      const by: Record<string, number> = {};
      for (const t of s.tasks as any[]) by[t.area] = (by[t.area] ?? 0) + 1;
      const lists: Record<string, number> = {};
      for (const l of s.lists as any[]) if (l.status === "open") lists[l.list] = (lists[l.list] ?? 0) + 1;
      return {
        open: s.tasks.length,
        due_today: s.tasks.filter((t: any) => t.due_date && t.due_date <= today).length,
        by_area: by,
        list_items: s.lists.filter((l: any) => l.status === "open").length,
        lists: Object.entries(lists).map(([name, count]) => ({ name, count })),
        notes: s.notes.length,
        today_planned: true,
        tomorrow_planned: false,
      };
    }
    case "app:completed":
      return [...s.done].reverse();
    case "app:tasks":
      return s.tasks;
    case "app:lists":
      return { open: s.lists.filter((l: any) => l.status === "open"), done: s.lists.filter((l: any) => l.status === "done") };
    case "app:notes":
      return s.notes;
    case "app:captures":
      return s.captures;
    case "app:week":
      return s.week;
    case "app:settings":
      return { base_schedule: s.base_schedule, rules: s.rules.filter((r: any) => r.active), names: s.names };
    default:
      return undefined;
  }
}

export function useQuery(ref: any, args: any) {
  useSyncExternalStore(subscribe, () => state);
  if (args === "skip") return undefined;
  return run(getFunctionName(ref), args);
}

export function useMutation(ref: any) {
  const name = getFunctionName(ref);
  return async (args: any) => {
    const s = state;
    switch (name) {
      case "app:complete": {
        const t = s.tasks.find((x: any) => x._id === args.id);
        if (t) set({ tasks: s.tasks.filter((x: any) => x._id !== args.id), done: [...s.done, { ...t, status: "done", completed_on: args.on }] as any });
        return null;
      }
      case "app:reopen": {
        const t = s.done.find((x: any) => x._id === args.id);
        if (t) set({ done: s.done.filter((x: any) => x._id !== args.id), tasks: [...s.tasks, { ...t, status: "open", completed_on: undefined }] as any });
        return null;
      }
      case "app:reschedule":
        set({ tasks: s.tasks.map((t: any) => (t._id === args.id ? { ...t, due_date: args.due_date } : t)) });
        return null;
      case "app:removeTask":
        set({ tasks: s.tasks.filter((t: any) => t._id !== args.id) });
        return null;
      case "app:setListItem":
        set({ lists: s.lists.map((l: any) => (l._id === args.id ? { ...l, status: args.done ? "done" : "open" } : l)) as any });
        return null;
      case "app:removeListItem":
        set({ lists: s.lists.filter((l: any) => l._id !== args.id) });
        return null;
      case "app:removeNote":
        set({ notes: s.notes.filter((n: any) => n._id !== args.id) });
        return null;
      case "app:saveSchedule":
        set({ base_schedule: args.text });
        return null;
      case "app:setRule":
        set({ rules: s.rules.map((r: any) => (r._id === args.id ? { ...r, active: args.active } : r)) });
        return null;
      case "app:removeName":
        set({ names: s.names.filter((n: any) => n._id !== args.id) });
        return null;
      default:
        return null;
    }
  };
}

// Real Convex hooks return stable functions; keep the mock's stable too so effects don't loop
const actionCache = new Map<string, (args: any) => Promise<any>>();
export function useAction(ref: any) {
  const name = getFunctionName(ref);
  if (!actionCache.has(name)) actionCache.set(name, makeAction(name));
  return actionCache.get(name)!;
}

function makeAction(name: string) {
  return async (args: any) => {
    await new Promise((r) => setTimeout(r, 700));
    if (name === "app:send") return `Filed (preview only): ${String(args.text).slice(0, 60)}`;
    if (name === "app:events")
      return [
        { start: `${args.date}T09:00:00-05:00`, end: `${args.date}T09:30:00-05:00`, allDay: false, title: "Design team standup", calendar: "bentobox", location: "" },
        { start: `${args.date}T13:30:00-05:00`, end: `${args.date}T14:30:00-05:00`, allDay: false, title: "Interview: design lead role", calendar: "personal", location: "" },
      ];
    return null;
  };
}

export function useConvex() {
  return { query: async (ref: any, args: any) => run(getFunctionName(ref), args) };
}

export class ConvexReactClient {
  constructor(_url: string) {}
}

export function ConvexProvider({ children }: { client: unknown; children: ReactNode }) {
  return <>{children}</>;
}
