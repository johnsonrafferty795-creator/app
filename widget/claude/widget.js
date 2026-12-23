// Gym days this month as a percentage, days eaten clean, and the last 8 weeks of both.
// Everything is logged by the buttons on the widget itself: no backup file, nothing to refresh.
// SEED: past days from a PPL backup, by day: { "2026-12-01": "gc" }. g gym, r rest day, c ate clean,
// ? gym not known, ! eating not known: such a day is left out of that percentage, not counted as missed.
const SEED = {};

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
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const daysInMonth = (year, month) => partsOf(dayAt(year, month + 1, 0)).n;
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const share = (part, whole) => (!(whole > 0) || !(part > 0) ? 0 : part >= whole ? 100 : Math.min(Math.max(Math.round(part / whole * 100), 1), 99));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const GROUND = "#101215", INK = "#E8EEF7", CLEAN = "#98A6B8", TRACK = "#E8EEF72E", WELL = "#262A30";
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });

const seeded = Object.fromEntries(Object.entries(SEED).map(([k, v]) => [dayOf(k), v]));
const logOf = ctx => ({ ...seeded, ...ctx.state.log });
const has = (log, day, mark) => (log[day] ?? "").includes(mark);

// Rest days are left out, today counts only once it is logged, and days before the first log are unknown, not missed.
function stats(ctx) {
  const today = dayOf(ctx.now, ctx.timeZone), { year, month } = partsOf(today), log = logOf(ctx);
  const known = Object.keys(log).filter(k => log[k]).map(Number);
  const from = Math.max(dayAt(year, month, 1), known.length ? Math.min(...known) : today);
  let gym = 0, planned = 0, clean = 0, days = 0;
  for (let d = from; d <= today; d++) {
    if (has(log, d, "g")) { gym++; planned++; } else if (!has(log, d, "r") && !has(log, d, "?") && d < today) planned++;
    if (has(log, d, "c")) { clean++; days++; } else if (!has(log, d, "!") && d < today) days++;
  }
  const monday = weekOf(today, 1)[0];
  const weeks = [7, 6, 5, 4, 3, 2, 1, 0].map(i => {
    const week = daysFrom(monday - 7 * i, 7).filter(d => d <= today);
    return { n: partsOf(monday - 7 * i).n, now: i === 0, gym: week.filter(d => has(log, d, "g")).length, clean: week.filter(d => has(log, d, "c")).length };
  });
  const mon = sayDay(today, ctx.locale, { month: "short" });
  return { today, year, month, log, weeks, gym, planned, clean, days, mon,
    hero: planned ? share(gym, planned) + "%" : has(log, today, "r") ? "Rest" : "Day 1",
    gymLine: planned ? "Gym " + gym + " of " + planned + " in " + mon : "Gym days in " + mon,
    cleanLine: days ? share(clean, days) + "% ate clean" : "Ate clean, day 1" };
}
const backOf = ctx => (ctx.state.backUntil > ctx.now ? 1 : 0);

// 2 equal columns a week, a block a day. Each column is 1 dashed line.
function chart(s, W, H, col) {
  const gap = H > 80 ? 3 : 1.5, sq = (H - gap * 6) / 7, slot = W / 8, inner = 2;
  const x = (i, j) => (i * slot + slot / 2 + (j ? 1 : -1) * (col + inner) / 2) / W;
  const lines = (pick, j) => s.weeks.flatMap((w, i) => (pick(w) ? [["M", x(i, j), 1], ["L", x(i, j), 1 - (pick(w) * (sq + gap) - gap) / H]] : []));
  const part = (d, stroke, o) => (d.length ? Path({ d, width: W, height: H, stroke, lineWidth: col, lineCap: "butt", dash: [sq, gap], ...o }) : null);
  return ZStack({ width: W, height: H, label: "Last 8 weeks, gym and ate clean" },
    part([...lines(() => 7, 0), ...lines(() => 7, 1)], TRACK), part(lines(w => w.gym, 0), INK, { accentable: true }), part(lines(w => w.clean, 1), CLEAN));
}
const weekLabels = s => HStack({ spacing: 0, maxWidth: "infinity" }, s.weeks.map(w => t(w.n, 13, w.now ? "semibold" : "regular", { color: w.now ? INK : CLEAN, maxWidth: "infinity" })));

