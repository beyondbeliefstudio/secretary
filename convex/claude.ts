// Thin wrapper over the Claude Messages API. Needs ANTHROPIC_API_KEY on the deployment.
export const HAIKU = "claude-haiku-5-5"; // sorting notes: fast and cheap
export const SONNET = "claude-sonnet-5-5"; // plans and reviews

type Block = { type: string; text?: string; input?: unknown };

class ClaudeError extends Error {
  constructor(
    public status: number,
    public detail: string,
  ) {
    super(`Claude API ${status}: ${detail}`);
  }
}

async function call(body: Record<string, unknown>): Promise<Block[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY isn't set. Run: npx convex env set ANTHROPIC_API_KEY <key>");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const raw = await res.text();
    let detail = raw;
    try {
      detail = (JSON.parse(raw) as { error?: { message?: string } }).error?.message ?? raw;
    } catch {
      // not JSON; keep the raw text
    }
    throw new ClaudeError(res.status, detail);
  }
  const data = (await res.json()) as { content: Block[] };
  return data.content;
}

/** Pulls the first JSON object out of a text reply (with or without a code fence). */
function jsonFromText(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(candidate);
}

/**
 * Structured answer: Claude fills in a single tool whose input is the schema.
 * Some models refuse a forced tool choice; then it asks nicely and accepts JSON text as a fallback.
 */
export async function claudeJson<T>(model: string, system: string, user: string, schema: object): Promise<T> {
  const tools = [{ name: "respond", description: "Return the result in this exact structure.", input_schema: schema }];
  const messages = [{ role: "user", content: user }];
  let content: Block[];
  try {
    content = await call({ model, max_tokens: 8000, system, messages, tools, tool_choice: { type: "tool", name: "respond" } });
  } catch (e) {
    if (!(e instanceof ClaudeError) || e.status !== 400 || !/tool_choice/i.test(e.detail)) throw e;
    content = await call({
      model,
      max_tokens: 8000,
      system: `${system}\n\nAlways answer by calling the respond tool exactly once with the complete result.`,
      messages,
      tools,
    });
  }
  const block = content.find((c) => c.type === "tool_use");
  if (block) return block.input as T;
  const text = content
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n");
  try {
    return jsonFromText(text) as T;
  } catch {
    throw new Error("Claude didn't return a structured answer. Try again.");
  }
}

export async function claudeText(model: string, system: string, user: string): Promise<string> {
  const content = await call({ model, max_tokens: 1500, system, messages: [{ role: "user", content: user }] });
  return content
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n")
    .trim();
}
