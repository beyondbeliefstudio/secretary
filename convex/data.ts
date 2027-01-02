// Internal reads and writes behind Claude's sorting and planning. app.ts and mcp.ts hold the public API.
import { internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import {
  addDays,
  asPriority,
  brief,
  clean,
  completeTodo,
  ensureAreas,
  getAreas,
  getSettings,
  isDate,
  isTime,
  openTodos,
  weekday,
} from "./lib";

/** Everything the sorter needs to file a note well. */
export const context = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const open = (await openTodos(ctx))
      .sort((a, b) => (a.when ?? a.due ?? "9999").localeCompare(b.when ?? b.due ?? "9999"))
      .slice(0, 150);
    const items = await ctx.db
      .query("list_items")
      .withIndex("by_status_and_list", (q) => q.eq("status", "open"))
      .take(300);
    const areas = await getAreas(ctx);
    const rules = await ctx.db
      .query("rules")
      .withIndex("by_active", (q) => q.eq("active", true))
      .take(100);
    const settings = await getSettings(ctx);
    return {
      today,
      areas: areas.map((a) => ({ key: a.key, name: a.name, about: a.about })),
      names: (await ctx.db.query("names").take(300)).map((n) => clean({ name: n.name, area: n.area, note: n.note })),
      rules: rules.map((r) => ({ id: r._id, rule: r.rule })),
      lists: [...new Set(items.map((i) => i.list))],
      open_tasks: open.map(brief),
      open_list_items: items.slice(0, 150).map((i) => ({ id: i._id, list: i.list, text: i.text })),
      about: settings.about,
      titles: Object.fromEntries(open.map((t) => [t._id, t.title])) as Record<string, string>,
    };
  },
});


const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shortDay = (d: string, today: string) => (d === today ? "today" : d === addDays(today, 1) ? "tomorrow" : `${DAYS[weekday(d) - 1]} ${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`);
const clock12 = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };

