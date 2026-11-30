import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const recurrence = v.object({
  every: v.union(v.literal("day"), v.literal("week"), v.literal("month")),
  weekdays: v.optional(v.array(v.number())), // 1 = Monday ... 7 = Sunday
  monthday: v.optional(v.number()),
});

const status = v.union(v.literal("open"), v.literal("done"));

export default defineSchema({
  tasks: defineTable({
    title: v.string(),
    area: v.string(),
    due_date: v.optional(v.string()), // YYYY-MM-DD, New York time
    due_time: v.optional(v.string()), // HH:MM, 24h
    duration_minutes: v.number(),
    priority: v.string(), // high | normal | low
    notes: v.string(),
    recurrence: v.optional(recurrence),
    status,
    pushed_count: v.number(),
    created_at: v.string(),
    completed_on: v.optional(v.string()),
  })
    .index("by_status", ["status", "due_date"])
    .index("by_completed", ["completed_on"]),

  list_items: defineTable({
    list: v.string(),
    text: v.string(),
    area: v.string(),
    notes: v.string(),
    status,
    created_at: v.string(),
    completed_on: v.optional(v.string()),
  }).index("by_status", ["status", "list"]),

  notes: defineTable({ text: v.string(), area: v.string(), created_at: v.string() }),

  // Every raw note exactly as dictated, kept for debugging and history
  captures: defineTable({
    note: v.string(),
    source: v.string(),
    at: v.string(),
    summary: v.optional(v.string()),
    result: v.optional(v.string()),
  }),

  known_names: defineTable({
    name: v.string(),
    area: v.string(),
    note: v.optional(v.string()),
  }).index("by_name", ["name"]),

  standing_rules: defineTable({
    rule: v.string(),
    active: v.boolean(),
    added: v.string(),
  }).index("by_active", ["active"]),

  daily_plans: defineTable({
    date: v.string(),
    plan_json: v.string(),
    context: v.string(),
    bento_hours: v.number(),
    bento_confirmed: v.boolean(),
    recap: v.optional(v.string()),
    weekly: v.optional(v.string()),
    checkin: v.optional(v.string()), // JSON { answers, summary } from the planning check-in
    updated_at: v.optional(v.string()),
  }).index("by_date", ["date"]),

  daily_log: defineTable({
    date: v.string(),
    done_count: v.number(),
    done_by_area: v.string(), // JSON { area: count }
    minutes_by_area: v.string(), // JSON { area: planned minutes }
    bento_hours: v.number(),
  }).index("by_date", ["date"]),

  // Single row: the base schedule the planner works from, editable in Settings
  settings: defineTable({ base_schedule: v.string() }),
});
