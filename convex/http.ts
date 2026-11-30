import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

// The iPhone Shortcut posts here: { "note": "...", "source": "action-button" }
// with header X-Capture-Key: <INBOX_KEY>. The reply's "message" is shown as a notification.
http.route({
  path: "/inbox",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const key = process.env.INBOX_KEY;
    if (!key || req.headers.get("X-Capture-Key") !== key) return json({ message: "Not authorized." }, 401);
    let body: { note?: string; source?: string; kind?: string; list?: string } = {};
    try {
      body = await req.json();
    } catch {
      return json({ message: "Send JSON with a note field." }, 400);
    }
    const note = body.note?.trim();
    if (!note) return json({ message: "Didn't catch anything. Try again." });
    try {
      const message: string = await ctx.runAction(internal.inbox.handleNote, {
        note,
        source: body.source || "action-button",
        ...(body.kind ? { kind: body.kind } : {}),
        ...(body.list ? { list: body.list } : {}),
      });
      return json({ message });
    } catch (e) {
      console.error(e);
      return json({ message: "Saved your note, but sorting failed. It's kept in captures." });
    }
  }),
});

export default http;
