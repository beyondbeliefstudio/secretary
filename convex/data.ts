// Internal reads and writes used by the inbox, planner and evening jobs.
// None of these are callable from the browser; app.ts holds the public, passcode-checked API.
import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { activeRules, addDays, clean, completeTask, dayData, openTasks, toMin, weekStats } from "./lib";

export const context = internalQuery({
  args: {},
  handler: async (ctx) => {
    const open = await openTasks(ctx);
    const items = await ctx.db
      .query("list_items")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .collect();
    const names = await ctx.db.query("known_names").collect();
    const rules = await activeRules(ctx);
    return {
      open_tasks: open.map((t) => ({ id: t._id, title: t.title, area: t.area, due_date: t.due_date ?? null })),
      open_list_items: items.map((i) => ({ id: i._id, list: i.list, text: i.text })),
      lists: [...new Set(items.map((i) => i.list))],
      known_names: names.map((n) => ({ name: n.name, area: n.area, note: n.note ?? null })),
      rules: rules.map((r) => ({ id: r._id, rule: r.rule })),
    };
  },
});

/** Saves the sorter's items. Events, workload and replan are handled by the caller. */
export const apply = internalMutation({
  args: { today: v.string(), items: v.array(v.any()) },
  handler: async (ctx, { today, items }) => {
    const now = new Date().toISOString();
    const saved: Record<string, number> = {};
    for (const it of items) {
      const area: string = it.area || "inbox";
      switch (it.type) {
        case "task":
          await ctx.db.insert(
            "tasks",
            clean({
              title: it.title ?? "Untitled",
              area,
              due_date: it.due_date,
              due_time: it.due_time,
              duration_minutes: it.duration_minutes ?? 30,
              priority: it.priority ?? "normal",
              notes: it.notes ?? "",
              recurrence: it.recurrence?.every
                ? clean({
                    every: it.recurrence.every,
                    weekdays: it.recurrence.weekdays?.length ? it.recurrence.weekdays : undefined,
                    monthday: it.recurrence.monthday,
                  })
                : undefined,
              status: "open",
              pushed_count: 0,
              created_at: now,
            }) as any,
          );
          break;
        case "list_item":
          await ctx.db.insert("list_items", {
            list: it.list || "Misc",
            text: it.title ?? "Untitled",
            area,
            notes: it.notes ?? "",
            status: "open",
            created_at: now,
          });
          break;
        case "done": {
          const tid = it.task_id ? ctx.db.normalizeId("tasks", it.task_id) : null;
          const lid = it.list_item_id ? ctx.db.normalizeId("list_items", it.list_item_id) : null;
          if (tid) await completeTask(ctx, tid, today);
          else if (lid) await ctx.db.patch(lid, { status: "done", completed_on: today });
          else
            await ctx.db.insert("tasks", {
              title: it.title ?? "Done",
              area,
              duration_minutes: it.duration_minutes ?? 30,
              priority: "normal",
              notes: it.notes ?? "",
              status: "done",
              pushed_count: 0,
              created_at: now,
              completed_on: today,
            });
          break;
        }
        case "note":
          await ctx.db.insert("notes", {
            text: it.notes ? `${it.title}: ${it.notes}` : (it.title ?? ""),
            area,
            created_at: now,
          });
          break;
        case "name": {
          if (!it.name) continue;
          const found = await ctx.db
            .query("known_names")
            .withIndex("by_name", (q) => q.eq("name", it.name))
            .unique();
          const row = clean({ name: it.name as string, area, note: it.notes || undefined });
          if (found) await ctx.db.patch(found._id, row);
          else await ctx.db.insert("known_names", row);
          break;
        }
        case "rule":
          if (it.rule_action === "remove") {
            const rid = it.rule_id ? ctx.db.normalizeId("standing_rules", it.rule_id) : null;
            if (rid) await ctx.db.patch(rid, { active: false });
          } else if (it.rule) {
            await ctx.db.insert("standing_rules", { rule: it.rule, active: true, added: today });
          }
          break;
        default:
          continue;
      }
      saved[it.type] = (saved[it.type] ?? 0) + 1;
    }
    return { saved };
  },
});

