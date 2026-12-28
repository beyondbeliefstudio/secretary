// Everything the web app calls. Each function takes the access code and checks it first.
import { action, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import {
  assertKey,
  clean,
  completeTodo,
  DEFAULT_SETTINGS,
  ensureAreas,
  getAreas,
  getSettings,
  isDate,
  isTime,
  nyNow,
  openTodos,
} from "./lib";
import { notify, recurrence, step } from "./schema";
import { getNotify } from "./notify";
import { canTranscribe, transcribe } from "./transcribe";
import type { Proposal, Where } from "./inbox";

const key = v.string();

export const check = query({
  args: { key },
  handler: async (_ctx, args) => {
    const expected = process.env.APP_PASSCODE;
    return { ok: !!expected && args.key === expected, configured: !!expected };
  },
});

/** One subscription for the whole app: open tasks, today's done, areas, lists, plans. */
export const home = query({
  args: { key, today: v.string(), tomorrow: v.string() },
  handler: async (ctx, a) => {
    assertKey(a.key);
    const todos = await openTodos(ctx);
    const doneToday = await ctx.db
      .query("todos")
      .withIndex("by_completed_on", (q) => q.eq("completed_on", a.today))
      .take(200);
    const items = await ctx.db
      .query("list_items")
      .withIndex("by_status_and_list", (q) => q.eq("status", "open"))
      .take(1000);
    const lists: Record<string, number> = {};
    for (const i of items) lists[i.list] = (lists[i.list] ?? 0) + 1;
    const plan = async (date: string) =>
      await ctx.db
        .query("day_plans")
        .withIndex("by_date", (q) => q.eq("date", date))
        .unique();
    return {
      todos,
      doneToday,
      areas: await getAreas(ctx),
      lists: Object.entries(lists)
        .map(([name, count]) => ({ name, count }))
        .sort((x, y) => x.name.localeCompare(y.name)),
      todayPlan: await plan(a.today),
      tomorrowPlan: await plan(a.tomorrow),
      transcription: canTranscribe(),
    };
  },
});

export const logbook = query({
  args: { key },
  handler: async (ctx, a) => {
    assertKey(a.key);
    return ctx.db
      .query("todos")
      .withIndex("by_completed_on", (q) => q.gt("completed_on", ""))
      .order("desc")
      .take(300);
  },
});

export const lists = query({
  args: { key },
  handler: async (ctx, a) => {
    assertKey(a.key);
    const open = await ctx.db
      .query("list_items")
      .withIndex("by_status_and_list", (q) => q.eq("status", "open"))
      .take(1000);
    const done = await ctx.db
      .query("list_items")
      .withIndex("by_status_and_list", (q) => q.eq("status", "done"))
      .order("desc")
      .take(100);
    return { open, done };
  },
});

export const notes = query({
  args: { key },
  handler: async (ctx, a) => {
    assertKey(a.key);
    return ctx.db.query("notes").order("desc").take(500);
  },
});

export const captures = query({
  args: { key },
  handler: async (ctx, a) => {
    assertKey(a.key);
    return ctx.db.query("captures").order("desc").take(40);
  },
});

export const settings = query({
  args: { key },
  handler: async (ctx, a) => {
    assertKey(a.key);
    const s = await getSettings(ctx);
    const site = process.env.CONVEX_SITE_URL ?? "";
    return {
      capacity: s.capacity,
      weekend_capacity: s.weekend_capacity,
      about: s.about,
      areas: await getAreas(ctx),
      rules: await ctx.db
        .query("rules")
        .withIndex("by_active", (q) => q.eq("active", true))
        .take(200),
      names: await ctx.db.query("names").take(500),
      transcription: canTranscribe(),
      inboxUrl: `${site}/inbox`,
      audioUrl: `${site}/inbox/audio`,
      connectorUrl: process.env.MCP_SECRET ? `${site}/mcp/${process.env.MCP_SECRET}` : null,
    };
  },
});

// ---------- Tasks ----------

const whenArg = v.optional(v.union(v.string(), v.null())); // date, "someday", or null to clear

export const addTodo = mutation({
  args: { key, title: v.string(), area: v.optional(v.string()), when: whenArg, list: v.optional(v.string()) },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ensureAreas(ctx);
    const title = a.title.trim();
    if (!title) return;
    await ctx.db.insert("todos", {
      title,
      notes: "",
      area: a.area ?? "inbox",
      status: "open",
      when: isDate(a.when) ? a.when : undefined,
      when_by: isDate(a.when) ? "chris" : undefined,
      someday: a.when === "someday",
      inbox: !a.area,
      estimate: 30,
      priority: "normal",
      order: Date.now(),
      focus: false,
      pushed: 0,
      created_at: new Date().toISOString(),
    });
  },
});

