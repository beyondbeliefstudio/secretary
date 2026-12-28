import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const recurrence = v.object({
  every: v.union(v.literal("day"), v.literal("week"), v.literal("month")),
  weekdays: v.optional(v.array(v.number())), // 1 = Monday ... 7 = Sunday
  monthday: v.optional(v.number()),
});

export const step = v.object({ text: v.string(), done: v.boolean() });
export const notify = v.object({
  timed: v.boolean(), // reminder before tasks with a time
  lead: v.number(), // minutes before
  nudge: v.boolean(), // evening "running out of day"
  nudge_at: v.string(), // HH:MM New York
  wrap: v.boolean(), // night "didn't get done"
  wrap_at: v.string(),
});

const status = v.union(v.literal("open"), v.literal("done"));

export default defineSchema({
  // Categories. Editable in Settings; Claude reads `about` to decide what goes where.
  areas: defineTable({
    key: v.string(),
    name: v.string(),
    color: v.string(),
    about: v.string(),
    order: v.number(),
  }).index("by_key", ["key"]),

  todos: defineTable({
    title: v.string(),
    notes: v.string(),
    area: v.string(),
    status,
    when: v.optional(v.string()), // the day to do it, YYYY-MM-DD (New York)
    when_by: v.optional(v.union(v.literal("chris"), v.literal("claude"))),
    someday: v.boolean(),
    inbox: v.boolean(), // Claude wasn't sure where it goes
    due: v.optional(v.string()), // deadline, YYYY-MM-DD
    due_time: v.optional(v.string()), // HH:MM, makes it an appointment
    estimate: v.number(), // minutes
    priority: v.union(v.literal("high"), v.literal("normal"), v.literal("low")),
    recurrence: v.optional(recurrence),
    steps: v.optional(v.array(step)),
    order: v.number(),
    focus: v.boolean(), // in today's Top 3
    pushed: v.number(), // times it rolled over to a new day
    created_at: v.string(),
    completed_on: v.optional(v.string()),
    // Claude's suggestion for an inbox task, shown as a question Chris can accept in one tap
    suggest: v.optional(
      v.object({
        question: v.string(),
        when: v.optional(v.string()),
        area: v.optional(v.string()),
        title: v.optional(v.string()),
      }),
    ),
  })
    .index("by_status_and_when", ["status", "when"])
    .index("by_completed_on", ["completed_on"]),

  list_items: defineTable({
    list: v.string(),
    text: v.string(),
    notes: v.string(),
    area: v.string(),
    status,
    created_at: v.string(),
    completed_on: v.optional(v.string()),
  }).index("by_status_and_list", ["status", "list"]),

  notes: defineTable({ text: v.string(), area: v.string(), pinned: v.boolean(), created_at: v.string() }),

  // Every capture as it came in, with Claude's summary of what it did
  captures: defineTable({
    text: v.string(),
    source: v.string(),
    at: v.string(),
    summary: v.optional(v.string()),
    result: v.optional(v.string()),
  }),

  names: defineTable({ name: v.string(), area: v.string(), note: v.optional(v.string()) }).index("by_name", ["name"]),

  rules: defineTable({ rule: v.string(), active: v.boolean(), added: v.string() }).index("by_active", ["active"]),

  day_plans: defineTable({
    date: v.string(),
    summary: v.string(),
    changes: v.array(v.string()),
    planned_at: v.string(),
  }).index("by_date", ["date"]),

  settings: defineTable({
    capacity: v.number(), // minutes of task work per weekday
    weekend_capacity: v.number(),
    about: v.string(), // what Claude should know about Chris's life
    notify: v.optional(notify),
  }),

  // ---------- Push notifications ----------
  push_subs: defineTable({
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
    device: v.string(),
    created_at: v.string(),
  }).index("by_endpoint", ["endpoint"]),
  // The app's own VAPID key pair, made the first time notifications are turned on
  push_keys: defineTable({ public_key: v.string(), private_key: v.string() }),
  // One row per notification sent, so nothing goes out twice
  push_sent: defineTable({ key: v.string(), at: v.string() }).index("by_key", ["key"]),
});
