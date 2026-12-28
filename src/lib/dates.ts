const TZ = "America/New_York";

/** Today as YYYY-MM-DD in New York time. */
export const localDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

export function nowHour(d = new Date()) {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(d)) % 24;
}

export const addDays = (date: string, n: number) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const asDate = (date: string) => new Date(date + "T12:00:00Z");
/** 1 = Monday ... 7 = Sunday */
export const weekday = (date: string) => ((asDate(date).getUTCDay() + 6) % 7) + 1;

export const longDate = (date: string) =>
  asDate(date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
export const shortDate = (date: string) =>
  asDate(date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const dayShort = (date: string) => asDate(date).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
export const dayLong = (date: string) => asDate(date).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });

export const daysBetween = (a: string, b: string) => Math.round((asDate(b).getTime() - asDate(a).getTime()) / 86400000);

/** "Today", "Tomorrow", "Fri", "Jan 4" */
export function friendlyDay(date: string, today: string) {
  const d = daysBetween(today, date);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  if (d > 1 && d < 7) return dayShort(date);
  return shortDate(date);
}

/** The quick picks for rescheduling */
export function quickDays(today: string) {
  const wd = weekday(today);
  const weekend = wd < 6 ? addDays(today, 6 - wd) : wd === 6 ? addDays(today, 1) : addDays(today, 6);
  const nextWeek = addDays(today, 8 - wd);
  return { today, tomorrow: addDays(today, 1), weekend, nextWeek };
}

/** "14:00" -> "2:00 pm" */
export function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

export const minutes = (m: number) => (m >= 60 ? `${Math.round((m / 60) * 10) / 10}h` : `${m}m`);
