# Secretary

Chris's AI to-do list. Everything on your mind goes in by voice or text; Claude files it into the right area, list or note, and plans each day as a ranked list with a Top 3.

## What it does

- **Capture:** the iPhone Action button (records until you tap stop, then transcribes), the app's capture box and mic, a **Brain dump** that Claude splits into many items for you to approve, and a Claude connector so any Claude chat can add or change things.
- **Voice edits:** "push the house stuff to Saturday", "the Lambo's follow-up is done", "delete the HVAC call".
- **Views:** Inbox (unsorted), Today, Upcoming, Anytime (no day), Someday, Logbook, Areas, Lists, Notes.
- **Planning:** every morning at 6 Claude fills Today from what's overdue, due soon and important, sized to your daily capacity (Settings), and picks a Top 3. Unfinished tasks roll to the next day at 3 a.m. and count how often they moved.
- **Tasks:** do date vs deadline, time, size, priority, repeat, steps (with "Break it down"), notes.

## Setup

```bash
npm install
npx convex dev                       # leave running
npx convex env set APP_PASSCODE <your sign-in code>
npx convex env set ANTHROPIC_API_KEY <key>
npx convex env set INBOX_KEY <long random string>          # the Shortcut's key
npx convex env set MCP_SECRET <another long random string> # the Claude connector address
npx convex env set OPENAI_API_KEY <key>                    # or ELEVENLABS_API_KEY, for transcription
npm run dev:frontend
```

Repeat the `env set` lines with `--prod` for production. `npm run mock` previews the UI with sample data.

## iPhone Action button (audio)

Shortcut: **Record Audio** (Start Recording: Immediately, Finish Recording: On Tap) → **Get Contents of URL**: the audio address from Settings, Method POST, header `X-Capture-Key` = your `INBOX_KEY`, Request Body **File** = Recorded Audio → **Get Dictionary Value** `message` → **Show Notification**. Add `?kind=list&list=Groceries` (or `kind=today`, `task`, `note`, `done`) to the URL for a dedicated button.

## Claude connector

In Claude: Settings > Connectors > Add custom connector. Name it **Secretary** and paste the connector address from the app's Settings page. Tools: get_today, list_tasks, get_lists, get_notes, capture, complete_task, check_list_item, update_task, plan_day. Read tools are marked read-only, so the iPhone widget can load them without a tap.

## Files

| File | Does |
| --- | --- |
| `convex/schema.ts` | Tables: areas, todos, list_items, notes, captures, names, rules, day_plans, settings |
| `convex/inbox.ts` | Sorting a note (text or audio) into filed items |
| `convex/planner.ts` | Planning a day, the 6 a.m. plan and 3 a.m. rollover |
| `convex/assist.ts` | Break it down, sort the inbox |
| `convex/prompts.ts` | Every prompt |
| `convex/app.ts` | The web app's API (passcode-checked) |
| `convex/mcpserver.ts`, `connector.ts` | The Claude connector |
| `convex/http.ts` | `/inbox`, `/inbox/audio`, `/mcp/<secret>` |
| `convex/transcribe.ts` | OpenAI or ElevenLabs speech to text |
| `src/` | The web app |
