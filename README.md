# Secretary

Chris's personal secretary. Press the iPhone Action button and say anything: a reminder, a gift idea for a list, something that repeats, something you finished, or your BentoBox hours. Claude rewords it, tags it, and files it. Every morning at 6:15 a.m. it builds a time-blocked plan from your three Google calendars and your tasks; every night at 9 p.m. it writes a recap and rolls unfinished tasks forward. Fridays add a weekly review.

Everything runs on Convex. Nothing runs on your Mac.

## Run it locally

```bash
npm install
npx convex dev          # first time: log in and create a project called personal-secretary
```

Leave that running. In a second terminal, set the three required variables on the dev deployment:

```bash
npx convex env set APP_PASSCODE <a code you'll type to sign in>
npx convex env set ANTHROPIC_API_KEY <key from console.anthropic.com>
npx convex env set INBOX_KEY <a long random string for the iPhone Shortcut>
```

Then `npm run dev` and open the URL it prints. `npm run mock` previews the UI with sample data and no backend.

## iPhone Action button

1. Shortcuts app > + > name it **Capture**.
2. **Dictate Text** (Stop Listening: After Pause).
3. **Get Contents of URL**: `https://<your-deployment>.convex.site/inbox` (Settings page in the app shows the exact address), Method POST, Header `X-Capture-Key` = your `INBOX_KEY`, Request Body JSON with `note` = Dictated Text and `source` = `action-button`.
4. **Get Dictionary Value** `message` from Contents of URL, then **Show Notification** with it.
5. Settings > Action Button > Shortcut > **Capture**.

Point it at the dev deployment while testing, and switch the URL to production once deployed.

## Google Calendar (optional at first)

Without it, plans use tasks only and appointments you capture are kept as timed tasks.

1. Google Cloud Console: new project, enable the Google Calendar API.
2. OAuth consent screen: External, add your three accounts as test users, then **Publish app** to "In production" (test-mode refresh tokens expire after 7 days). Expect an "unverified app" warning when you sign in; that's normal for a personal app.
3. Create an OAuth client (Web application) with redirect URI `https://developers.google.com/oauthplayground`.
4. For each account: open the OAuth 2.0 Playground, gear icon > "Use your own OAuth credentials", authorize `https://www.googleapis.com/auth/calendar` signed in as that account, exchange the code, copy the refresh token.
5. Set the variables:

```bash
npx convex env set GOOGLE_CLIENT_ID <id>
npx convex env set GOOGLE_CLIENT_SECRET <secret>
npx convex env set GOOGLE_REFRESH_PERSONAL <token>
npx convex env set GOOGLE_REFRESH_BEYOND_BELIEF <token>
npx convex env set GOOGLE_REFRESH_BENTOBOX <token>
```

If BentoBox's Google Workspace blocks it, skip that token, share the BentoBox calendar into your personal account, and set `GOOGLE_CALENDARS_PERSONAL` to `primary,<bentobox calendar email>`.

## Deploy (GitHub to Netlify)

1. Push this folder to a new GitHub repo.
2. Netlify: import the repo. `netlify.toml` already sets the build (`npx convex deploy --cmd 'npm run build'`) and publish folder.
3. Convex dashboard > Settings > generate a **production deploy key**, and add it in Netlify as `CONVEX_DEPLOY_KEY`.
4. Set every variable above on production too (same commands with `--prod`).
5. Open the Netlify URL on your phone, sign in, Share > Add to Home Screen.

## How it's built

| File | Does |
| --- | --- |
| `convex/http.ts` | `POST /inbox` for the Shortcut |
| `convex/inbox.ts` | Sends a note to Claude (Haiku), files the items, writes calendar events, triggers a replan |
| `convex/planner.ts` | Morning plan and same-day replans (Sonnet) |
| `convex/evening.ts` | Day log, rollover, recap, Friday weekly review |
| `convex/crons.ts` | 6:15 a.m. and 9 p.m. New York, daylight saving handled |
| `convex/prompts.ts` | Every prompt, in one place |
| `convex/app.ts` | Everything the web app calls, passcode-checked |
| `convex/data.ts`, `lib.ts` | Internal reads and writes, dates, repeating tasks |
| `convex/google.ts`, `claude.ts` | API helpers |
| `src/` | The web app: Today, Tasks, Lists, Week, Notes, Settings |
