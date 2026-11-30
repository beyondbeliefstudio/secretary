import { ConvexError } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

// Single-user app: every public function takes the access code and checks it here.
// Set it once per deployment with: npx convex env set APP_PASSCODE <your code>
export function assertKey(key: string) {
  const expected = process.env.APP_PASSCODE;
  if (!expected) {
    throw new ConvexError(
      "APP_PASSCODE isn't set on this Convex deployment yet. Run: npx convex env set APP_PASSCODE <code>",
    );
  }
  if (key !== expected) throw new ConvexError("Wrong access code");
}

export const AREAS = ["bentobox", "beyond_belief", "job_hunt", "house", "family", "personal", "inbox"] as const;

// ---------- Dates (everything is New York local time) ----------

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function nyNow(ms = Date.now()) {
  const parts = Object.fromEntries(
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
      .map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${String(hour).padStart(2, "0")}:${parts.minute}`,
    hour,
    minute,
  };
}

/** UTC milliseconds for a New York local date and time. */
export function nyToUtc(date: string, time = "00:00") {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const local = nyNow(guess);
  const asUtc = Date.parse(`${local.date}T${local.time}:00Z`);
  const offset = asUtc - guess; // e.g. -5h in winter
  return guess - offset;
}

export const addDays = (date: string, n: number) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** 1 = Monday ... 7 = Sunday */
export const weekday = (date: string) => ((new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;

export const dayName = (date: string) => DAYS[weekday(date) - 1];

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** Drops null and undefined fields so optional schema fields stay absent. */
export const clean = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, val]) => val !== undefined && val !== null)) as T;

// ---------- Repeating tasks ----------

type Recurrence = NonNullable<Doc<"tasks">["recurrence"]>;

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

/** Marks a task done; a repeating task gets its next occurrence created. */
export async function completeTask(ctx: MutationCtx, id: Id<"tasks">, on: string) {
  const t = await ctx.db.get(id);
  if (!t || t.status === "done") return;
  await ctx.db.patch(id, { status: "done", completed_on: on });
  if (t.recurrence) {
    const { _id, _creationTime, completed_on, ...rest } = t;
    void _id;
    void _creationTime;
    void completed_on;
    await ctx.db.insert("tasks", {
      ...rest,
      status: "open",
      pushed_count: 0,
      due_date: nextDue(t.due_date ?? on, t.recurrence),
    });
  }
}

// ---------- Shared reads ----------

export const openTasks = (ctx: QueryCtx) =>
  ctx.db
    .query("tasks")
    .withIndex("by_status", (q) => q.eq("status", "open"))
    .collect();

export const slimTask = (t: Doc<"tasks">) => ({
  id: t._id,
  title: t.title,
  area: t.area,
  due_date: t.due_date ?? null,
  due_time: t.due_time ?? null,
  duration_minutes: t.duration_minutes,
  priority: t.priority,
  pushed_count: t.pushed_count,
  repeats: !!t.recurrence,
});

export const DEFAULT_SCHEDULE = `TYPICAL WEEKDAY (Chris's own template. Follow it closely, use these block names, and only move things when the calendar or tasks require it.)
- 5:30 Wake up (15m). Personal.
- 5:45 Bible reading (30m). Personal.
- 6:15 Wake up the house (15m). Family.
- 6:30 Daily check-in (30m). Personal. Chris reviews this plan here.
- 7:00-8:00 Family time and breakfast. Family. Protected.
- 8:00-11:00 Big ticket. BentoBox. Note: "Deep work, notifications off". BentoBox focus hours go here first.
- 11:00 BentoBox meeting (30m) most days. If the calendar shows no meeting then, use the slot for BentoBox tickets.
- 11:30-12:30 Prospect emails and messages. Beyond Belief.
- 12:30-13:15 Lunch. Personal.
- Early afternoon is flexible: job hunt items (interviews, applications) and anything due go here. Give an interview 15 minutes of "Interview prep" before it and a 15-minute "Buffer: interview notes, Slack check" after it.
- Afternoon: Mock calls with Claude (15m), then Cold calling practice (1h). Beyond Belief.
- 15:30-16:30 Tickets, reviews, wrap-up. BentoBox.
- 16:30-17:30 Dinner. Family. Protected.
- 17:30-18:00 Family time. Family.
- 18:00 Daughter's bedtime routine. Family.
- Once the kids are down (assume about 19:00): Job hunt: review new postings (30m). Job hunt.
- Then: family activities, holiday plans or house projects. Family.

WEEKENDS
- Same morning routine, then lighter days: family and house first, one Beyond Belief block if needed.`;

export async function baseSchedule(ctx: QueryCtx) {
  const row = await ctx.db.query("settings").first();
  return row?.base_schedule ?? DEFAULT_SCHEDULE;
}

export async function activeRules(ctx: QueryCtx) {
  return ctx.db
    .query("standing_rules")
    .withIndex("by_active", (q) => q.eq("active", true))
    .collect();
}

export async function dayData(ctx: QueryCtx, date: string) {
  const open = await openTasks(ctx);
  const rules = await activeRules(ctx);
  const plans = await ctx.db.query("daily_plans").withIndex("by_date").order("desc").take(30);
  const confirmed = plans.filter((p) => p.bento_confirmed && p.bento_hours > 0).slice(0, 5);
  const avg = confirmed.length ? confirmed.reduce((s, p) => s + p.bento_hours, 0) / confirmed.length : 2;
  return {
    due: open.filter((t) => t.due_date && t.due_date <= date).map(slimTask),
    undated_high: open.filter((t) => !t.due_date && t.priority === "high").map(slimTask),
    rules: rules.map((r) => r.rule),
    bento_default: weekday(date) >= 6 ? 0 : Math.round(avg * 2) / 2,
    base_schedule: await baseSchedule(ctx),
  };
}

export async function weekStats(ctx: QueryCtx, end: string) {
  const start = addDays(end, -6);
  const done = await ctx.db
    .query("tasks")
    .withIndex("by_completed", (q) => q.gte("completed_on", start).lte("completed_on", end))
    .collect();
  const logs = await ctx.db
    .query("daily_log")
    .withIndex("by_date", (q) => q.gte("date", start).lte("date", end))
    .collect();
  const doneByArea: Record<string, number> = {};
  for (const t of done) doneByArea[t.area] = (doneByArea[t.area] ?? 0) + 1;
  const minutes: Record<string, number> = {};
  for (const l of logs) {
    const m = JSON.parse(l.minutes_by_area) as Record<string, number>;
    for (const [a, n] of Object.entries(m)) minutes[a] = (minutes[a] ?? 0) + n;
  }
  const pushed = (await openTasks(ctx))
    .filter((t) => t.pushed_count >= 3)
    .map((t) => ({ title: t.title, area: t.area, pushed_count: t.pushed_count }));
  return {
    start,
    end,
    done_count: done.length,
    done_by_area: doneByArea,
    done_titles: done.map((t) => `${t.title} (${t.area})`),
    planned_minutes_by_area: minutes,
    bento_hours: logs.reduce((s, l) => s + l.bento_hours, 0),
    pushed,
    days: logs.map((l) => ({
      date: l.date,
      done_count: l.done_count,
      minutes_by_area: JSON.parse(l.minutes_by_area) as Record<string, number>,
    })),
  };
}
