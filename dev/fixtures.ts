// Sample data for `npm run mock`. Dates are generated relative to today so the preview always looks current.
const tz = "America/New_York";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
const add = (n: number) => {
  const d = new Date(today + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const iso = new Date().toISOString();

const task = (id: string, title: string, area: string, due: string | undefined, extra: Record<string, unknown> = {}) => ({
  _id: id,
  _creationTime: Date.now(),
  title,
  area,
  due_date: due,
  duration_minutes: 30,
  priority: "normal",
  notes: "",
  status: "open",
  pushed_count: 0,
  created_at: iso,
  ...extra,
});

export const fixtures = {
  tasks: [
    task("t1", "Follow up with Lambo's Garage Door", "beyond_belief", today, { priority: "high" }),
    task("t2", "Send outreach batch", "beyond_belief", today, { recurrence: { every: "week", weekdays: [1] }, duration_minutes: 60 }),
    task("t3", "Buy Christmas gift for Lauren", "family", add(1), { duration_minutes: 60 }),
    task("t4", "Apply to two design lead roles", "job_hunt", today, { duration_minutes: 45 }),
    task("t5", "Review Kim's homepage before handoff", "bentobox", today),
    task("t6", "Call the HVAC company about the upstairs vent", "house", add(-2), { pushed_count: 3 }),
    task("t7", "Update portfolio case study", "job_hunt", undefined, { priority: "high" }),
    task("t8", "Hang the hallway shelves", "house", add(5), { duration_minutes: 120 }),
    task("t9", "Book the kids' holiday photos", "family", add(3)),
  ],
  done: [
    task("d1", "Invoice for the October maintenance retainer", "beyond_belief", undefined, { status: "done", completed_on: today }),
  ],
  plan: {
    greeting: "Heavy BentoBox morning, then a clear evening for Beyond Belief outreach.",
    top3: [
      "Get the Lambo's follow-up out before 9",
      "Three hours of focused BentoBox design work",
      "Send this week's outreach batch",
    ],
    blocks: [
      { start: "07:00", end: "08:00", area: "family", title: "Breakfast with the family", fixed: false },
      { start: "08:00", end: "08:20", area: "beyond_belief", title: "Follow up with Lambo's Garage Door", task_id: "t1", fixed: false },
      { start: "08:30", end: "09:00", area: "personal", title: "Commute and coffee", fixed: false },
      { start: "09:00", end: "09:30", area: "bentobox", title: "Design team standup", fixed: true },
      { start: "09:30", end: "11:30", area: "bentobox", title: "BentoBox focus", fixed: false },
      { start: "11:30", end: "12:00", area: "bentobox", title: "Review Kim's homepage before handoff", task_id: "t5", fixed: false },
      { start: "12:00", end: "12:45", area: "personal", title: "Lunch", fixed: false },
      { start: "12:45", end: "13:45", area: "bentobox", title: "BentoBox focus", fixed: false },
      { start: "14:00", end: "14:45", area: "bentobox", title: "Customer call: menu page redesign", fixed: true },
      { start: "14:45", end: "17:30", area: "bentobox", title: "BentoBox flex", fixed: false },
      { start: "17:30", end: "20:00", area: "family", title: "Dinner, play time and bedtime", fixed: false },
      { start: "20:30", end: "21:15", area: "beyond_belief", title: "Send outreach batch", task_id: "t2", fixed: false },
      { start: "21:15", end: "21:45", area: "job_hunt", title: "Apply to two design lead roles", task_id: "t4", fixed: false },
    ],
    push: [{ title: "Call the HVAC company about the upstairs vent", task_id: "t6", suggest: "Wednesday lunch, or drop it" }],
    heads_up: [
      "The HVAC call has been pushed 3 times. Commit to Wednesday or drop it.",
      "Buy Lauren's Christmas gift is due tomorrow.",
    ],
    bento_note: "BentoBox focus set to 3h (estimate). Say 'bento 3h' to adjust.",
  },
  lists: [
    { _id: "l1", list: "Christmas gifts for Lauren", text: "Rain boots", area: "family", notes: "She mentioned the tall olive ones", status: "open", created_at: iso },
    { _id: "l2", list: "Christmas gifts for Lauren", text: "Cozy robe", area: "family", notes: "", status: "open", created_at: iso },
    { _id: "l3", list: "House supplies", text: "Furnace filters", area: "house", notes: "16x25x1", status: "open", created_at: iso },
    { _id: "l4", list: "House supplies", text: "Outdoor extension cord", area: "house", notes: "", status: "open", created_at: iso },
    { _id: "l5", list: "Christmas gifts for Lauren", text: "Candle set", area: "family", notes: "", status: "done", created_at: iso, completed_on: add(-3) },
  ],
  notes: [
    { _id: "n1", text: "Lauren's shoe size is 8", area: "family", created_at: iso },
    { _id: "n2", text: "Furnace filter size: 16x25x1", area: "house", created_at: iso },
  ],
  captures: [
    { _id: "c1", summary: "Reminder to buy Lauren's Christmas gift tomorrow, and rain boots added to her Christmas list.", note: "remind me tomorrow I need to buy a Christmas gift for Lauren and she said she wants rain boots put that on her Christmas list", source: "action-button", at: iso, result: "Filed: Buy Christmas gift for Lauren (Family, Tue), Rain boots on Christmas gifts for Lauren" },
    { _id: "c2", note: "finished the invoice for the October retainer", source: "web", at: iso, result: "Filed: Invoice for the October maintenance retainer marked done" },
  ],
  rules: [{ _id: "r1", rule: "Never schedule job hunt after 10 pm", active: true, added: add(-4) }],
  names: [{ _id: "k1", name: "Lambo's Garage Door", area: "beyond_belief", note: "prospect" }],
  base_schedule:
    "- Wake around 7:00. Breakfast with the family until 8:00.\n- BentoBox hours on weekdays: 9:00-17:30.\n- Beyond Belief work: 20:30-22:00 on weekdays.\n- Protected family time: 17:30-20:00.",
  week: {
    start: add(-6),
    end: today,
    done_count: 23,
    done_by_area: { bentobox: 9, beyond_belief: 6, family: 4, house: 2, job_hunt: 2 },
    done_titles: [],
    planned_minutes_by_area: { bentobox: 1260, family: 840, beyond_belief: 330, personal: 300, job_hunt: 150, house: 90 },
    bento_hours: 14.5,
    pushed: [{ title: "Call the HVAC company about the upstairs vent", area: "house", pushed_count: 3 }],
    days: [-6, -5, -4, -3, -2, -1].map((n, i) => ({ date: add(n), done_count: [2, 4, 5, 3, 6, 2][i], minutes_by_area: {} })),
  },
};
