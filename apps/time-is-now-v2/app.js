const mainView = document.getElementById("mainView");
const heroTitle = document.getElementById("heroTitle");
const userBadge = document.getElementById("userBadge");

const TAB_TITLES = {
  today: "Today",
  schedule: "Daily Schedule",
  sparks: "Sparks",
  todos: "Todos",
  habits: "Habits & Goals",
  finance: "Finance",
  journal: "Journal",
};

const SPARK_LENSES = [
  ["Mindset", "Mindset"],
  ["Engineering", "Engineering & Craft"],
  ["Health", "Health & Focus"],
  ["People", "People & Life"],
  ["Idea", "Project Idea"],
];

const JOURNAL_COLORS = [
  ["amber", "Warm"],
  ["sage", "Calm"],
  ["sky", "Clear"],
  ["lavender", "Reflective"],
  ["peach", "Hopeful"],
  ["rose", "Tender"],
];

const RECURRENCE_LABELS = {
  daily: "Every day",
  weekdays: "Mon – Fri",
  weekends: "Sat & Sun",
  mon_wed: "Mon & Wed",
  tue_thu: "Tue & Thu",
  mon: "Mondays",
  tue: "Tuesdays",
  wed: "Wednesdays",
  thu: "Thursdays",
  fri: "Fridays",
  sat: "Saturdays",
  sun: "Sundays",
  custom: "Custom days",
  once: "One-off",
};

const ISO_DAY_SHORT = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const RECURRENCE_OPTIONS = [
  ["daily", "Every day"],
  ["weekdays", "Weekdays (Mon–Fri)"],
  ["weekends", "Weekends (Sat & Sun)"],
  ["mon_wed", "Mon & Wed"],
  ["tue_thu", "Tue & Thu"],
  ["mon", "Mondays"],
  ["tue", "Tuesdays"],
  ["wed", "Wednesdays"],
  ["thu", "Thursdays"],
  ["fri", "Fridays"],
  ["sat", "Saturdays"],
  ["sun", "Sundays"],
  ["custom", "Custom days…"],
  ["once", "Specific date only"],
];

const DAY_START_MIN = 5 * 60; // 5:00 am wake-to-sleep day boundary

let tab = "today";
let data = null;
let selectedDate = null; // YYYY-MM-DD for Schedule tab
let scheduleMode = "day"; // "day" | "tpl_weekdays" | "tpl_sat" | "tpl_sun"
let weekdayFilter = "all"; // "all" | "mon" | "tue" | "wed" | "thu" | "fri"
let editingScheduleId = null;
let editScope = "day"; // "day" (override only viewDate) | "template" (update recurring rule)
let prefillTimes = null; // { start_time, end_time }
let scheduleError = "";
let sparkLensFilter = "all"; // "all" | lens name | "archived"
let sparkSort = "recent"; // "recent" | "rating"
let sparkView = localStorage.getItem("tin_spark_view") === "list" ? "list" : "cards"; // "cards" | "list"
let sparkPage = 1;
const SPARK_PAGE_SIZE = 25;
let sparkSearch = "";
let sparkShuffleOffset = 0;
let editingSparkId = null;
let sparkToast = "";
let yesQuickOpen = false;
let yesSelectedCategory = "Social";
let yesWeeklyTarget = Math.max(1, Math.min(14, Number(localStorage.getItem("tin_yes_target") || 3)));
let protoFormOpen = false;
let editingProtoId = null;
let protoDraft = null; // { title, source, source_url, source_ts, duration_days, accent, stepsText, spark_id }
let protoShowArchived = false;
let schedAddOpen = false;
let sparkAddOpen = false;
let todoAddOpen = false;
let finAddOpen = false;
let habitAddOpen = false;
let goalAddOpen = false;
let customizeOpen = false;

const TIN_MODULES = [
  { id: "schedule", label: "Schedule", desc: "Daily time blocks & templates" },
  { id: "sparks", label: "Sparks", desc: "Podcast insights & daily recall" },
  { id: "todos", label: "Todos", desc: "Tasks & quick checklist" },
  { id: "habits", label: "Habits & Goals", desc: "Protocols, daily habits & goals" },
  { id: "finance", label: "Finance", desc: "Income, expenses & balance" },
  { id: "journal", label: "Journal", desc: "Mood cards & distraction-free writer" },
];

const DEFAULT_MODULES = Object.fromEntries(TIN_MODULES.map((m) => [m.id, true]));
let enabledModules = { ...DEFAULT_MODULES };
try {
  const savedMods = JSON.parse(localStorage.getItem("tin_enabled_modules") || "null");
  if (savedMods && typeof savedMods === "object") {
    for (const m of TIN_MODULES) {
      if (typeof savedMods[m.id] === "boolean") enabledModules[m.id] = savedMods[m.id];
    }
  }
} catch { /* ignore */ }

function isModOn(id) {
  return enabledModules[id] !== false;
}

function saveModules() {
  try { localStorage.setItem("tin_enabled_modules", JSON.stringify(enabledModules)); } catch { /* ignore */ }
}

function syncNavVisibility() {
  document.querySelectorAll(".tin-nav button").forEach((b) => {
    const t = b.dataset.tab;
    if (t === "today") return;
    b.hidden = !isModOn(t);
  });
  if (tab !== "today" && !isModOn(tab)) {
    tab = "today";
  }
}

function renderCustomizePopover() {
  const pop = document.getElementById("tinCustomizePopover");
  const btn = document.getElementById("tinCustomizeBtn");
  if (!pop || !btn) return;
  pop.hidden = !customizeOpen;
  btn.setAttribute("aria-expanded", String(customizeOpen));
  if (!customizeOpen) return;
  const anyOff = TIN_MODULES.some((m) => !isModOn(m.id));
  pop.innerHTML = `
    <div class="tin-mod-head">
      <span>Visible sections</span>
      ${anyOff ? `<button type="button" class="link-btn" id="tinResetModsBtn" style="font-size:12px;">Show all</button>` : ""}
    </div>
    <div class="tin-mod-list">
      ${TIN_MODULES.map((m) => `
        <label class="tin-mod-row">
          <div class="tin-mod-row__info">
            <span class="tin-mod-row__label">${m.label}</span>
            <span class="tin-mod-row__desc">${m.desc}</span>
          </div>
          <input type="checkbox" class="tin-switch" data-toggle-mod="${m.id}" ${isModOn(m.id) ? "checked" : ""} />
        </label>
      `).join("")}
    </div>
  `;
  pop.querySelectorAll("[data-toggle-mod]").forEach((el) =>
    el.addEventListener("change", () => {
      enabledModules[el.dataset.toggleMod] = el.checked;
      saveModules();
      syncNavVisibility();
      renderCustomizePopover();
      render();
    }));
  pop.querySelector("#tinResetModsBtn")?.addEventListener("click", () => {
    enabledModules = { ...DEFAULT_MODULES };
    saveModules();
    syncNavVisibility();
    renderCustomizePopover();
    render();
  });
}

document.getElementById("tinCustomizeBtn")?.addEventListener("click", (e) => {
  e.stopPropagation();
  customizeOpen = !customizeOpen;
  renderCustomizePopover();
});
document.addEventListener("click", (e) => {
  if (!customizeOpen) return;
  const wrap = document.querySelector(".tin-mod-wrap");
  if (wrap && !wrap.contains(e.target)) {
    customizeOpen = false;
    renderCustomizePopover();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && customizeOpen) {
    customizeOpen = false;
    renderCustomizePopover();
  }
});
let journalSearch = "";
let journalFilter = "all"; // "all" | "fav"
let journalEditor = null; // null | { id: number|null, title, content, entry_date, mood, energy, card_color }
let currentUser = { id: 1, displayName: "Sushant" };

try {
  const cached = JSON.parse(localStorage.getItem("limepane_sso_user") || "null");
  if (cached && cached.id) currentUser = cached;
} catch { /* ignore */ }

async function api(url, method = "GET", body = null) {
  const opts = {
    method,
    headers: { "Content-Type": "application/json", "X-User-Id": String(currentUser.id || 1) },
  };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(url, opts);
  if (!r.ok) {
    let msg = "";
    try {
      const j = await r.json();
      msg = j?.error || "";
    } catch {
      msg = await r.text();
    }
    throw new Error(msg || `Request failed (${r.status})`);
  }
  return r.json();
}

async function hydrateUser() {
  try {
    const r = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
    if (r.ok) {
      const j = await r.json();
      if (j?.data?.user?.id) currentUser = j.data.user;
    }
  } catch { /* fallback to user 1 */ }
  const name = currentUser.displayName || currentUser.email || "S";
  userBadge.textContent = String(name).trim().charAt(0).toUpperCase();
  userBadge.title = `Signed in as ${name}`;
}

