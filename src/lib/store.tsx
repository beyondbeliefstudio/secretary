import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { useKey } from "../session";
import { addDays, localDate } from "./dates";

export type Todo = Doc<"todos">;
export type Area = { key: string; name: string; color: string; about: string; order: number; _id: string | null };
type Home = {
  todos: Todo[];
  doneToday: Todo[];
  areas: Area[];
  lists: { name: string; count: number }[];
  todayPlan: Doc<"day_plans"> | null;
  tomorrowPlan: Doc<"day_plans"> | null;
  transcription: boolean;
};

const HomeContext = createContext<(Home & { today: string; tomorrow: string }) | null>(null);

/** Re-renders at midnight so "today" stays right on a phone left open. */
function useToday() {
  const [today, setToday] = useState(localDate);
  useEffect(() => {
    const t = setInterval(() => setToday(localDate()), 60_000);
    return () => clearInterval(t);
  }, []);
  return today;
}

export function HomeProvider({ children }: { children: ReactNode }) {
  const key = useKey();
  const today = useToday();
  const tomorrow = addDays(today, 1);
  const data = useQuery(api.app.home, { key, today, tomorrow }) as Home | undefined;
  if (!data) return <div className="boot">Loading your list...</div>;
  return <HomeContext.Provider value={{ ...data, today, tomorrow }}>{children}</HomeContext.Provider>;
}

export function useHome() {
  const h = useContext(HomeContext);
  if (!h) throw new Error("useHome outside HomeProvider");
  return h;
}

export const INBOX_AREA: Area = { key: "inbox", name: "Inbox", color: "#71717a", about: "", order: 99, _id: null };

export function useArea(key: string): Area {
  const { areas } = useHome();
  return areas.find((a) => a.key === key) ?? INBOX_AREA;
}

/** Sort: Top 3 first, then appointments by time, then the planned order. */
export const byPlan = (a: Todo, b: Todo) =>
  Number(b.focus) - Number(a.focus) || (a.due_time ?? "99").localeCompare(b.due_time ?? "99") || a.order - b.order;

export const byWhen = (a: Todo, b: Todo) =>
  (a.when ?? a.due ?? "9999").localeCompare(b.when ?? b.due ?? "9999") || a.order - b.order;

export function views(todos: Todo[], today: string) {
  const open = todos.filter((t) => t.status === "open");
  return {
    today: open.filter((t) => !t.someday && !!t.when && t.when <= today).sort(byPlan),
    upcoming: open.filter((t) => !t.someday && !!t.when && t.when > today).sort(byWhen),
    someday: open.filter((t) => t.someday).sort(byWhen),
    // Anything without a day (or without an area) waits in the inbox until it has both
    inbox: open.filter((t) => !t.someday && (!t.when || t.inbox)).sort((a, b) => b._creationTime - a._creationTime),
  };
}

/** Splits tasks into one group per area, in the areas' own order; unsorted ones last. */
export function groupByArea(tasks: Todo[], areas: Area[]) {
  const groups = areas.map((a) => ({ area: a, items: tasks.filter((t) => t.area === a.key) })).filter((g) => g.items.length);
  const known = new Set(areas.map((a) => a.key));
  const rest = tasks.filter((t) => !known.has(t.area));
  if (rest.length) groups.push({ area: INBOX_AREA, items: rest });
  return groups;
}