export const updateTodo = mutation({
  args: {
    key,
    id: v.id("todos"),
    title: v.optional(v.string()),
    notes: v.optional(v.string()),
    area: v.optional(v.string()),
    when: whenArg,
    due: v.optional(v.union(v.string(), v.null())),
    due_time: v.optional(v.union(v.string(), v.null())),
    estimate: v.optional(v.number()),
    priority: v.optional(v.union(v.literal("high"), v.literal("normal"), v.literal("low"))),
    recurrence: v.optional(v.union(recurrence, v.null())),
    focus: v.optional(v.boolean()),
  },
  handler: async (ctx, { key: k, id, when, due, due_time, recurrence: rec, area, ...rest }) => {
    assertKey(k);
    const patch: Record<string, unknown> = clean(rest);
    if (area !== undefined) Object.assign(patch, { area, inbox: area === "inbox" });
    if (when !== undefined) {
      if (when === "someday") Object.assign(patch, { someday: true, when: undefined, focus: false });
      else if (isDate(when)) Object.assign(patch, { someday: false, when, when_by: "chris" });
      else Object.assign(patch, { someday: false, when: undefined, focus: false });
    }
    if (due !== undefined) patch.due = isDate(due) ? due : undefined;
    if (due_time !== undefined) patch.due_time = isTime(due_time) ? due_time : undefined;
    if (rec !== undefined) patch.recurrence = rec ?? undefined;
    const t = await ctx.db.get(id);
    // Once he gives it both a day and an area, Claude's question is answered
    const nextWhen = "when" in patch ? patch.when : t?.when;
    const nextInbox = "inbox" in patch ? patch.inbox : t?.inbox;
    if (t?.suggest && (nextWhen || patch.someday) && !nextInbox) patch.suggest = undefined;
    await ctx.db.patch(id, patch);
  },
});

export const setSteps = mutation({
  args: { key, id: v.id("todos"), steps: v.array(step) },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ctx.db.patch(a.id, { steps: a.steps.length ? a.steps : undefined });
  },
});

export const complete = mutation({
  args: { key, id: v.id("todos"), on: v.string() },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await completeTodo(ctx, a.id, a.on);
  },
});

export const reopen = mutation({
  args: { key, id: v.id("todos") },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ctx.db.patch(a.id, { status: "open", completed_on: undefined });
  },
});

export const removeTodo = mutation({
  args: { key, id: v.id("todos") },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ctx.db.delete(a.id);
  },
});

/** Drag order within a view: ids in their new order. */
export const reorder = mutation({
  args: { key, ids: v.array(v.id("todos")) },
  handler: async (ctx, a) => {
    assertKey(a.key);
    for (const [i, id] of a.ids.entries()) await ctx.db.patch(id, { order: i });
  },
});

// ---------- Lists and notes ----------

export const addListItem = mutation({
  args: { key, list: v.string(), text: v.string(), area: v.optional(v.string()) },
  handler: async (ctx, a) => {
    assertKey(a.key);
    const text = a.text.trim();
    if (!text) return;
    const same = await ctx.db
      .query("list_items")
      .withIndex("by_status_and_list", (q) => q.eq("status", "open").eq("list", a.list))
      .first();
    await ctx.db.insert("list_items", {
      list: a.list.trim() || "Misc",
      text,
      notes: "",
      area: a.area ?? same?.area ?? "personal",
      status: "open",
      created_at: new Date().toISOString(),
    });
  },
});

export const setListItem = mutation({
  args: { key, id: v.id("list_items"), done: v.boolean(), on: v.string() },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ctx.db.patch(a.id, a.done ? { status: "done", completed_on: a.on } : { status: "open", completed_on: undefined });
  },
});

export const removeListItem = mutation({
  args: { key, id: v.id("list_items") },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ctx.db.delete(a.id);
  },
});

export const addNote = mutation({
  args: { key, text: v.string(), area: v.optional(v.string()) },
  handler: async (ctx, a) => {
    assertKey(a.key);
    if (!a.text.trim()) return;
    await ctx.db.insert("notes", { text: a.text.trim(), area: a.area ?? "personal", pinned: false, created_at: new Date().toISOString() });
  },
});

