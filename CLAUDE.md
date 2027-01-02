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

## Working with Chris

- For every UI change, show phone-size screenshots (390x844, dark) for him to approve before moving on. Run `npm run mock` and screenshot the mock, not the live app.
- He batches changes and commits/pushes himself (GitHub, then Netlify deploys). Don't commit unless he asks; tell him when a batch is ready.
- Before handing off, typecheck both sides: `npx tsc -p convex --noEmit` and `npx tsc -p . --noEmit`.
- `convex/_generated/api.d.ts` must list every convex module. `npx convex dev` regenerates it; if you add a module without running that, add the import and entry by hand or the Netlify build fails (this happened with notify/webpush).
- Never put keys, passcodes or the MCP address in code or in the widget. The VAPID private key lives only in the Convex DB. Passcode is the Convex env var APP_PASSCODE.

## Current behavior worth knowing

- Sorting: errands ("go food shopping at Aldi") are today tasks, not list items. Lists are only for things. "Today/tonight/after work" means today. Anything without a day goes to Inbox, where Claude writes a short question (`suggest` field); Inbox cards show only the question plus Edit and X.
- No Anytime view. Upcoming is Tomorrow, the day after, then Everything else by date, grouped by area.
- When vs Due: When is the day he'll work on it (drives Today/Upcoming); Due is the deadline. Setting a due date sets When to match unless When is already earlier. The UI warns if When is after Due. data.ts editPatch and new-task creation follow the same rule.
- The + box can edit existing tasks (steps, Top 3, repeat) and shows a result card listing where things went ("Today: X", "Changed: ..."). Task editor has a floating "Tell Claude" box for text edits (he dictates with Wispr Flow).
- Push notifications: web push with VAPID, no npm package (convex/webpush.ts, "use node"). convex/notify.ts cron every 5 min: timed reminders, evening nudge (default 19:00), wrap-up at 22:00 linking to `#review`. Settings has the toggles. iPhone needs Add to Home Screen.
- Visual style: small type on phones, neutral checkboxes, only area tags carry color (boxed), titles vertically centered on the checkbox.

## iPhone widget

- Source in `widget/` (widget.js, widget.json). It's a Claude iPhone widget artifact (slug 76021d8e-482a-4e05-8029-1441e1eeefa3) that reads the Secretary connector (get_today, list_tasks, complete_task). Republishing needs the Claude app's widget tooling, not this repo.
- Title "Personal Secretary", compact 9 to 12pt type, tiny checkbox to complete, Open App button, and when today is empty it shows upcoming tasks ("All done today · up next").
