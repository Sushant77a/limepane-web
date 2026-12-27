import { LIFE_AREAS, renderRadarSVG, renderSparklineSVG } from "./radar.js";

const QUARTERS = ["2026-Q4", "2027-Q1", "2027-Q2"];
const VIEW_TITLES = {
  pulse: "Life Pulse",
  goals: "Quarterly Goals",
  review: "Personal Review",
};
const SWOT_QUADS = [
  { key: "strengths", label: "Strengths", singular: "strength" },
  { key: "weaknesses", label: "Weaknesses", singular: "weakness" },
  { key: "opportunities", label: "Opportunities", singular: "opportunity" },
  { key: "threats", label: "Threats", singular: "threat" },
];

const appMain = document.getElementById("appMain");
const heroTitle = document.getElementById("heroTitle");
const navTabs = document.getElementById("navTabs");
const savePill = document.getElementById("savePill");
const exportBtn = document.getElementById("exportBtn");
const ssoPill = document.getElementById("ssoPill");

const state = {
  view: "pulse",
  quarter: "2026-Q4",
  areaFilter: "all",
  data: { checkins: [], goals: [], swot: {}, reflections: {} },
  draftScores: { health: 76, career: 80, finance: 76, learning: 86, relationships: 76, mindset: 78 },
};

function setSaving(msg, saving = false) {
  savePill.textContent = msg;
  savePill.classList.toggle("is-saving", saving);
}

async function api(method, url, body) {
  setSaving("Saving…", true);
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: "include",
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  if (json.state) state.data = json.state;
  setSaving("Saved", false);
  return json;
}

function avgScore10(scores = {}) {
  const vals = LIFE_AREAS.map((a) => Number(scores[a.id] ?? 0));
  return vals.reduce((s, v) => s + v, 0) / (LIFE_AREAS.length * 10);
}

function latestCheckins() {
  const list = state.data.checkins || [];
  const cur = list.length ? list[list.length - 1] : null;
  const prev = list.length > 1 ? list[list.length - 2] : null;
  return { cur, prev };
}

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function areaInfo(id) {
  return LIFE_AREAS.find((a) => a.id === id) || LIFE_AREAS[0];
}

