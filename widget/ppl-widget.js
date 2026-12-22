// PPL — Home Screen widget, for the Scriptable app on iPhone.
//
// Medium widget. Top: how many of this month's gym days you went, as a
// percentage, and how many days you ate clean. Bottom: the last eight weeks,
// one pair of columns a week (gym, ate clean), a square a day.
//
// Where the numbers come from: PPL keeps everything inside the web app, and
// iOS gives a widget no way in. So this reads the newest backup PPL exports.
// Month tab, at the bottom > Export a backup > Save to Files > iCloud Drive >
// Scriptable.
// Do that whenever you want the widget brought up to date.
//
// Rest days are not counted against you: 13 sessions, 4 rest days and 2 missed
// days is 13 of 15, which is 87%.

// ---- settings ----------------------------------------------------------

// Paste the address PPL opens at (e.g. https://you.github.io/app/ppl/) to make
// tapping the widget open the app. Left empty, a tap opens Scriptable.
const PPL_URL = "";

// The Cave palette, from src/theme.css
const C = {
  card: "#101215",
  raised: "#1b1e22",
  mute: "#8e959e",
  text: "#edf1f6",
  gym: "#e8eef7",
  clean: "#98a6b8",
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// ---- the numbers -------------------------------------------------------

const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// days: the backup's "ppl-days", { "2026-12-01": { workout, eat, cardio } },
// each flag true, "rest" or false. asOf: the last day the backup knows about.
function compute(days, asOf) {
  const flag = (d, key) => (days[iso(d)] || {})[key];
  const today = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());

  // Today only counts once it has been ticked: a day still in progress is not
  // a missed one.
  let gym = 0, planned = 0, clean = 0, cleanDays = 0;
  for (let d = new Date(today.getFullYear(), today.getMonth(), 1); d <= today; d = addDays(d, 1)) {
    const w = flag(d, "workout");
    const e = flag(d, "eat");
    if (w === true) { gym++; planned++; }
    else if (w !== "rest" && d < today) planned++;
    if (e === true) { clean++; cleanDays++; }
    else if (e !== "rest" && d < today) cleanDays++;
  }

  // Eight weeks, Monday to Sunday, this one last.
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const start = addDays(monday, -7 * i);
    let g = 0, e = 0;
    for (let k = 0; k < 7; k++) {
      const d = addDays(start, k);
      if (d > today) break;
      if (flag(d, "workout") === true) g++;
      if (flag(d, "eat") === true) e++;
    }
    weeks.push({ label: String(start.getDate()), gym: g, clean: e, current: i === 0 });
  }

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
  return {
    month: MONTHS[today.getMonth()],
    upTo: `${today.getDate()} ${MONTHS[today.getMonth()].slice(0, 3).toUpperCase()}`,
    gym, planned, gymPct: pct(gym, planned),
    clean, cleanDays, cleanPct: pct(clean, cleanDays),
    weeks,
  };
}

// ---- the widget --------------------------------------------------------

// Medium widget sizes in points, by screen width. Anything not listed gets
// the common one.
function widgetSize() {
  const w = Device.screenSize().width;
  if (w >= 428) return new Size(364, 170);
  if (w <= 375) return new Size(329, 155);
  return new Size(338, 158);
}

// The card, with the app's one bright thing: a thin cold strip of light
// across the top, fading out at both ends.
function background(size) {
  const ctx = new DrawContext();
  ctx.size = size;
  ctx.respectScreenScale = true;
  ctx.opaque = true;
  ctx.setFillColor(new Color(C.card));
  ctx.fillRect(new Rect(0, 0, size.width, size.height));
  const left = 20, right = size.width - 20, mid = size.width / 2;
  for (let x = left; x < right; x++) {
    const t = 1 - Math.abs(x - mid) / (mid - left); // 0 at the ends, 1 in the middle
    const a = Math.min(1, t * 1.6);
    ctx.setFillColor(new Color("#dce9f8", a));
    ctx.fillRect(new Rect(x, 0, 1, 1));
    ctx.setFillColor(new Color("#a9c6e8", a * 0.18));
    ctx.fillRect(new Rect(x, 1, 1, 4));
  }
  return ctx.getImage();
}

