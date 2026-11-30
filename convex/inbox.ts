// The inbox: every note from the Action button or the app's message box lands here.
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { claudeJson, HAIKU } from "./claude";
import { createEvent } from "./google";
import { addDays, dayName, nyNow } from "./lib";
import { SORTER_SCHEMA, SORTER_SYSTEM } from "./prompts";

type Item = {
  type: string;
  title: string | null;
  area: string | null;
  due_date?: string | null;
  due_time?: string | null;
  duration_minutes?: number | null;
  priority?: string | null;
  notes?: string | null;
  hours?: number | null;
  [key: string]: unknown;
};

const KINDS = ["task", "reminder", "note", "list", "event", "done"];

export const handleNote = internalAction({
  args: { note: v.string(), source: v.string(), kind: v.optional(v.string()), list: v.optional(v.string()) },
  handler: async (ctx, { note, source, kind, list }): Promise<string> => {
    const now = nyNow();
    const captureId = await ctx.runMutation(internal.data.logCapture, {
      note,
      source,
      at: new Date().toISOString(),
    });
    const c = await ctx.runQuery(internal.data.context, {});
    const user = [
      `Current date and time: ${dayName(now.date)}, ${now.date} ${now.time} (America/New_York)`,
      "",
      `KNOWN NAMES: ${JSON.stringify(c.known_names)}`,
      `EXISTING LISTS: ${JSON.stringify(c.lists)}`,
      `OPEN TASKS: ${JSON.stringify(c.open_tasks)}`,
      `OPEN LIST ITEMS: ${JSON.stringify(c.open_list_items)}`,
      `ACTIVE RULES: ${JSON.stringify(c.rules)}`,
      ...(kind && KINDS.includes(kind)
        ? ["", `CHRIS PICKED THE TYPE: ${kind}${kind === "list" && list ? `\nLIST: ${list}` : ""}`]
        : []),
      "",
      "NOTE:",
      note,
    ].join("\n");

    const out = await claudeJson<{ items: Item[]; summary?: string; confirmation: string }>(HAIKU, SORTER_SYSTEM, user, SORTER_SCHEMA);

    // Appointments go to Google Calendar. If the calendar isn't connected yet, keep them as timed tasks.
    const items: Item[] = [];
    let calendarMissed = false;
    for (const it of out.items ?? []) {
      if (it.type !== "event") {
        items.push(it);
        continue;
      }
      const placed =
        !!it.due_date &&
        !!it.due_time &&
        (await createEvent(it.area === "beyond_belief" ? "beyond_belief" : "personal", {
          title: it.title ?? "Event",
          notes: it.notes ?? "",
          date: it.due_date,
          time: it.due_time,
          minutes: it.duration_minutes ?? 60,
        }));
      if (!placed) {
        items.push({ ...it, type: "task", priority: it.priority ?? "high" });
        calendarMissed = true;
      }
    }
    await ctx.runMutation(internal.data.apply, { today: now.date, items });

    // Plan changes, grouped by the day they're for (today or tomorrow)
    const changed: string[] = [];
    for (const which of ["today", "tomorrow"] as const) {
      const forDay = (i: Item) => (i.plan_day === "tomorrow" ? "tomorrow" : "today") === which;
      const workload = items.find((i) => i.type === "workload" && typeof i.hours === "number" && forDay(i));
      const replans = items.filter((i) => i.type === "replan" && forDay(i));
      if (!workload && !replans.length) continue;
      const parts: string[] = [];
      if (workload) parts.push(`BentoBox focus that day is ${workload.hours} hours, confirmed by Chris.`);
      for (const r of replans) parts.push(`${r.title ?? ""}${r.notes ? `: ${r.notes}` : ""}`);
      const date = which === "today" ? now.date : addDays(now.date, 1);
      await ctx.scheduler.runAfter(
        0,
        internal.planner.replan,
        workload
          ? { message: parts.join(" "), bento_hours: workload.hours as number, date }
          : { message: parts.join(" "), date },
      );
      changed.push(which);
    }

    let message = out.confirmation || "Got it.";
    if (calendarMissed) message += " (Saved the appointment as a task; Google Calendar isn't connected.)";
    if (changed.length) message += ` Updating ${changed.map((d) => `${d}'s`).join(" and ")} plan.`;
    await ctx.runMutation(internal.data.setCaptureResult, {
      id: captureId,
      result: message,
      ...(out.summary ? { summary: out.summary } : {}),
    });
    return message;
  },
});