// ── RENDER: PULSE ─────────────────────────────────────────────────────────────
function renderPulse() {
  const { cur, prev } = latestCheckins();
  const displayScores = cur ? cur.scores : state.draftScores;
  const prevScores = prev ? prev.scores : null;
  const score10 = avgScore10(displayScores);
  const prev10 = prevScores ? avgScore10(prevScores) : null;
  const diff = prev10 !== null ? score10 - prev10 : 0;
  const deltaCls = diff > 0.05 ? "delta--up" : diff < -0.05 ? "delta--down" : "";
  const deltaTxt = cur
    ? (prev10 !== null ? `${diff >= 0 ? "+" : ""}${diff.toFixed(1)} vs previous` : `Logged ${cur.date}`)
    : "Draft preview · move sliders to log Week 1";

  const activeGoals = (state.data.goals || []).filter((g) => !g.completed).slice(0, 3);
  const today = new Date().toISOString().slice(0, 10);

  appMain.innerHTML = `
    <div class="grid-2">
      <section class="card card--lime">
        <div class="card__head">
          <div>
            <div class="score-hero">
              <div class="score-big" id="liveScoreBig">${score10.toFixed(1)}<span>/10</span></div>
              <span class="delta ${deltaCls}">${deltaTxt}</span>
            </div>
          </div>
        </div>

        <div class="radar-wrap" id="liveRadarWrap">${renderRadarSVG(displayScores, prevScores)}</div>

        <div class="area-list" id="liveAreaList">
          ${LIFE_AREAS.map((a) => {
            const val = displayScores[a.id] ?? 0;
            return `
              <div class="area-row">
                <div class="area-row__top">
                  <span>${a.name}</span>
                  <span class="area-row__val" data-bar-val="${a.id}" style="color:${a.color}">${val}</span>
                </div>
                <div class="bar"><i data-bar-fill="${a.id}" style="width:${val}%;background:${a.color}"></i></div>
              </div>`;
          }).join("")}
        </div>
      </section>

      <div class="stack">
        <section class="card">
          <div class="card__head">
            <h2 class="card__title">Weekly check-in</h2>
            <span class="card__sub">${today}</span>
          </div>

          <form id="checkinForm">
            <div class="slider-grid">
              ${LIFE_AREAS.map((a) => {
                const v = state.draftScores[a.id] ?? displayScores[a.id] ?? 75;
                return `
                  <div class="slider-field">
                    <label><span>${a.name}</span><output id="out_${a.id}">${v}</output></label>
                    <input type="range" min="0" max="100" step="2" value="${v}" data-area="${a.id}" />
                  </div>`;
              }).join("")}
            </div>
            <div class="field-row">
              <input class="input" id="chkWin" placeholder="Biggest win this week…" value="${esc(cur?.win || "")}" />
              <input class="input" id="chkBlocker" placeholder="Main friction or blocker…" value="${esc(cur?.blocker || "")}" />
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
              <span class="card__sub">Takes 60 seconds · updates radar immediately</span>
              <button type="submit" class="primary-btn">Save check-in</button>
            </div>
          </form>
        </section>

        <section class="card card--violet">
          <div class="card__head">
            <div>
              <h2 class="card__title">Active focus</h2>
              <span class="card__sub">${state.quarter}</span>
            </div>
            <button type="button" class="round-link" id="jumpGoalsBtn" title="Open all goals">↗</button>
          </div>
          <div class="goal-list">
            ${activeGoals.length ? activeGoals.map((g) => renderGoalRow(g)).join("") : `<div class="card__sub">No active goals yet — pick up to 3 in Goals.</div>`}
          </div>
        </section>
      </div>
    </div>
  `;

  // Live-preview radar & bars as user drags sliders!
  appMain.querySelectorAll('#checkinForm input[type="range"]').forEach((inp) => {
    inp.addEventListener("input", () => {
      const id = inp.dataset.area;
      const val = Number(inp.value);
      state.draftScores[id] = val;
      const out = document.getElementById(`out_${id}`);
      if (out) out.textContent = inp.value;

      const radarWrap = document.getElementById("liveRadarWrap");
      if (radarWrap) radarWrap.innerHTML = renderRadarSVG(state.draftScores, prevScores);
      const scoreBig = document.getElementById("liveScoreBig");
      if (scoreBig) scoreBig.innerHTML = `${avgScore10(state.draftScores).toFixed(1)}<span>/10</span>`;
      const barVal = appMain.querySelector(`[data-bar-val="${id}"]`);
      if (barVal) barVal.textContent = String(val);
      const barFill = appMain.querySelector(`[data-bar-fill="${id}"]`);
      if (barFill) barFill.style.width = `${val}%`;
    });
  });

  document.getElementById("checkinForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await api("POST", "/api/lifeos/checkin", {
      date: today,
      scores: state.draftScores,
      win: document.getElementById("chkWin").value,
      blocker: document.getElementById("chkBlocker").value,
    });
    render();
  });

  document.getElementById("jumpGoalsBtn")?.addEventListener("click", () => switchView("goals"));
  wireGoalEvents();
}

function renderGoalRow(g) {
  const a = areaInfo(g.areaId);
  return `
    <div class="goal-item ${g.completed ? "is-done" : ""}" data-gid="${esc(g.id)}">
      <button type="button" class="goal-check" data-toggle-goal="${esc(g.id)}" title="Toggle complete">${g.completed ? "✓" : ""}</button>
      <div>
        <div class="goal-title">${esc(g.title)}</div>
        <div class="goal-meta">
          <span class="area-tag" style="color:${a.color}">${a.name}</span>
          <input type="range" class="goal-slider" min="0" max="100" step="5" value="${g.progress}" data-prog-goal="${esc(g.id)}" />
          <span class="goal-pct">${g.progress}%</span>
        </div>
      </div>
      <button type="button" class="icon-del" data-del-goal="${esc(g.id)}" title="Remove goal">✕</button>
    </div>`;
}

