// What to notify about, and when. The cron calls tick every 5 minutes; webpush.ts does the sending.
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { DEFAULT_NOTIFY, getSettings, nyNow, openTodos } from "./lib";

export async function getNotify(ctx: QueryCtx) {
  const s = await getSettings(ctx);
  return { ...DEFAULT_NOTIFY, ...("notify" in s && s.notify ? s.notify : {}) };
}

const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};
const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const quote = (s: string) => `"${s.length > 60 ? s.slice(0, 57) + "..." : s}"`;

export const keys = internalQuery({ args: {}, handler: (ctx) => ctx.db.query("push_keys").first() });

export const saveKeys = internalMutation({
  args: { public_key: v.string(), private_key: v.string() },
  handler: async (ctx, a): Promise<string> => {
    const have = await ctx.db.query("push_keys").first();
    if (have) return have.public_key; // two devices raced: keep the first pair
    await ctx.db.insert("push_keys", a);
    return a.public_key;
  },
});

export const subs = internalQuery({ args: {}, handler: (ctx) => ctx.db.query("push_subs").take(20) });

export const dropSub = internalMutation({ args: { id: v.id("push_subs") }, handler: (ctx, { id }) => ctx.db.delete(id) });

type Msg = { key: string; title: string; body: string; url: string; tag: string };

/** The notifications that are due right now and haven't gone out yet. */
export const due = internalQuery({
  args: {},
  handler: async (ctx): Promise<Msg[]> => {
    if (!(await ctx.db.query("push_subs").first())) return [];
    const n = await getNotify(ctx);
    const now = nyNow();
    const at = mins(now.time);
    const date = now.date;
    const open = (await openTodos(ctx)).filter((t) => !t.someday);
    const out: Msg[] = [];

    // Before anything with a time today
    if (n.timed) {
      for (const t of open) {
        if (!t.due_time || (t.when !== date && t.due !== date)) continue;
        const left = mins(t.due_time) - at;
        if (left < 0 || left > n.lead) continue;
        out.push({
          key: `timed:${t._id}:${date}:${t.due_time}`,
          title: `${clock(t.due_time)} · ${t.title}`,
          body: left <= 1 ? "Starting now." : `In ${left} minutes.`,
          url: `/#task/${t._id}`,
          tag: `timed-${t._id}`,
        });
      }
    }

    const today = open.filter((t) => t.when && t.when <= date);

    // Evening: the one thing worth finishing
    if (n.nudge && at >= mins(n.nudge_at) && at < mins(n.nudge_at) + 60) {
      const pressing = today
        .filter((t) => (t.due && t.due <= date) || t.focus || t.priority === "high")
        .sort((a, b) => Number(!!b.due && b.due <= date) - Number(!!a.due && a.due <= date) || Number(b.focus) - Number(a.focus) || a.order - b.order);
      if (pressing.length) {
        const more = pressing.length - 1;
        out.push({
          key: `nudge:${date}`,
          title: "Running out of day",
          body: `Try to get ${quote(pressing[0].title)} done before tonight.${more ? ` ${more} more ${more === 1 ? "is" : "are"} due today.` : ""}`,
          url: `/#task/${pressing[0]._id}`,
          tag: "nudge",
        });
      }
    }

    // Night: what didn't get done, with a way to move it
    if (n.wrap && at >= mins(n.wrap_at) && at < mins(n.wrap_at) + 60 && today.length) {
      const names = today.slice(0, 3).map((t) => t.title);
      const rest = today.length - names.length;
      out.push({
        key: `wrap:${date}`,
        title: `${today.length} ${today.length === 1 ? "thing" : "things"} didn't get done`,
        body: `${names.join(", ")}${rest ? ` and ${rest} more` : ""}. Tap to move ${today.length === 1 ? "it" : "them"}.`,
        url: "/#review",
        tag: "wrap",
      });
    }

    const fresh: Msg[] = [];
    for (const m of out) {
      const sent = await ctx.db
        .query("push_sent")
        .withIndex("by_key", (q) => q.eq("key", m.key))
        .first();
      if (!sent) fresh.push(m);
    }
    return fresh;
  },
});

/** Claims a notification before sending, so two ticks can't both send it. */
export const claim = internalMutation({
  args: { key: v.string() },
  handler: async (ctx, { key }): Promise<boolean> => {
    const sent = await ctx.db
      .query("push_sent")
      .withIndex("by_key", (q) => q.eq("key", key))
      .first();
    if (sent) return false;
    await ctx.db.insert("push_sent", { key, at: new Date().toISOString() });
    // Keep the log small
    const old = await ctx.db.query("push_sent").order("asc").take(50);
    const cutoff = Date.now() - 14 * 86400000;
    for (const o of old) if (Date.parse(o.at) < cutoff) await ctx.db.delete(o._id);
    return true;
  },
});

export const tick = internalAction({
  args: {},
  handler: async (ctx) => {
    const msgs = await ctx.runQuery(internal.notify.due, {});
    for (const m of msgs) {
      if (!(await ctx.runMutation(internal.notify.claim, { key: m.key }))) continue;
      await ctx.runAction(internal.webpush.deliver, { title: m.title, body: m.body, url: m.url, tag: m.tag });
    }
  },
});
