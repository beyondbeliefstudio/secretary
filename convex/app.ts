// Everything the web app calls. Every function takes the access code and checks it first.
import { action, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { activeRules, addDays, assertKey, baseSchedule, completeTask, dayData, DEFAULT_SCHEDULE, openTasks, weekStats } from "./lib";
import { eventsOn, type CalEvent } from "./google";

const key = v.string();

/** Login check that never throws, so the app can show a friendly message. */
export const check = query({
  args: { key },
  handler: async (_ctx, args) => {
    const expected = process.env.APP_PASSCODE;
    return { ok: !!expected && args.key === expected, configured: !!expected };
  },
});

export const today = query({
  args: { key, date: v.string() },
  handler: async (ctx, args) => {
    assertKey(args.key);
    const plan = await ctx.db
      .query("daily_plans")
      .withIndex("by_date", (q) => q.eq("date", args.date))
      .unique();
    const done = await ctx.db
      .query("tasks")
      .withIndex("by_completed", (q) => q.eq("completed_on", args.date))
      .collect();
    const { due } = await dayData(ctx, args.date);
    return {
      plan: plan?.plan_json ? (JSON.parse(plan.plan_json) as unknown) : null,
      bento_hours: plan?.bento_hours ?? null,
      bento_confirmed: plan?.bento_confirmed ?? false,
      recap: plan?.recap ?? null,
      weekly: plan?.weekly ?? null,
      updated_at: plan?.updated_at ?? null,
      checkin: plan?.checkin ?? null,
      due,
      done: done.map((t) => ({ id: t._id, title: t.title, area: t.area })),
    };
  },
});

/** Sidebar counts: open tasks by area, lists, notes, and whether today and tomorrow are planned. */
export const counts = query({
  args: { key, date: v.string() },
  handler: async (ctx, args) => {
    assertKey(args.key);
    const open = await openTasks(ctx);
    const byArea: Record<string, number> = {};
    for (const t of open) byArea[t.area] = (byArea[t.area] ?? 0) + 1;
    const items = await ctx.db
      .query("list_items")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .collect();
    const lists: Record<string, number> = {};
    for (const i of items) lists[i.list] = (lists[i.list] ?? 0) + 1;
    const plan = async (date: string) =>
      !!(await ctx.db
        .query("daily_plans")
        .withIndex("by_date", (q) => q.eq("date", date))
        .unique())?.plan_json;
    return {
      open: open.length,
      due_today: open.filter((t) => t.due_date && t.due_date <= args.date).length,
      by_area: byArea,
      list_items: items.length,
      lists: Object.entries(lists)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      notes: (await ctx.db.query("notes").collect()).length,
      today_planned: await plan(args.date),
      tomorrow_planned: await plan(addDays(args.date, 1)),
    };
  },
});

export const tasks = query({
  args: { key },
  handler: async (ctx, args) => {
    assertKey(args.key);
    return openTasks(ctx);
  },
});

/** Recently completed tasks, newest first. */
export const completed = query({
  args: { key },
  handler: async (ctx, args) => {
    assertKey(args.key);
    return ctx.db
      .query("tasks")
      .withIndex("by_completed", (q) => q.gt("completed_on", ""))
      .order("desc")
      .take(300);
  },
});

export const lists = query({
  args: { key },
  handler: async (ctx, args) => {
    assertKey(args.key);
    const open = await ctx.db
      .query("list_items")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .collect();
    const done = await ctx.db
      .query("list_items")
      .withIndex("by_status", (q) => q.eq("status", "done"))
      .order("desc")
      .take(50);
    return { open, done };
  },
});

export const notes = query({
  args: { key },
  handler: async (ctx, args) => {
    assertKey(args.key);
    return ctx.db.query("notes").order("desc").take(200);
  },
});

export const captures = query({
  args: { key },
  handler: async (ctx, args) => {
    assertKey(args.key);
    return ctx.db.query("captures").order("desc").take(30);
  },
});

export const week = query({
  args: { key, end: v.string() },
  handler: async (ctx, args) => {
    assertKey(args.key);
    return weekStats(ctx, args.end);
  },
});

export const settings = query({
  args: { key },
  handler: async (ctx, args) => {
    assertKey(args.key);
    return {
      base_schedule: await baseSchedule(ctx),
      default_schedule: DEFAULT_SCHEDULE,
      rules: await activeRules(ctx),
      names: await ctx.db.query("known_names").collect(),
    };
  },
});

// ---------- Changes ----------

export const complete = mutation({
  args: { key, id: v.id("tasks"), on: v.string() },
  handler: async (ctx, args) => {
    assertKey(args.key);
    await completeTask(ctx, args.id, args.on);
  },
});

export const reopen = mutation({
  args: { key, id: v.id("tasks") },
  handler: async (ctx, args) => {
    assertKey(args.key);
    await ctx.db.patch(args.id, { status: "open", completed_on: undefined });
  },
});

export const reschedule = mutation({
  args: { key, id: v.id("tasks"), due_date: v.optional(v.string()) },
  handler: async (ctx, args) => {
    assertKey(args.key);
    await ctx.db.patch(args.id, { due_date: args.due_date });
  },
});

export const removeTask = mutation({
  args: { key, id: v.id("tasks") },
  handler: async (ctx, args) => {
    assertKey(args.key);
    await ctx.db.delete(args.id);
  },
});

export const setListItem = mutation({
  args: { key, id: v.id("list_items"), done: v.boolean(), on: v.string() },
  handler: async (ctx, args) => {
    assertKey(args.key);
    await ctx.db.patch(args.id, args.done ? { status: "done", completed_on: args.on } : { status: "open", completed_on: undefined });
  },
});

export const removeListItem = mutation({
  args: { key, id: v.id("list_items") },
  handler: async (ctx, args) => {
    assertKey(args.key);
    await ctx.db.delete(args.id);
  },
});

export const removeNote = mutation({
  args: { key, id: v.id("notes") },
  handler: async (ctx, args) => {
    assertKey(args.key);
    await ctx.db.delete(args.id);
  },
});

export const saveSchedule = mutation({
  args: { key, text: v.string() },
  handler: async (ctx, args) => {
    assertKey(args.key);
    const row = await ctx.db.query("settings").first();
    if (row) await ctx.db.patch(row._id, { base_schedule: args.text });
    else await ctx.db.insert("settings", { base_schedule: args.text });
  },
});

export const setRule = mutation({
  args: { key, id: v.id("standing_rules"), active: v.boolean() },
  handler: async (ctx, args) => {
    assertKey(args.key);
    await ctx.db.patch(args.id, { active: args.active });
  },
});

export const removeName = mutation({
  args: { key, id: v.id("known_names") },
  handler: async (ctx, args) => {
    assertKey(args.key);
    await ctx.db.delete(args.id);
  },
});

// ---------- Actions ----------

/** The message box: works exactly like the Action button. */
export const send = action({
  args: { key, text: v.string(), kind: v.optional(v.string()), list: v.optional(v.string()) },
  handler: async (ctx, { key: k, text, kind, list }): Promise<string> => {
    assertKey(k);
    return ctx.runAction(internal.inbox.handleNote, {
      note: text,
      source: "web",
      ...(kind ? { kind } : {}),
      ...(list ? { list } : {}),
    });
  },
});

/** Builds or rebuilds the plan for a day (today by default). */
export const runMorning = action({
  args: { key, date: v.optional(v.string()), checkin: v.optional(v.string()), bento_hours: v.optional(v.number()) },
  handler: async (ctx, { key: k, ...rest }): Promise<void> => {
    assertKey(k);
    await ctx.runAction(internal.planner.build, rest);
  },
});

/** A day's events across the connected Google calendars. */
export const events = action({
  args: { key, date: v.string() },
  handler: async (_ctx, args): Promise<CalEvent[]> => {
    assertKey(args.key);
    return eventsOn(args.date);
  },
});

export const runEvening = action({
  args: { key, weekly: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<void> => {
    assertKey(args.key);
    await ctx.runAction(internal.evening.evening, args.weekly ? { force: true, weekly: true } : { force: true });
  },
});
