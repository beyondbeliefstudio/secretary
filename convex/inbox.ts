// Captures: text or audio in, filed items out.
import { internalAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { claudeJson, HAIKU, SONNET } from "./claude";
import { addDays, dayName, nyNow } from "./lib";
import { SORTER_SCHEMA, SORTER_SYSTEM } from "./prompts";
import { transcribe } from "./transcribe";

const KINDS = ["task", "today", "list", "note", "done"];

export type Where = { today: number; upcoming: number; inbox: number; someday: number; lists: number; notes: number; other: number };
export type Proposal = Record<string, unknown> & { type: string; label: string };
type Sorted = { items: Proposal[]; summary: string; confirmation: string };

/** Asks Claude to sort a note. Nothing is saved here. */
export async function sortNote(ctx: ActionCtx, text: string, kind?: string, list?: string): Promise<Sorted & { titles: Record<string, string> }> {
  const now = nyNow();
  const c = await ctx.runQuery(internal.data.context, { today: now.date });
  const user = [
    `Current date and time: ${dayName(now.date)}, ${now.date} ${now.time} (America/New_York). Tomorrow is ${dayName(addDays(now.date, 1))} ${addDays(now.date, 1)}.`,
    `AREAS: ${JSON.stringify(c.areas)}`,
    `KNOWN NAMES: ${JSON.stringify(c.names)}`,
    `RULES: ${JSON.stringify(c.rules)}`,
    c.about ? `ABOUT CHRIS: ${c.about}` : "",
    `EXISTING LISTS: ${JSON.stringify(c.lists)}`,
    `OPEN TASKS: ${JSON.stringify(c.open_tasks)}`,
    `OPEN LIST ITEMS: ${JSON.stringify(c.open_list_items)}`,
    kind && KINDS.includes(kind) ? `CHRIS PICKED THE TYPE: ${kind}${kind === "list" && list ? `\nLIST: ${list}` : ""}` : "",
    "",
    "NOTE:",
    text,
  ]
    .filter((l) => l !== "")
    .join("\n");
  // Long brain dumps get the stronger model
  const model = text.length > 500 ? SONNET : HAIKU;
  const out = await claudeJson<Sorted>(model, SORTER_SYSTEM, user, SORTER_SCHEMA);
  const items = (out.items ?? []).filter((i) => i && typeof i.type === "string");
  return { items, summary: out.summary ?? "", confirmation: out.confirmation ?? "Got it.", titles: c.titles };
}

/** Plain-English label for one proposed item, used on the brain dump review screen. */
export function label(it: Proposal, titles: Record<string, string>): string {
  const target = typeof it.task_id === "string" ? titles[it.task_id] : undefined;
  switch (it.type) {
    case "done":
      return `Mark done: ${target ?? it.title}`;
    case "update":
      return `Change: ${target ?? it.title}`;
    case "drop":
      return `Remove: ${target ?? it.title}`;
    case "list_item":
      return `${it.list ?? "List"}: ${it.title}`;
    case "name":
      return `Remember: ${it.name}`;
    case "rule":
      return `Rule: ${it.rule ?? it.title}`;
    default:
      return String(it.title ?? "");
  }
}

export const handleText = internalAction({
  args: {
    text: v.string(),
    source: v.string(),
    kind: v.optional(v.string()),
    list: v.optional(v.string()),
    review: v.optional(v.boolean()),
  },
  handler: async (ctx, { text, source, kind, list, review }): Promise<{ message: string; summary: string; items?: Proposal[]; where?: Where; done?: string[] }> => {
    const sorted = await sortNote(ctx, text, kind, list);
    const proposals = sorted.items.map((it) => ({ ...it, label: label(it, sorted.titles) }));
    if (review) return { message: sorted.confirmation, summary: sorted.summary, items: proposals };

    const id = await ctx.runMutation(internal.data.logCapture, { text, source });
    const r: { done: string[]; where: Where } = await ctx.runMutation(internal.data.apply, { today: nyNow().date, items: sorted.items });
    await ctx.runMutation(internal.data.setCaptureResult, { id, result: sorted.confirmation, summary: sorted.summary });
    // New inbox tasks get Claude's questions right away
    if (r.where.inbox) await ctx.scheduler.runAfter(0, internal.assist.suggestInbox, { missingOnly: true });
    return { message: sorted.confirmation, summary: sorted.summary, where: r.where, done: r.done };
  },
});

export const handleAudio = internalAction({
  args: { audio: v.bytes(), mime: v.string(), source: v.string(), kind: v.optional(v.string()), list: v.optional(v.string()) },
  handler: async (ctx, a): Promise<{ message: string; text: string }> => {
    const c = await ctx.runQuery(internal.data.context, { today: nyNow().date });
    const text = await transcribe(a.audio, a.mime, [...c.areas.map((x) => x.name), ...c.names.map((n) => n.name)]);
    if (!text) return { message: "Didn't catch anything. Try again.", text: "" };
    const r: { message: string } = await ctx.runAction(internal.inbox.handleText, {
      text,
      source: a.source,
      ...(a.kind ? { kind: a.kind } : {}),
      ...(a.list ? { list: a.list } : {}),
    });
    return { message: r.message, text };
  },
});
