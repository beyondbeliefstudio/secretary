// Today's tasks from Secretary, with Done on each row.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);

{ const call = connector.call, json = t => { try { const x = typeof t === "string" ? JSON.parse(t) : t; return typeof x === "object" ? x : null; } catch {} }, inner = d => (d && Object.keys(d).join() === "result" ? json(d.result) : null); connector.call = async (tool, input) => { const r = await call(tool, input), d = inner(r.data) ?? json(r.text) ?? (r.text[0] === "{" ? json("[" + r.text.replace(/\}\s*\n\{/g, "},{") + "]") : null) ?? r.data; return { text: r.text, data: d?.result === null && Object.keys(d).length === 1 ? null : inner(d) ?? d }; }; }

const read = async (ctx, tool, input) => { const s = ctx.state; if (s.byTap && !ctx.isTap) return null; if (s.tapUntil > ctx.now) input = s.tapInput; try { const r = await connector.call(tool, input); if (s.tapInput && !s.tapUntil) s.byTap = s.tapInput = null; s.tapUntil = 0; return s.byTap && !r.text && !r.data ? null : r; } catch (e) { if (e.confirm) { s.tapUntil = ctx.now + 20000; s.tapInput = input; } else if (!e.message.endsWith("only in an action, after a tap")) throw e; s.byTap = true; return null; } };

