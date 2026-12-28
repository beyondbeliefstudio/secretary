// Reads and writes for the Claude connector (see mcpserver.ts). Internal only.
import { internalMutation, internalQuery } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { addDays, clean, completeTodo, getAreas, isDate, openTodos } from "./lib";

const shape = (t: Doc<"todos">, names: Record<string, string>) =>
  clean({
    id: t._id,
    title: t.title,
    area: names[t.area] ?? "Inbox",
    when: t.someday ? "someday" : t.when,
    due: t.due,
    time: t.due_time,
    top3: t.focus || undefined,
    priority: t.priority === "normal" ? undefined : t.priority,
    estimate_min: t.estimate,
    steps: t.steps?.length ? `${t.steps.filter((s) => s.done).length}/${t.steps.length}` : undefined,
    notes: t.notes ? t.notes.slice(0, 300) : undefined,
    url: `https://${process.env.APP_HOST ?? "personal-secretary.netlify.app"}/#task/${t._id}`,
  });

async function areaNames(ctx: Parameters<typeof getAreas>[0]) {
  return Object.fromEntries((await getAreas(ctx)).map((a) => [a.key, a.name])) as Record<string, string>;
}

const byOrder = (a: Doc<"todos">, b: Doc<"todos">) =>
  Number(b.focus) - Number(a.focus) || (a.due_time ?? "99").localeCompare(b.due_time ?? "99") || a.order - b.order;

export const today = internalQuery({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    const names = await areaNames(ctx);
    const open = (await openTodos(ctx)).filter((t) => !t.someday && t.when && t.when <= date).sort(byOrder);
    const done = await ctx.db
      .query("todos")
      .withIndex("by_completed_on", (q) => q.eq("completed_on", date))
      .take(100);
    const plan = await ctx.db
      .query("day_plans")
      .withIndex("by_date", (q) => q.eq("date", date))
      .unique();
    return {
      date,
      summary: plan?.summary ?? null,
      open_count: open.length,
      done_count: done.length,
      tasks: open.slice(0, 40).map((t) => shape(t, names)),
      done: done.slice(0, 20).map((t) => t.title),
    };
  },
});

export const tasks = internalQuery({
  args: { view: v.string(), area: v.optional(v.string()), search: v.optional(v.string()), today: v.string(), limit: v.number() },
  handler: async (ctx, a) => {
    const areas = await getAreas(ctx);
    const names = Object.fromEntries(areas.map((x) => [x.key, x.name])) as Record<string, string>;
    const wantArea = a.area
      ? areas.find((x) => x.key === a.area || x.name.toLowerCase() === a.area!.toLowerCase())?.key ?? a.area
      : undefined;
    const tomorrow = addDays(a.today, 1);
    const q = a.search?.toLowerCase().trim();
    const all = (await openTodos(ctx))
      .filter((t) => {
        switch (a.view) {
          case "today":
            return !t.someday && !!t.when && t.when <= a.today;
          case "tomorrow":
            return t.when === tomorrow;
          case "upcoming":
            return !t.someday && !!t.when && t.when > a.today;
          case "anytime":
          case "inbox":
            return !t.someday && (!t.when || t.inbox);
          case "someday":
            return t.someday;
          default:
            return true;
        }
      })
      .filter((t) => !wantArea || t.area === wantArea)
      .filter((t) => !q || t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q))
      .sort((x, y) => (x.when ?? "9999").localeCompare(y.when ?? "9999") || byOrder(x, y));
    return { view: a.view, count: all.length, tasks: all.slice(0, a.limit).map((t) => shape(t, names)) };
  },
});

export const lists = internalQuery({
  args: { list: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const items = await ctx.db
      .query("list_items")
      .withIndex("by_status_and_list", (q) => q.eq("status", "open"))
      .take(1000);
    const want = a.list?.toLowerCase();
    const groups: Record<string, { id: string; text: string; notes?: string }[]> = {};
    for (const i of items) {
      if (want && !i.list.toLowerCase().includes(want)) continue;
      (groups[i.list] ??= []).push(clean({ id: i._id as string, text: i.text, notes: i.notes || undefined }));
    }
    return { lists: Object.entries(groups).map(([name, rows]) => ({ name, items: rows })) };
  },
});

export const notes = internalQuery({
  args: { search: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const q = a.search?.toLowerCase().trim();
    const all = await ctx.db.query("notes").order("desc").take(500);
    return { notes: all.filter((n) => !q || n.text.toLowerCase().includes(q)).slice(0, 50).map((n) => ({ id: n._id, text: n.text, area: n.area })) };
  },
});

export const complete = internalMutation({
  args: { id: v.string(), today: v.string() },
  handler: async (ctx, a) => {
    const id = ctx.db.normalizeId("todos", a.id);
    const t = id ? await ctx.db.get(id) : null;
    if (!id || !t) return { ok: false, message: "No task with that id." };
    if (t.status === "done") return { ok: true, message: `Already done: ${t.title}` };
    await completeTodo(ctx, id, a.today);
    return { ok: true, message: `Done: ${t.title}` };
  },
});

export const checkItem = internalMutation({
  args: { id: v.string(), today: v.string() },
  handler: async (ctx, a) => {
    const id = ctx.db.normalizeId("list_items", a.id);
    const i = id ? await ctx.db.get(id) : null;
    if (!id || !i) return { ok: false, message: "No list item with that id." };
    await ctx.db.patch(id, { status: "done", completed_on: a.today });
    return { ok: true, message: `Checked off: ${i.text}` };
  },
});

export const update = internalMutation({
  args: {
    id: v.string(),
    title: v.optional(v.string()),
    notes: v.optional(v.string()),
    area: v.optional(v.string()),
    when: v.optional(v.string()),
    due: v.optional(v.string()),
    priority: v.optional(v.string()),
    today: v.string(),
  },
  handler: async (ctx, a) => {
    const id = ctx.db.normalizeId("todos", a.id);
    const t = id ? await ctx.db.get(id) : null;
    if (!id || !t) return { ok: false, message: "No task with that id." };
    const areas = await getAreas(ctx);
    const patch: Record<string, unknown> = {};
    if (a.title) patch.title = a.title;
    if (a.notes) patch.notes = t.notes ? `${t.notes}\n${a.notes}` : a.notes;
    if (a.area) {
      const k = areas.find((x) => x.key === a.area || x.name.toLowerCase() === a.area!.toLowerCase())?.key;
      if (k) Object.assign(patch, { area: k, inbox: false });
    }
    if (a.when === "someday") Object.assign(patch, { someday: true, when: undefined, focus: false });
    else if (a.when === "today") Object.assign(patch, { someday: false, when: a.today, when_by: "chris" });
    else if (a.when === "tomorrow") Object.assign(patch, { someday: false, when: addDays(a.today, 1), when_by: "chris" });
    else if (a.when === "anytime") Object.assign(patch, { someday: false, when: undefined, focus: false });
    else if (isDate(a.when)) Object.assign(patch, { someday: false, when: a.when, when_by: "chris" });
    if (isDate(a.due)) patch.due = a.due;
    if (a.priority === "high" || a.priority === "normal" || a.priority === "low") patch.priority = a.priority;
    if (t.suggest && (patch.when || patch.someday || patch.area)) patch.suggest = undefined;
    await ctx.db.patch(id, patch);
    return { ok: true, message: `Updated: ${a.title ?? t.title}` };
  },
});