export const updateNote = mutation({
  args: { key, id: v.id("notes"), text: v.optional(v.string()), area: v.optional(v.string()), pinned: v.optional(v.boolean()) },
  handler: async (ctx, { key: k, id, ...rest }) => {
    assertKey(k);
    await ctx.db.patch(id, clean(rest));
  },
});

export const removeNote = mutation({
  args: { key, id: v.id("notes") },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ctx.db.delete(a.id);
  },
});

// ---------- Settings ----------

export const saveArea = mutation({
  args: { key, id: v.optional(v.id("areas")), name: v.string(), color: v.string(), about: v.string() },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ensureAreas(ctx);
    const name = a.name.trim();
    if (!name) return;
    if (a.id) {
      await ctx.db.patch(a.id, { name, color: a.color, about: a.about });
      return;
    }
    const all = await ctx.db.query("areas").take(50);
    let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "area";
    while (all.some((x) => x.key === slug) || slug === "inbox") slug += "_2";
    await ctx.db.insert("areas", { key: slug, name, color: a.color, about: a.about, order: all.length });
  },
});

/** Removing an area sends its open tasks to the inbox; nothing is deleted. */
export const removeArea = mutation({
  args: { key, id: v.id("areas") },
  handler: async (ctx, a) => {
    assertKey(a.key);
    const area = await ctx.db.get(a.id);
    if (!area) return;
    for (const t of await openTodos(ctx)) if (t.area === area.key) await ctx.db.patch(t._id, { area: "inbox", inbox: true });
    await ctx.db.delete(a.id);
  },
});

export const saveSettings = mutation({
  args: { key, capacity: v.number(), weekend_capacity: v.number(), about: v.string() },
  handler: async (ctx, { key: k, ...s }) => {
    assertKey(k);
    const row = await ctx.db.query("settings").first();
    if (row) await ctx.db.patch(row._id, s);
    else await ctx.db.insert("settings", { ...DEFAULT_SETTINGS, ...s });
  },
});

export const setRule = mutation({
  args: { key, id: v.id("rules"), active: v.boolean() },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ctx.db.patch(a.id, { active: a.active });
  },
});

export const addRule = mutation({
  args: { key, rule: v.string() },
  handler: async (ctx, a) => {
    assertKey(a.key);
    if (a.rule.trim()) await ctx.db.insert("rules", { rule: a.rule.trim(), active: true, added: nyNow().date });
  },
});

export const removeName = mutation({
  args: { key, id: v.id("names") },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ctx.db.delete(a.id);
  },
});

// ---------- Notifications ----------

export const pushInfo = query({
  args: { key },
  handler: async (ctx, a) => {
    assertKey(a.key);
    const keys = await ctx.db.query("push_keys").first();
    const subs = await ctx.db.query("push_subs").take(20);
    return { publicKey: keys?.public_key ?? null, devices: subs.map((s) => ({ endpoint: s.endpoint, device: s.device })), notify: await getNotify(ctx) };
  },
});

/** The public key the browser needs to subscribe; made on first use. */
export const pushKey = action({
  args: { key },
  handler: async (ctx, a): Promise<string> => {
    assertKey(a.key);
    return await ctx.runAction(internal.webpush.ensureKeys, {});
  },
});

export const subscribePush = mutation({
  args: { key, endpoint: v.string(), p256dh: v.string(), auth: v.string(), device: v.string() },
  handler: async (ctx, { key: k, ...s }) => {
    assertKey(k);
    const have = await ctx.db
      .query("push_subs")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", s.endpoint))
      .first();
    if (have) await ctx.db.patch(have._id, { p256dh: s.p256dh, auth: s.auth, device: s.device });
    else await ctx.db.insert("push_subs", { ...s, created_at: new Date().toISOString() });
  },
});

export const unsubscribePush = mutation({
  args: { key, endpoint: v.string() },
  handler: async (ctx, a) => {
    assertKey(a.key);
    const have = await ctx.db
      .query("push_subs")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", a.endpoint))
      .first();
    if (have) await ctx.db.delete(have._id);
  },
});

export const saveNotify = mutation({
  args: { key, notify },
  handler: async (ctx, a) => {
    assertKey(a.key);
    const row = await ctx.db.query("settings").first();
    if (row) await ctx.db.patch(row._id, { notify: a.notify });
    else await ctx.db.insert("settings", { ...DEFAULT_SETTINGS, notify: a.notify });
  },
});

export const testPush = action({
  args: { key },
  handler: async (ctx, a): Promise<number> => {
    assertKey(a.key);
    return await ctx.runAction(internal.webpush.deliver, { title: "Secretary", body: "Notifications are on. You'll hear from me before timed tasks, at night, and when things slip.", url: "/#today", tag: "test" });
  },
});

