const TZ = "America/New_York";

/** Today as YYYY-MM-DD in New York time. */
export const localDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

/** Minutes since midnight, New York time. */
export function nowMinutes(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d)
    .reduce<Record<string, string>>((acc, p) => ((acc[p.type] = p.value), acc), {});
  return (Number(parts.hour) % 24) * 60 + Number(parts.minute);
}

export const addDays = (date: string, n: number) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const asDate = (date: string) => new Date(date + "T12:00:00Z");

export const longDate = (date: string) =>
  asDate(date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

export const shortDate = (date: string) =>
  asDate(date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export const weekdayShort = (date: string) =>
  asDate(date).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

/** "09:30" -> "9:30", "13:00" -> "1:00" */
export function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m || 0).padStart(2, "0")}`;
}

export const meridiem = (hhmm: string) => (Number(hhmm.split(":")[0]) < 12 ? "a.m." : "p.m.");

/** Friendly due label relative to today. */
export function dueLabel(due: string | null | undefined, today: string): { text: string; tone: "late" | "today" | "soon" | "later" | "none" } {
  if (!due) return { text: "No date", tone: "none" };
  if (due < today) return { text: due === addDays(today, -1) ? "Yesterday" : shortDate(due), tone: "late" };
  if (due === today) return { text: "Today", tone: "today" };
  if (due === addDays(today, 1)) return { text: "Tomorrow", tone: "soon" };
  return { text: shortDate(due), tone: "later" };
}

export const hours = (minutes: number) => {
  const h = minutes / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
};