function wireGoalEvents() {
  appMain.querySelectorAll("[data-toggle-goal]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const g = (state.data.goals || []).find((x) => x.id === btn.dataset.toggleGoal);
      if (!g) return;
      await api("POST", "/api/lifeos/goals", { ...g, completed: !g.completed, progress: !g.completed ? 100 : Math.min(95, g.progress) });
      render();
    });
  });
  appMain.querySelectorAll("[data-prog-goal]").forEach((inp) => {
    inp.addEventListener("change", async () => {
      const g = (state.data.goals || []).find((x) => x.id === inp.dataset.progGoal);
      if (!g) return;
      const p = Number(inp.value);
      await api("POST", "/api/lifeos/goals", { ...g, progress: p, completed: p >= 100 });
      render();
    });
  });
  appMain.querySelectorAll("[data-del-goal]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await api("DELETE", `/api/lifeos/goals/${encodeURIComponent(btn.dataset.delGoal)}`);
      render();
    });
  });
}

// ── RENDER: GOALS ─────────────────────────────────────────────────────────────
function renderGoals() {
  const all = (state.data.goals || []).filter((g) => g.quarter === state.quarter);
  const filtered = state.areaFilter === "all" ? all : all.filter((g) => g.areaId === state.areaFilter);

  appMain.innerHTML = `
    <div class="stack">
      <section class="card card--lime">
        <div class="toolbar">
          <div>
            <h2 class="card__title">Focus for ${state.quarter}</h2>
            <span class="card__sub">Keep active goals to 3–5 per quarter so they actually ship.</span>
          </div>
          <div class="pill-group">
            ${QUARTERS.map((q) => `<button type="button" class="chip ${state.quarter === q ? "is-active" : ""}" data-q="${q}">${q}</button>`).join("")}
          </div>
        </div>

        <form class="add-goal-bar" id="addGoalForm" style="margin-bottom:0">
          <input class="input" id="newGoalTitle" placeholder="What outcome matters most this quarter?" required />
          <select class="select" id="newGoalArea">
            ${LIFE_AREAS.map((a) => `<option value="${a.id}">${a.name}</option>`).join("")}
          </select>
          <button type="submit" class="primary-btn">Add goal</button>
        </form>
      </section>

      <section class="card">
        <div class="pill-group" style="margin-bottom:18px;">
          <button type="button" class="chip ${state.areaFilter === "all" ? "is-active" : ""}" data-af="all">All (${all.length})</button>
          ${LIFE_AREAS.map((a) => `<button type="button" class="chip ${state.areaFilter === a.id ? "is-active" : ""}" data-af="${a.id}">${a.name}</button>`).join("")}
        </div>

        <div class="goal-list">
          ${filtered.length ? filtered.map((g) => renderGoalRow(g)).join("") : `<div class="card__sub" style="padding:10px 0;">No goals here yet — add your top priority above.</div>`}
        </div>
      </section>
    </div>
  `;

  appMain.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => { state.quarter = b.dataset.q; render(); }));
  appMain.querySelectorAll("[data-af]").forEach((b) => b.addEventListener("click", () => { state.areaFilter = b.dataset.af; render(); }));
  document.getElementById("addGoalForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = document.getElementById("newGoalTitle").value.trim();
    const areaId = document.getElementById("newGoalArea").value;
    if (!title) return;
    await api("POST", "/api/lifeos/goals", { title, areaId, quarter: state.quarter, progress: 0, completed: false });
    render();
  });
  wireGoalEvents();
}