/** Turns a requested change into a patch plus plain words for each change ("moved to Fri 1/2", "+2 steps"). */
function editPatch(t: Doc<"todos">, e: Record<string, any>, today: string, areaNames: Map<string, string>) {
  const patch: Record<string, unknown> = {};
  const said: string[] = [];
  const s = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);
  if (s(e.title) && s(e.title) !== t.title) { patch.title = s(e.title); said.push(`renamed to "${s(e.title)}"`); }
  if (s(e.notes_add)) { patch.notes = t.notes ? `${t.notes}\n${s(e.notes_add)}` : s(e.notes_add); said.push("added a note"); }
  if (typeof e.area === "string" && areaNames.has(e.area) && e.area !== t.area) { Object.assign(patch, { area: e.area, inbox: false }); said.push(`moved to ${areaNames.get(e.area)}`); }
  if (e.when === "someday") { Object.assign(patch, { someday: true, when: undefined, focus: false }); said.push("moved to Someday"); }
  else if (e.when === "none") { Object.assign(patch, { someday: false, when: undefined, focus: false }); said.push("cleared the day"); }
  else if (isDate(e.when)) { const d = e.when < today ? today : e.when; Object.assign(patch, { someday: false, when: d, when_by: "chris" }); if (d !== t.when) said.push(`set for ${shortDay(d, today)}`); }
  if (e.due === "none") { patch.due = undefined; said.push("removed the deadline"); }
  else if (isDate(e.due)) {
    patch.due = e.due;
    said.push(`due ${shortDay(e.due, today)}`);
    // A due date also schedules the task, unless it's planned for an earlier day already
    const w = "when" in patch ? (patch.when as string | undefined) : t.someday ? undefined : t.when;
    if (!patch.someday && (!w || w > e.due)) { const d = e.due < today ? today : e.due; Object.assign(patch, { someday: false, when: d, when_by: "chris" }); said.push(`set for ${shortDay(d, today)}`); }
  }
  if (e.due_time === "none") { patch.due_time = undefined; said.push("removed the time"); }
  else if (isTime(e.due_time)) { patch.due_time = e.due_time; said.push(`at ${clock12(e.due_time)}`); }
  if (typeof e.estimate === "number" && e.estimate > 0 && Math.round(e.estimate) !== t.estimate) { patch.estimate = Math.round(e.estimate); said.push(`about ${patch.estimate} min`); }
  if (e.priority && asPriority(e.priority) !== t.priority) { patch.priority = asPriority(e.priority); said.push(`${patch.priority} priority`); }
  if (typeof e.top3 === "boolean" && e.top3 !== t.focus) { patch.focus = e.top3; said.push(e.top3 ? "added to Top 3" : "taken out of Top 3"); }
  if (e.stop_repeating === true && t.recurrence) { patch.recurrence = undefined; said.push("stopped repeating"); }
  else if (e.recurrence && ["day", "week", "month"].includes(e.recurrence.every)) {
    patch.recurrence = clean({
      every: e.recurrence.every,
      weekdays: Array.isArray(e.recurrence.weekdays) && e.recurrence.weekdays.length ? e.recurrence.weekdays : undefined,
      monthday: typeof e.recurrence.monthday === "number" ? e.recurrence.monthday : undefined,
    });
    said.push(`repeats every ${e.recurrence.every}`);
  }
  const texts = (x: unknown) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string" && !!y.trim()).map((y) => y.trim().replace(/^\[[ x]\]\s*/, "")) : []);
  const add = texts(e.add_steps);
  const check = new Set(texts(e.check_steps).map((x) => x.toLowerCase()));
  const drop = new Set(texts(e.remove_steps).map((x) => x.toLowerCase()));
  if (add.length || check.size || drop.size) {
    const old = t.steps ?? [];
    const kept = old.filter((st) => !drop.has(st.text.toLowerCase()));
    let checked = 0;
    const next = kept.map((st) => (check.has(st.text.toLowerCase()) && !st.done ? (checked++, { ...st, done: true }) : st));
    patch.steps = [...next, ...add.map((text) => ({ text, done: false }))];
    if (add.length) said.push(`+${add.length} ${add.length === 1 ? "step" : "steps"}`);
    if (checked) said.push(`checked ${checked} ${checked === 1 ? "step" : "steps"}`);
    if (old.length - kept.length) said.push(`removed ${old.length - kept.length} ${old.length - kept.length === 1 ? "step" : "steps"}`);
  }
  // A day and an area answer Claude's inbox question
  const when = "when" in patch ? patch.when : t.when;
  const inbox = "inbox" in patch ? patch.inbox : t.inbox;
  if (t.suggest && (when || patch.someday) && !inbox) patch.suggest = undefined;
  return { patch, said };
}

async function areaNameMap(ctx: MutationCtx) {
  return new Map((await ctx.db.query("areas").take(50)).map((a) => [a.key, a.name] as [string, string]));
}

type Item = Record<string, unknown> & { type: string };

const str = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);

function whenFields(when: unknown, today: string) {
  if (when === "someday") return { someday: true, when: undefined };
  if (isDate(when)) return { someday: false, when: when < today ? today : when, when_by: "chris" as const };
  return { someday: false, when: undefined };
}

