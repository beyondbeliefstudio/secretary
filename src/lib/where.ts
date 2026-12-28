// Turns "where things went" counts into one plain line and the page worth opening.
export type Where = { today: number; upcoming: number; inbox: number; someday: number; lists: number; notes: number; other: number };

export function whereText(w: Where | null | undefined): { text: string; route: string | null } {
  if (!w) return { text: "", route: null };
  const parts: string[] = [];
  if (w.today) parts.push(`${w.today} for today`);
  if (w.upcoming) parts.push(`${w.upcoming} upcoming`);
  if (w.inbox) parts.push(`${w.inbox} in Inbox`);
  if (w.someday) parts.push(`${w.someday} someday`);
  if (w.lists) parts.push(`${w.lists} on lists`);
  if (w.notes) parts.push(`${w.notes} ${w.notes === 1 ? "note" : "notes"}`);
  const route = w.inbox ? "inbox" : w.upcoming && !w.today ? "upcoming" : w.today ? "today" : w.lists ? "lists" : w.notes ? "notes" : null;
  return { text: parts.join(", "), route };
}

export const routeLabel: Record<string, string> = { inbox: "Open Inbox", upcoming: "See Upcoming", today: "See Today", lists: "See lists", notes: "See notes" };
