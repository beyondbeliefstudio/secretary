# Secretary (personal-secretary), v2

AI to-do app for Chris. See README.md for setup.

- Stack: Vite + React 19 + TypeScript, Convex backend, Netlify deploys from GitHub (`npx convex deploy --cmd 'npm run build'`).
- Auth: every public function in convex/app.ts takes `key` and calls `assertKey` (APP_PASSCODE). HTTP: `/inbox*` checks `X-Capture-Key` (INBOX_KEY); the MCP endpoint lives at `/mcp/<MCP_SECRET>`.
- Core model: `todos` with `when` (do date) separate from `due` (deadline), `someday`, `inbox` (unsorted), `focus` (Top 3), `order`, `pushed`. Views are derived client-side in src/lib/store.tsx `views()`.
- Claude: sorter (convex/inbox.ts, Haiku; Sonnet for long dumps) returns typed items (task, list_item, note, done, update, drop, name, rule) applied by data.apply. Planner (convex/planner.ts, Sonnet) returns today/top3/defer. Tool-forced JSON in claude.ts.
- Times are New York local (lib.ts nyNow). Crons fire at two UTC hours and check the local hour.
- Areas are data (areas table, seeded with defaults); colors and "about" text are editable in Settings and fed to Claude.
- UI rules: no em dashes in copy or prompts; callouts are tinted boxes, never a colored side bar; Inter, neutral surfaces, one indigo accent.
- `npm run mock` previews with dev/fixtures.ts.