// Eight weeks of squares: a gym column and an ate-clean column per week, the
// same width, seven squares tall, lit from the bottom.
function chart(weeks, width) {
  const height = 70, labelH = 11, gap = 1.5, colW = 10, pairGap = 2;
  const squaresH = height - labelH - 4;
  const sq = (squaresH - gap * 6) / 7;
  const slot = width / weeks.length;

  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.respectScreenScale = true;
  ctx.opaque = false;
  ctx.setFont(Font.mediumSystemFont(9));
  ctx.setTextAlignedCenter();

  weeks.forEach((wk, i) => {
    const x0 = i * slot + (slot - (colW * 2 + pairGap)) / 2;
    [[wk.gym, C.gym], [wk.clean, C.clean]].forEach(([n, colour], j) => {
      const x = x0 + j * (colW + pairGap);
      for (let k = 0; k < 7; k++) {
        const y = squaresH - (k + 1) * sq - k * gap;
        ctx.setFillColor(new Color(k < n ? colour : C.raised));
        ctx.fillRect(new Rect(x, y, colW, sq));
      }
    });
    ctx.setTextColor(new Color(wk.current ? C.text : C.mute));
    ctx.setFont(wk.current ? Font.boldSystemFont(9) : Font.mediumSystemFont(9));
    ctx.drawTextInRect(wk.label, new Rect(i * slot, height - labelH, slot, labelH));
  });
  return ctx.getImage();
}

function text(stack, s, font, colour) {
  const t = stack.addText(s);
  t.font = font;
  t.textColor = new Color(colour);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}

function build(stats, size) {
  const w = new ListWidget();
  w.backgroundImage = background(size);
  w.setPadding(14, 17, 13, 17);
  if (PPL_URL) w.url = PPL_URL;

  const top = w.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();
  text(top, stats.gymPct === null ? "—" : `${stats.gymPct}%`,
    Font.semiboldSystemFont(48), C.text);
  top.addSpacer();
  const right = top.addStack();
  right.layoutVertically();
  right.spacing = 2;
  const line = (s, font, colour) => {
    const row = right.addStack();
    row.addSpacer();
    text(row, s, font, colour);
  };
  line(`${stats.month.toUpperCase()} · TO ${stats.upTo}`, Font.semiboldSystemFont(12), C.mute);
  line(`${stats.gym} of ${stats.planned} gym days`, Font.mediumSystemFont(15), C.mute);
  line(stats.cleanPct === null ? "Ate clean: —" : `${stats.cleanPct}% ate clean`,
    Font.semiboldSystemFont(15), C.clean);

  w.addSpacer();
  const img = w.addImage(chart(stats.weeks, size.width - 34));
  img.centerAlignImage();
  return w;
}

function message(lines, size) {
  const w = new ListWidget();
  w.backgroundImage = background(size);
  w.setPadding(16, 18, 16, 18);
  text(w, "PPL", Font.semiboldSystemFont(12), C.mute);
  w.addSpacer(6);
  lines.forEach((s) => {
    const t = w.addText(s);
    t.font = Font.mediumSystemFont(14);
    t.textColor = new Color(C.text);
  });
  return w;
}

// The newest ppl-backup-*.json in iCloud Drive > Scriptable. "Newest" is the
// date written inside the file, since the date iCloud gives a file that has not
// been downloaded yet is not always right. The few most recent files are
// opened and compared.
async function latestBackup() {
  let fm;
  try { fm = FileManager.iCloud(); } catch (e) { fm = FileManager.local(); }
  const dir = fm.documentsDirectory();
  const files = fm.listContents(dir)
    .filter((f) => /^ppl-backup-.*\.json$/.test(f))
    .map((f) => fm.joinPath(dir, f));
  if (!files.length) return null;
  files.sort((a, b) => (fm.modificationDate(b) || 0) - (fm.modificationDate(a) || 0));

  let best = null;
  for (const path of files.slice(0, 4)) {
    try {
      if (fm.isFileStoredIniCloud(path) && !fm.isFileDownloaded(path)) {
        await fm.downloadFileFromiCloud(path);
      }
      const backup = JSON.parse(fm.readString(path));
      if (!backup || !backup.data) continue;
      const at = backup.exportedAt ? new Date(backup.exportedAt).getTime() : 0;
      if (!best || at > best.at) best = { at, backup };
    } catch (e) {
      /* one unreadable file should not hide the others */
    }
  }
  return best ? best.backup : null;
}

async function main() {
  const size = widgetSize();
  let widget;
  try {
    const backup = await latestBackup();
    if (!backup || !backup.data) {
      widget = message(["No backup yet.", "Export one from PPL into", "iCloud Drive › Scriptable."], size);
    } else {
      // The backup only knows what had happened when it was saved, so count up
      // to that day: anything after it is unknown, not missed.
      const saved = backup.exportedAt ? new Date(backup.exportedAt) : new Date();
      const now = new Date();
      const asOf = saved < now ? saved : now;
      widget = build(compute(backup.data["ppl-days"] || {}, asOf), size);
    }
  } catch (e) {
    widget = message(["Could not read the backup.", String(e.message || e)], size);
  }

  // Without this, iOS picks its own time to redraw, often hours later.
  widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentMedium();
  Script.complete();
}

if (typeof ListWidget !== "undefined") main();
else if (typeof module !== "undefined") module.exports = { compute };
