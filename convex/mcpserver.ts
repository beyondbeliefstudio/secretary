// A small MCP server (Streamable HTTP, stateless, JSON responses) so Claude can read and change the list:
// in any Claude chat once it's added as a connector, and in the iPhone widget.
// Not registered as a function itself: http.ts routes /mcp/<MCP_SECRET> here.
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { addDays, isDate, nyNow } from "./lib";

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

const TOOLS = [
  {
    name: "get_today",
    title: "Today's tasks",
    description:
      "Chris's tasks for today in order (Top 3 first), what's already done today, and the day's one-line summary. Use date 'tomorrow' or YYYY-MM-DD for another day.",
    inputSchema: { type: "object", properties: { date: { type: "string", description: "today (default), tomorrow, or YYYY-MM-DD" } } },
    annotations: READ,
  },
  {
    name: "list_tasks",
    title: "List tasks",
    description: "Open tasks by view: today, tomorrow, upcoming (scheduled later), inbox (no date yet or no area), someday, or all. Optional area (name or key) and search text.",
    inputSchema: {
      type: "object",
      properties: {
        view: { type: "string", enum: ["today", "tomorrow", "upcoming", "anytime", "someday", "inbox", "all"] },
        area: { type: "string" },
        search: { type: "string" },
        limit: { type: "number", description: "default 30, max 100" },
      },
      required: ["view"],
    },
    annotations: READ,
  },
  {
    name: "get_lists",
    title: "Lists",
    description: "Open items on Chris's lists (gift ideas, groceries, things to buy). Optional list name to filter.",
    inputSchema: { type: "object", properties: { list: { type: "string" } } },
    annotations: READ,
  },
  {
    name: "get_notes",
    title: "Notes",
    description: "Facts Chris saved (sizes, codes, preferences). Optional search text.",
    inputSchema: { type: "object", properties: { search: { type: "string" } } },
    annotations: READ,
  },
  {
    name: "capture",
    title: "Add or change by note",
    description:
      "Send a note the way Chris would say it, and his secretary files it: new tasks, list items, notes, things he finished, or changes to existing tasks ('push the house stuff to Saturday'). Returns what was filed.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string" },
        type: { type: "string", enum: ["auto", "task", "today", "list", "note", "done"], description: "optional; auto by default" },
        list: { type: "string", description: "list name when type is list" },
      },
      required: ["text"],
    },
    annotations: WRITE,
  },
  {
    name: "complete_task",
    title: "Mark task done",
    description: "Mark one task done by its id.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    annotations: { ...WRITE, idempotentHint: true },
  },
  {
    name: "check_list_item",
    title: "Check off list item",
    description: "Check off one list item by its id.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    annotations: { ...WRITE, idempotentHint: true },
  },
  {
    name: "update_task",
    title: "Update a task",
    description: "Change one task. when: today, tomorrow, someday or YYYY-MM-DD (anytime clears the day and sends it to the inbox). due: YYYY-MM-DD. area: name or key. priority: high, normal or low. notes are appended.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        notes: { type: "string" },
        area: { type: "string" },
        when: { type: "string" },
        due: { type: "string" },
        priority: { type: "string", enum: ["high", "normal", "low"] },
      },
      required: ["id"],
    },
    annotations: WRITE,
  },
  {
    name: "plan_day",
    title: "Plan a day",
    description: "Have Claude choose and order the tasks for today or tomorrow, with a Top 3. Changes which day some tasks are scheduled for.",
    inputSchema: { type: "object", properties: { date: { type: "string", description: "today (default), tomorrow, or YYYY-MM-DD" } } },
    annotations: WRITE,
  },
];

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

const s = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);

function day(x: unknown, today: string) {
  if (x === "tomorrow") return addDays(today, 1);
  return isDate(x) ? x : today;
}

async function callTool(ctx: ActionCtx, name: string, args: Record<string, unknown>): Promise<unknown> {
  const today = nyNow().date;
  switch (name) {
    case "get_today":
      return ctx.runQuery(internal.connector.today, { date: day(args.date, today) });
    case "list_tasks":
      return ctx.runQuery(internal.connector.tasks, {
        view: s(args.view) ?? "today",
        ...(s(args.area) ? { area: s(args.area) } : {}),
        ...(s(args.search) ? { search: s(args.search) } : {}),
        today,
        limit: Math.min(100, Math.max(1, typeof args.limit === "number" ? args.limit : 30)),
      });
    case "get_lists":
      return ctx.runQuery(internal.connector.lists, s(args.list) ? { list: s(args.list) } : {});
    case "get_notes":
      return ctx.runQuery(internal.connector.notes, s(args.search) ? { search: s(args.search) } : {});
    case "capture": {
      const text = s(args.text);
      if (!text) throw new Error("text is required");
      const kind = s(args.type);
      return ctx.runAction(internal.inbox.handleText, {
        text,
        source: "claude",
        ...(kind && kind !== "auto" ? { kind } : {}),
        ...(s(args.list) ? { list: s(args.list) } : {}),
      });
    }
    case "complete_task":
      return ctx.runMutation(internal.connector.complete, { id: s(args.id) ?? "", today });
    case "check_list_item":
      return ctx.runMutation(internal.connector.checkItem, { id: s(args.id) ?? "", today });
    case "update_task":
      return ctx.runMutation(internal.connector.update, {
        id: s(args.id) ?? "",
        today,
        ...Object.fromEntries(["title", "notes", "area", "when", "due", "priority"].filter((k) => s(args[k])).map((k) => [k, s(args[k])])),
      });
    case "plan_day":
      return ctx.runAction(internal.planner.plan, { date: day(args.date, today) });
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

async function handle(ctx: ActionCtx, msg: Rpc): Promise<object | null> {
  const id = msg.id ?? null;
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  if (msg.method?.startsWith("notifications/")) return null;
  switch (msg.method) {
    case "initialize": {
      const asked = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "2025-06-18";
      return ok({
        protocolVersion: asked,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "Secretary", title: "Chris's Secretary", version: "2.0.0" },
        instructions:
          "Chris's personal to-do list. Read with get_today and list_tasks; add or change things in plain words with capture. Use ids from results for complete_task and update_task.",
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOLS });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const data = await callTool(ctx, name, args);
        return ok({
          content: [{ type: "text", text: JSON.stringify(data) }],
          structuredContent: data && typeof data === "object" && !Array.isArray(data) ? data : { result: data },
        });
      } catch (e) {
        return ok({ content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true });
      }
    }
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${msg.method}` } };
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function handleMcp(ctx: ActionCtx, req: Request): Promise<Response> {
  const secret = process.env.MCP_SECRET;
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  if (!secret || path !== `/mcp/${secret}`) return new Response("Not found", { status: 404 });
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handle(ctx, m as Rpc)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  if (!body || typeof body !== "object") return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } }, 400);
  const out = await handle(ctx, body as Rpc);
  return out ? json(out) : new Response(null, { status: 202 });
}