function localTodayIso() {
  const d = new Date();
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

async function load() {
  const todayIso = localTodayIso();
  if (!selectedDate) selectedDate = todayIso;
  const params = new URLSearchParams({ today: todayIso, date: selectedDate });
  data = await api(`/api/tin/overview?${params.toString()}`);
  render();
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

function toMin(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return 0;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function fromMin(mins) {
  const norm = ((mins % 1440) + 1440) % 1440;
  const h = String(Math.floor(norm / 60)).padStart(2, "0");
  const m = String(norm % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function toCycleMin(hhmm) {
  const m = toMin(hhmm);
  return m < DAY_START_MIN ? m + 1440 : m;
}

function blockSpan(start_time, end_time) {
  const s = toCycleMin(start_time);
  let e = toCycleMin(end_time);
  if (e <= s) e += 1440;
  return { s, e, dur: e - s };
}

function fmtTime12(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return hhmm || "";
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "pm" : "am";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function fmtRange12(start_time, end_time) {
  return `${fmtTime12(start_time)} – ${fmtTime12(end_time)}`;
}

function nowCycleMinutes() {
  const d = new Date();
  const raw = d.getHours() * 60 + d.getMinutes();
  return raw < DAY_START_MIN ? raw + 1440 : raw;
}

function nowMinutes() {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function fmtDuration(mins) {
  if (mins <= 0) return "0m";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h && m) return `${h}h ${m}m`;
  return h ? `${h}h` : `${m}m`;
}

function shiftIsoDate(iso, deltaDays) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function fmtDateLabel(iso, todayIso) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const label = dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  if (iso === todayIso) return `${label} · Today`;
  if (iso === shiftIsoDate(todayIso, 1)) return `${label} · Tomorrow`;
  if (iso === shiftIsoDate(todayIso, -1)) return `${label} · Yesterday`;
  return label;
}

function fmtShortDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function formatRecurrenceLabel(item, viewDate) {
  if (item.recurrence === "once") return `Custom · ${fmtShortDate(item.specific_date || viewDate)}`;
  if (item.recurrence === "custom" && Array.isArray(item.days_of_week) && item.days_of_week.length) {
    return item.days_of_week.map((d) => ISO_DAY_SHORT[d] || "").filter(Boolean).join(", ");
  }
  return RECURRENCE_LABELS[item.recurrence] || "Every day";
}

function filterTemplateRoutines(routines, mode, wdFilter) {
  const hasAny = (r, targets) => Array.isArray(r.days_of_week) && r.days_of_week.some((d) => targets.includes(Number(d)));
  if (mode === "tpl_sat") {
    return routines.filter((r) => ["sat", "weekends", "daily"].includes(r.recurrence) || hasAny(r, [6]));
  }
  if (mode === "tpl_sun") {
    return routines.filter((r) => ["sun", "weekends", "daily"].includes(r.recurrence) || hasAny(r, [7]));
  }
  const dayNum = { all: [1, 2, 3, 4, 5], mon: [1], tue: [2], wed: [3], thu: [4], fri: [5] }[wdFilter] || [1, 2, 3, 4, 5];
  const weekdayRecs = {
    all: ["weekdays", "mon_wed", "tue_thu", "mon", "tue", "wed", "thu", "fri", "daily"],
    mon: ["weekdays", "mon_wed", "mon", "daily"],
    tue: ["weekdays", "tue_thu", "tue", "daily"],
    wed: ["weekdays", "mon_wed", "wed", "daily"],
    thu: ["weekdays", "tue_thu", "thu", "daily"],
    fri: ["weekdays", "fri", "daily"],
  };
  const allowed = weekdayRecs[wdFilter] || weekdayRecs.all;
  return routines.filter((r) => allowed.includes(r.recurrence) || hasAny(r, dayNum));
}

function defaultRecurrenceForMode(mode, wdFilter) {
  if (mode === "tpl_sat") return "sat";
  if (mode === "tpl_sun") return "sun";
  if (mode === "tpl_weekdays") {
    return wdFilter && wdFilter !== "all" ? wdFilter : "weekdays";
  }
  return "once"; // In Per-day view, new blocks default to that specific date!
}

function categoryPillClass(cat) {
  const k = String(cat || "").toLowerCase();
  if (k === "focus") return "pill pill--focus";
  if (k === "work") return "pill pill--work";
  if (k === "study") return "pill pill--study";
  if (k === "health") return "pill pill--health";
  return "pill";
}

function lensKey(lens) {
  const k = String(lens || "mindset").toLowerCase();
  return ["mindset", "engineering", "health", "people", "idea"].includes(k) ? k : "mindset";
}

function lensCardWashClass(lens) {
  const map = {
    mindset: "card--peach",
    engineering: "card--sky",
    health: "card--mint",
    people: "card--violet",
    idea: "card--lime",
  };
  return map[lensKey(lens)] || "card--peach";
}

function lensPillClass(lens) {
  const k = lensKey(lens);
  if (k === "mindset") return "pill pill--mindset";
  if (k === "engineering") return "pill pill--engineering";
  if (k === "health") return "pill pill--health";
  if (k === "people") return "pill pill--people";
  if (k === "idea") return "pill pill--idea";
  return "pill";
}

function pickRecallSpark(sparks, todayIso, offset = 0) {
  if (!sparks || sparks.length === 0) return null;
  // Prioritize sparks not yet recalled today, weighted by higher importance (10 -> 1) and fewer recalls
  const pool = [...sparks].sort((a, b) => {
    const aToday = a.last_recalled_at === todayIso ? 1 : 0;
    const bToday = b.last_recalled_at === todayIso ? 1 : 0;
    if (aToday !== bToday) return aToday - bToday;
    const impDiff = Number(b.importance || 7) - Number(a.importance || 7);
    if (impDiff !== 0) return impDiff;
    if ((a.recall_count || 0) !== (b.recall_count || 0)) return (a.recall_count || 0) - (b.recall_count || 0);
    return b.id - a.id;
  });
  const daySeed = todayIso.split("-").reduce((acc, n) => acc + Number(n), 0);
  const idx = ((daySeed + offset) % pool.length + pool.length) % pool.length;
  return pool[idx];
}

function renderRateSelect(spark) {
  const imp = Number(spark.importance || 7);
  return `
    <select class="spark-rate ${imp >= 9 ? "is-high" : ""}" data-rate-spark="${spark.id}" title="Importance rating (1–10)" aria-label="Importance rating">
      ${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) =>
        `<option value="${n}" ${imp === n ? "selected" : ""}>${n}/10</option>`
      ).join("")}
    </select>
  `;
}

function parseTimestampToSeconds(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return null;
  if (/^\d+s?$/.test(s)) return Math.max(0, parseInt(s, 10));
  const hms = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (hms && (hms[1] || hms[2] || hms[3])) {
    return (Number(hms[1] || 0) * 3600) + (Number(hms[2] || 0) * 60) + Number(hms[3] || 0);
  }
  const parts = s.split(":").map((p) => p.trim());
  if ((parts.length === 2 || parts.length === 3) && parts.every((p) => /^\d+$/.test(p))) {
    const nums = parts.map(Number);
    if (nums.length === 2) return nums[0] * 60 + nums[1];
    return nums[0] * 3600 + nums[1] * 60 + nums[2];
  }
  return null;
}

function formatSecondsAsTimestamp(sec) {
  if (sec === null || sec === undefined || Number.isNaN(sec) || sec <= 0) return "";
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function isYouTubeHost(hostname) {
  const h = (hostname || "").toLowerCase();
  return h === "youtu.be" || h === "youtube.com" || h.endsWith(".youtube.com");
}

function parseSparkLink(rawUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw) return null;
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  const isYt = isYouTubeHost(u.hostname);
  let seconds = null;
  let cleanUrl = u.toString();
  if (isYt) {
    const rawT = u.searchParams.get("t") || u.searchParams.get("start");
    seconds = parseTimestampToSeconds(rawT);
    const stripped = new URL(u.toString());
    stripped.searchParams.delete("t");
    stripped.searchParams.delete("start");
    cleanUrl = stripped.toString();
  }
  return {
    href: u.toString(),
    cleanUrl,
    isYouTube: isYt,
    seconds,
    tsLabel: seconds ? formatSecondsAsTimestamp(seconds) : "",
  };
}

function buildSparkSourceUrl(rawUrl, rawTimestamp) {
  const raw = String(rawUrl || "").trim();
  if (!raw) return "";
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return raw;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return "";
  if (isYouTubeHost(u.hostname)) {
    const ts = parseTimestampToSeconds(rawTimestamp);
    if (ts !== null && ts > 0) {
      u.searchParams.set("t", String(ts));
      u.searchParams.delete("start");
    } else if (String(rawTimestamp || "").trim() === "") {
      // Keep any ?t= that was already embedded directly in rawUrl
    }
  }
  return u.toString();
}

function renderSparkLinkBtn(spark) {
  const info = parseSparkLink(spark?.source_url);
  if (!info) return "";
  if (info.isYouTube) {
    const label = info.tsLabel ? `▶ ${info.tsLabel} ↗` : "▶ Watch ↗";
    const title = info.tsLabel ? `Jump to YouTube at ${info.tsLabel}` : "Open YouTube video";
    return `<a class="spark-yt-btn" href="${esc(info.href)}" target="_blank" rel="noopener noreferrer" title="${esc(title)}">${label}</a>`;
  }
  return `<a class="btn-quiet spark-link-btn" href="${esc(info.href)}" target="_blank" rel="noopener noreferrer" title="Open source link">Source ↗</a>`;
}

const YES_CATEGORIES = ["Social", "New", "Discomfort", "Spontaneous"];
const PROTO_ACCENTS = [
  ["emerald", "Emerald"],
  ["coral", "Coral"],
  ["sky", "Sky"],
  ["violet", "Violet"],
  ["amber", "Amber"],
  ["lime", "Lime"],
];

function getWeekStartIso(todayIso) {
  const d = new Date(`${todayIso}T00:00:00`);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setDate(d.getDate() + diff);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function yesCatClass(cat) {
  const c = (cat || "social").toLowerCase();
  if (c === "social") return "pill pill--yes-social";
  if (c === "new") return "pill pill--yes-new";
  if (c === "discomfort") return "pill pill--yes-discomfort";
  return "pill pill--yes-spontaneous";
}

function protocolProgress(proto, todayIso) {
  const start = new Date(`${proto.start_date || todayIso}T00:00:00`);
  const now = new Date(`${todayIso}T00:00:00`);
  const diff = Math.floor((now - start) / 86400000);
  const dur = Math.max(1, Number(proto.duration_days || 14));
  const day = Math.max(1, Math.min(dur, diff + 1));
  const pct = Math.min(100, Math.round((day / dur) * 100));
  const isFinished = diff + 1 > dur;
  return { day, dur, pct, isFinished };
}

function renderTodayProtocolCard() {
  const activeProtos = (data.protocols || []).filter((p) => p.status === "active");
  const primaryProto = activeProtos[0] || null;

  if (primaryProto) {
    const prog = protocolProgress(primaryProto, data.today);
    const steps = Array.isArray(primaryProto.steps) ? primaryProto.steps : [];
    const doneSet = new Set(primaryProto.done_today_steps || []);
    const doneTodayCount = steps.filter((st) => doneSet.has(st.id)).length;
    return `
      <section class="proto-card proto-card--${esc(primaryProto.accent || "emerald")} sched-font">
        <div class="proto-card__head">
          <div style="min-width:0;">
            <div class="proto-card__eyebrow">Active protocol · Day ${prog.day} of ${prog.dur}${activeProtos.length > 1 ? ` · +${activeProtos.length - 1} more` : ""}</div>
            <h2 style="margin:4px 0 0;">${esc(primaryProto.title)}</h2>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${renderSparkLinkBtn(primaryProto)}
            <button type="button" class="link-btn" data-jump-tab="habits">All ↗</button>
          </div>
        </div>
        <div class="proto-progress"><i style="width:${prog.pct}%"></i></div>
        <div class="proto-steps">
          ${steps.map((st) => {
            const checked = doneSet.has(st.id);
            return `
              <label class="proto-step ${checked ? "is-done" : ""}">
                <input type="checkbox" data-toggle-proto-step="${primaryProto.id}|${esc(st.id)}" ${checked ? "checked" : ""} />
                <span>${esc(st.label)}</span>
              </label>
            `;
          }).join("") || `<div class="empty" style="padding:12px 4px;">No daily steps added yet.</div>`}
        </div>
        <div class="proto-card__foot">
          <span class="spark-card__date">${doneTodayCount} / ${steps.length} steps today${primaryProto.source ? ` · ${esc(primaryProto.source)}` : ""}</span>
          <button type="button" class="link-btn" data-jump-tab="habits">Manage protocols ↗</button>
        </div>
      </section>
    `;
  }

  return `
    <section class="proto-card proto-card--emerald sched-font">
      <div class="proto-card__head">
        <div>
          <div class="proto-card__eyebrow">Podcast &amp; Book Routines</div>
          <h2 style="margin:4px 0 0;">Active Protocol</h2>
        </div>
        <button type="button" class="btn" data-new-proto-jump>+ New Protocol</button>
      </div>
      <div class="empty" style="padding:18px 4px;">
        Heard a morning routine, focus sprint, or health habit on a podcast? Turn it into a finite 7–30 day experiment and track its daily steps right here.
      </div>
    </section>
  `;
}

function suggestDefaultTimes(items) {
  if (prefillTimes) return prefillTimes;
  if (items && items.length > 0) {
    const lastEnd = toMin(items[items.length - 1].end_time);
    if (lastEnd <= 22 * 60 + 55) {
      return { start_time: fromMin(lastEnd), end_time: fromMin(Math.min(23 * 60 + 59, lastEnd + 60)) };
    }
  }
  const rounded = Math.min(22 * 60 + 30, Math.ceil(nowMinutes() / 30) * 30);
  const start = rounded < 6 * 60 ? 9 * 60 : rounded;
  return { start_time: fromMin(start), end_time: fromMin(start + 60) };
}

function buildWeekDays(anchorIso) {
  const [y, m, d] = anchorIso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  // Anchor 7-day strip starting on anchor's Monday — except when anchor is Sunday and equals today,
  // show Sun..Sat upcoming 7 days OR Mon..Sun? Showing Sun(Today) + Mon..Sat when anchor is today's Sunday,
  // or standard Mon..Sun of anchor's week? Wait: standard Mon..Sun is clean, OR 7 days starting Monday of upcoming week!
  // Even better: standard Mon..Sun of anchor's ISO week, unless anchor == today and today is Sunday, where showing Sun 27..Sat 2 lets you preview the entire upcoming week in 1 click!
  const dow = dt.getDay(); // 0=Sun..6=Sat
  const offsetToMon = dow === 0 ? 0 : 1 - dow;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const iso = shiftIsoDate(anchorIso, offsetToMon + i);
    const [yy, mm, dd] = iso.split("-").map(Number);
    const cur = new Date(yy, mm - 1, dd);
    days.push({
      iso,
      dow: cur.toLocaleDateString("en-US", { weekday: "short" }),
      num: dd,
    });
  }
  return days;
}

function computeLiveState(items) {
  const nowC = nowCycleMinutes();
  let active = null;
  let next = null;
  for (const it of items) {
    if (it.status === "done" || it.status === "skipped") continue;
    const { s, e, dur } = blockSpan(it.start_time, it.end_time);
    if (nowC >= s && nowC < e) {
      const elapsed = nowC - s;
      const total = Math.max(1, dur);
      active = {
        item: it,
        pct: Math.min(100, Math.max(2, Math.round((elapsed / total) * 100))),
        remMin: e - nowC,
      };
      break;
    }
    if (s > nowC && !next) {
      next = { item: it, untilMin: s - nowC };
    }
  }
  return { nowC, active, next };
}

function renderToday() {
  const openTodos = data.todos.filter((t) => !t.is_done);
  const doneHabits = data.habits.filter((h) => h.done_today).length;
  const income = data.finance.filter((f) => f.kind === "income").reduce((s, f) => s + f.amount, 0);
  const expense = data.finance.filter((f) => f.kind === "expense").reduce((s, f) => s + f.amount, 0);
  const todaySched = data.schedule || [];
  const activeSched = todaySched.filter((s) => s.status !== "skipped");
  const doneSched = todaySched.filter((s) => s.status === "done").length;
  const { active, next } = computeLiveState(todaySched);

  const kpis = [];
  if (isModOn("schedule")) {
    kpis.push(`
      <div class="card" data-jump-tab="schedule">
        <span class="kpi__arrow" aria-hidden="true">↗</span>
        <div class="kpi__label">Schedule today</div>
        <div class="kpi__val">${doneSched} / ${activeSched.length}</div>
      </div>`);
  }
  if (isModOn("todos")) {
    kpis.push(`
      <div class="card" data-jump-tab="todos">
        <span class="kpi__arrow" aria-hidden="true">↗</span>
        <div class="kpi__label">Open todos</div>
        <div class="kpi__val">${openTodos.length}</div>
      </div>`);
  }
  if (isModOn("habits")) {
    kpis.push(`
      <div class="card" data-jump-tab="habits">
        <span class="kpi__arrow" aria-hidden="true">↗</span>
        <div class="kpi__label">Habits today</div>
        <div class="kpi__val">${doneHabits} / ${data.habits.length}</div>
      </div>`);
  }
  if (isModOn("finance")) {
    kpis.push(`
      <div class="card" data-jump-tab="finance">
        <span class="kpi__arrow" aria-hidden="true">↗</span>
        <div class="kpi__label">Net balance</div>
        <div class="kpi__val">${money(income - expense)}</div>
      </div>`);
  }

  const schedHtml = isModOn("schedule") ? `
    <section class="card card--sky sched-font">
      <h2>
        <span>Today’s schedule</span>
        <button type="button" class="link-btn" data-jump-tab="schedule">Open schedule ↗</button>
      </h2>
      ${active ? `
        <div style="margin-bottom:14px;padding:14px 18px;border-radius:16px;background:var(--lp-surface);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="sched-live-tag"><span class="sched-pulse"></span>Right now · ${fmtDuration(active.remMin)} left</span>
            <span class="sched-block__range">${fmtRange12(active.item.start_time, active.item.end_time)}</span>
          </div>
          <div style="font-size:18px;font-weight:600;letter-spacing:-0.025em;margin:6px 0 10px;">${esc(active.item.title)}</div>
          <div class="sched-progress"><i style="width:${active.pct}%"></i></div>
        </div>
      ` : next ? `
        <div style="margin-bottom:12px;font-size:14px;color:var(--lp-ink-2);font-weight:500;">
          Up next in ${fmtDuration(next.untilMin)}: <strong>${esc(next.item.title)}</strong> (${fmtRange12(next.item.start_time, next.item.end_time)})
        </div>
      ` : ""}
      <div class="sched-timeline">
        ${todaySched.map((s) => {
          const isNow = active && active.item.id === s.id;
          const { dur } = blockSpan(s.start_time, s.end_time);
          return `
            <div class="sched-block ${isNow ? "is-now" : ""} ${s.status === "done" ? "is-done" : ""} ${s.status === "skipped" ? "is-skipped" : ""}">
              <input type="checkbox" data-toggle-sched="${s.id}" data-sched-date="${data.today}" ${s.status === "done" ? "checked" : ""} />
              <div class="sched-block__when">
                <span class="sched-block__range">${fmtRange12(s.start_time, s.end_time)}</span>
                <span class="sched-block__dur">${fmtDuration(dur)}</span>
              </div>
              <div class="sched-block__body">
                <div class="sched-block__head">
                  <span class="sched-block__title">${esc(s.title)}</span>
                  ${isNow ? `<span class="pill pill--now">Now</span>` : ""}
                  ${s.status === "skipped" ? `<span class="pill">Skipped</span>` : ""}
                </div>
                ${s.notes ? `<div class="sched-block__notes">${esc(s.notes)}</div>` : ""}
              </div>
              <div class="sched-block__meta">
                <span class="${categoryPillClass(s.category)}">${esc(s.category)}</span>
                <span class="pill">${RECURRENCE_LABELS[s.recurrence] || "Every day"}</span>
              </div>
            </div>`;
        }).join("") || `<div class="empty">No time blocks scheduled today — build your routine in <button type="button" class="link-btn" data-jump-tab="schedule" style="padding:2px 6px;">Schedule ↗</button></div>`}
      </div>
    </section>
  ` : "";

  const todosHtml = isModOn("todos") ? `
    <section class="tin-clean-sec">
      <div class="tin-clean-sec__head">
        <div>
          <h2>Open todos</h2>
          <small>${openTodos.length} remaining</small>
        </div>
        <button type="button" class="tin-icon-add ${todoAddOpen ? "is-open" : ""}" data-toggle-todo-add title="${todoAddOpen ? "Close" : "Add task"}" aria-label="Add task">${todoAddOpen ? "×" : "+"}</button>
      </div>
      ${todoAddOpen ? `
        <form class="add-row tin-inline-add" id="todoForm">
          <input class="grow" name="title" placeholder="What needs doing?" required />
          <select name="category"><option>Personal</option><option>Study</option><option>Work</option></select>
          <select name="priority"><option>High</option><option selected>Medium</option><option>Low</option></select>
          <button class="btn" type="submit">Add</button>
        </form>
      ` : ""}
      <div class="item-list">
        ${openTodos.slice(0, 6).map((t) => `
          <div class="item">
            <input type="checkbox" data-toggle-todo="${t.id}" ${t.is_done ? "checked" : ""} />
            <span class="title">${esc(t.title)}</span>
            <span class="pill">${esc(t.category)}</span>
          </div>`).join("") || `<div class="empty">Nothing open right now — tap + to add a task.</div>`}
      </div>
    </section>
  ` : "";

  const habitsTodayHtml = isModOn("habits") ? `
    <section class="tin-clean-sec">
      <div class="tin-clean-sec__head">
        <div>
          <h2>Daily habits</h2>
          <small>${doneHabits} of ${data.habits.length} done</small>
        </div>
        <button type="button" class="tin-icon-add ${habitAddOpen ? "is-open" : ""}" data-toggle-habit-add title="${habitAddOpen ? "Close" : "Add daily habit"}" aria-label="Add daily habit">${habitAddOpen ? "×" : "+"}</button>
      </div>
      ${habitAddOpen ? `
        <form class="add-row tin-inline-add" id="habitForm">
          <input class="grow" name="title" placeholder="New daily habit…" required />
          <button class="btn" type="submit">Add</button>
        </form>
      ` : ""}
      <div class="item-list">
        ${data.habits.map((h) => `
          <div class="item ${h.done_today ? "is-done" : ""}">
            <input type="checkbox" data-toggle-habit="${h.id}" ${h.done_today ? "checked" : ""} />
            <span class="title">${esc(h.title)}</span>
            <span class="pill">${h.total_logs} days</span>
          </div>`).join("") || `<div class="empty">No daily habits yet — tap + to add one.</div>`}
      </div>
    </section>
  ` : "";

  const goalsTodayHtml = isModOn("habits") ? `
    <section class="tin-clean-sec">
      <div class="tin-clean-sec__head">
        <div>
          <h2>Goals in progress</h2>
          <small>${data.goals.length} active</small>
        </div>
        <button type="button" class="tin-icon-add ${goalAddOpen ? "is-open" : ""}" data-toggle-goal-add title="${goalAddOpen ? "Close" : "Add goal"}" aria-label="Add goal">${goalAddOpen ? "×" : "+"}</button>
      </div>
      ${goalAddOpen ? `
        <form class="add-row tin-inline-add" id="goalForm">
          <input class="grow" name="title" placeholder="New goal…" required />
          <button class="btn" type="submit">Add</button>
        </form>
      ` : ""}
      <div class="item-list">
        ${data.goals.map((g) => `
          <div class="item">
            <span class="title">${esc(g.title)}</span>
            <div class="bar"><i style="width:${g.progress_pct}%"></i></div>
            <span class="pill">${g.progress_pct}%</span>
          </div>`).join("") || `<div class="empty">No active goals yet — tap + to add one.</div>`}
      </div>
    </section>
  ` : "";

  const pairHtml = (todosHtml && habitsTodayHtml)
    ? `<div class="grid-2">${todosHtml}${habitsTodayHtml}</div>`
    : `${todosHtml}${habitsTodayHtml}`;

  const anyVisible = kpis.length > 0 || schedHtml || isModOn("habits") || isModOn("sparks") || todosHtml;

  return `
    ${kpis.length > 0 ? `<div class="kpi-row">${kpis.join("")}</div>` : ""}
    ${schedHtml}
    ${isModOn("habits") ? renderTodayProtocolCard() : ""}
    ${isModOn("sparks") ? renderTodaySparkCard() : ""}
    ${pairHtml}
    ${goalsTodayHtml}
    ${!anyVisible ? `
      <section class="card" style="text-align:center;padding:42px 24px;">
        <div class="empty">All sections are hidden — click <strong>⚙ Sections</strong> in the top bar to turn on the ones you use.</div>
      </section>
    ` : ""}
  `;
}

function renderSchedule() {
  const viewDate = selectedDate || data.today;
  const isToday = viewDate === data.today;
  const isDayView = scheduleMode === "day";
  const dayItems = data.schedule_for_date || [];
  const routines = data.routines || [];
  const tplItems = isDayView ? [] : filterTemplateRoutines(routines, scheduleMode, weekdayFilter);
  const listToRender = isDayView ? dayItems : tplItems;

  const allKnown = [...dayItems, ...routines];
  const editingItem = editingScheduleId
    ? allKnown.find((x) => x.id === editingScheduleId) || null
    : null;

  const canScopeOverride = Boolean(isDayView && editingItem && editingItem.recurrence !== "once");
  const isOverrideEdit = canScopeOverride && editScope === "day";

  const defaults = editingItem
    ? { start_time: editingItem.start_time, end_time: editingItem.end_time }
    : suggestDefaultTimes(listToRender);

  const activeRecurrence = editingItem
    ? (isOverrideEdit ? "once" : editingItem.recurrence)
    : defaultRecurrenceForMode(scheduleMode, weekdayFilter);
  const activeCategory = editingItem ? editingItem.category : "Focus";
  const specificVal = editingItem?.specific_date || viewDate;

  const plannedItems = dayItems.filter((s) => s.status !== "skipped");
  const doneCount = dayItems.filter((s) => s.status === "done").length;
  const live = isToday ? computeLiveState(dayItems) : { active: null, next: null };
  const weekDays = buildWeekDays(viewDate);

  let spotlightHtml = "";
  if (isDayView && isToday && dayItems.length > 0) {
    if (live.active) {
      spotlightHtml = `
        <section class="sched-spotlight">
          <div class="sched-spotlight__top">
            <span class="sched-live-tag"><span class="sched-pulse"></span>Right now · ${fmtDuration(live.active.remMin)} remaining</span>
            <button type="button" class="btn" style="min-height:36px;padding:0 16px;font-size:13.5px;" data-status-sched="${live.active.item.id}" data-next-status="done" data-sched-date="${viewDate}">Mark done</button>
          </div>
          <div class="sched-spotlight__main">
            <div class="sched-spotlight__title">${esc(live.active.item.title)}</div>
            <div class="sched-spotlight__time">${fmtRange12(live.active.item.start_time, live.active.item.end_time)}</div>
          </div>
          <div class="sched-progress"><i style="width:${live.active.pct}%"></i></div>
        </section>`;
    } else if (live.next) {
      spotlightHtml = `
        <section class="sched-spotlight">
          <div class="sched-spotlight__top">
            <span class="sched-live-tag">Up next in ${fmtDuration(live.next.untilMin)}</span>
            <span class="sched-spotlight__time">${fmtRange12(live.next.item.start_time, live.next.item.end_time)}</span>
          </div>
          <div class="sched-spotlight__title">${esc(live.next.item.title)}</div>
        </section>`;
    } else if (plannedItems.length > 0 && doneCount === plannedItems.length) {
      spotlightHtml = `
        <section class="sched-spotlight sched-spotlight--done">
          <div class="sched-spotlight__top">
            <span class="sched-live-tag">All ${doneCount} blocks complete for today</span>
            <span class="sched-spotlight__time">Protect eight hours of sleep</span>
          </div>
        </section>`;
    }
  }

  // Build timeline rows (only calculate gaps/overlaps on single-day views or single-weekday filter)
  const detectGaps = isDayView || scheduleMode === "tpl_sat" || scheduleMode === "tpl_sun" || (scheduleMode === "tpl_weekdays" && weekdayFilter !== "all");
  const rowsHtml = [];
  let prevEndCycle = null;

  for (const item of listToRender) {
    const { s: sCycle, e: eCycle, dur: durMins } = blockSpan(item.start_time, item.end_time);
    const dur = fmtDuration(durMins);
    const isOverlap = detectGaps && prevEndCycle !== null && sCycle < prevEndCycle;

    if (isDayView && prevEndCycle !== null && sCycle - prevEndCycle >= 45) {
      const gapStart = fromMin(prevEndCycle);
      const gapEnd = fromMin(sCycle);
      rowsHtml.push(`
        <div class="sched-gap">
          <span>${fmtDuration(sCycle - prevEndCycle)} open (${fmtRange12(gapStart, gapEnd)})</span>
          <button type="button" data-fill-gap="${gapStart}|${gapEnd}">+ Fill window</button>
        </div>
      `);
    }
    if (detectGaps && (!isDayView || item.status !== "skipped")) {
      prevEndCycle = prevEndCycle === null ? eCycle : Math.max(prevEndCycle, eCycle);
    }

    const isNow = isDayView && isToday && live.active && live.active.item.id === item.id;
    const status = isDayView ? (item.status || "planned") : "planned";
    const isCustomDay = item.recurrence === "once";
    const recLabel = formatRecurrenceLabel(item, viewDate);

    rowsHtml.push(`
      <div class="sched-block ${!isDayView ? "sched-block--routines" : ""} ${isNow ? "is-now" : ""} ${status === "done" ? "is-done" : ""} ${status === "skipped" ? "is-skipped" : ""}">
        ${isDayView ? `
          <input type="checkbox" data-toggle-sched="${item.id}" data-sched-date="${viewDate}" ${status === "done" ? "checked" : ""} />
        ` : ""}
        <div class="sched-block__when">
          <span class="sched-block__range">${fmtRange12(item.start_time, item.end_time)}</span>
          <span class="sched-block__dur">${dur}</span>
        </div>
        <div class="sched-block__body">
          <div class="sched-block__head">
            <span class="sched-block__title">${esc(item.title)}</span>
            ${isNow ? `<span class="pill pill--now">Now · ${fmtDuration(live.active.remMin)} left</span>` : ""}
            ${isCustomDay ? `<span class="pill pill--custom">This day only</span>` : ""}
            ${isOverlap ? `<span class="pill pill--overlap">Overlap</span>` : ""}
            ${status === "skipped" ? `<span class="pill">Skipped</span>` : ""}
          </div>
          ${item.notes ? `<div class="sched-block__notes">${esc(item.notes)}</div>` : ""}
          ${isNow ? `<div class="sched-block__bar"><i style="width:${live.active.pct}%"></i></div>` : ""}
        </div>
        <div class="sched-block__meta">
          <span class="${categoryPillClass(item.category)}">${esc(item.category)}</span>
          ${!isCustomDay ? `<span class="pill">${esc(recLabel)}</span>` : ""}
          ${isDayView && status === "planned" && !isCustomDay ? `
            <button type="button" class="btn-quiet" data-status-sched="${item.id}" data-next-status="skipped" data-sched-date="${viewDate}">Skip today</button>
          ` : ""}
          ${isDayView && status === "skipped" ? `
            <button type="button" class="btn-quiet" data-status-sched="${item.id}" data-next-status="planned" data-sched-date="${viewDate}">Restore</button>
          ` : ""}
          <button type="button" class="btn-quiet" data-edit-sched="${item.id}">${isDayView && !isCustomDay ? "Edit" : "Edit"}</button>
          ${(!isDayView || isCustomDay) ? `
            <button type="button" class="btn-del" data-del-sched="${item.id}">Remove</button>
          ` : ""}
        </div>
      </div>
    `);
  }

  const builderHeading = editingItem
    ? (isOverrideEdit
        ? `Customize block for ${fmtShortDate(viewDate)}`
        : `Edit ${editingItem.recurrence === "once" ? "day block" : `${RECURRENCE_LABELS[editingItem.recurrence]} template block`}`)
    : isDayView
      ? `Add block for ${fmtShortDate(viewDate)}`
      : scheduleMode === "tpl_weekdays"
        ? "Add to Mon – Fri schedule"
        : scheduleMode === "tpl_sat"
          ? "Add to Saturday schedule"
          : "Add to Sunday schedule";

  const listHeading = isDayView
    ? fmtDateLabel(viewDate, data.today)
    : scheduleMode === "tpl_weekdays"
      ? (weekdayFilter === "all" ? "Monday to Friday schedule template" : `${RECURRENCE_LABELS[weekdayFilter].replace(/s$/, "")} schedule template`)
      : scheduleMode === "tpl_sat"
        ? "Saturday schedule template"
        : "Sunday schedule template";

  const leftBarHtml = isDayView
    ? `
      <div class="sched-date-nav">
        <button type="button" class="sched-step-btn" data-shift-date="-1" title="Previous day" aria-label="Previous day">←</button>
        <label class="sched-date-pill">
          <span>${esc(fmtDateLabel(viewDate, data.today))}</span>
          <input type="date" id="schedDatePicker" value="${viewDate}" aria-label="Choose date" />
        </label>
        <button type="button" class="sched-step-btn" data-shift-date="1" title="Next day" aria-label="Next day">→</button>
        ${!isToday ? `<button type="button" class="lp-ghost-btn" data-reset-today>Today</button>` : ""}
        ${data.schedule_date_customized ? `<button type="button" class="lp-ghost-btn" data-reset-day="${viewDate}" title="Remove one-off edits & skips for this date">Reset day</button>` : ""}
      </div>`
    : scheduleMode === "tpl_weekdays"
      ? `
      <div class="sched-subfilter" role="tablist" aria-label="Filter weekday template">
        ${[
          ["all", "All Mon–Fri"],
          ["mon", "Mon"],
          ["tue", "Tue"],
          ["wed", "Wed"],
          ["thu", "Thu"],
          ["fri", "Fri"],
        ].map(([k, lbl]) => `
          <button type="button" class="${weekdayFilter === k ? "is-active" : ""}" data-wd-filter="${k}">${lbl}</button>
        `).join("")}
      </div>`
      : `<div class="sched-tpl-label">${scheduleMode === "tpl_sat" ? "Weekly template · Practice & applications" : "Weekly template · Rest & a short review"}</div>`;

  return `
    <div class="tin-main sched-font">
    <div class="sched-bar">
      ${leftBarHtml}

      <div class="sched-mode-switch" role="tablist" aria-label="Schedule mode">
        <button type="button" class="${isDayView ? "is-active" : ""}" data-sched-mode="day">Per-day</button>
        <button type="button" class="${scheduleMode === "tpl_weekdays" ? "is-active" : ""}" data-sched-mode="tpl_weekdays">Mon – Fri</button>
        <button type="button" class="${scheduleMode === "tpl_sat" ? "is-active" : ""}" data-sched-mode="tpl_sat">Saturday</button>
        <button type="button" class="${scheduleMode === "tpl_sun" ? "is-active" : ""}" data-sched-mode="tpl_sun">Sunday</button>
      </div>
    </div>

    ${isDayView ? `
      <div class="sched-week-strip" aria-label="Quick day jump">
        ${weekDays.map((wd) => `
          <button type="button" class="sched-day-chip ${wd.iso === viewDate ? "is-selected" : ""} ${wd.iso === data.today ? "is-today" : ""}" data-pick-date="${wd.iso}">
            <span class="sched-day-chip__dow">${wd.dow}${wd.iso === data.today ? " · Today" : ""}</span>
            <span class="sched-day-chip__num">${wd.num}</span>
          </button>
        `).join("")}
      </div>
    ` : ""}

    ${spotlightHtml}

    ${(schedAddOpen || editingItem || prefillTimes) ? `
      <section class="card ${editingItem ? "card--violet" : "card--lime"}" id="scheduleBuilderCard">
        <h2>
          <span>${esc(builderHeading)}</span>
          <button type="button" class="link-btn" id="cancelEditSched">${editingItem ? "Cancel edit" : "Close"}</button>
        </h2>
        ${canScopeOverride ? `
          <div class="sched-scope-bar">
            <span class="sched-scope-bar__label">Apply change to:</span>
            <button type="button" class="sched-scope-btn ${editScope === "day" ? "is-active" : ""}" data-edit-scope="day">Only ${esc(fmtShortDate(viewDate))}</button>
            <button type="button" class="sched-scope-btn ${editScope === "template" ? "is-active" : ""}" data-edit-scope="template">Every ${esc(RECURRENCE_LABELS[editingItem.recurrence])} template</button>
          </div>
        ` : ""}
        <form class="sched-form" id="scheduleForm">
          <div class="sched-form__row add-row" style="margin-bottom:0;">
            <input class="grow" name="title" placeholder="What are you focusing on?" value="${esc(editingItem?.title || "")}" required />
            <div class="sched-time-pair">
              <input type="time" name="start_time" id="schedStartInput" value="${defaults.start_time}" required aria-label="Start time" />
              <span class="sched-time-sep">to</span>
              <input type="time" name="end_time" id="schedEndInput" value="${defaults.end_time}" required aria-label="End time" />
            </div>
            <select name="category" aria-label="Category">
              ${["Focus", "Work", "Study", "Health", "Personal"].map((c) =>
                `<option value="${c}" ${activeCategory === c ? "selected" : ""}>${c}</option>`
              ).join("")}
            </select>
            <select name="recurrence" id="schedRecurrenceSelect" aria-label="Recurrence" style="${isOverrideEdit ? "display:none;" : ""}">
              ${RECURRENCE_OPTIONS.map(([val, label]) => {
                const optLabel = (val === "once" && isDayView) ? `Only ${fmtShortDate(specificVal)}` : label;
                return `<option value="${val}" ${activeRecurrence === val ? "selected" : ""}>${esc(optLabel)}</option>`;
              }).join("")}
            </select>
            <input type="date" name="specific_date" id="schedSpecificDate" value="${specificVal}" style="${!isOverrideEdit && !isDayView && activeRecurrence === "once" ? "" : "display:none;"}" aria-label="Specific date" />
          </div>
          <div class="sched-custom-days" id="schedCustomDaysRow" style="${!isOverrideEdit && activeRecurrence === "custom" ? "" : "display:none;"}">
            <span class="sched-custom-days__label">Repeat on:</span>
            ${[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const on = Array.isArray(editingItem?.days_of_week) ? editingItem.days_of_week.includes(d) : [1, 3, 5].includes(d);
              return `<button type="button" class="sched-day-toggle ${on ? "is-on" : ""}" data-custom-dow="${d}">${ISO_DAY_SHORT[d]}</button>`;
            }).join("")}
          </div>
          <div class="sched-form__row add-row" style="margin-bottom:0;">
            <input class="grow" name="notes" placeholder="Optional note or concrete outcome for this block…" value="${esc(editingItem?.notes || "")}" />
            <button class="btn" type="submit">${editingItem ? (isOverrideEdit ? `Save for ${fmtShortDate(viewDate)}` : "Save template") : "Add block"}</button>
          </div>
          <div id="schedErrorBox" class="sched-error" style="${scheduleError ? "" : "display:none;"}">${esc(scheduleError)}</div>
        </form>
      </section>
    ` : ""}

    <section class="tin-clean-sec">
      <div class="tin-clean-sec__head">
        <div>
          <h2>${esc(listHeading)}</h2>
          <small>${isDayView
            ? `${doneCount} of ${plannedItems.length} done`
            : `${listToRender.length} template blocks`}</small>
        </div>
        <button type="button" class="tin-icon-add ${(schedAddOpen || editingItem || prefillTimes) ? "is-open" : ""}" data-toggle-sched-add title="${(schedAddOpen || editingItem || prefillTimes) ? "Close" : "Add schedule block"}" aria-label="Add schedule block">${(schedAddOpen || editingItem || prefillTimes) ? "×" : "+"}</button>
      </div>
      <div class="sched-timeline">
        ${rowsHtml.join("") || `<div class="empty">${
          isDayView
            ? "Nothing scheduled for this day — tap + to add a block."
            : "No blocks in this template yet — tap + to add one."
        }</div>`}
      </div>
    </section>
    </div>
  `;
}

function renderTodaySparkCard() {
  const sparks = (data.sparks || []).filter((s) => !s.is_archived);
  if (sparks.length === 0) {
    return `
      <section class="card card--violet sched-font" style="padding:18px 24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <span style="font-size:15px;color:var(--lp-ink-2);font-weight:500;">Heard an insight from a podcast, book, or conversation worth keeping?</span>
          <button type="button" class="link-btn" data-jump-tab="sparks">Capture a spark ↗</button>
        </div>
      </section>
    `;
  }
  const recall = pickRecallSpark(sparks, data.today, sparkShuffleOffset);
  return `
    <section class="spark-recall spark-recall--${lensKey(recall.lens)}">
      <div class="spark-recall__top">
        <span class="spark-recall__eyebrow">Spark to remember · ${sparks.length} saved</span>
        <div class="spark-recall__actions">
          <button type="button" class="btn-quiet" data-shuffle-spark title="Show another spark">Shuffle ↻</button>
          <button type="button" class="link-btn" data-jump-tab="sparks">All sparks ↗</button>
        </div>
      </div>
      <div class="spark-recall__quote">“${esc(recall.insight)}”</div>
      ${recall.takeaway ? `<div class="spark-takeaway"><strong>Rule</strong><span>${esc(recall.takeaway)}</span></div>` : ""}
      <div class="spark-recall__foot">
        <div class="spark-card__badges">
          <span class="${lensPillClass(recall.lens)}">${esc(recall.lens)}</span>
          ${recall.source ? `<span class="pill pill--source">${esc(recall.source)}</span>` : ""}
          ${recall.recall_count > 0 ? `<span class="pill">Recalled ${recall.recall_count}×</span>` : ""}
        </div>
        <div class="spark-recall__actions">
          ${renderSparkLinkBtn(recall)}
          ${renderRateSelect(recall)}
          <button type="button" class="btn-quiet" data-recall-spark="${recall.id}">Remembered ✓</button>
        </div>
      </div>
    </section>
  `;
}

function renderSparks() {
  const allSparks = data.sparks || [];
  const activeSparks = allSparks.filter((s) => !s.is_archived);
  const archivedSparks = allSparks.filter((s) => s.is_archived);
  const isArchivedTab = sparkLensFilter === "archived";
  const editingSpark = editingSparkId ? allSparks.find((s) => s.id === editingSparkId) || null : null;
  const editingLink = editingSpark ? parseSparkLink(editingSpark.source_url) : null;
  const activeLens = editingSpark ? editingSpark.lens : "Mindset";
  const activeImp = editingSpark ? Number(editingSpark.importance || 7) : 8;
  const recall = activeSparks.length > 0 ? pickRecallSpark(activeSparks, data.today, sparkShuffleOffset) : null;

  const q = sparkSearch.trim().toLowerCase();
  const basePool = isArchivedTab ? archivedSparks : activeSparks;
  const filtered = basePool
    .filter((s) => {
      if (!isArchivedTab && sparkLensFilter !== "all" && s.lens !== sparkLensFilter) return false;
      if (q) {
        const hay = `${s.insight} ${s.takeaway} ${s.source} ${s.lens}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sparkSort === "rating") {
        const diff = Number(b.importance || 7) - Number(a.importance || 7);
        if (diff !== 0) return diff;
      }
      return b.id - a.id;
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / SPARK_PAGE_SIZE));
  if (sparkPage > totalPages) sparkPage = totalPages;
  if (sparkPage < 1) sparkPage = 1;
  const startIdx = (sparkPage - 1) * SPARK_PAGE_SIZE;
  const paged = filtered.slice(startIdx, startIdx + SPARK_PAGE_SIZE);
  const showFrom = filtered.length === 0 ? 0 : startIdx + 1;
  const showTo = Math.min(filtered.length, startIdx + SPARK_PAGE_SIZE);

  return `
    <div class="tin-main sched-font">
      <div class="tin-clean-sec__head">
        <div>
          <h2>Sparks</h2>
          <small>${activeSparks.length} active${archivedSparks.length ? ` · ${archivedSparks.length} archived` : ""}</small>
        </div>
        <button type="button" class="tin-icon-add ${(sparkAddOpen || editingSpark) ? "is-open" : ""}" data-toggle-spark-add title="${(sparkAddOpen || editingSpark) ? "Close" : "Capture a spark"}" aria-label="Capture a spark">${(sparkAddOpen || editingSpark) ? "×" : "+"}</button>
      </div>
      ${sparkToast ? `<div style="font-size:13.5px;font-weight:600;color:var(--lp-emerald);">${esc(sparkToast)}</div>` : ""}

      ${(sparkAddOpen || editingSpark) ? `
        <section class="card ${lensCardWashClass(activeLens)}" id="sparkBuilderCard">
          <h2>
            <span>${editingSpark ? "Edit spark" : "Capture a spark"}</span>
            <button type="button" class="link-btn" id="cancelEditSpark">${editingSpark ? "Cancel edit" : "Close"}</button>
          </h2>
          <form id="sparkForm" style="display:flex;flex-direction:column;gap:10px;">
            <textarea name="insight" rows="2" placeholder="What felt true or clicked for you? Write it in your own words…" required>${esc(editingSpark?.insight || "")}</textarea>
            <div class="add-row" style="margin-bottom:0;">
              <input class="grow" name="takeaway" placeholder="How to apply it / one-line rule (optional)…" value="${esc(editingSpark?.takeaway || "")}" />
            </div>
            <div class="add-row" style="margin-bottom:0;">
              <input class="grow" name="source_url" id="sparkSourceUrl" type="text" inputmode="url" placeholder="YouTube or source URL (optional) — e.g. https://youtu.be/..." value="${esc(editingLink ? editingLink.cleanUrl : (editingSpark?.source_url || ""))}" />
              <input class="spark-ts-input" name="source_ts" id="sparkSourceTs" placeholder="Time (e.g. 14:32)" title="Exact YouTube timestamp — MM:SS, H:MM:SS, or seconds" value="${esc(editingLink?.tsLabel || "")}" />
            </div>
            <div class="add-row" style="margin-bottom:0;">
              <input class="grow" name="source" placeholder="Source — e.g. Huberman podcast, book, conversation (optional)…" value="${esc(editingSpark?.source || "")}" />
              <select name="lens" id="sparkLensSelect" aria-label="Lens">
                ${SPARK_LENSES.map(([val, lbl]) =>
                  `<option value="${val}" ${activeLens === val ? "selected" : ""}>${esc(lbl)}</option>`
                ).join("")}
              </select>
              <select name="importance" aria-label="Importance (1–10)" title="How important is this? (1–10)">
                ${[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) =>
                  `<option value="${n}" ${activeImp === n ? "selected" : ""}>${n} / 10</option>`
                ).join("")}
              </select>
              <button class="btn" type="submit">${editingSpark ? "Save changes" : "Save spark"}</button>
            </div>
          </form>
        </section>
      ` : ""}

      ${recall && activeSparks.length > 1 ? `
        <section class="spark-recall spark-recall--${lensKey(recall.lens)}">
          <div class="spark-recall__top">
            <span class="spark-recall__eyebrow">Daily recall · Lock it into memory</span>
            <div class="spark-recall__actions">
              ${renderSparkLinkBtn(recall)}
              ${renderRateSelect(recall)}
              <button type="button" class="btn-quiet" data-shuffle-spark>Shuffle ↻</button>
              <button type="button" class="btn-quiet" data-recall-spark="${recall.id}">Remembered ✓</button>
            </div>
          </div>
          <div class="spark-recall__quote">“${esc(recall.insight)}”</div>
          ${recall.takeaway ? `<div class="spark-takeaway"><strong>Rule</strong><span>${esc(recall.takeaway)}</span></div>` : ""}
          <div class="spark-card__badges">
            <span class="${lensPillClass(recall.lens)}">${esc(recall.lens)}</span>
            ${recall.source ? `<span class="pill pill--source">${esc(recall.source)}</span>` : ""}
            ${recall.recall_count > 0 ? `<span class="pill">Recalled ${recall.recall_count}×</span>` : ""}
          </div>
        </section>
      ` : ""}

      <div class="spark-toolbar" id="sparkToolbar">
        <div class="sched-subfilter" role="tablist" aria-label="Filter sparks">
          <button type="button" class="${sparkLensFilter === "all" ? "is-active" : ""}" data-spark-filter="all">All (${activeSparks.length})</button>
          ${SPARK_LENSES.map(([val]) => {
            const c = activeSparks.filter((s) => s.lens === val).length;
            const k = lensKey(val);
            return `<button type="button" class="${sparkLensFilter === val ? "is-active" : ""}" data-spark-filter="${val}"><span class="spark-dot spark-dot--${k}"></span>${val}${c ? ` (${c})` : ""}</button>`;
          }).join("")}
          <button type="button" class="${isArchivedTab ? "is-active" : ""}" data-spark-filter="archived">Archived${archivedSparks.length ? ` (${archivedSparks.length})` : ""}</button>
        </div>
        <div class="spark-toolbar__right">
          <div class="spark-sort" role="tablist" aria-label="View mode">
            <button type="button" class="${sparkView === "cards" ? "is-active" : ""}" data-spark-view="cards" title="Card view">Cards</button>
            <button type="button" class="${sparkView === "list" ? "is-active" : ""}" data-spark-view="list" title="Compact list view">List</button>
          </div>
          <div class="spark-sort" role="tablist" aria-label="Sort sparks">
            <button type="button" class="${sparkSort === "recent" ? "is-active" : ""}" data-spark-sort="recent">Recent</button>
            <button type="button" class="${sparkSort === "rating" ? "is-active" : ""}" data-spark-sort="rating">Rating</button>
          </div>
          <input type="search" class="spark-search" id="sparkSearchInput" placeholder="Search thoughts or sources…" value="${esc(sparkSearch)}" aria-label="Search sparks" />
        </div>
      </div>

      ${paged.length > 0 ? `
        ${sparkView === "list" ? `
          <div class="spark-list">
            ${paged.map((s) => `
              <article class="spark-row spark-row--${lensKey(s.lens)} ${s.is_archived ? "is-archived" : ""}">
                <div class="spark-row__main">
                  <div class="spark-row__meta">
                    <span class="${lensPillClass(s.lens)}">${esc(s.lens)}</span>
                    ${s.source ? `<span class="pill pill--source">${esc(s.source)}</span>` : ""}
                    <span class="spark-card__date">${s.created_date}${s.recall_count > 0 ? ` · ${s.recall_count}×` : ""}</span>
                  </div>
                  <div class="spark-row__insight">${esc(s.insight)}</div>
                  ${s.takeaway ? `<div class="spark-row__takeaway"><strong>→ </strong>${esc(s.takeaway)}</div>` : ""}
                </div>
                <div class="spark-row__actions">
                  ${renderSparkLinkBtn(s)}
                  ${renderRateSelect(s)}
                  <button type="button" class="btn-quiet" data-spark-to-protocol="${s.id}" title="Turn this insight into a 7–30 day daily Protocol">Protocol ↗</button>
                  <button type="button" class="btn-quiet" data-spark-to-note="${s.id}" title="Expand into a full note in LimePane Notes">Notes ↗</button>
                  <button type="button" class="btn-quiet" data-edit-spark="${s.id}">Edit</button>
                  <button type="button" class="btn-quiet" data-archive-spark="${s.id}" data-archive-next="${s.is_archived ? "0" : "1"}">${s.is_archived ? "Restore" : "Archive"}</button>
                  <button type="button" class="btn-del" data-del-spark="${s.id}">Remove</button>
                </div>
              </article>
            `).join("")}
          </div>
        ` : `
          <div class="spark-grid">
            ${paged.map((s) => `
              <article class="spark-card spark-card--${lensKey(s.lens)} ${s.is_archived ? "is-archived" : ""}">
                <div style="display:flex;flex-direction:column;gap:12px;">
                  <div class="spark-card__top">
                    <div class="spark-card__badges">
                      <span class="${lensPillClass(s.lens)}">${esc(s.lens)}</span>
                      ${s.source ? `<span class="pill pill--source">${esc(s.source)}</span>` : ""}
                    </div>
                    ${renderRateSelect(s)}
                  </div>
                  <div class="spark-card__insight">${esc(s.insight)}</div>
                  ${s.takeaway ? `<div class="spark-card__takeaway"><strong style="color:var(--lp-accent-text);">→ </strong>${esc(s.takeaway)}</div>` : ""}
                </div>
                <div class="spark-card__foot">
                  <span class="spark-card__date">${s.created_date}${s.recall_count > 0 ? ` · Recalled ${s.recall_count}×` : ""}</span>
                  <div class="spark-card__btns">
                    ${renderSparkLinkBtn(s)}
                    <button type="button" class="btn-quiet" data-spark-to-protocol="${s.id}" title="Turn this insight into a 7–30 day daily Protocol">Try as Protocol ↗</button>
                    <button type="button" class="btn-quiet" data-spark-to-note="${s.id}" title="Expand into a full note in LimePane Notes">Send to Notes ↗</button>
                    <button type="button" class="btn-quiet" data-edit-spark="${s.id}">Edit</button>
                    <button type="button" class="btn-quiet" data-archive-spark="${s.id}" data-archive-next="${s.is_archived ? "0" : "1"}">${s.is_archived ? "Restore" : "Archive"}</button>
                    <button type="button" class="btn-del" data-del-spark="${s.id}">Remove</button>
                  </div>
                </div>
              </article>
            `).join("")}
          </div>
        `}
        ${totalPages > 1 ? `
          <div class="spark-pager" aria-label="Sparks pagination">
            <span class="spark-pager__info">Showing ${showFrom}–${showTo} of ${filtered.length}</span>
            <div class="spark-pager__btns">
              <button type="button" class="btn-quiet" data-spark-page="${sparkPage - 1}" ${sparkPage <= 1 ? "disabled" : ""}>← Prev</button>
              <span class="spark-pager__num">Page ${sparkPage} / ${totalPages}</span>
              <button type="button" class="btn-quiet" data-spark-page="${sparkPage + 1}" ${sparkPage >= totalPages ? "disabled" : ""}>Next →</button>
            </div>
          </div>
        ` : ""}
      ` : `
        <section class="card">
          <div class="empty">${isArchivedTab
            ? "No archived sparks yet — archive sparks you've already internalized to keep your active deck crisp."
            : activeSparks.length === 0
              ? "No active sparks yet — drop your next podcast discovery or sudden realization above, and TimeIsNow will resurface one each day on Today."
              : "No sparks match this filter."}</div>
        </section>
      `}
    </div>
  `;
}

function renderTodos() {
  return `
    <section class="tin-clean-sec sched-font">
      <div class="tin-clean-sec__head">
        <div>
          <h2>Tasks</h2>
          <small>${data.todos.length} total</small>
        </div>
        <button type="button" class="tin-icon-add ${todoAddOpen ? "is-open" : ""}" data-toggle-todo-add title="${todoAddOpen ? "Close" : "Add task"}" aria-label="Add task">${todoAddOpen ? "×" : "+"}</button>
      </div>
      ${todoAddOpen ? `
        <form class="add-row tin-inline-add" id="todoForm">
          <input class="grow" name="title" placeholder="What needs doing?" required />
          <select name="category"><option>Personal</option><option>Study</option><option>Work</option></select>
          <select name="priority"><option>High</option><option selected>Medium</option><option>Low</option></select>
          <input type="date" name="due_date" />
          <button class="btn" type="submit">Add task</button>
        </form>
      ` : ""}
      <div class="item-list">
        ${data.todos.map((t) => `
          <div class="item ${t.is_done ? "is-done" : ""}">
            <input type="checkbox" data-toggle-todo="${t.id}" ${t.is_done ? "checked" : ""} />
            <span class="title">${esc(t.title)}</span>
            <span class="pill">${esc(t.category)}</span>
            <span class="pill">${esc(t.priority)}</span>
            ${t.due_date ? `<span class="pill">${t.due_date}</span>` : ""}
            <button type="button" class="btn-del" data-del-todo="${t.id}">Remove</button>
          </div>`).join("") || `<div class="empty">No tasks yet — tap + to add your first one.</div>`}
      </div>
    </section>
  `;
}

function renderHabits() {
  const protocols = data.protocols || [];
  const activeProtos = protocols.filter((p) => p.status === "active" || p.status === "paused");
  const pastProtos = protocols.filter((p) => p.status === "completed" || p.status === "archived");
  const visibleProtos = protoShowArchived ? pastProtos : activeProtos;

  const editingProto = editingProtoId ? protocols.find((p) => p.id === editingProtoId) || null : null;
  const draft = protoDraft || (editingProto ? {
    title: editingProto.title,
    source: editingProto.source || "",
    source_url: parseSparkLink(editingProto.source_url)?.cleanUrl || editingProto.source_url || "",
    source_ts: parseSparkLink(editingProto.source_url)?.tsLabel || "",
    duration_days: editingProto.duration_days || 14,
    accent: editingProto.accent || "emerald",
    stepsText: (editingProto.steps || []).map((st) => st.label).join("\n"),
    spark_id: editingProto.spark_id || null,
  } : {
    title: "",
    source: "",
    source_url: "",
    source_ts: "",
    duration_days: 14,
    accent: "emerald",
    stepsText: "",
    spark_id: null,
  });

  const yesLogs = data.yes_logs || [];
  const weekStart = getWeekStartIso(data.today);
  const weekCount = yesLogs.filter((y) => y.entry_date >= weekStart).length;
  const segments = Array.from({ length: yesWeeklyTarget }, (_, i) =>
    `<span class="yes-seg ${i < weekCount ? "is-filled" : ""}"></span>`
  ).join("");

  return `
    <div class="tin-main sched-font">
      <section class="proto-section">
        <div class="proto-section__bar">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <h2 style="margin:0;font-size:20px;letter-spacing:-0.02em;">Protocols &amp; Experiments</h2>
            <button type="button" class="tin-icon-add ${protoFormOpen ? "is-open" : ""}" id="toggleProtoFormBtn" title="${protoFormOpen ? "Close builder" : "New Protocol"}" aria-label="New Protocol">${protoFormOpen ? "×" : "+"}</button>
            <div class="sched-subfilter" role="tablist">
              <button type="button" class="${!protoShowArchived ? "is-active" : ""}" data-proto-tab="active">Active (${activeProtos.length})</button>
              <button type="button" class="${protoShowArchived ? "is-active" : ""}" data-proto-tab="past">Completed${pastProtos.length ? ` (${pastProtos.length})` : ""}</button>
            </div>
          </div>
        </div>

        ${protoFormOpen ? `
          <section class="card card--emerald" id="protoBuilderCard">
            <h2>
              <span>${editingProto ? "Edit protocol" : "Start a finite protocol"}</span>
              <small>Test a podcast or book routine for 7–30 days</small>
            </h2>
            <form id="protoForm" style="display:flex;flex-direction:column;gap:10px;">
              <div class="add-row" style="margin-bottom:0;">
                <input class="grow" name="title" placeholder="Protocol name — e.g. Huberman Morning Routine" value="${esc(draft.title)}" required />
                <select name="duration_days" aria-label="Duration">
                  ${[7, 14, 21, 30, 60].map((d) =>
                    `<option value="${d}" ${Number(draft.duration_days) === d ? "selected" : ""}>${d} days</option>`
                  ).join("")}
                </select>
                <select name="accent" aria-label="Color accent">
                  ${PROTO_ACCENTS.map(([val, lbl]) =>
                    `<option value="${val}" ${draft.accent === val ? "selected" : ""}>${lbl}</option>`
                  ).join("")}
                </select>
              </div>
              <div class="add-row" style="margin-bottom:0;">
                <input class="grow" name="source" placeholder="Source — e.g. Huberman Lab, Raj Shamani, Atomic Habits (optional)" value="${esc(draft.source)}" />
                <input class="grow" name="source_url" id="protoSourceUrl" type="text" inputmode="url" placeholder="YouTube or source URL (optional)" value="${esc(draft.source_url)}" />
                <input class="spark-ts-input" name="source_ts" id="protoSourceTs" placeholder="Time (e.g. 14:32)" value="${esc(draft.source_ts)}" />
              </div>
              <textarea name="steps_text" rows="4" placeholder="Daily steps (one per line, up to 8):&#10;10 min outdoor sunlight right after waking&#10;Delay caffeine 90 minutes&#10;No screens 45 min before sleep" required>${esc(draft.stepsText)}</textarea>
              <div style="display:flex;justify-content:flex-end;gap:8px;">
                <button type="button" class="btn-quiet" id="cancelProtoForm">Cancel</button>
                <button class="btn" type="submit">${editingProto ? "Save protocol" : "Start protocol"}</button>
              </div>
            </form>
          </section>
        ` : ""}

        ${visibleProtos.length > 0 ? `
          <div class="proto-grid">
            ${visibleProtos.map((p) => {
              const prog = protocolProgress(p, data.today);
              const steps = Array.isArray(p.steps) ? p.steps : [];
              const doneSet = new Set(p.done_today_steps || []);
              const isPaused = p.status === "paused";
              const isPast = p.status === "completed" || p.status === "archived";
              return `
                <article class="proto-card proto-card--${esc(p.accent || "emerald")} ${isPaused ? "is-paused" : ""}">
                  <div class="proto-card__head">
                    <div style="min-width:0;">
                      <div class="proto-card__eyebrow">
                        ${isPaused ? "Paused · " : isPast ? "Completed · " : ""}Day ${prog.day} / ${prog.dur} · ${p.active_days || 0} active ${p.active_days === 1 ? "day" : "days"}
                      </div>
                      <h3 class="proto-card__title">${esc(p.title)}</h3>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      ${p.source ? `<span class="pill pill--source">${esc(p.source)}</span>` : ""}
                      ${renderSparkLinkBtn(p)}
                    </div>
                  </div>
                  <div class="proto-progress"><i style="width:${prog.pct}%"></i></div>
                  <div class="proto-steps">
                    ${steps.map((st) => {
                      const checked = doneSet.has(st.id);
                      return `
                        <label class="proto-step ${checked ? "is-done" : ""}">
                          <input type="checkbox" data-toggle-proto-step="${p.id}|${esc(st.id)}" ${checked ? "checked" : ""} ${isPast ? "disabled" : ""} />
                          <span>${esc(st.label)}</span>
                        </label>
                      `;
                    }).join("")}
                  </div>
                  <div class="proto-card__foot">
                    <span class="spark-card__date">Started ${fmtShortDate(p.start_date)}</span>
                    <div class="spark-card__btns">
                      ${!isPast ? `
                        <button type="button" class="btn-quiet" data-proto-status="${p.id}" data-next-status="${isPaused ? "active" : "paused"}">${isPaused ? "Resume" : "Pause"}</button>
                        <button type="button" class="btn-quiet" data-proto-graduate="${p.id}" title="Complete this protocol and promote it to your permanent Daily Habits">Graduate ✓</button>
                      ` : `
                        <button type="button" class="btn-quiet" data-proto-status="${p.id}" data-next-status="active">Restart</button>
                      `}
                      <button type="button" class="btn-quiet" data-edit-proto="${p.id}">Edit</button>
                      <button type="button" class="btn-del" data-del-proto="${p.id}">Remove</button>
                    </div>
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        ` : `
          <section class="card">
            <div class="empty">${protoShowArchived
              ? "No completed protocols yet."
              : "No active protocols yet — click “+ New Protocol” above or promote any saved Spark into a 7–30 day experiment."}</div>
          </section>
        `}
      </section>

      <div class="grid-2">
        <section class="tin-clean-sec">
          <div class="tin-clean-sec__head">
            <div>
              <h2>Daily habits</h2>
              <small>${data.habits.length} ${data.habits.length === 1 ? "habit" : "habits"}</small>
            </div>
            <button type="button" class="tin-icon-add ${habitAddOpen ? "is-open" : ""}" data-toggle-habit-add title="${habitAddOpen ? "Close" : "Add daily habit"}" aria-label="Add daily habit">${habitAddOpen ? "×" : "+"}</button>
          </div>
          ${habitAddOpen ? `
            <form class="add-row tin-inline-add" id="habitForm">
              <input class="grow" name="title" placeholder="New daily habit…" required />
              <button class="btn" type="submit">Add</button>
            </form>
          ` : ""}
          <div class="item-list">
            ${data.habits.map((h) => `
              <div class="item ${h.done_today ? "is-done" : ""}">
                <input type="checkbox" data-toggle-habit="${h.id}" ${h.done_today ? "checked" : ""} />
                <span class="title">${esc(h.title)}</span>
                <span class="pill">${h.total_logs} days</span>
                <button type="button" class="btn-del" data-del-habit="${h.id}">Remove</button>
              </div>`).join("") || `<div class="empty">No habits yet — tap + to add one.</div>`}
          </div>
        </section>
        <section class="tin-clean-sec">
          <div class="tin-clean-sec__head">
            <div>
              <h2>Goals</h2>
              <small>${data.goals.length} ${data.goals.length === 1 ? "goal" : "goals"}</small>
            </div>
            <button type="button" class="tin-icon-add ${goalAddOpen ? "is-open" : ""}" data-toggle-goal-add title="${goalAddOpen ? "Close" : "Add goal"}" aria-label="Add goal">${goalAddOpen ? "×" : "+"}</button>
          </div>
          ${goalAddOpen ? `
            <form class="add-row tin-inline-add" id="goalForm">
              <input class="grow" name="title" placeholder="New goal…" required />
              <button class="btn" type="submit">Add</button>
            </form>
          ` : ""}
          <div class="item-list">
            ${data.goals.map((g) => `
              <div class="item">
                <span class="title">${esc(g.title)}</span>
                <input type="range" min="0" max="100" value="${g.progress_pct}" data-goal-pct="${g.id}" style="width:110px;accent-color:var(--lp-accent-text);" />
                <span class="pill">${g.progress_pct}%</span>
                <button type="button" class="btn-del" data-del-goal="${g.id}">Remove</button>
              </div>`).join("") || `<div class="empty">No goals yet — tap + to add one.</div>`}
          </div>
        </section>
      </div>
    </div>
  `;
}

function renderFinance() {
  const income = data.finance.filter((f) => f.kind === "income").reduce((s, f) => s + f.amount, 0);
  const expense = data.finance.filter((f) => f.kind === "expense").reduce((s, f) => s + f.amount, 0);
  return `
    <div class="kpi-row">
      <div class="card"><div class="kpi__label">Income</div><div class="kpi__val">${money(income)}</div></div>
      <div class="card"><div class="kpi__label">Expenses</div><div class="kpi__val">${money(expense)}</div></div>
      <div class="card"><div class="kpi__label">Net balance</div><div class="kpi__val">${money(income - expense)}</div></div>
      <div class="card"><div class="kpi__label">Transactions</div><div class="kpi__val">${data.finance.length}</div></div>
    </div>
    <section class="tin-clean-sec sched-font">
      <div class="tin-clean-sec__head">
        <div>
          <h2>Transactions</h2>
          <small>${data.finance.length} logged</small>
        </div>
        <button type="button" class="tin-icon-add ${finAddOpen ? "is-open" : ""}" data-toggle-fin-add title="${finAddOpen ? "Close" : "Log transaction"}" aria-label="Log transaction">${finAddOpen ? "×" : "+"}</button>
      </div>
      ${finAddOpen ? `
        <form class="add-row tin-inline-add" id="finForm">
          <select name="kind"><option value="expense">Expense</option><option value="income">Income</option></select>
          <input type="number" step="0.01" name="amount" placeholder="Amount" required style="width:130px" />
          <input class="grow" name="label" placeholder="Description" required />
          <input name="category" placeholder="Category" value="Personal" style="width:130px" />
          <input type="date" name="entry_date" value="${data.today}" />
          <button class="btn" type="submit">Save entry</button>
        </form>
      ` : ""}
      <div class="item-list">
        ${data.finance.map((f) => `
          <div class="item">
            <span class="pill pill--${f.kind}">${f.kind}</span>
            <span class="title">${esc(f.label || f.category)}</span>
            <span class="pill">${esc(f.category)}</span>
            <span class="pill">${f.entry_date}</span>
            <strong>${money(f.amount)}</strong>
            <button type="button" class="btn-del" data-del-fin="${f.id}">Remove</button>
          </div>`).join("") || `<div class="empty">No transactions logged yet — tap + to log one.</div>`}
      </div>
    </section>
  `;
}

function resolveJournalColor(entry) {
  const valid = JOURNAL_COLORS.map(([k]) => k);
  if (entry?.card_color && valid.includes(entry.card_color)) return entry.card_color;
  return valid[(Number(entry?.id || 0)) % valid.length];
}

function randomJournalColor() {
  return JOURNAL_COLORS[Math.floor(Math.random() * JOURNAL_COLORS.length)][0];
}

function wordCount(text) {
  const t = String(text || "").trim();
  return t ? t.split(/\s+/).length : 0;
}

function renderJournal() {
  const entries = data.journal || [];
  const favCount = entries.filter((e) => e.is_favorite).length;
  const q = journalSearch.trim().toLowerCase();
  const filtered = entries.filter((j) => {
    if (journalFilter === "fav" && !j.is_favorite) return false;
    if (q) {
      const hay = `${j.title} ${j.content} ${j.entry_date}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const writerHtml = journalEditor ? `
    <div class="j-writer j-tone--${journalEditor.card_color}" id="journalWriterOverlay" role="dialog" aria-modal="true" aria-label="Journal writer">
      <div class="j-writer__bar">
        <div class="j-writer__meta">
          <button type="button" class="lp-ghost-btn" id="closeJournalWriter">← Back</button>
          <input type="date" id="jwDate" value="${esc(journalEditor.entry_date)}" aria-label="Entry date" />
          <select id="jwMood" aria-label="Mood">
            <option value="">Mood</option>
            ${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${String(journalEditor.mood || "") === String(n) ? "selected" : ""}>Mood ${n}/5</option>`).join("")}
          </select>
          <select id="jwEnergy" aria-label="Energy">
            <option value="">Energy</option>
            ${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${String(journalEditor.energy || "") === String(n) ? "selected" : ""}>Energy ${n}/5</option>`).join("")}
          </select>
          <div class="j-writer__swatches" title="Pick card color for your mood">
            ${JOURNAL_COLORS.map(([k, lbl]) => `
              <button type="button" class="j-swatch j-swatch--${k} ${journalEditor.card_color === k ? "is-active" : ""}" data-jw-color="${k}" title="${lbl}" aria-label="${lbl}"></button>
            `).join("")}
          </div>
        </div>
        <div class="j-writer__actions">
          <span class="j-wordcount" id="jwWordCount">${wordCount(journalEditor.content)} words</span>
          ${journalEditor.id ? `<button type="button" class="btn-del" id="jwDeleteBtn">Delete</button>` : ""}
          <button type="button" class="btn" id="jwSaveBtn" style="min-height:38px;padding:0 18px;">Save entry</button>
        </div>
      </div>
      <div class="j-writer__canvas">
        <input class="j-writer__title" id="jwTitle" placeholder="Give this entry a title…" value="${esc(journalEditor.title)}" />
        <textarea class="j-writer__body" id="jwContent" placeholder="Write freely — what happened today, how did it feel, and what matters tomorrow?">${esc(journalEditor.content)}</textarea>
      </div>
    </div>
  ` : "";

  return `
    <div class="tin-main sched-font">
      <div class="j-toolbar">
        <div class="j-toolbar__left">
          <div class="sched-subfilter" role="tablist" aria-label="Filter journal">
            <button type="button" class="${journalFilter === "all" ? "is-active" : ""}" data-j-filter="all">All (${entries.length})</button>
            <button type="button" class="${journalFilter === "fav" ? "is-active" : ""}" data-j-filter="fav">★ Favorites (${favCount})</button>
          </div>
          <input type="search" class="spark-search" id="journalSearchInput" placeholder="Search entries…" value="${esc(journalSearch)}" aria-label="Search journal" />
        </div>
        <button type="button" class="j-add-btn" id="openNewJournalBtn">
          <span class="j-add-btn__plus" aria-hidden="true">+</span>
          <span>New entry</span>
        </button>
      </div>

      ${filtered.length > 0 ? `
        <div class="j-grid">
          ${filtered.map((j) => {
            const col = resolveJournalColor(j);
            return `
              <article class="j-card j-tone--${col}" data-open-journal="${j.id}">
                <div style="display:flex;flex-direction:column;gap:8px;">
                  <div class="j-card__top">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <span class="j-card__date">${esc(j.entry_date)}</span>
                      ${j.mood ? `<span class="pill">Mood ${j.mood}/5</span>` : ""}
                      ${j.energy ? `<span class="pill">Energy ${j.energy}/5</span>` : ""}
                    </div>
                    <button type="button" class="j-star ${j.is_favorite ? "is-fav" : ""}" data-fav-journal="${j.id}" data-fav-next="${!j.is_favorite}" data-stop-open title="Favorite">${j.is_favorite ? "★" : "☆"}</button>
                  </div>
                  <div class="j-card__title">${esc(j.title || "Untitled Entry")}</div>
                  <div class="j-card__excerpt">${esc(j.content)}</div>
                </div>
                <div class="j-card__foot">
                  <span class="j-card__date">${wordCount(j.content)} words</span>
                  <button type="button" class="btn-del" data-del-journal="${j.id}" data-stop-open>Remove</button>
                </div>
              </article>
            `;
          }).join("")}
        </div>
      ` : `
        <section class="card" style="text-align:center;padding:42px 24px;">
          <div class="empty" style="margin-bottom:14px;">${entries.length === 0
            ? "Your journal is quiet — click + New entry to open a full-screen writing space."
            : "No journal entries match this filter."}</div>
          ${entries.length === 0 ? `<button type="button" class="j-add-btn" id="openNewJournalEmptyBtn"><span class="j-add-btn__plus">+</span><span>Start writing</span></button>` : ""}
        </section>
      `}
    </div>
    ${writerHtml}
  `;
}

function render() {
  if (!data) return;
  syncNavVisibility();
  document.body.dataset.tab = tab;
  if (heroTitle) heroTitle.textContent = TAB_TITLES[tab] || "Today";
  document.querySelectorAll(".tin-nav button").forEach((b) => b.classList.toggle("is-active", b.dataset.tab === tab));
  mainView.innerHTML =
    tab === "today" ? renderToday() :
    tab === "schedule" ? renderSchedule() :
    tab === "sparks" ? renderSparks() :
    tab === "todos" ? renderTodos() :
    tab === "habits" ? renderHabits() :
    tab === "finance" ? renderFinance() :
    renderJournal();
  bind();
}

function bind() {
  mainView.querySelectorAll("[data-jump-tab]").forEach((el) =>
    el.addEventListener("click", () => { tab = el.dataset.jumpTab; render(); }));

  // Schedule interactions
  mainView.querySelectorAll("[data-pick-date]").forEach((el) =>
    el.addEventListener("click", () => {
      selectedDate = el.dataset.pickDate;
      scheduleMode = "day";
      load();
    }));

  mainView.querySelectorAll("[data-shift-date]").forEach((el) =>
    el.addEventListener("click", () => {
      selectedDate = shiftIsoDate(selectedDate || data.today, Number(el.dataset.shiftDate));
      scheduleMode = "day";
      load();
    }));

  document.getElementById("schedDatePicker")?.addEventListener("change", (e) => {
    if (e.target.value) {
      selectedDate = e.target.value;
      scheduleMode = "day";
      load();
    }
  });

  mainView.querySelector("[data-reset-today]")?.addEventListener("click", () => {
    selectedDate = data.today;
    scheduleMode = "day";
    load();
  });

  mainView.querySelectorAll("[data-sched-mode]").forEach((el) =>
    el.addEventListener("click", () => {
      scheduleMode = el.dataset.schedMode;
      editingScheduleId = null;
      prefillTimes = null;
      scheduleError = "";
      render();
    }));

  mainView.querySelectorAll("[data-wd-filter]").forEach((el) =>
    el.addEventListener("click", () => {
      weekdayFilter = el.dataset.wdFilter;
      editingScheduleId = null;
      render();
    }));

  mainView.querySelectorAll("[data-edit-scope]").forEach((el) =>
    el.addEventListener("click", () => {
      editScope = el.dataset.editScope;
      render();
    }));

  mainView.querySelector("[data-reset-day]")?.addEventListener("click", async (e) => {
    const dt = e.currentTarget.dataset.resetDay;
    await api("/api/tin/schedule/reset-day", "POST", { date: dt });
    editingScheduleId = null;
    load();
  });

  document.getElementById("schedRecurrenceSelect")?.addEventListener("change", (e) => {
    const dateInput = document.getElementById("schedSpecificDate");
    if (dateInput) dateInput.style.display = (scheduleMode !== "day" && e.target.value === "once") ? "" : "none";
    const customRow = document.getElementById("schedCustomDaysRow");
    if (customRow) customRow.style.display = e.target.value === "custom" ? "" : "none";
  });

  mainView.querySelectorAll("[data-custom-dow]").forEach((el) =>
    el.addEventListener("click", () => el.classList.toggle("is-on")));

  document.getElementById("schedStartInput")?.addEventListener("change", (e) => {
    const endEl = document.getElementById("schedEndInput");
    if (endEl && e.target.value && (!endEl.value || toMin(endEl.value) <= toMin(e.target.value))) {
      endEl.value = fromMin(toMin(e.target.value) + 60);
    }
  });

  mainView.querySelectorAll("[data-fill-gap]").forEach((el) =>
    el.addEventListener("click", () => {
      const [s, e] = el.dataset.fillGap.split("|");
      editingScheduleId = null;
      prefillTimes = { start_time: s, end_time: e };
      scheduleError = "";
      render();
      mainView.querySelector("#scheduleForm input[name='title']")?.focus();
    }));

  mainView.querySelectorAll("[data-toggle-sched]").forEach((el) =>
    el.addEventListener("change", async () => {
      await api(`/api/tin/schedule/${el.dataset.toggleSched}/status`, "POST", {
        date: el.dataset.schedDate || selectedDate || data.today,
        status: el.checked ? "done" : "planned",
      });
      load();
    }));

  mainView.querySelectorAll("[data-status-sched]").forEach((el) =>
    el.addEventListener("click", async () => {
      await api(`/api/tin/schedule/${el.dataset.statusSched}/status`, "POST", {
        date: el.dataset.schedDate || selectedDate || data.today,
        status: el.dataset.nextStatus,
      });
      load();
    }));

  mainView.querySelectorAll("[data-edit-sched]").forEach((el) =>
    el.addEventListener("click", () => {
      editingScheduleId = Number(el.dataset.editSched);
      editScope = scheduleMode === "day" ? "day" : "template";
      prefillTimes = null;
      scheduleError = "";
      render();
      document.getElementById("scheduleBuilderCard")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      mainView.querySelector("#scheduleForm input[name='title']")?.focus();
    }));

  document.getElementById("cancelEditSched")?.addEventListener("click", () => {
    schedAddOpen = false;
    editingScheduleId = null;
    prefillTimes = null;
    scheduleError = "";
    render();
  });

  mainView.querySelectorAll("[data-del-sched]").forEach((el) =>
    el.addEventListener("click", async () => {
      const id = Number(el.dataset.delSched);
      if (editingScheduleId === id) editingScheduleId = null;
      await api(`/api/tin/schedule/${id}`, "DELETE");
      load();
    }));

  document.getElementById("scheduleForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    scheduleError = "";
    const errBox = document.getElementById("schedErrorBox");
    if (errBox) errBox.style.display = "none";
    const payload = Object.fromEntries(new FormData(e.target));
    payload.today = localTodayIso();
    if (payload.recurrence === "custom") {
      const picked = [...mainView.querySelectorAll("[data-custom-dow].is-on")].map((b) => Number(b.dataset.customDow));
      if (picked.length === 0) {
        scheduleError = "Pick at least one day of the week.";
        if (errBox) { errBox.textContent = scheduleError; errBox.style.display = ""; }
        return;
      }
      payload.days_of_week = picked;
    }
    if (payload.recurrence !== "once") delete payload.specific_date;
    else if (!payload.specific_date) payload.specific_date = selectedDate || data.today;

    try {
      if (editingScheduleId) {
        const allKnown = [...(data.schedule_for_date || []), ...(data.routines || [])];
        const edItem = allKnown.find((x) => x.id === editingScheduleId);
        const doDayOverride = scheduleMode === "day" && edItem && edItem.recurrence !== "once" && editScope === "day";
        if (doDayOverride) {
          payload.date = selectedDate || data.today;
          await api(`/api/tin/schedule/${editingScheduleId}/override-day`, "POST", payload);
        } else {
          await api(`/api/tin/schedule/${editingScheduleId}`, "PATCH", payload);
        }
        editingScheduleId = null;
      } else {
        await api("/api/tin/schedule", "POST", payload);
        if (payload.recurrence === "once" && payload.specific_date) {
          selectedDate = payload.specific_date;
          scheduleMode = "day";
        }
      }
      schedAddOpen = false;
      prefillTimes = null;
      await load();
    } catch (err) {
      scheduleError = err.message || "Could not save time block.";
      if (errBox) {
        errBox.textContent = scheduleError;
        errBox.style.display = "";
      }
    }
  });

  // Sparks interactions
  document.getElementById("sparkLensSelect")?.addEventListener("change", (e) => {
    const card = document.getElementById("sparkBuilderCard");
    if (!card) return;
    card.classList.remove("card--peach", "card--sky", "card--mint", "card--violet", "card--lime");
    card.classList.add(lensCardWashClass(e.target.value));
  });

  document.getElementById("sparkSourceUrl")?.addEventListener("change", (e) => {
    const tsInput = document.getElementById("sparkSourceTs");
    if (!tsInput || tsInput.value.trim()) return;
    const parsed = parseSparkLink(e.target.value);
    if (parsed?.isYouTube && parsed.tsLabel) {
      tsInput.value = parsed.tsLabel;
      e.target.value = parsed.cleanUrl;
    }
  });

  document.getElementById("sparkForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    sparkToast = "";
    const payload = Object.fromEntries(new FormData(e.target));
    payload.source_url = buildSparkSourceUrl(payload.source_url, payload.source_ts);
    delete payload.source_ts;
    if (editingSparkId) {
      await api(`/api/tin/sparks/${editingSparkId}`, "PATCH", payload);
      editingSparkId = null;
    } else {
      await api("/api/tin/sparks", "POST", payload);
    }
    sparkAddOpen = false;
    await load();
  });

  document.getElementById("cancelEditSpark")?.addEventListener("click", () => {
    sparkAddOpen = false;
    editingSparkId = null;
    render();
  });

  mainView.querySelectorAll("[data-spark-filter]").forEach((el) =>
    el.addEventListener("click", () => {
      sparkLensFilter = el.dataset.sparkFilter;
      sparkPage = 1;
      render();
    }));

  mainView.querySelectorAll("[data-spark-view]").forEach((el) =>
    el.addEventListener("click", () => {
      sparkView = el.dataset.sparkView === "list" ? "list" : "cards";
      try { localStorage.setItem("tin_spark_view", sparkView); } catch { /* ignore */ }
      render();
    }));

  mainView.querySelectorAll("[data-spark-page]").forEach((el) =>
    el.addEventListener("click", () => {
      const next = Number(el.dataset.sparkPage);
      if (Number.isFinite(next) && next >= 1) {
        sparkPage = next;
        render();
        document.getElementById("sparkToolbar")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }));

  document.getElementById("sparkSearchInput")?.addEventListener("input", (e) => {
    const pos = e.target.selectionStart;
    sparkSearch = e.target.value;
    sparkPage = 1;
    render();
    const nextInput = document.getElementById("sparkSearchInput");
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(pos, pos);
    }
  });

  mainView.querySelectorAll("[data-shuffle-spark]").forEach((el) =>
    el.addEventListener("click", () => {
      sparkShuffleOffset += 1;
      render();
    }));

  mainView.querySelectorAll("[data-recall-spark]").forEach((el) =>
    el.addEventListener("click", async () => {
      await api(`/api/tin/sparks/${el.dataset.recallSpark}`, "PATCH", { recalled: true, today: localTodayIso() });
      sparkShuffleOffset += 1;
      await load();
    }));

  mainView.querySelectorAll("[data-spark-sort]").forEach((el) =>
    el.addEventListener("click", () => {
      sparkSort = el.dataset.sparkSort;
      sparkPage = 1;
      render();
    }));

  mainView.querySelectorAll("[data-archive-spark]").forEach((el) =>
    el.addEventListener("click", async () => {
      const id = Number(el.dataset.archiveSpark);
      const nextArchived = el.dataset.archiveNext === "1";
      await api(`/api/tin/sparks/${id}`, "PATCH", { archived: nextArchived });
      await load();
    }));

  mainView.querySelectorAll("[data-rate-spark]").forEach((el) =>
    el.addEventListener("change", async () => {
      await api(`/api/tin/sparks/${el.dataset.rateSpark}`, "PATCH", { importance: Number(el.value) });
      await load();
    }));

  mainView.querySelectorAll("[data-edit-spark]").forEach((el) =>
    el.addEventListener("click", () => {
      editingSparkId = Number(el.dataset.editSpark);
      render();
      document.getElementById("sparkBuilderCard")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      mainView.querySelector("#sparkForm textarea[name='insight']")?.focus();
    }));

  mainView.querySelectorAll("[data-del-spark]").forEach((el) =>
    el.addEventListener("click", async () => {
      const id = Number(el.dataset.delSpark);
      if (editingSparkId === id) editingSparkId = null;
      await api(`/api/tin/sparks/${id}`, "DELETE");
      await load();
    }));

  mainView.querySelectorAll("[data-spark-to-note]").forEach((el) =>
    el.addEventListener("click", async () => {
      const sp = (data.sparks || []).find((x) => x.id === Number(el.dataset.sparkToNote));
      if (!sp) return;
      const titleWords = sp.insight.split(/\s+/).slice(0, 7).join(" ");
      const title = titleWords.length < sp.insight.length ? `${titleWords}…` : titleWords;
      const linkInfo = parseSparkLink(sp.source_url);
      const mdLines = [
        `> ${sp.insight}`,
        sp.takeaway ? `\n**How to apply:** ${sp.takeaway}` : "",
        sp.source ? `\n**Source:** ${sp.source}` : "",
        linkInfo ? `\n**Link:** [${linkInfo.isYouTube ? (linkInfo.tsLabel ? `Watch at ${linkInfo.tsLabel}` : "Watch on YouTube") : "Open source"}](${linkInfo.href})` : "",
        `\n**Lens:** #${sp.lens.toLowerCase()}`,
      ].filter(Boolean).join("\n");
      const noteId = `spark_${sp.id}`;
      await fetch(`/api/notes/${noteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: noteId,
          title,
          folder: "Sparks",
          content: mdLines,
          html: "",
          tags: [sp.lens.toLowerCase(), "spark"],
        }),
      });
      sparkToast = "Saved to LimePane Notes under folder “Sparks”.";
      render();
    }));

  // Spark -> Protocol bridge
  mainView.querySelectorAll("[data-spark-to-protocol]").forEach((el) =>
    el.addEventListener("click", () => {
      const sp = (data.sparks || []).find((x) => x.id === Number(el.dataset.sparkToProtocol));
      if (!sp) return;
      const link = parseSparkLink(sp.source_url);
      const shortTitle = (sp.takeaway || sp.insight).split(/\s+/).slice(0, 7).join(" ");
      editingProtoId = null;
      protoShowArchived = false;
      protoFormOpen = true;
      protoDraft = {
        title: shortTitle,
        source: sp.source || "",
        source_url: link ? link.cleanUrl : (sp.source_url || ""),
        source_ts: link?.tsLabel || "",
        duration_days: 14,
        accent: "emerald",
        stepsText: sp.takeaway || sp.insight,
        spark_id: sp.id,
      };
      tab = "habits";
      render();
    }));

  // Say YES interactions (Today & Habits)
  document.getElementById("toggleTodayYesBtn")?.addEventListener("click", () => {
    yesQuickOpen = !yesQuickOpen;
    render();
    if (yesQuickOpen) mainView.querySelector("#todayYesForm input[name='what']")?.focus();
  });

  mainView.querySelectorAll("[data-yes-cat]").forEach((el) =>
    el.addEventListener("click", () => {
      yesSelectedCategory = el.dataset.yesCat;
      mainView.querySelectorAll("[data-yes-cat]").forEach((b) =>
        b.classList.toggle("is-active", b.dataset.yesCat === yesSelectedCategory));
    }));

  mainView.querySelectorAll("[data-yes-target]").forEach((el) =>
    el.addEventListener("click", () => {
      yesWeeklyTarget = Math.max(1, Math.min(14, yesWeeklyTarget + Number(el.dataset.yesTarget)));
      try { localStorage.setItem("tin_yes_target", String(yesWeeklyTarget)); } catch { /* ignore */ }
      render();
    }));

  const bindYesSubmit = (formId, closeAfter) => {
    document.getElementById(formId)?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target));
      await api("/api/tin/yes-logs", "POST", {
        what: fd.what,
        feeling: fd.feeling || "",
        category: yesSelectedCategory,
        entry_date: localTodayIso(),
      });
      if (closeAfter) yesQuickOpen = false;
      await load();
    });
  };
  bindYesSubmit("todayYesForm", true);
  bindYesSubmit("habitsYesForm", false);

  mainView.querySelectorAll("[data-del-yes]").forEach((el) =>
    el.addEventListener("click", async () => {
      await api(`/api/tin/yes-logs/${el.dataset.delYes}`, "DELETE");
      await load();
    }));

  // Protocol interactions (Today & Habits)
  mainView.querySelectorAll("[data-new-proto-jump]").forEach((el) =>
    el.addEventListener("click", () => {
      editingProtoId = null;
      protoDraft = null;
      protoShowArchived = false;
      protoFormOpen = true;
      tab = "habits";
      render();
    }));

  document.getElementById("toggleProtoFormBtn")?.addEventListener("click", () => {
    protoFormOpen = !protoFormOpen;
    if (!protoFormOpen) {
      editingProtoId = null;
      protoDraft = null;
    }
    render();
  });

  document.getElementById("cancelProtoForm")?.addEventListener("click", () => {
    protoFormOpen = false;
    editingProtoId = null;
    protoDraft = null;
    render();
  });

  mainView.querySelectorAll("[data-proto-tab]").forEach((el) =>
    el.addEventListener("click", () => {
      protoShowArchived = el.dataset.protoTab === "past";
      render();
    }));

  document.getElementById("protoSourceUrl")?.addEventListener("change", (e) => {
    const tsInput = document.getElementById("protoSourceTs");
    if (!tsInput || tsInput.value.trim()) return;
    const parsed = parseSparkLink(e.target.value);
    if (parsed?.isYouTube && parsed.tsLabel) {
      tsInput.value = parsed.tsLabel;
      e.target.value = parsed.cleanUrl;
    }
  });

  document.getElementById("protoForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const steps = String(fd.steps_text || "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    if (steps.length === 0) return;
    const payload = {
      title: fd.title,
      source: fd.source || "",
      source_url: buildSparkSourceUrl(fd.source_url, fd.source_ts),
      duration_days: Number(fd.duration_days || 14),
      accent: fd.accent || "emerald",
      steps,
      start_date: localTodayIso(),
      spark_id: protoDraft?.spark_id || null,
    };
    if (editingProtoId) {
      await api(`/api/tin/protocols/${editingProtoId}`, "PATCH", payload);
    } else {
      await api("/api/tin/protocols", "POST", payload);
    }
    protoFormOpen = false;
    editingProtoId = null;
    protoDraft = null;
    await load();
  });

  mainView.querySelectorAll("[data-toggle-proto-step]").forEach((el) =>
    el.addEventListener("change", async () => {
      const [protoId, stepId] = el.dataset.toggleProtoStep.split("|");
      await api(`/api/tin/protocols/${protoId}/toggle`, "POST", {
        step_id: stepId,
        done: el.checked,
        log_date: localTodayIso(),
      });
      await load();
    }));

  mainView.querySelectorAll("[data-proto-status]").forEach((el) =>
    el.addEventListener("click", async () => {
      await api(`/api/tin/protocols/${el.dataset.protoStatus}`, "PATCH", { status: el.dataset.nextStatus });
      await load();
    }));

  mainView.querySelectorAll("[data-proto-graduate]").forEach((el) =>
    el.addEventListener("click", async () => {
      const id = Number(el.dataset.protoGraduate);
      const p = (data.protocols || []).find((x) => x.id === id);
      if (!p) return;
      await api("/api/tin/habits", "POST", { title: p.title, category: "Personal" });
      await api(`/api/tin/protocols/${id}`, "PATCH", { status: "completed" });
      await load();
    }));

  mainView.querySelectorAll("[data-edit-proto]").forEach((el) =>
    el.addEventListener("click", () => {
      editingProtoId = Number(el.dataset.editProto);
      protoDraft = null;
      protoFormOpen = true;
      render();
      document.getElementById("protoBuilderCard")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }));

  mainView.querySelectorAll("[data-del-proto]").forEach((el) =>
    el.addEventListener("click", async () => {
      const id = Number(el.dataset.delProto);
      if (editingProtoId === id) { editingProtoId = null; protoFormOpen = false; }
      await api(`/api/tin/protocols/${id}`, "DELETE");
      await load();
    }));

  // Todos, Habits, Goals, Finance, Journal
  mainView.querySelectorAll("[data-toggle-sched-add]").forEach((el) =>
    el.addEventListener("click", () => {
      if (schedAddOpen || editingScheduleId || prefillTimes) {
        schedAddOpen = false;
        editingScheduleId = null;
        prefillTimes = null;
      } else {
        schedAddOpen = true;
      }
      render();
      if (schedAddOpen) mainView.querySelector("#scheduleForm input[name='title']")?.focus();
    }));
  mainView.querySelectorAll("[data-toggle-spark-add]").forEach((el) =>
    el.addEventListener("click", () => {
      if (sparkAddOpen || editingSparkId) {
        sparkAddOpen = false;
        editingSparkId = null;
      } else {
        sparkAddOpen = true;
      }
      render();
      if (sparkAddOpen) mainView.querySelector("#sparkForm textarea[name='insight']")?.focus();
    }));
  mainView.querySelectorAll("[data-toggle-todo-add]").forEach((el) =>
    el.addEventListener("click", () => {
      todoAddOpen = !todoAddOpen;
      render();
      if (todoAddOpen) mainView.querySelector("#todoForm input[name='title']")?.focus();
    }));
  mainView.querySelectorAll("[data-toggle-fin-add]").forEach((el) =>
    el.addEventListener("click", () => {
      finAddOpen = !finAddOpen;
      render();
      if (finAddOpen) mainView.querySelector("#finForm input[name='amount']")?.focus();
    }));
  mainView.querySelectorAll("[data-toggle-habit-add]").forEach((el) =>
    el.addEventListener("click", () => {
      habitAddOpen = !habitAddOpen;
      render();
      if (habitAddOpen) mainView.querySelector("#habitForm input[name='title']")?.focus();
    }));
  mainView.querySelectorAll("[data-toggle-goal-add]").forEach((el) =>
    el.addEventListener("click", () => {
      goalAddOpen = !goalAddOpen;
      render();
      if (goalAddOpen) mainView.querySelector("#goalForm input[name='title']")?.focus();
    }));

  mainView.querySelectorAll("[data-toggle-todo]").forEach((el) =>
    el.addEventListener("change", async () => { await api(`/api/tin/todos/${el.dataset.toggleTodo}`, "PATCH", { is_done: el.checked }); load(); }));
  mainView.querySelectorAll("[data-del-todo]").forEach((el) =>
    el.addEventListener("click", async () => { await api(`/api/tin/todos/${el.dataset.delTodo}`, "DELETE"); load(); }));
  mainView.querySelectorAll("[data-toggle-habit]").forEach((el) =>
    el.addEventListener("change", async () => { await api(`/api/tin/habits/${el.dataset.toggleHabit}/toggle`, "POST", { done: el.checked, date: localTodayIso() }); load(); }));
  mainView.querySelectorAll("[data-del-habit]").forEach((el) =>
    el.addEventListener("click", async () => { await api(`/api/tin/habits/${el.dataset.delHabit}`, "DELETE"); load(); }));
  mainView.querySelectorAll("[data-goal-pct]").forEach((el) =>
    el.addEventListener("change", async () => { await api(`/api/tin/goals/${el.dataset.goalPct}`, "PATCH", { progress_pct: Number(el.value) }); load(); }));
  mainView.querySelectorAll("[data-del-goal]").forEach((el) =>
    el.addEventListener("click", async () => { await api(`/api/tin/goals/${el.dataset.delGoal}`, "DELETE"); load(); }));
  mainView.querySelectorAll("[data-del-fin]").forEach((el) =>
    el.addEventListener("click", async () => { await api(`/api/tin/finance/${el.dataset.delFin}`, "DELETE"); load(); }));

  // Journal interactions (Cards + Mood Swatches + Full-Screen Writer)
  const openNewJournal = () => {
    journalEditor = {
      id: null,
      title: "",
      content: "",
      entry_date: localTodayIso(),
      mood: "",
      energy: "",
      card_color: randomJournalColor(),
    };
    render();
    document.getElementById("jwTitle")?.focus();
  };
  document.getElementById("openNewJournalBtn")?.addEventListener("click", openNewJournal);
  document.getElementById("openNewJournalEmptyBtn")?.addEventListener("click", openNewJournal);

  mainView.querySelectorAll("[data-j-filter]").forEach((el) =>
    el.addEventListener("click", () => {
      journalFilter = el.dataset.jFilter;
      render();
    }));

  document.getElementById("journalSearchInput")?.addEventListener("input", (e) => {
    const pos = e.target.selectionStart;
    journalSearch = e.target.value;
    render();
    const nextInput = document.getElementById("journalSearchInput");
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(pos, pos);
    }
  });

  mainView.querySelectorAll("[data-stop-open]").forEach((el) =>
    el.addEventListener("click", (e) => e.stopPropagation()));

  mainView.querySelectorAll("[data-open-journal]").forEach((el) =>
    el.addEventListener("click", () => {
      const entry = (data.journal || []).find((x) => x.id === Number(el.dataset.openJournal));
      if (!entry) return;
      journalEditor = {
        id: entry.id,
        title: entry.title || "",
        content: entry.content || "",
        entry_date: entry.entry_date || localTodayIso(),
        mood: entry.mood ?? "",
        energy: entry.energy ?? "",
        card_color: resolveJournalColor(entry),
      };
      render();
      document.getElementById("jwContent")?.focus();
    }));

  mainView.querySelectorAll("[data-fav-journal]").forEach((el) =>
    el.addEventListener("click", async (e) => {
      e.stopPropagation();
      await api(`/api/tin/journal/${el.dataset.favJournal}`, "PATCH", { is_favorite: el.dataset.favNext === "true" });
      await load();
    }));

  mainView.querySelectorAll("[data-del-journal]").forEach((el) =>
    el.addEventListener("click", async (e) => {
      e.stopPropagation();
      await api(`/api/tin/journal/${el.dataset.delJournal}`, "DELETE");
      await load();
    }));

  // Full-Screen Writer bindings
  if (journalEditor) {
    const syncWriterFields = () => {
      if (!journalEditor) return;
      journalEditor.title = document.getElementById("jwTitle")?.value || "";
      journalEditor.content = document.getElementById("jwContent")?.value || "";
      journalEditor.entry_date = document.getElementById("jwDate")?.value || localTodayIso();
      journalEditor.mood = document.getElementById("jwMood")?.value || "";
      journalEditor.energy = document.getElementById("jwEnergy")?.value || "";
    };

    document.getElementById("jwContent")?.addEventListener("input", (e) => {
      const wc = document.getElementById("jwWordCount");
      if (wc) wc.textContent = `${wordCount(e.target.value)} words`;
    });

    mainView.querySelectorAll("[data-jw-color]").forEach((el) =>
      el.addEventListener("click", () => {
        syncWriterFields();
        journalEditor.card_color = el.dataset.jwColor;
        const overlay = document.getElementById("journalWriterOverlay");
        if (overlay) {
          JOURNAL_COLORS.forEach(([k]) => overlay.classList.remove(`j-tone--${k}`));
          overlay.classList.add(`j-tone--${journalEditor.card_color}`);
        }
        mainView.querySelectorAll("[data-jw-color]").forEach((b) =>
          b.classList.toggle("is-active", b.dataset.jwColor === journalEditor.card_color));
      }));

    document.getElementById("closeJournalWriter")?.addEventListener("click", () => {
      journalEditor = null;
      render();
    });

    document.getElementById("jwDeleteBtn")?.addEventListener("click", async () => {
      if (!journalEditor?.id) return;
      await api(`/api/tin/journal/${journalEditor.id}`, "DELETE");
      journalEditor = null;
      await load();
    });

    const saveJournal = async () => {
      syncWriterFields();
      if (!journalEditor.content.trim()) {
        document.getElementById("jwContent")?.focus();
        return;
      }
      const payload = {
        title: journalEditor.title.trim() || "Untitled Entry",
        content: journalEditor.content.trim(),
        entry_date: journalEditor.entry_date,
        mood: journalEditor.mood || null,
        energy: journalEditor.energy || null,
        card_color: journalEditor.card_color,
        today: localTodayIso(),
      };
      if (journalEditor.id) {
        await api(`/api/tin/journal/${journalEditor.id}`, "PATCH", payload);
      } else {
        await api("/api/tin/journal", "POST", payload);
      }
      journalEditor = null;
      await load();
    };

    document.getElementById("jwSaveBtn")?.addEventListener("click", saveJournal);
  }

  document.getElementById("todoForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    todoAddOpen = false;
    const f = Object.fromEntries(new FormData(e.target));
    await api("/api/tin/todos", "POST", f); load();
  });
  document.getElementById("habitForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    habitAddOpen = false;
    await api("/api/tin/habits", "POST", Object.fromEntries(new FormData(e.target))); load();
  });
  document.getElementById("goalForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    goalAddOpen = false;
    await api("/api/tin/goals", "POST", Object.fromEntries(new FormData(e.target))); load();
  });
  document.getElementById("finForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    finAddOpen = false;
    await api("/api/tin/finance", "POST", Object.fromEntries(new FormData(e.target))); load();
  });
}

document.querySelectorAll(".tin-nav button").forEach((b) =>
  b.addEventListener("click", () => {
    tab = b.dataset.tab;
    scheduleError = "";
    render();
  }));

document.addEventListener("keydown", (e) => {
  if (!journalEditor) return;
  if (e.key === "Escape") {
    journalEditor = null;
    render();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    document.getElementById("jwSaveBtn")?.click();
  }
});

// Refresh live "Right now" progress every 30s when user isn't actively typing in a form field
setInterval(() => {
  if (!data || (tab !== "today" && tab !== "schedule")) return;
  const activeTag = document.activeElement?.tagName;
  if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") return;
  render();
}, 30000);

(async () => {
  await hydrateUser();
  await load();
})();