const S = system({ ground: { light: "#A5DDFE", dark: "#012A3E" }, well: { light: "#7DCFFE", dark: "#003A54" }, ink: { light: "#012333", dark: "#E5F4FE" }, gray: { light: "#012333BF", dark: "#E5F4FEB8" }, accent: { light: "#024E6E", dark: "#85D2FE" }, muted: { light: "#012333B8", dark: "#E5F4FE9E" } });
const { ink, gray, t, second, hero, tile, round, main, quiet, box, root } = S;
const RED = { light: "#9B1C12", dark: "#FFB4A8" };
const EVERY = 30, LATE = (EVERY - 1) * 60000, KEEP = 24, LEFT = { maxWidth: "infinity", frameAlign: "leading" }, P = { privacy: true };
const APP = "https://personal-secretary.netlify.app/", app = kid => Link(APP, kid);
const str = v => (typeof v === "string" ? v.trim() : ""), safe = u => (/^https:\/\/personal-secretary\.netlify\.app\/#task\/[a-z0-9]+$/.test(u) ? String(u) : "");
const clock = hhmm => { const [h, m] = hhmm.split(":").map(Number); return ((h + 11) % 12 + 1) + ":" + String(m || 0).padStart(2, "0") + (h < 12 ? " am" : " pm"); };

// Another shape throws: an empty list would say "All done".
const shapeOf = d => { if (!d || typeof d !== "object" || !Array.isArray(d.tasks)) throw new Error("get_today gave another shape"); return d; };

widget = {
  layout: 2,
  initialState: { tasks: [], ahead: false, open: 0, done: 0, summary: "", finished: [], day: "", at: 0, armed: null, byTap: null, tapUntil: 0, tapInput: null },
  refreshMinutes: EVERY,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    const s = ctx.state, r = await read(ctx, "get_today", {});
    if (!r) return;
    const d = shapeOf(r.data);
    const tidy = list => list.filter(x => x && x.id).slice(0, KEEP).map(x => ({ id: String(x.id), title: str(x.title) || "Untitled", area: str(x.area), time: /^\d{2}:\d{2}$/.test(str(x.time)) ? str(x.time) : "", due: str(x.due), when: /^\d{4}-\d{2}-\d{2}$/.test(str(x.when)) ? str(x.when) : "", top: !!x.top3, high: x.priority === "high", open: safe(x.url) }));
    s.tasks = tidy(d.tasks);
    s.ahead = false;
    // Today is clear: show what's coming up instead of an empty card (one call per tap when reads need a tap)
    if (!s.tasks.length && !s.byTap) {
      const u = await read(ctx, "list_tasks", { view: "upcoming", limit: KEEP });
      if (u) { s.tasks = tidy(shapeOf(u.data).tasks); s.ahead = s.tasks.length > 0; }
    }
    s.open = typeof d.open_count === "number" ? d.open_count : s.tasks.length;
    s.done = typeof d.done_count === "number" ? d.done_count : 0;
    s.summary = str(d.summary).slice(0, 220);
    s.finished = (Array.isArray(d.done) ? d.done : []).filter(x => typeof x === "string").slice(0, 6).map(x => x.slice(0, 80));
    s.day = str(d.date);
    s.at = ctx.now;
  },
  timeline(ctx) { return [ctx.state.armed?.until, ctx.state.tapUntil, ctx.loadError && ctx.state.at + LATE + 1000, new Date(ctx.now).setHours(24, 0, 1)].filter(x => x > ctx.now).sort((x, y) => x - y).map(at => ({ at, state: { armed: null } })); },
  actions: {
    refresh(ctx) { ctx.isTap = true; return widget.load(ctx); },
    // The first call can send nothing and throw with confirm: true.
    async done(ctx, a) { const s = ctx.state;
      if (!s.tasks.some(x => x.id === a.id)) return;
      try { await connector.call("complete_task", { id: a.id }); } catch (e) { if (!e.confirm) throw e; s.armed = { id: a.id, until: ctx.now + 20000 }; return; }
      s.tasks = s.tasks.filter(x => x.id !== a.id); s.armed = null;
      if (!s.ahead) { s.open = Math.max(0, s.open - 1); s.done += 1; }
    },
  },
  lockScreen: {
    circular: ctx => { const s = ctx.state, all = s.open + s.done; return Gauge({ value: s.done, min: 0, max: Math.max(1, all), valueLabel: String(s.open), label: "Left", style: "circularCapacity" }); },
    rectangular: ctx => { const s = ctx.state, next = s.tasks[0];
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
        Text("Today", { font: 15, weight: "semibold", lineLimit: 1 }),
        Text(s.at ? (s.open ? count(s.open, "task") + " left" : s.ahead ? "All done · next up" : "All done") : "Not loaded", { font: 15, lineLimit: 1, minScale: 0.6 }),
        next ? Text(next.title, { font: 15, color: "secondary", lineLimit: 1, privacy: true }) : null); },
    inline: ctx => Text(ctx.state.at ? (ctx.state.open ? count(ctx.state.open, "task") + " left" : "All done") : "Tasks"),
  },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, s = ctx.state, list = s.tasks, small = f === "small", medium = f === "medium", xl = f === "extraLarge", wide = f === "extraWide";
    const dayWord = "Today", today = dayOf(ctx.now, ctx.timeZone);
    const tapOn = s.tapUntil > ctx.now;
    const again = o => round("arrow-clockwise", "Refresh", "refresh", {}, o), tapAgain = quiet("Tap again", "refresh", {}, { height: 32, font: 11, width: 84 });
    const age = s.byTap && s.at ? Text({ date: s.at, style: "relative", font: 13, color: gray, lineLimit: 1 }) : null;

    if (!list.length) {
      const [big, note, icon] = !s.at ? (s.byTap ? ["Load", "Your tasks", "list-checks"] : ctx.loadError ? ["No tasks now", "Not loaded", "cloud-slash"] : ["Opening", "One moment", "list-checks"])
        : ctx.loadError && ctx.now - s.at > LATE ? ["No tasks now", "Not loaded", "cloud-slash"] : [s.done ? count(s.done, "task") + " done" : "Nothing yet", s.done ? "All done " + dayWord.toLowerCase() : "Clear " + dayWord.toLowerCase(), "check-circle"];
      return VStack({ ...root, align: "leading", spacing: 2 },
        HStack({ align: "top", maxWidth: "infinity" }, small && tapOn ? null : tile(icon), Spacer(), s.byTap && !s.at ? null : tapOn ? tapAgain : again({ frameAlign: "topTrailing" })),
        Spacer(),
        s.byTap && !s.at ? main(tapOn ? "Tap again" : "Load", "refresh", {}, { maxWidth: "infinity" }) : hero(note, big, small ? 17 : 28));
    }

    const lateness = x => { const n = x.due ? dayOf(x.due, ctx.timeZone) - today : NaN; return isNaN(n) ? 0 : n; };
    // Days ahead read as "Tomorrow", "Sat" or "Jan 6"
    const dayLabel = w => { const d = dayOf(w, ctx.timeZone), n = d - today; if (isNaN(n)) return ""; const at = new Date(d * DAY); return n === 1 ? "Tomorrow" : formatOf("en-US", n < 7 ? { weekday: "short", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" }).format(at); };
    const meta = x => (s.ahead ? [dayLabel(x.when), x.time ? clock(x.time) : ""].filter(Boolean).join(" ") : x.time ? clock(x.time) : lateness(x) < 0 ? "Late" : x.top ? "Top 3" : x.high ? "High priority" : "");
    const late = x => lateness(x) < 0 && !x.time;
    const armed = x => s.armed?.id === x.id && s.armed.until > ctx.now;
    // Small type everywhere, as asked: titles 10, details 9, headings 11
    const TT = 10, MT = 9, HD = 11, NM = 12;
    // A small checkbox with its word: tap it and the task leaves the list
    const box2 = x => { const on = armed(x); return Button({ action: "done", args: { id: x.id } }, HStack({ spacing: 4, width: 58, height: 32, padding: { leading: 6, trailing: 6 } },
      Icon(on ? "check-circle" : "circle", { label: on ? "Tap again to mark done" : "Mark done", font: 11, style: on ? "fill" : undefined, color: on ? S.accent : gray }), t(on ? "Sure?" : "Done", MT, "semibold", { color: on ? S.accent : gray, fixedSize: true }))); };
    const title = (x, o) => t(x.title, TT, "semibold", { ...P, lineLimit: 2, textAlign: "leading", ...LEFT, ...o });
    const line = x => { const m = meta(x);
      return HStack({ spacing: 3, ...LEFT }, x.area ? [second(x.area, MT, { ...P }), m ? second("·", MT, { fixedSize: true }) : null] : null, m ? second(m, MT, { ...P, fixedSize: true, color: late(x) ? RED : gray, weight: late(x) || x.top ? "semibold" : "regular" }) : null); };
    const link = x => (x.open ? kid => Link(x.open, kid) : kid => kid);
    const words = (x, height) => link(x)(VStack({ align: "leading", spacing: 3, height, ...LEFT }, title(x), line(x)));
    // The button at the bottom that opens the app's home screen
    const openApp = (o = {}) => app(HStack({ spacing: 4, height: 32, padding: { horizontal: 10 }, background: ink, clip: "capsule", fixedSize: true, ...o },
      Icon("arrow-square-out", { font: 11, color: S.ground }), t("Open App", TT, "semibold", { color: S.ground, fixedSize: true })));
    const named = f === "large" || xl || wide;
    const room = ctx.height - 64 - (named && !wide ? 40 : 0) - (xl ? 40 : 0) - (small || wide ? 0 : 40);
    const per = small || medium ? 1 : Math.max(4, Math.floor(room / 48)), h = Math.floor(room / per);
    const row = x => small
      ? VStack({ align: "leading", spacing: 3, height: h, ...LEFT }, title(x, { lineLimit: 3, padding: { trailing: 4 } }), second(meta(x) || x.area || dayWord, MT, { ...P, ...LEFT, color: late(x) ? RED : gray }), Spacer({ minLength: 0 }),
          HStack({ maxWidth: "infinity", margin: { leading: -4 } }, box2(x), Spacer({ minLength: 0 })))
      : HStack({ spacing: 8, align: "center", height: h }, words(x, h), box2(x));
    const n = s.open, total = s.open + s.done;
    const head = t(s.ahead ? (small ? "Up next" : medium ? "Today done · up next" : "All done today · up next") : small ? n + " left" : medium ? "Secretary · " + n + " tasks left" : count(n, "task") + " left" + (xl ? "" : ", " + s.done + " done"), HD, "semibold", { contentTransition: "numericText", accentable: true, ...LEFT });
    const label = app(VStack({ height: 32, ...LEFT }, xl ? t("Up next", HD, "semibold", LEFT) : head));
    const pages = List({ id: "tasks", spacing: 0, padding: { leading: 4 } }, Header({ height: 32, padding: { trailing: tapOn || (small && !s.byTap) ? 0 : 36 } }, tapOn ? HStack({ spacing: 8, maxWidth: "infinity" }, small ? null : label, tapAgain) : label), list.map(row));
    const all = ZStack({ align: "topTrailing", ...FULL }, pages, tapOn || (small && !s.byTap) ? null : again({ width: 36, padding: { trailing: 4 }, frameAlign: "trailing" }));
    const bar = W => ZStack({ align: "leading", width: W, height: 6, clip: "capsule" }, Capsule({ fill: { color: ink, opacity: 0.15 } }), Rectangle({ fill: S.accent, width: total ? Math.max(s.done ? 6 : 0, (s.done / total) * W) : 0 }));
    // The name of the widget, so it is plain what this is
    const name = app(HStack({ spacing: 5, height: 32, padding: { horizontal: 4 }, ...LEFT }, Icon("list-checks", { font: 13, color: S.accent }), t("Personal Secretary", NM, "semibold", { color: S.accent })));
    // The motif: a slim bar of the day, done over all
    const topLine = app(VStack({ align: "leading", spacing: 6, height: 32, padding: { horizontal: 4 }, ...LEFT },
      HStack({ spacing: 4, maxWidth: "infinity" }, t(s.ahead ? "All done today" : count(n, "task") + " left today", HD, "semibold", { contentTransition: "numericText", accentable: true }), Spacer({ minLength: 0 }), second(s.done + " of " + total + " done", HD, { ...P, fixedSize: true })),
      bar(ctx.width > 400 ? 323 : 294)));
    const foot = HStack({ height: 32, maxWidth: "infinity", padding: { leading: 4 } }, openApp(), Spacer({ minLength: 0 }));
    if (wide) return HStack({ ...root, padding: 0, spacing: 24, align: "top" },
      VStack({ align: "leading", spacing: 8, maxWidth: "infinity", maxHeight: "infinity" }, name, topLine,
        app(VStack({ align: "leading", spacing: 6, padding: { horizontal: 4, top: 4 }, ...LEFT }, t("Today so far", HD, "semibold"), HStack({ spacing: 5, ...LEFT }, Array.from({ length: Math.min(total, 14) }, (_, i) => Circle({ fill: i < s.done ? S.accent : { color: ink, opacity: 0.2 }, width: 12, height: 12 }))), second(total > 14 ? "Each dot is a task, first 14 shown" : "Each dot is a task, filled when done", MT))),
        Spacer({ minLength: 0 }), foot),
      VStack({ maxWidth: "infinity", maxHeight: "infinity" }, all));
    return VStack({ ...root, padding: 0, spacing: 8 }, named ? name : null, xl ? topLine : null, all, small ? null : foot);
  },
};
