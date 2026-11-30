// 9 p.m. New York: log the day, roll unfinished tasks to tomorrow, write the recap.
// Fridays also get a weekly review.
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { claudeText, HAIKU, SONNET } from "./claude";
import { eventsOn } from "./google";
import { addDays, dayName, nyNow, weekday } from "./lib";
import { SHUTDOWN_SYSTEM, WEEKLY_SYSTEM } from "./prompts";

export const evening = internalAction({
  args: { force: v.optional(v.boolean()), weekly: v.optional(v.boolean()) },
  handler: async (ctx, { force, weekly }): Promise<void> => {
    const now = nyNow();
    if (!force && now.hour !== 21) return;
    const tomorrow = addDays(now.date, 1);

    const log = await ctx.runMutation(internal.data.saveLog, { date: now.date });
    const roll = await ctx.runMutation(internal.data.rollover, { date: now.date });
    const next = await ctx.runQuery(internal.data.day, { date: tomorrow });
    const events = await eventsOn(tomorrow);

    const user = [
      `Today: ${dayName(now.date)}, ${now.date}`,
      `DONE: ${JSON.stringify(log.done)}`,
      `MOVED TO TOMORROW: ${JSON.stringify(roll.moved)}`,
      `PLANNED MINUTES BY AREA: ${JSON.stringify(log.planned_minutes_by_area)}`,
      `TOMORROW'S EVENTS: ${JSON.stringify(events)}`,
      `TOMORROW'S TASKS: ${JSON.stringify(next.due)}`,
      `LEARNED RULES: ${JSON.stringify(next.rules)}`,
    ].join("\n");
    const recap = await claudeText(HAIKU, SHUTDOWN_SYSTEM, user);
    await ctx.runMutation(internal.data.savePlan, { date: now.date, recap });

    if (weekday(now.date) === 5 || weekly) {
      const week = await ctx.runQuery(internal.data.week, { end: now.date });
      const review = await claudeText(
        SONNET,
        WEEKLY_SYSTEM,
        `LAST 7 DAYS: ${JSON.stringify(week)}\nLEARNED RULES: ${JSON.stringify(next.rules)}`,
      );
      await ctx.runMutation(internal.data.savePlan, { date: now.date, weekly: review });
    }
  },
});
