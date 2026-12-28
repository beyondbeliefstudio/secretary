import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { handleMcp } from "./mcpserver";

const http = httpRouter();

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

const authorized = (req: Request) => {
  const key = process.env.INBOX_KEY;
  return !!key && req.headers.get("X-Capture-Key") === key;
};

// The iPhone Shortcut (text): { "note": "...", "source": "action-button", "kind"?: "...", "list"?: "..." }
http.route({
  path: "/inbox",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    if (!authorized(req)) return json({ message: "Not authorized." }, 401);
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json({ message: "Send JSON with a note field." }, 400);
    }
    const b = (body ?? {}) as Record<string, unknown>;
    const note = typeof b.note === "string" ? b.note.trim() : "";
    if (!note) return json({ message: "Didn't catch anything. Try again." });
    try {
      const r: { message: string } = await ctx.runAction(internal.inbox.handleText, {
        text: note,
        source: typeof b.source === "string" ? b.source : "action-button",
        ...(typeof b.kind === "string" ? { kind: b.kind } : {}),
        ...(typeof b.list === "string" ? { list: b.list } : {}),
      });
      return json({ message: r.message });
    } catch (e) {
      console.error(e);
      return json({ message: "Couldn't file that one. Try again in a moment." });
    }
  }),
});

// The iPhone Shortcut (audio): the recording as the request body; ?kind=&list= optional
http.route({
  path: "/inbox/audio",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    if (!authorized(req)) return json({ message: "Not authorized." }, 401);
    const audio = await req.arrayBuffer();
    if (audio.byteLength < 1000) return json({ message: "Didn't catch anything. Try again." });
    const url = new URL(req.url);
    try {
      const r: { message: string } = await ctx.runAction(internal.inbox.handleAudio, {
        audio,
        mime: req.headers.get("Content-Type") ?? "audio/mp4",
        source: "action-button",
        ...(url.searchParams.get("kind") ? { kind: url.searchParams.get("kind")! } : {}),
        ...(url.searchParams.get("list") ? { list: url.searchParams.get("list")! } : {}),
      });
      return json({ message: r.message });
    } catch (e) {
      console.error(e);
      return json({ message: e instanceof Error && e.message.includes("transcription key") ? "Transcription isn't set up yet." : "Couldn't file that one. Try again." });
    }
  }),
});

// Claude connector
for (const method of ["GET", "POST", "DELETE"] as const) {
  http.route({ pathPrefix: "/mcp/", method, handler: httpAction(handleMcp) });
}

export default http;