/** Saves the sorter's items. Returns one short label per change, for the review screen and logs. */
async function applyItems(ctx: MutationCtx, today: string, items: Item[]) {
  await ensureAreas(ctx);
  const areaKeys = new Set((await ctx.db.query("areas").take(50)).map((a) => a.key));
  const now = new Date().toISOString();
  const area = (x: unknown) => (typeof x === "string" && areaKeys.has(x) ? x : "inbox");
  const done: string[] = [];
  // Where new things went, so the app can say "2 for today, 3 in your inbox"
  const where = { today: 0, upcoming: 0, inbox: 0, someday: 0, lists: 0, notes: 0, other: 0 };

  for (const it of items) {
    switch (it.type) {
      case "task": {
        const a = area(it.area);
        const w = whenFields(it.when, today);
        if (!w.someday && !w.when && isDate(it.due)) Object.assign(w, { when: it.due < today ? today : it.due, when_by: "chris" as const });
        const rec = it.recurrence as { every?: string; weekdays?: number[] | null; monthday?: number | null } | null;
        const steps = Array.isArray(it.steps) ? (it.steps as unknown[]).filter((x): x is string => typeof x === "string") : [];
        await ctx.db.insert(
          "todos",
          clean({
            title: str(it.title) ?? "Untitled",
            notes: str(it.notes) ?? "",
            area: a,
            status: "open" as const,
            ...w,
            inbox: a === "inbox",
            due: isDate(it.due) ? it.due : undefined,
            due_time: isTime(it.due_time) ? it.due_time : undefined,
            estimate: typeof it.estimate === "number" && it.estimate > 0 ? Math.round(it.estimate) : 30,
            priority: asPriority(it.priority),
            recurrence:
              rec && ["day", "week", "month"].includes(rec.every ?? "")
                ? clean({
                    every: rec.every as "day" | "week" | "month",
                    weekdays: rec.weekdays?.length ? rec.weekdays : undefined,
                    monthday: rec.monthday ?? undefined,
                  })
                : undefined,
            steps: steps.length ? steps.map((text) => ({ text, done: false })) : undefined,
            order: Date.now(),
            focus: false,
            pushed: 0,
            created_at: now,
          }),
        );
        const spot = w.someday ? "Someday" : !w.when || a === "inbox" ? "Inbox" : w.when <= today ? "Today" : dayLabel(w.when, today);
        if (w.someday) where.someday++;
        else if (!w.when || a === "inbox") where.inbox++;
        else if (w.when <= today) where.today++;
        else where.upcoming++;
        done.push(`${spot}: ${str(it.title) ?? "Untitled"}`);
        break;
      }
      case "list_item": {
        const list = str(it.list) ?? "Misc";
        await ctx.db.insert("list_items", {
          list,
          text: str(it.title) ?? "Untitled",
          notes: str(it.notes) ?? "",
          area: area(it.area),
          status: "open",
          created_at: now,
        });
        where.lists++;
        done.push(`${list}: ${str(it.title)}`);
        break;
      }
      case "note":
        await ctx.db.insert("notes", { text: str(it.title) ?? "", area: area(it.area), pinned: false, created_at: now });
        where.notes++;
        done.push(`Note: ${str(it.title)}`);
        break;
      case "done": {
        const tid = typeof it.task_id === "string" ? ctx.db.normalizeId("todos", it.task_id) : null;
        const lid = typeof it.list_item_id === "string" ? ctx.db.normalizeId("list_items", it.list_item_id) : null;
        if (tid) {
          const t = await ctx.db.get(tid);
          await completeTodo(ctx, tid, today);
          done.push(`Done: ${t?.title ?? str(it.title)}`);
        } else if (lid) {
          await ctx.db.patch(lid, { status: "done", completed_on: today });
          done.push(`Checked off: ${str(it.title)}`);
        } else {
          await ctx.db.insert("todos", {
            title: str(it.title) ?? "Done",
            notes: "",
            area: area(it.area),
            status: "done",
            someday: false,
            inbox: false,
            estimate: 30,
            priority: "normal",
            order: Date.now(),
            focus: false,
            pushed: 0,
            created_at: now,
            completed_on: today,
          });
          done.push(`Logged: ${str(it.title)}`);
        }
        break;
      }
      case "update": {
        const tid = typeof it.task_id === "string" ? ctx.db.normalizeId("todos", it.task_id) : null;
        const t = tid ? await ctx.db.get(tid) : null;
        if (!tid || !t) continue;
        const names = await areaNameMap(ctx);
        const { patch, said } = editPatch(t, { ...it, notes_add: it.notes, when: it.when === null ? undefined : it.when }, today, names);
        if (Object.keys(patch).length) await ctx.db.patch(tid, patch);
        done.push(`Changed: ${t.title}${said.length ? ` (${said.join(", ")})` : ""}`);
        break;
      }
      case "drop": {
        const tid = typeof it.task_id === "string" ? ctx.db.normalizeId("todos", it.task_id) : null;
        const t = tid ? await ctx.db.get(tid) : null;
        if (!tid || !t) continue;
        await ctx.db.delete(tid);
        done.push(`Removed: ${t.title}`);
        break;
      }
      case "name": {
        const name = str(it.name);
        if (!name) continue;
        const found = await ctx.db
          .query("names")
          .withIndex("by_name", (q) => q.eq("name", name))
          .unique();
        const row = clean({ name, area: area(it.area), note: str(it.notes) });
        if (found) await ctx.db.patch(found._id, row);
        else await ctx.db.insert("names", row);
        done.push(`Remembered: ${name}`);
        break;
      }
      case "rule":
        if (it.rule_action === "remove") {
          const rid = typeof it.rule_id === "string" ? ctx.db.normalizeId("rules", it.rule_id) : null;
          if (rid) await ctx.db.patch(rid, { active: false });
          done.push("Rule turned off");
        } else if (str(it.rule)) {
          await ctx.db.insert("rules", { rule: str(it.rule)!, active: true, added: today });
          done.push(`Rule: ${str(it.rule)}`);
        }
        break;
      default:
        continue;
    }
  }
  return { done, where };
}

