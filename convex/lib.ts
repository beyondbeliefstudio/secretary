import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

/** Single-user app: every public function checks the access code. */
export function assertKey(key: string) {
  const expected = process.env.APP_PASSCODE;
  if (!expected) throw new ConvexError("APP_PASSCODE isn't set. Run: npx convex env set APP_PASSCODE <code>");
  if (key !== expected) throw new ConvexError("Wrong access code");
}

// ---------- Dates (everything is New York local time) ----------

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function nyNow(ms = Date.now()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  const hour = Number(p.hour) % 24;
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${String(hour).padStart(2, "0")}:${p.minute}`, hour };
}

export const addDays = (date: string, n: number) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** 1 = Monday ... 7 = Sunday */
export const weekday = (date: string) => ((new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;
export const dayName = (date: string) => DAYS[weekday(date) - 1];
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const isTime = (s: unknown): s is string => typeof s === "string" && /^\d{2}:\d{2}$/.test(s);

/** Drops null and undefined fields so optional schema fields stay absent. */
export const clean = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, val]) => val !== undefined && val !== null)) as T;

// ---------- Defaults ----------

export const DEFAULT_AREAS = [
  { key: "bentobox", name: "BentoBox", color: "#5146e5", about: "Day job as Senior Web Designer at BentoBox: site builds, design reviews, customer calls, teammates, the Code Cookbook." },
  { key: "beyond_belief", name: "Beyond Belief", color: "#059669", about: "Chris's freelance web design studio for local service businesses: clients, prospects, outreach, proposals, invoices, site builds. A local business name almost always means this." },
  { key: "job_hunt", name: "Job hunt", color: "#ea580c", about: "Finding a new job: applications, recruiters, interviews, resume, portfolio, LinkedIn." },
  { key: "house", name: "House", color: "#b45309", about: "The house: projects, repairs, contractors, yard, furniture, bills for the house." },
  { key: "family", name: "Family", color: "#db2777", about: "Lauren, the kids, appointments, activities, birthdays, gifts, family errands." },
  { key: "personal", name: "Personal", color: "#52525b", about: "Chris alone: health, hobbies, money, errands that fit nowhere else." },
];

export const DEFAULT_SETTINGS = { capacity: 120, weekend_capacity: 180, about: "" };
export const DEFAULT_NOTIFY = { timed: true, lead: 15, nudge: true, nudge_at: "19:00", wrap: true, wrap_at: "22:00" };

export async function getSettings(ctx: QueryCtx) {
  return (await ctx.db.query("settings").first()) ?? { ...DEFAULT_SETTINGS, _id: null };
}

export async function getAreas(ctx: QueryCtx) {
  const rows = await ctx.db.query("areas").take(50);
  if (!rows.length) return DEFAULT_AREAS.map((a, i) => ({ ...a, order: i, _id: null as Id<"areas"> | null }));
  return rows.sort((a, b) => a.order - b.order);
}

export async function ensureAreas(ctx: MutationCtx) {
  if (await ctx.db.query("areas").first()) return;
  for (const [i, a] of DEFAULT_AREAS.entries()) await ctx.db.insert("areas", { ...a, order: i });
}

// ---------- Tasks ----------

type Recurrence = NonNullable<Doc<"todos">["recurrence"]>;

export function nextDue(from: string, r: Recurrence): string {
  if (r.every === "day") return addDays(from, 1);
  if (r.every === "week") {
    const days = r.weekdays?.length ? r.weekdays : [weekday(from)];
    let d = addDays(from, 1);
    while (!days.includes(weekday(d))) d = addDays(d, 1);
    return d;
  }
  const [y, m] = from.split("-").map(Number); // m is 1-based, so Date.UTC(y, m) is next month
  const want = r.monthday ?? Number(from.slice(8, 10));
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(want, last))).toISOString().slice(0, 10);
}

/** Marks a task done; a repeating task gets its next occurrence. */
export async function completeTodo(ctx: MutationCtx, id: Id<"todos">, on: string) {
  const t = await ctx.db.get(id);
  if (!t || t.status === "done") return;
  await ctx.db.patch(id, { status: "done", completed_on: on, focus: false });
  if (t.recurrence) {
    const base = t.when ?? t.due ?? on;
    const next = nextDue(base < on ? on : base, t.recurrence);
    const { _id, _creationTime, completed_on, ...rest } = t;
    void _id;
    void _creationTime;
    void completed_on;
    await ctx.db.insert("todos", {
      ...rest,
      status: "open",
      pushed: 0,
      focus: false,
      when: next,
      when_by: "chris",
      due: t.due ? next : undefined,
      steps: t.steps?.map((s) => ({ ...s, done: false })),
      created_at: new Date().toISOString(),
    });
  }
}

export const openTodos = (ctx: QueryCtx) =>
  ctx.db
    .query("todos")
    .withIndex("by_status_and_when", (q) => q.eq("status", "open"))
    .take(1000);

/** The compact shape Claude sees. */
export const brief = (t: Doc<"todos">) =>
  clean({
    id: t._id,
    title: t.title,
    area: t.area,
    when: t.someday ? "someday" : t.when,
    due: t.due,
    due_time: t.due_time,
    estimate: t.estimate,
    priority: t.priority === "normal" ? undefined : t.priority,
    pushed: t.pushed || undefined,
    repeats: t.recurrence ? true : undefined,
    inbox: t.inbox || undefined,
    top3: t.focus || undefined,
    steps: t.steps?.length ? t.steps.map((s) => `${s.done ? "[x]" : "[ ]"} ${s.text}`) : undefined,
  });

export const PRIORITY = ["high", "normal", "low"] as const;
export const asPriority = (p: unknown) => (PRIORITY.includes(p as never) ? (p as (typeof PRIORITY)[number]) : "normal");
