// Sample data for `npm run mock`. Dates are relative to today so the preview always looks current.
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
const add = (n: number) => {
  const d = new Date(today + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const iso = new Date().toISOString();
let n = 0;

const todo = (title: string, area: string, extra: Record<string, unknown> = {}) => ({
  _id: `t${++n}`,
  _creationTime: Date.now() - n * 1000,
  title,
  notes: "",
  area,
  status: "open",
  someday: false,
  inbox: false,
  estimate: 30,
  priority: "normal",
  order: n,
  focus: false,
  pushed: 0,
  created_at: iso,
  ...extra,
});

export const fixtures = {
  areas: [
    { _id: "a1", key: "bentobox", name: "BentoBox", color: "#5146e5", about: "Day job", order: 0 },
    { _id: "a2", key: "beyond_belief", name: "Beyond Belief", color: "#059669", about: "Freelance studio", order: 1 },
    { _id: "a3", key: "job_hunt", name: "Job hunt", color: "#ea580c", about: "Finding a new job", order: 2 },
    { _id: "a4", key: "house", name: "House", color: "#b45309", about: "The house", order: 3 },
    { _id: "a5", key: "family", name: "Family", color: "#db2777", about: "Lauren and the kids", order: 4 },
    { _id: "a6", key: "personal", name: "Personal", color: "#52525b", about: "Just me", order: 5 },
  ],
  todos: [
    todo("Send Lambo's Garage Door the homepage revisions", "beyond_belief", { when: today, focus: true, priority: "high", due: today, estimate: 60, steps: [{ text: "Export new hero", done: true }, { text: "Write change notes", done: false }, { text: "Email Tony", done: false }] }),
    todo("Interview with Northwind for design lead", "job_hunt", { when: today, focus: true, due: today, due_time: "13:30", estimate: 60 }),
    todo("Finish the Duda feature comparison deck", "bentobox", { when: today, focus: true, estimate: 120, notes: "Slides 4 to 9 still need screenshots" }),
    todo("Call the HVAC company about the upstairs vent", "house", { when: today, pushed: 3, estimate: 15 }),
    todo("Order Rory's golf lesson package", "family", { when: today, estimate: 15 }),
    todo("Review Kim's homepage before handoff", "bentobox", { when: today, estimate: 30 }),
    todo("Buy Christmas gift for Lauren", "family", { when: add(1), estimate: 60, priority: "high" }),
    todo("Send outreach batch to 10 turf companies", "beyond_belief", { when: add(1), recurrence: { every: "week", weekdays: [1] }, estimate: 60 }),
    todo("Update portfolio case study for CartIQ", "job_hunt", { when: add(2), estimate: 120 }),
    todo("Pay the water bill", "house", { due: add(4), estimate: 5 }),
    todo("Hang the hallway shelves", "house", { when: add(5), estimate: 120 }),
    todo("Pick up dry cleaning", "personal", { when: add(1), estimate: 15 }),
    todo("Prep Monday standup notes", "bentobox", { when: add(2), estimate: 15 }),
    todo("Book the dentist cleaning", "family", { when: add(9), estimate: 15 }),
    todo("Book family photos", "family", { estimate: 15 }),
    todo("Draft Beyond Belief pricing page", "beyond_belief", { estimate: 60 }),
    todo("Research Bambu Lab P2S filament", "personal", { someday: true, estimate: 30 }),
    todo("Learn to make a proper old fashioned", "personal", { someday: true }),
    todo("Look into that thing Mike mentioned", "inbox", { inbox: true, estimate: 15, suggest: { question: "Which Mike is this, and is it for BentoBox? I'd say tomorrow.", when: add(1), area: "bentobox" } }),
    todo("Renew the car registration", "personal", { estimate: 15, suggest: { question: "Do this Thursday under Personal?", when: add(3) } }),
    todo("Plan Juniper's birthday party", "family", { estimate: 60 }),
    todo("Check if the warranty covers the dishwasher", "inbox", { inbox: true, estimate: 15 }),
  ],
  done: [todo("Invoice the October maintenance retainer", "beyond_belief", { status: "done", completed_on: today, when: today })],
  lists: [
    { _id: "l1", list: "Christmas gifts for Lauren", text: "Rain boots", notes: "The tall olive ones", area: "family", status: "open", created_at: iso },
    { _id: "l2", list: "Christmas gifts for Lauren", text: "Cozy robe", notes: "", area: "family", status: "open", created_at: iso },
    { _id: "l3", list: "Groceries", text: "Coffee beans", notes: "", area: "family", status: "open", created_at: iso },
    { _id: "l4", list: "Groceries", text: "Lemons", notes: "", area: "family", status: "open", created_at: iso },
    { _id: "l5", list: "Groceries", text: "Rye whiskey", notes: "", area: "personal", status: "open", created_at: iso },
    { _id: "l6", list: "House supplies", text: "Furnace filters", notes: "16x25x1", area: "house", status: "open", created_at: iso },
  ],
  listsDone: [{ _id: "l7", list: "Christmas gifts for Lauren", text: "Candle set", notes: "", area: "family", status: "done", created_at: iso, completed_on: add(-2) }],
  notes: [
    { _id: "n1", text: "Lauren's shoe size is 8", area: "family", pinned: true, created_at: iso },
    { _id: "n2", text: "Furnace filter size is 16x25x1", area: "house", pinned: false, created_at: iso },
    { _id: "n3", text: "Tony at Lambo's prefers texts over email", area: "beyond_belief", pinned: false, created_at: iso },
  ],
  captures: [
    { _id: "c1", text: "remind me tomorrow I need to buy a christmas gift for lauren and she wants rain boots put that on her list", source: "action-button", at: iso, summary: "Reminder to buy Lauren's gift tomorrow, plus rain boots on her Christmas list.", result: "Added: Buy Christmas gift for Lauren (Family, Tue)" },
  ],
  todayPlan: {
    _id: "p1",
    date: today,
    summary: "Interview at 1:30 is the anchor. Get the Lambo's revisions out this morning and keep the deck moving after.",
    changes: ["Moved hallway shelves to Saturday", "Pulled the HVAC call into today, it's been pushed 3 times"],
    planned_at: iso,
  },
  settings: {
    capacity: 180,
    weekend_capacity: 180,
    about: "Work 8 to 4:30. Family time after. Beyond Belief once the kids are down.",
    rules: [{ _id: "r1", rule: "Gift shopping goes under Family", active: true, added: today }],
    names: [{ _id: "k1", name: "Lambo's Garage Door", area: "beyond_belief" }],
    transcription: true,
    inboxUrl: "https://example.convex.site/inbox",
    audioUrl: "https://example.convex.site/inbox/audio",
    connectorUrl: "https://example.convex.site/mcp/••••••",
  },
};