function dayLabel(date: string, today: string) {
  return date === addDays(today, 1) ? "Tomorrow" : `${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][weekday(date) - 1]} ${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
}

export const apply = internalMutation({
  args: { today: v.string(), items: v.array(v.any()) },
  handler: (ctx, { today, items }) => applyItems(ctx, today, items as Item[]),
});

export const logCapture = internalMutation({
  args: { text: v.string(), source: v.string() },
  handler: (ctx, { text, source }) => ctx.db.insert("captures", { text, source, at: new Date().toISOString() }),
});

export const setCaptureResult = internalMutation({
  args: { id: v.id("captures"), result: v.string(), summary: v.optional(v.string()) },
  handler: async (ctx, { id, result, summary }) => {
    await ctx.db.patch(id, clean({ result, summary }));
  },
});

// ---------- Planning ----------

export const planInputs = internalQuery({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    const s = await getSettings(ctx);
    const open = await openTodos(ctx);
    const horizon = addDays(date, 7);
    const candidates = open.filter(
      (t) =>
        !t.someday &&
        !t.inbox &&
        ((t.when && t.when <= date) || !t.when),
    );
    // Things scheduled for later days are context only
    const later = open.filter((t) => t.when && t.when > date && t.when <= horizon);
    return {
      date,
      capacity: weekday(date) >= 6 ? s.weekend_capacity : s.capacity,
      about: s.about,
      rules: (
        await ctx.db
          .query("rules")
          .withIndex("by_active", (q) => q.eq("active", true))
          .take(100)
      ).map((r) => r.rule),
      areas: (await getAreas(ctx)).map((a) => ({ key: a.key, name: a.name })),
      tasks: candidates.slice(0, 150).map((t) => ({
        ...brief(t),
        locked: t.when === date && t.when_by === "chris" ? true : undefined,
        age_days: Math.round((Date.now() - Date.parse(t.created_at)) / 86400000),
      })),
      later: later.slice(0, 60).map((t) => ({ title: t.title, when: t.when, area: t.area })),
    };
  },
});

export const applyPlan = internalMutation({
  args: {
    date: v.string(),
    today: v.array(v.string()),
    top3: v.array(v.string()),
    defer: v.array(v.object({ id: v.string(), to: v.string() })),
    summary: v.string(),
    changes: v.array(v.string()),
  },
  handler: async (ctx, a) => {
    const top = new Set(a.top3);
    const deferred = new Set<string>();
    for (const d of a.defer) {
      const id = ctx.db.normalizeId("todos", d.id);
      const t = id ? await ctx.db.get(id) : null;
      if (!id || !t || t.status !== "open") continue;
      if (t.when === a.date && t.when_by === "chris") continue; // never move what Chris put there
      if (t.due && t.due <= a.date) continue;
      deferred.add(d.id);
      await ctx.db.patch(id, {
        when: isDate(d.to) && d.to > a.date ? d.to : undefined,
        when_by: "claude",
        focus: false,
      });
    }
    let i = 0;
    for (const raw of a.today) {
      if (deferred.has(raw)) continue;
      const id = ctx.db.normalizeId("todos", raw);
      const t = id ? await ctx.db.get(id) : null;
      if (!id || !t || t.status !== "open") continue;
      await ctx.db.patch(id, {
        when: a.date,
        when_by: t.when === a.date ? t.when_by : "claude",
        order: i++,
        focus: top.has(raw),
        someday: false,
        suggest: undefined,
      });
    }
    const found = await ctx.db
      .query("day_plans")
      .withIndex("by_date", (q) => q.eq("date", a.date))
      .unique();
    const row = { date: a.date, summary: a.summary, changes: a.changes, planned_at: new Date().toISOString() };
    if (found) await ctx.db.patch(found._id, row);
    else await ctx.db.insert("day_plans", row);
  },
});

export const hasPlan = internalQuery({
  args: { date: v.string() },
  handler: async (ctx, { date }) =>
    !!(await ctx.db
      .query("day_plans")
      .withIndex("by_date", (q) => q.eq("date", date))
      .unique()),
});

/** Overnight: anything left from earlier days moves to today and counts the push. */
export const rollover = internalMutation({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    for (const t of await openTodos(ctx)) {
      if (t.when && t.when < today) await ctx.db.patch(t._id, { when: today, pushed: t.pushed + 1, focus: false });
      else if (t.focus && t.when !== today) await ctx.db.patch(t._id, { focus: false });
    }
  },
});

// ---------- Assist ----------

export const getTodo = internalQuery({
  args: { id: v.id("todos") },
  handler: (ctx, { id }) => ctx.db.get(id),
});

export const setSteps = internalMutation({
  args: { id: v.id("todos"), steps: v.array(v.string()) },
  handler: async (ctx, { id, steps }) => {
    const t = await ctx.db.get(id);
    if (!t) return;
    const kept = (t.steps ?? []).filter((s) => s.done);
    await ctx.db.patch(id, { steps: [...kept, ...steps.map((text) => ({ text, done: false }))] });
  },
});

/** The inbox: open tasks with no day yet, or no area. */
export const inboxTodos = internalQuery({
  args: { missingOnly: v.boolean() },
  handler: async (ctx, { missingOnly }) => {
    const open = await openTodos(ctx);
    return open
      .filter((t) => !t.someday && (!t.when || t.inbox) && (!missingOnly || !t.suggest))
      .slice(0, 40)
      .map((t) => ({ id: t._id, title: t.title, notes: t.notes.slice(0, 200), area: t.inbox ? null : t.area, when: t.when ?? null, due: t.due ?? null, estimate: t.estimate, priority: t.priority }));
  },
});

/** How many minutes are already planned on each of the next days, so Claude spreads things out. */
export const dayLoads = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const open = await openTodos(ctx);
    const out: Record<string, number> = {};
    for (let i = 0; i < 8; i++) out[addDays(today, i)] = 0;
    for (const t of open) if (t.when && t.when in out) out[t.when] += t.estimate;
    return out;
  },
});

export const setSuggestions = internalMutation({
  args: {
    today: v.string(),
    items: v.array(v.object({ id: v.string(), question: v.string(), when: v.optional(v.string()), area: v.optional(v.string()), title: v.optional(v.string()) })),
  },
  handler: async (ctx, { today, items }) => {
    const keys = new Set((await ctx.db.query("areas").take(50)).map((a) => a.key));
    let n = 0;
    for (const it of items) {
      const id = ctx.db.normalizeId("todos", it.id);
      const t = id ? await ctx.db.get(id) : null;
      if (!id || !t || t.status !== "open") continue;
      const when = it.when === "someday" || (isDate(it.when) && it.when >= today) ? it.when : undefined;
      await ctx.db.patch(id, {
        suggest: clean({
          question: it.question.slice(0, 140),
          when,
          area: it.area && keys.has(it.area) ? it.area : undefined,
          title: it.title?.trim() ? it.title.trim().slice(0, 120) : undefined,
        }),
      });
      n++;
    }
    return n;
  },
});


/** Applies Claude's reading of a spoken edit to one task. Returns what changed, in plain words. */
export const applyEdit = internalMutation({
  args: { id: v.id("todos"), today: v.string(), edit: v.any() },
  handler: async (ctx, { id, today, edit: e }): Promise<string[]> => {
    const t = await ctx.db.get(id);
    if (!t) return [];
    const { patch, said } = editPatch(t, e, today, await areaNameMap(ctx));
    if (Object.keys(patch).length) await ctx.db.patch(id, patch);
    if (e.mark_done === true && t.status === "open") {
      await completeTodo(ctx, id, today);
      said.push("marked done");
    }
    return said;
  },
});
