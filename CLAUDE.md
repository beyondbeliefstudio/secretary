# Secretary (personal-secretary)

Single-user planning app for Chris. See README.md for setup.

- Stack: Vite + React 19 + TypeScript, Convex backend (no n8n), Netlify deploy from GitHub (`npx convex deploy --cmd 'npm run build'`).
- Auth: every public Convex function takes `key` and calls `assertKey` (convex/lib.ts) against `APP_PASSCODE`. Keep that on any new public function. The Shortcut endpoint checks `INBOX_KEY` in the `X-Capture-Key` header.
- Flow: note -> `inbox.handleNote` -> Claude Haiku returns typed items (task, event, list_item, done, note, name, rule, workload, replan) -> `data.apply` saves them. Events go to Google Calendar; workload/replan schedule `planner.replan`.
- Plans are structured JSON (`PLAN_SCHEMA` in prompts.ts) stored in `daily_plans.plan_json`; the Today page draws them as a timeline.
- Times are New York local everywhere (`nyNow`, `nyToUtc` in lib.ts). Crons fire at two UTC hours and the action checks the local hour.
- Claude calls use tool-forced JSON (`claudeJson` in claude.ts). Models: claude-haiku-5-5 for sorting, claude-sonnet-5-5 for plans and reviews.
- Copy rules: no em dashes anywhere in UI text or prompts. Callouts are tinted boxes with a label, never a colored vertical bar.
- `npm run mock` previews the UI with fixtures in dev/.

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->