const logButton = (ctx, s, back, mark, word, label, height) => {
  const on = has(s.log, s.today - back, mark);
  return Button({ action: "log", args: { mark, on: !on, back }, maxWidth: "infinity" },
    t(word, 15, "semibold", { color: on ? GROUND : INK, label: label + (back ? " yesterday, " : " today, ") + (on ? "done" : "not done"), height, maxWidth: "infinity", ...(on ? { background: INK } : { border: { color: "#E8EEF766", width: 2 } }), cornerRadius: 10 }));
};
const buttons = (ctx, s, height) => {
  const back = backOf(ctx);
  return HStack({ spacing: 8, maxWidth: "infinity", margin: { horizontal: -4, bottom: -4 } },
    Button({ action: "pickDay" }, t(back ? "Yesterday" : "Today", 13, "semibold", { width: 92, height, background: WELL, cornerRadius: 10, label: back ? "Logging yesterday" : "Logging today" })),
    logButton(ctx, s, back, "g", "Gym", "Gym", height), logButton(ctx, s, back, "r", "Rest", "Rest day", height), logButton(ctx, s, back, "c", "Clean", "Ate clean", height));
};
const top = (s, size, font) => HStack({ spacing: 12, maxWidth: "infinity" },
  t(s.hero, size, "bold", { contentTransition: "numericText", accentable: true, privacy: true, fixedSize: true }), Spacer({ minLength: 0 }),
  VStack({ align: "trailing", spacing: 6 }, t(s.gymLine, font, "semibold", { minScale: 0.8, privacy: true }), t(s.cleanLine, font, "semibold", { color: CLEAN, minScale: 0.8, privacy: true })));

// Medium: the 2 lines at the top right log today. Gym goes round as PPL's Month tab does: gone, rest, empty.
const tapLine = (words, color, icon, label, args) => Button({ action: "log", args }, HStack({ spacing: 6, height: 32 },
  t(words, 15, "semibold", { color, minScale: 0.8, privacy: true }), Icon(icon, { font: 17, color, style: icon === "circle" ? "regular" : "fill", label })));
const tapTop = s => {
  const gym = has(s.log, s.today, "g"), rest = has(s.log, s.today, "r"), clean = has(s.log, s.today, "c");
  return HStack({ spacing: 12, maxWidth: "infinity", height: 64 },
    t(s.hero, 48, "bold", { contentTransition: "numericText", accentable: true, privacy: true, fixedSize: true }), Spacer({ minLength: 0 }),
    VStack({ align: "trailing", spacing: 0 },
      tapLine(s.gymLine, INK, gym ? "check-circle" : rest ? "bed" : "circle", gym ? "Gym today, done" : rest ? "Gym today, rest day" : "Gym today, not done", gym ? { mark: "r", on: true, back: 0 } : { mark: rest ? "r" : "g", on: !rest, back: 0 }),
      tapLine(s.cleanLine, CLEAN, clean ? "check-circle" : "circle", clean ? "Ate clean today, done" : "Ate clean today, not done", { mark: "c", on: !clean, back: 0 })));
};

// The month as a calendar of blocks, 1 for each of the two.
const monthBlock = (s, mark, name, color, width) => {
  const lead = (partsOf(dayAt(s.year, s.month, 1)).weekday + 6) % 7, first = dayAt(s.year, s.month, 1);
  return VStack({ align: "leading", spacing: 8 }, t(name, 13, "semibold", { color }),
    Dots({ data: [...Array(lead).fill(null), ...daysFrom(first, daysInMonth(s.year, s.month)).map(d => (has(s.log, d, mark) ? 1 : 0))], columns: 7, gap: 0.2, shape: "square", color, empty: TRACK, today: lead + s.today - first, width, height: width * 6 / 7, label: name + " this month" }));
};