// ---------- Claude ----------

/** The capture box and quick add: works like the Action button. */
export const send = action({
  args: { key, text: v.string(), kind: v.optional(v.string()), list: v.optional(v.string()) },
  handler: async (ctx, { key: k, text, kind, list }): Promise<{ message: string; where: Where | null; done: string[] }> => {
    assertKey(k);
    const r: { message: string; where?: Where; done?: string[] } = await ctx.runAction(internal.inbox.handleText, {
      text,
      source: "web",
      ...(kind ? { kind } : {}),
      ...(list ? { list } : {}),
    });
    return { message: r.message, where: r.where ?? null, done: r.done ?? [] };
  },
});

/** Brain dump: Claude sorts, nothing is saved until Chris commits. */
export const dump = action({
  args: { key, text: v.string() },
  handler: async (ctx, a): Promise<{ summary: string; items: Proposal[] }> => {
    assertKey(a.key);
    const r: { summary: string; items?: Proposal[] } = await ctx.runAction(internal.inbox.handleText, {
      text: a.text,
      source: "dump",
      review: true,
    });
    return { summary: r.summary, items: r.items ?? [] };
  },
});

export const commitDump = action({
  args: { key, text: v.string(), summary: v.string(), items: v.array(v.any()) },
  handler: async (ctx, a): Promise<{ done: string[]; where: Where }> => {
    assertKey(a.key);
    const id = await ctx.runMutation(internal.data.logCapture, { text: a.text, source: "dump" });
    const r: { done: string[]; where: Where } = await ctx.runMutation(internal.data.apply, { today: nyNow().date, items: a.items });
    await ctx.runMutation(internal.data.setCaptureResult, { id, result: `Saved ${r.done.length} items`, summary: a.summary });
    if (r.where.inbox) await ctx.scheduler.runAfter(0, internal.assist.suggestInbox, { missingOnly: true });
    return r;
  },
});

export const transcribeAudio = action({
  args: { key, audio: v.bytes(), mime: v.string() },
  handler: async (ctx, a): Promise<string> => {
    assertKey(a.key);
    const c = await ctx.runQuery(internal.data.context, { today: nyNow().date });
    return transcribe(a.audio, a.mime, [...c.areas.map((x) => x.name), ...c.names.map((n) => n.name)]);
  },
});

export const planDay = action({
  args: { key, date: v.string() },
  handler: async (ctx, a): Promise<{ summary: string; count: number }> => {
    assertKey(a.key);
    return await ctx.runAction(internal.planner.plan, { date: a.date });
  },
});

export const breakdown = action({
  args: { key, id: v.id("todos") },
  handler: async (ctx, a): Promise<string[]> => {
    assertKey(a.key);
    return await ctx.runAction(internal.assist.breakdown, { id: a.id });
  },
});

/** Claude asks about every inbox task again (or only the ones with no question yet). */
export const suggestInbox = action({
  args: { key, missingOnly: v.optional(v.boolean()) },
  handler: async (ctx, a): Promise<number> => {
    assertKey(a.key);
    return await ctx.runAction(internal.assist.suggestInbox, { missingOnly: a.missingOnly ?? false });
  },
});

/** The floating Claude button in the task editor: say what to change. */
export const editTask = action({
  args: { key, id: v.id("todos"), text: v.string() },
  handler: async (ctx, a): Promise<string> => {
    assertKey(a.key);
    return await ctx.runAction(internal.assist.editTask, { id: a.id, text: a.text.slice(0, 2000) });
  },
});

/** Takes Claude's suggestion for an inbox task as it is. */
export const acceptSuggestion = mutation({
  args: { key, id: v.id("todos") },
  handler: async (ctx, a) => {
    assertKey(a.key);
    const t = await ctx.db.get(a.id);
    if (!t?.suggest) return;
    const s = t.suggest;
    const patch: Record<string, unknown> = { suggest: undefined };
    if (s.title) patch.title = s.title;
    if (s.area) Object.assign(patch, { area: s.area, inbox: false });
    if (s.when === "someday") Object.assign(patch, { someday: true, when: undefined, focus: false });
    else if (isDate(s.when)) Object.assign(patch, { someday: false, when: s.when, when_by: "chris" });
    await ctx.db.patch(a.id, patch);
  },
});

export const dismissSuggestion = mutation({
  args: { key, id: v.id("todos") },
  handler: async (ctx, a) => {
    assertKey(a.key);
    await ctx.db.patch(a.id, { suggest: undefined });
  },
});