export const day = internalQuery({
  args: { date: v.string() },
  handler: (ctx, { date }) => dayData(ctx, date),
});

export const getPlan = internalQuery({
  args: { date: v.string() },
  handler: (ctx, { date }) =>
    ctx.db
      .query("daily_plans")
      .withIndex("by_date", (q) => q.eq("date", date))
      .unique(),
});

export const savePlan = internalMutation({
  args: {
    date: v.string(),
    plan_json: v.optional(v.string()),
    context: v.optional(v.string()),
    bento_hours: v.optional(v.number()),
    bento_confirmed: v.optional(v.boolean()),
    recap: v.optional(v.string()),
    weekly: v.optional(v.string()),
    checkin: v.optional(v.string()),
  },
  handler: async (ctx, a) => {
    const updated_at = new Date().toISOString();
    const found = await ctx.db
      .query("daily_plans")
      .withIndex("by_date", (q) => q.eq("date", a.date))
      .unique();
    if (found) {
      await ctx.db.patch(found._id, { ...a, updated_at });
      return found._id;
    }
    return ctx.db.insert("daily_plans", {
      plan_json: "",
      context: "",
      bento_hours: 0,
      bento_confirmed: false,
      ...a,
      updated_at,
    });
  },
});

/** Moves unfinished tasks due on or before `date` to the next day and counts the push. */
export const rollover = internalMutation({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    const to = addDays(date, 1);
    const moved: string[] = [];
    for (const t of await openTasks(ctx)) {
      if (t.due_date && t.due_date <= date) {
        await ctx.db.patch(t._id, { due_date: to, pushed_count: t.pushed_count + 1 });
        moved.push(t.title);
      }
    }
    return { moved };
  },
});

/** Closes out a day: what got done and how the plan's time split across areas. */
export const saveLog = internalMutation({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    const done = await ctx.db
      .query("tasks")
      .withIndex("by_completed", (q) => q.eq("completed_on", date))
      .collect();
    const plan = await ctx.db
      .query("daily_plans")
      .withIndex("by_date", (q) => q.eq("date", date))
      .unique();
    const minutes: Record<string, number> = {};
    if (plan?.plan_json) {
      const blocks = (JSON.parse(plan.plan_json).blocks ?? []) as { start: string; end: string; area: string }[];
      for (const b of blocks) {
        const m = toMin(b.end) - toMin(b.start);
        if (m > 0) minutes[b.area] = (minutes[b.area] ?? 0) + m;
      }
    }
    const doneByArea: Record<string, number> = {};
    for (const t of done) doneByArea[t.area] = (doneByArea[t.area] ?? 0) + 1;
    const row = {
      date,
      done_count: done.length,
      done_by_area: JSON.stringify(doneByArea),
      minutes_by_area: JSON.stringify(minutes),
      bento_hours: plan?.bento_hours ?? 0,
    };
    const found = await ctx.db
      .query("daily_log")
      .withIndex("by_date", (q) => q.eq("date", date))
      .unique();
    if (found) await ctx.db.patch(found._id, row);
    else await ctx.db.insert("daily_log", row);
    return {
      done: done.map((t) => ({ title: t.title, area: t.area })),
      planned_minutes_by_area: minutes,
      bento_hours: row.bento_hours,
    };
  },
});

export const week = internalQuery({
  args: { end: v.string() },
  handler: (ctx, { end }) => weekStats(ctx, end),
});

export const logCapture = internalMutation({
  args: { note: v.string(), source: v.string(), at: v.string() },
  handler: (ctx, a) => ctx.db.insert("captures", a),
});

export const setCaptureResult = internalMutation({
  args: { id: v.id("captures"), result: v.string(), summary: v.optional(v.string()) },
  handler: async (ctx, { id, result, summary }) => {
    await ctx.db.patch(id, summary ? { result, summary } : { result });
  },
});