widget = {
  layout: 2,
  initialState: { log: {}, backUntil: 0 },
  refreshMinutes: 720,
  timeline(ctx) { return [...(backOf(ctx) ? [{ at: ctx.state.backUntil + 1000, state: {} }] : []), ...midnights(ctx.now)].sort((a, b) => a.at - b.at); },
  actions: {
    // Gym and Rest replace each other. back: 1 is yesterday.
    log(ctx, a) {
      const day = dayOf(ctx.now, ctx.timeZone) - (a.back ? 1 : 0), was = logOf(ctx)[day] ?? "";
      const drop = a.mark === "c" ? "c" : "gr", kept = [...was].filter(m => !drop.includes(m)).join("");
      const log = { ...ctx.state.log, [day]: kept + (a.on ? a.mark : "") };
      ctx.state.log = Object.fromEntries(Object.entries(log).filter(([d]) => +d > day - 100));
    },
    pickDay(ctx) { ctx.state.backUntil = backOf(ctx) ? 0 : ctx.now + 10 * 60000; },   // goes back to today by itself
  },
  leftOut: { small: ["pickDay"], medium: ["pickDay"] },
  lockScreen: {
    circular: ctx => { const s = stats(ctx); return Gauge({ value: s.planned ? s.gym / s.planned : 0, max: 1, valueLabel: s.planned ? String(share(s.gym, s.planned)) : "0", label: "Gym", style: "circularCapacity" }); },
    rectangular: ctx => { const s = stats(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text("Gym " + s.hero, { font: 15, weight: "semibold", lineLimit: 1 }), Text(s.planned ? s.gym + " of " + s.planned + " in " + s.mon : "Starts today", { font: 15, lineLimit: 1 }), Text(s.cleanLine, { font: 15, lineLimit: 1 })); },
    inline: ctx => { const s = stats(ctx); return Text("Gym " + s.hero + (s.planned ? " in " + s.mon : "")); },
  },
  control: ctx => { const s = stats(ctx); return { title: "Log gym", value: has(s.log, s.today, "g") ? "Done today" : "Not yet", icon: "barbell", action: "log", args: { mark: "g", on: true, back: 0 } }; },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const s = stats(ctx), f = ctx.family, W = ctx.width - 40, H = ctx.height - 40;
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: INK, color: INK, lineGap: 3, padding: 4, spacing: 0, align: "leading", ...FULL };
    const gap = Spacer({ minLength: 0 });
    if (f === "small") return VStack(root, VStack({ align: "leading", spacing: 2 }, t(s.planned ? "Gym in " + s.mon : "Gym", 15, "regular", { color: CLEAN }),
      t(s.hero, 34, "bold", { contentTransition: "numericText", accentable: true, privacy: true }), t(s.cleanLine, 13, "semibold", { color: CLEAN, minScale: 0.8, privacy: true })), gap,
      HStack({ spacing: 8, maxWidth: "infinity", margin: { horizontal: -4, bottom: -4 } }, logButton(ctx, s, 0, "g", "Gym", "Gym", 36), logButton(ctx, s, 0, "c", "Clean", "Ate clean", 36)));
    if (f === "medium") return VStack(root, tapTop(s), gap, chart(s, W, 38, 12), weekLabels(s));
    const block = (h, w) => VStack({ align: "leading", spacing: 8 }, t("Last 8 weeks", 13, "regular", { color: CLEAN }), chart(s, w, h, 13), VStack({ width: w }, weekLabels(s)));
    if (f === "large") return VStack(root, top(s, 48, 17), gap, block(H - 58 - 40 - 32 - 48, W), gap, buttons(ctx, s, 40));
    const months = w => HStack({ spacing: 24, align: "top" }, monthBlock(s, "g", "Gym", INK, (w - 24) / 2), monthBlock(s, "c", "Ate clean", CLEAN, (w - 24) / 2));
    if (f === "extraLarge") return VStack(root, top(s, 48, 17), gap, block(H - 58 - 40 - 48 - 48 - 24 - (W - 24) / 2 * 6 / 7, W), gap, months(W), gap, buttons(ctx, s, 40));
    const half = (W - 32) / 2;
    return HStack({ ...root, spacing: 32, align: "top" }, VStack({ spacing: 0, width: half, maxHeight: "infinity" }, top(s, 48, 17), gap, months(half), gap, buttons(ctx, s, 40)),
      VStack({ spacing: 0, width: half, maxHeight: "infinity" }, block(H - 48, half)));
  },
};
