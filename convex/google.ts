// Google Calendar over plain HTTPS with per-account refresh tokens (no Google SDK needed).
// Env vars: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_<ACCOUNT> for each
// account you connect (PERSONAL, BEYOND_BELIEF, BENTOBOX). Optional GOOGLE_CALENDARS_<ACCOUNT>
// is a comma list of calendar IDs to read (default "primary"), for example a BentoBox
// calendar shared into the personal account. Accounts without a token are skipped.
import { addDays, nyToUtc } from "./lib";

export type Account = "personal" | "beyond_belief" | "bentobox";
const ACCOUNTS: Account[] = ["personal", "beyond_belief", "bentobox"];

export type CalEvent = {
  start: string;
  end: string;
  allDay: boolean;
  title: string;
  calendar: Account;
  location: string;
};

const env = (name: string) => process.env[name];

async function accessToken(account: Account): Promise<string | null> {
  const refresh = env(`GOOGLE_REFRESH_${account.toUpperCase()}`);
  const id = env("GOOGLE_CLIENT_ID");
  const secret = env("GOOGLE_CLIENT_SECRET");
  if (!refresh || !id || !secret) return null;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: id,
      client_secret: secret,
      refresh_token: refresh,
      grant_type: "refresh_token",
    }).toString(),
  });
  if (!res.ok) {
    console.error(`Google token for ${account} failed: ${res.status} ${await res.text()}`);
    return null;
  }
  return ((await res.json()) as { access_token: string }).access_token;
}

type GEvent = {
  status?: string;
  summary?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
};

/** Every event on a New York calendar day across the connected accounts, sorted by start. */
export async function eventsOn(date: string): Promise<CalEvent[]> {
  const timeMin = new Date(nyToUtc(date)).toISOString();
  const timeMax = new Date(nyToUtc(addDays(date, 1))).toISOString();
  const out: CalEvent[] = [];
  for (const account of ACCOUNTS) {
    const token = await accessToken(account);
    if (!token) continue;
    const calendars = (env(`GOOGLE_CALENDARS_${account.toUpperCase()}`) ?? "primary")
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    for (const cal of calendars) {
      const params = new URLSearchParams({
        timeMin,
        timeMax,
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "100",
      });
      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal)}/events?${params}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (!res.ok) {
        console.error(`Calendar ${account}/${cal} failed: ${res.status} ${await res.text()}`);
        continue;
      }
      const data = (await res.json()) as { items?: GEvent[] };
      for (const e of data.items ?? []) {
        if (e.status === "cancelled") continue;
        out.push({
          start: e.start?.dateTime ?? e.start?.date ?? "",
          end: e.end?.dateTime ?? e.end?.date ?? "",
          allDay: !e.start?.dateTime,
          title: e.summary ?? "(busy)",
          calendar: account,
          location: e.location ?? "",
        });
      }
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** Creates an event. Returns false when the account isn't connected or Google refuses. */
export async function createEvent(
  account: Account,
  ev: { title: string; notes: string; date: string; time: string; minutes: number },
): Promise<boolean> {
  const token = await accessToken(account);
  if (!token) return false;
  const start = nyToUtc(ev.date, ev.time);
  const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      summary: ev.title,
      description: ev.notes,
      start: { dateTime: new Date(start).toISOString() },
      end: { dateTime: new Date(start + ev.minutes * 60000).toISOString() },
    }),
  });
  if (!res.ok) console.error(`Create event on ${account} failed: ${res.status} ${await res.text()}`);
  return res.ok;
}
