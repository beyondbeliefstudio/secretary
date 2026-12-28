// Small Claude helpers: break a task into steps, ask about inbox tasks.
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { claudeJson, HAIKU } from "./claude";
import { dayName, nyNow } from "./lib";
import { BREAKDOWN_SCHEMA, BREAKDOWN_SYSTEM, EDIT_SCHEMA, EDIT_SYSTEM, INBOX_SCHEMA, INBOX_SYSTEM } from "./prompts";
import { addDays } from "./lib";

export const breakdown = internalAction({
  args: { id: v.id("todos") },
  handler: async (ctx, { id }): Promise<string[]> => {
    const t = await ctx.runQuery(internal.data.getTodo, { id });
    if (!t) return [];
    const out = await claudeJson<{ steps: string[] }>(
      HAIKU,
      BREAKDOWN_SYSTEM,
      `TASK: ${t.title}\nNOTES: ${t.notes || "none"}\nSTEPS ALREADY DONE: ${JSON.stringify((t.steps ?? []).filter((s) => s.done).map((s) => s.text))}`,
      BREAKDOWN_SCHEMA,
    );
    const steps = (out.steps ?? []).filter((s) => typeof s === "string" && s.trim()).slice(0, 7);
    await ctx.runMutation(internal.data.setSteps, { id, steps });
    return steps;
  },
});

/** Claude looks at inbox tasks and asks one question about each, with a suggested day and area. */
export const suggestInbox = internalAction({
  args: { missingOnly: v.optional(v.boolean()) },
  handler: async (ctx, { missingOnly }): Promise<number> => {
    const now = nyNow();
    const items = await ctx.runQuery(internal.data.inboxTodos, { missingOnly: missingOnly ?? false });
    if (!items.length) return 0;
    const c = await ctx.runQuery(internal.data.context, { today: now.date });
    const loads = await ctx.runQuery(internal.data.dayLoads, { today: now.date });
    const out = await claudeJson<{ items: { id: string; question: string; area?: string | null; title?: string | null; when?: string | null }[] }>(
      HAIKU,
      INBOX_SYSTEM,
      [
        `TODAY: ${dayName(now.date)} ${now.date}`,
        `DAY LOADS (minutes already planned): ${JSON.stringify(Object.fromEntries(Object.entries(loads).map(([d, m]) => [`${dayName(d)} ${d}`, m])))}`,
        `AREAS: ${JSON.stringify(c.areas)}`,
        `KNOWN NAMES: ${JSON.stringify(c.names)}`,
        `RULES: ${JSON.stringify(c.rules)}`,
        c.about ? `ABOUT CHRIS: ${c.about}` : "",
        `INBOX: ${JSON.stringify(items)}`,
      ]
        .filter(Boolean)
        .join("\n"),
      INBOX_SCHEMA,
    );
    const clean = (out.items ?? [])
      .filter((i) => i && typeof i.id === "string" && typeof i.question === "string" && i.question.trim())
      .map((i) => ({
        id: i.id,
        question: i.question.trim(),
        ...(i.area ? { area: i.area } : {}),
        ...(i.title ? { title: i.title } : {}),
        ...(i.when ? { when: i.when } : {}),
      }));
    return await ctx.runMutation(internal.data.setSuggestions, { today: now.date, items: clean });
  },
});

/** Chris says how to change one task; Claude turns it into field changes. */
export const editTask = internalAction({
  args: { id: v.id("todos"), text: v.string() },
  handler: async (ctx, { id, text }): Promise<string> => {
    const t = await ctx.runQuery(internal.data.getTodo, { id });
    if (!t) return "That task is gone.";
    const now = nyNow();
    const c = await ctx.runQuery(internal.data.context, { today: now.date });
    const out = await claudeJson<Record<string, unknown> & { reply?: string }>(
      HAIKU,
      EDIT_SYSTEM,
      [
        `TODAY: ${dayName(now.date)} ${now.date}. Tomorrow is ${dayName(addDays(now.date, 1))} ${addDays(now.date, 1)}.`,
        `AREAS: ${JSON.stringify(c.areas)}`,
        `KNOWN NAMES: ${JSON.stringify(c.names)}`,
        `TASK: ${JSON.stringify({
          title: t.title,
          notes: t.notes.slice(0, 600),
          area: t.area,
          when: t.someday ? "someday" : t.when ?? null,
          due: t.due ?? null,
          due_time: t.due_time ?? null,
          estimate: t.estimate,
          priority: t.priority,
          top3: t.focus,
          recurrence: t.recurrence ?? null,
          steps: (t.steps ?? []).map((st) => `${st.done ? "[x]" : "[ ]"} ${st.text}`),
        })}`,
        "",
        "CHRIS SAYS:",
        text,
      ].join("\n"),
      EDIT_SCHEMA,
    );
    const said: string[] = await ctx.runMutation(internal.data.applyEdit, { id, today: now.date, edit: out });
    // Say what actually changed; Claude's own reply only when nothing did
    return said.length ? `Updated: ${said.join(", ")}` : out.reply?.trim() || "Nothing to change.";
  },
});
