// Fills a day with the right tasks, in order, with a Top 3.
import { internalAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { claudeJson, SONNET } from "./claude";
import { addDays, dayName, nyNow } from "./lib";
import { PLANNER_SCHEMA, PLANNER_SYSTEM } from "./prompts";

type Plan = { today: string[]; top3: string[]; defer: { id: string; to: string }[]; summary: string; changes: string[] };

export async function planDay(ctx: ActionCtx, date: string): Promise<{ summary: string; count: number }> {
  const now = nyNow();
  if (date === now.date) await ctx.runMutation(internal.data.rollover, { today: now.date });
  const input = await ctx.runQuery(internal.data.planInputs, { date });
  if (!input.tasks.length) {
    const summary = "Nothing on the list for this day yet. Add a few things and plan again.";
    await ctx.runMutation(internal.data.applyPlan, { date, today: [], top3: [], defer: [], summary, changes: [] });
    return { summary, count: 0 };
  }
  const user = [
    `PLANNING: ${dayName(date)}, ${date}${date === addDays(now.date, 1) ? " (tomorrow)" : date === now.date ? ` (today; it is ${now.time} now)` : ""}.`,
    `CAPACITY: ${input.capacity} minutes of task work.`,
    input.about ? `ABOUT CHRIS: ${input.about}` : "",
    `RULES: ${JSON.stringify(input.rules)}`,
    `AREAS: ${JSON.stringify(input.areas)}`,
    `OPEN TASKS (when = the day it is scheduled; none = not scheduled yet): ${JSON.stringify(input.tasks)}`,
    `ALREADY ON LATER DAYS (context only): ${JSON.stringify(input.later)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  const plan = await claudeJson<Plan>(SONNET, PLANNER_SYSTEM, user, PLANNER_SCHEMA);
  const ids = new Set(input.tasks.map((t) => t.id as string));
  const keep = (xs: unknown) => (Array.isArray(xs) ? xs.filter((x): x is string => typeof x === "string" && ids.has(x)) : []);
  await ctx.runMutation(internal.data.applyPlan, {
    date,
    today: keep(plan.today),
    top3: keep(plan.top3).slice(0, 3),
    defer: (Array.isArray(plan.defer) ? plan.defer : [])
      .filter((d) => d && typeof d.id === "string" && ids.has(d.id) && typeof d.to === "string")
      .map((d) => ({ id: d.id, to: d.to })),
    summary: typeof plan.summary === "string" ? plan.summary : "",
    changes: Array.isArray(plan.changes) ? plan.changes.filter((x) => typeof x === "string").slice(0, 8) : [],
  });
  return { summary: plan.summary, count: keep(plan.today).length };
}

export const plan = internalAction({
  args: { date: v.string() },
  handler: (ctx, { date }) => planDay(ctx, date),
});

/** Cron, 6 a.m. New York: plan today unless Chris already did. */
export const morning = internalAction({
  args: {},
  handler: async (ctx): Promise<null> => {
    const now = nyNow();
    if (now.hour !== 6) return null; // the cron fires at two UTC hours to cover daylight saving
    await ctx.runMutation(internal.data.rollover, { today: now.date });
    if (await ctx.runQuery(internal.data.hasPlan, { date: now.date })) return null;
    await planDay(ctx, now.date);
    return null;
  },
});

/** Cron, 3 a.m. New York. */
export const overnight = internalAction({
  args: {},
  handler: async (ctx): Promise<null> => {
    const now = nyNow();
    if (now.hour !== 3) return null;
    await ctx.runMutation(internal.data.rollover, { today: now.date });
    return null;
  },
});
