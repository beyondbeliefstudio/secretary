// Day plans: the 6:15 a.m. run, plans made the night before, and same-day revisions.
import { internalAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { claudeJson, SONNET } from "./claude";
import { eventsOn } from "./google";
import { addDays, dayName, nyNow } from "./lib";
import { PLAN_SCHEMA, PLANNER_SYSTEM, REVISING } from "./prompts";

/** Builds (or rebuilds) the plan for one day. */
async function buildPlan(ctx: ActionCtx, date: string): Promise<void> {
  const now = nyNow();
  const existing = await ctx.runQuery(internal.data.getPlan, { date });
  const day = await ctx.runQuery(internal.data.day, { date });
  const events = await eventsOn(date);
  const confirmed = !!existing?.bento_confirmed;
  const bento = confirmed ? (existing?.bento_hours ?? 0) : day.bento_default;
  const when =
    date === now.date
      ? `Today is ${dayName(date)}, ${date}. It is ${now.time} now; plan from now to the end of the day.`
      : `You are planning ${dayName(date)}, ${date}${date === addDays(now.date, 1) ? " (tomorrow)" : ""}. It is ${now.time} on ${dayName(now.date)} now, so plan that whole day from wake-up.`;
  const user = [
    when,
    `BENTOBOX FOCUS HOURS: ${bento} (${confirmed ? "confirmed by Chris" : "estimate from recent days"})`,
    `LEARNED RULES: ${JSON.stringify(day.rules)}`,
    `CALENDAR EVENTS (fixed): ${JSON.stringify(events)}`,
    `TASKS DUE THAT DAY OR OVERDUE: ${JSON.stringify(day.due)}`,
    `UNDATED HIGH-PRIORITY TASKS: ${JSON.stringify(day.undated_high)}`,
  ].join("\n\n");
  const system = PLANNER_SYSTEM.replace("{{BASE_SCHEDULE}}", day.base_schedule);
  const plan = await claudeJson<object>(SONNET, system, user, PLAN_SCHEMA);
  await ctx.runMutation(internal.data.savePlan, {
    date,
    plan_json: JSON.stringify(plan),
    context: user,
    bento_hours: bento,
    bento_confirmed: confirmed,
  });
}

/** Cron entry point. Keeps a plan Chris already made the night before. */
export const morning = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => {
    const now = nyNow();
    // The cron fires at two UTC times to cover daylight saving; only the 6 a.m. New York run proceeds.
    if (now.hour !== 6) return;
    const existing = await ctx.runQuery(internal.data.getPlan, { date: now.date });
    if (existing?.plan_json) return;
    await buildPlan(ctx, now.date);
  },
});

/** Builds a plan on demand for any day (defaults to today), replacing what's there. */
export const build = internalAction({
  args: { date: v.optional(v.string()) },
  handler: async (ctx, { date }): Promise<void> => {
    await buildPlan(ctx, date ?? nyNow().date);
  },
});

export const replan = internalAction({
  args: { message: v.string(), bento_hours: v.optional(v.number()), date: v.optional(v.string()) },
  handler: async (ctx, { message, bento_hours, date }): Promise<void> => {
    const now = nyNow();
    const target = date ?? now.date;
    if (bento_hours !== undefined) {
      await ctx.runMutation(internal.data.savePlan, { date: target, bento_hours, bento_confirmed: true });
    }
    const current = await ctx.runQuery(internal.data.getPlan, { date: target });
    if (!current?.plan_json) {
      // Nothing planned for that day yet (for example "bento 3h" at 6:00 a.m.): build it now instead.
      await buildPlan(ctx, target);
      return;
    }
    const day = await ctx.runQuery(internal.data.day, { date: target });
    const isToday = target === now.date;
    const user = [
      isToday
        ? `CURRENT TIME: ${now.time}`
        : `This plan is for ${dayName(target)}, ${target}. It is ${now.time} on ${dayName(now.date)} now, so the whole day can change.`,
      `BENTOBOX FOCUS HOURS: ${current.bento_hours} (${current.bento_confirmed ? "confirmed by Chris" : "estimate"})`,
      `LEARNED RULES: ${JSON.stringify(day.rules)}`,
      `TASKS DUE THAT DAY OR OVERDUE: ${JSON.stringify(day.due)}`,
      `CURRENT PLAN:\n${current.plan_json}`,
      `CHRIS'S CHANGE:\n${message}`,
    ].join("\n\n");
    const system = PLANNER_SYSTEM.replace("{{BASE_SCHEDULE}}", day.base_schedule) + "\n\n" + REVISING;
    const plan = await claudeJson<object>(SONNET, system, user, PLAN_SCHEMA);
    await ctx.runMutation(internal.data.savePlan, { date: target, plan_json: JSON.stringify(plan) });
  },
});