// ── RENDER: REVIEW (SWOT + MONTHLY TREND) ────────────────────────────────────
function renderReview() {
  const swot = state.data.swot?.[state.quarter] || { strengths: [], weaknesses: [], opportunities: [], threats: [] };
  const checkins = state.data.checkins || [];
  const byMonth = new Map();
  for (const c of checkins) byMonth.set(c.monthKey, c);
  const months = Array.from(byMonth.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-6);
  const monthlyPoints = months.map(([mk, c]) => ({ label: mk.slice(5), avg: avgScore10(c.scores) }));
  const curMonth = months.length ? months[months.length - 1][0] : new Date().toISOString().slice(0, 7);
  const curScores = months.length ? months[months.length - 1][1].scores : null;

  let bestArea = null;
  let lowArea = null;
  if (curScores) {
    bestArea = LIFE_AREAS[0];
    lowArea = LIFE_AREAS[0];
    for (const a of LIFE_AREAS) {
      if ((curScores[a.id] ?? 0) > (curScores[bestArea.id] ?? 0)) bestArea = a;
      if ((curScores[a.id] ?? 0) < (curScores[lowArea.id] ?? 0)) lowArea = a;
    }
  }
  const ref = state.data.reflections?.[curMonth] || { topWin: "", keyLesson: "", nextFocus: "" };

  appMain.innerHTML = `
    <div class="stack">
      <section class="card">
        <div class="toolbar">
          <div>
            <h2 class="card__title">Quarterly SWOT · ${state.quarter}</h2>
            <span class="card__sub">Type an observation and press Enter — promote any insight directly into a Goal.</span>
          </div>
          <div class="pill-group">
            ${QUARTERS.map((q) => `<button type="button" class="chip ${state.quarter === q ? "is-active" : ""}" data-q="${q}">${q}</button>`).join("")}
          </div>
        </div>

        <div class="swot-grid">
          ${SWOT_QUADS.map((q) => {
            const items = swot[q.key] || [];
            return `
              <div class="swot-box">
                <div class="swot-box__head">${q.label}</div>
                <ul class="swot-items">
                  ${items.map((txt, idx) => `
                    <li class="swot-row">
                      <span>${esc(txt)}</span>
                      <span class="swot-actions">
                        <button type="button" class="mini-btn" data-promote="${esc(txt)}" title="Turn into a Goal">→ Goal</button>
                        <button type="button" class="icon-del" data-swot-del="${q.key}:${idx}" title="Remove">✕</button>
                      </span>
                    </li>`).join("")}
                </ul>
                <input class="input" data-swot-add="${q.key}" placeholder="Add ${q.singular} &amp; press Enter…" />
              </div>`;
          }).join("")}
        </div>
      </section>

      <section class="card">
        <div class="card__head">
          <div>
            <h2 class="card__title">Monthly reflection · ${curMonth}</h2>
            <span class="card__sub">Autosaves as you type</span>
          </div>
          ${checkins.length || (state.data.goals || []).length ? `<button type="button" class="lp-ghost-btn" id="resetSampleBtn">Reset data</button>` : ""}
        </div>

        <div class="spark-row">
          <div>${renderSparklineSVG(monthlyPoints)}</div>
          <div class="highlights">
            <div class="stat-card">
              <div class="card__sub">Strongest area</div>
              <div class="stat-card__val">${bestArea ? `${bestArea.name} · ${curScores[bestArea.id]}` : "Log a check-in"}</div>
            </div>
            <div class="stat-card">
              <div class="card__sub">Needs attention</div>
              <div class="stat-card__val">${lowArea ? `${lowArea.name} · ${curScores[lowArea.id]}` : "Log a check-in"}</div>
            </div>
          </div>
        </div>

        <div class="reflect-grid">
          <div class="reflect-field">
            <label for="refWin">Top win</label>
            <textarea class="textarea" id="refWin" placeholder="What moved the needle most this month?">${esc(ref.topWin)}</textarea>
          </div>
          <div class="reflect-field">
            <label for="refLesson">Key lesson</label>
            <textarea class="textarea" id="refLesson" placeholder="What became clearer?">${esc(ref.keyLesson)}</textarea>
          </div>
          <div class="reflect-field">
            <label for="refNext">Next month’s focus</label>
            <textarea class="textarea" id="refNext" placeholder="One priority for next month…">${esc(ref.nextFocus)}</textarea>
          </div>
        </div>
      </section>
    </div>
  `;

  appMain.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => { state.quarter = b.dataset.q; render(); }));

  appMain.querySelectorAll("[data-swot-add]").forEach((inp) => {
    inp.addEventListener("keydown", async (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const val = inp.value.trim();
      if (!val) return;
      const key = inp.dataset.swotAdd;
      const updated = { strengths: [...(swot.strengths || [])], weaknesses: [...(swot.weaknesses || [])], opportunities: [...(swot.opportunities || [])], threats: [...(swot.threats || [])] };
      updated[key].push(val);
      await api("PUT", `/api/lifeos/swot/${state.quarter}`, updated);
      render();
    });
  });

  appMain.querySelectorAll("[data-swot-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const [key, idxStr] = btn.dataset.swotDel.split(":");
      const updated = { strengths: [...(swot.strengths || [])], weaknesses: [...(swot.weaknesses || [])], opportunities: [...(swot.opportunities || [])], threats: [...(swot.threats || [])] };
      updated[key].splice(Number(idxStr), 1);
      await api("PUT", `/api/lifeos/swot/${state.quarter}`, updated);
      render();
    });
  });

  appMain.querySelectorAll("[data-promote]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await api("POST", "/api/lifeos/goals", {
        title: btn.dataset.promote,
        areaId: "career",
        quarter: state.quarter,
        progress: 0,
        completed: false,
      });
      switchView("goals");
    });
  });

  let timer = null;
  const saveRef = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      api("PUT", `/api/lifeos/reflection/${curMonth}`, {
        topWin: document.getElementById("refWin").value,
        keyLesson: document.getElementById("refLesson").value,
        nextFocus: document.getElementById("refNext").value,
      });
    }, 450);
  };
  ["refWin", "refLesson", "refNext"].forEach((id) => document.getElementById(id)?.addEventListener("input", saveRef));

  document.getElementById("resetSampleBtn")?.addEventListener("click", async () => {
    if (!confirm("Clear all check-ins, goals, SWOT, and reflections?")) return;
    await api("POST", "/api/lifeos/reset", {});
    render();
  });
}

function switchView(v) {
  state.view = v;
  if (heroTitle) heroTitle.textContent = VIEW_TITLES[v] || "Life Pulse";
  navTabs.querySelectorAll("button").forEach((t) => t.classList.toggle("is-active", t.dataset.view === v));
  render();
}

function render() {
  if (state.view === "goals") renderGoals();
  else if (state.view === "review") renderReview();
  else renderPulse();
}

navTabs.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-view]");
  if (btn) switchView(btn.dataset.view);
});

exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `thelifeos-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});

async function boot() {
  try {
    const res = await fetch("/api/lifeos/state", { credentials: "include" });
    if (res.ok) {
      state.data = await res.json();
      const { cur } = latestCheckins();
      if (cur?.scores) state.draftScores = { ...cur.scores };
    }
    setSaving("Synced", false);
  } catch {
    setSaving("Offline", false);
  }
  render();

  fetch("/api/auth/refresh", { method: "POST", credentials: "include" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      const u = j?.data?.user;
      if (u && ssoPill) {
        const name = u.displayName || u.email || "S";
        ssoPill.textContent = String(name).trim().charAt(0).toUpperCase();
        ssoPill.title = `Signed in as ${name}`;
      }
    })
    .catch(() => {});
}

boot();
