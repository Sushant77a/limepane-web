const YEARS = [2027, 2028, 2026];
const QUARTERS = ["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4", "2026-Q4"];
const VISION_QUARTERS = ["All Year", "Q1", "Q2", "Q3", "Q4"];

const PILLARS = [
  { id: "career", label: "Career", color: "#3b82f6" },
  { id: "health", label: "Health", color: "#10b981" },
  { id: "wealth", label: "Wealth", color: "#f59e0b" },
  { id: "experiences", label: "Experiences", color: "#f97316" },
  { id: "craft", label: "Craft", color: "#84cc16" },
  { id: "people", label: "People", color: "#8b5cf6" },
];

const CURATED_COVERS = [
  { label: "Alpine Peak", url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=900&q=80" },
  { label: "Minimal Desk", url: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=900&q=80" },
  { label: "Athletic Run", url: "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=900&q=80" },
  { label: "Tokyo Night", url: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=900&q=80" },
  { label: "Ocean Calm", url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80" },
  { label: "Architecture", url: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80" },
];

const STATUS_META = {
  dreaming: { label: "Dreaming", next: "in_motion" },
  in_motion: { label: "In Motion", next: "achieved" },
  achieved: { label: "Achieved ✓", next: "dreaming" },
};

const SWOT_QUADS = [
  { key: "strengths", label: "Strengths", singular: "strength" },
  { key: "weaknesses", label: "Weaknesses", singular: "weakness" },
  { key: "opportunities", label: "Opportunities", singular: "opportunity" },
  { key: "threats", label: "Threats", singular: "threat" },
];

const appMain = document.getElementById("appMain");
const heroTitle = document.getElementById("heroTitle");
const lifeHero = document.getElementById("lifeHero");
const navTabs = document.getElementById("navTabs");
const savePill = document.getElementById("savePill");
const exportBtn = document.getElementById("exportBtn");
const ssoPill = document.getElementById("ssoPill");

const state = {
  view: "vision",
  year: 2027,
  pillarFilter: "all",
  visionMode: false,
  formOpen: false,
  editingId: null,
  draftImageUrl: "",
  uploading: false,
  quarter: "2027-Q1",
  data: { visionTiles: [], swot: {}, reflections: {} },
};

function getMantra(year) {
  try {
    return localStorage.getItem(`lifeos_mantra_${year}`) || "";
  } catch {
    return "";
  }
}

function saveMantra(year, val) {
  try {
    localStorage.setItem(`lifeos_mantra_${year}`, val.trim());
  } catch { /* ignore */ }
}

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

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pillarInfo(id) {
  return PILLARS.find((p) => p.id === id) || PILLARS[0];
}

function syncHeroTitle() {
  if (lifeHero) {
    lifeHero.style.display = state.view === "vision" ? "none" : "";
  }
  if (!heroTitle) return;
  heroTitle.textContent = state.view === "review" ? "Personal Review" : `${state.year} Vision Board`;
}

function setVisionMode(on) {
  state.visionMode = on;
  document.body.classList.toggle("is-vision-mode", on);
  if (on) {
    state.formOpen = false;
    state.editingId = null;
  }
  render();
}

// ── RENDER: EDITORIAL VISION BOARD ────────────────────────────────────────────
function renderVision() {
  const allTiles = (state.data.visionTiles || []).filter((t) => Number(t.year) === Number(state.year));
  const filtered = state.pillarFilter === "all"
    ? allTiles
    : allTiles.filter((t) => t.pillar === state.pillarFilter);

  const editing = state.editingId ? allTiles.find((t) => t.id === state.editingId) || null : null;
  const imgPreview = state.draftImageUrl !== "" ? state.draftImageUrl : (editing?.imageUrl || "");
  const achievedCount = allTiles.filter((t) => t.status === "achieved").length;
  const totalDone = allTiles.reduce((sum, t) => sum + Number(t.doneCount || 0), 0);
  const mantra = getMantra(state.year);

  const modalHtml = state.formOpen ? `
    <div class="vb-modal-backdrop" id="vbModalBackdrop">
      <section class="vb-modal" role="dialog" aria-modal="true" aria-label="${editing ? "Edit vision pin" : "Pin to Vision Board"}">
        <div class="vb-modal__head">
          <div>
            <h2>${editing ? `Edit ${state.year} Pin` : `Pin to ${state.year} Vision Board`}</h2>
            <p>Add a photo for a gallery card, or leave blank for an editorial mantra card.</p>
          </div>
          <button type="button" class="vision-btn-ghost" id="cancelVisionFormBtn">✕</button>
        </div>

        <form id="visionForm" class="vision-form">
          <div class="vision-form__row">
            <input class="input grow" name="title" placeholder="What are you calling in? e.g. Solo trip to Japan, Run a half marathon…" value="${esc(editing?.title || "")}" required />
          </div>
          <div class="vision-form__row">
            <input class="input grow" name="subtitle" placeholder="Why it matters / identity note (optional)…" value="${esc(editing?.subtitle || "")}" />
          </div>
          <div class="vision-form__row">
            <select class="select" name="pillar" aria-label="Life pillar">
              ${PILLARS.map((p) => `<option value="${p.id}" ${(editing?.pillar || "experiences") === p.id ? "selected" : ""}>${p.label}</option>`).join("")}
            </select>
            <select class="select" name="quarter" aria-label="Target quarter">
              ${VISION_QUARTERS.map((q) => `<option value="${q}" ${(editing?.quarter || "All Year") === q ? "selected" : ""}>${q}</option>`).join("")}
            </select>
            <select class="select" name="status" aria-label="Status">
              <option value="dreaming" ${(editing?.status || "dreaming") === "dreaming" ? "selected" : ""}>Dreaming</option>
              <option value="in_motion" ${editing?.status === "in_motion" ? "selected" : ""}>In Motion</option>
              <option value="achieved" ${editing?.status === "achieved" ? "selected" : ""}>Achieved ✓</option>
            </select>
            <label class="vision-feat-check">
              <input type="checkbox" name="featured" ${editing?.featured ? "checked" : ""} />
              <span>★ Tall Hero Pin</span>
            </label>
          </div>

          <div class="vb-media-box">
            <div class="vision-form__row">
              <input class="input grow" name="imageUrl" id="visionImageUrl" type="text" inputmode="url" placeholder="Paste image URL or upload your own photo →" value="${esc(imgPreview)}" />
              <label class="vision-btn-ghost vision-upload-btn" for="visionFileInput">${state.uploading ? "Uploading…" : "↑ Upload"}</label>
              <input type="file" id="visionFileInput" accept="image/*" hidden />
            </div>

            <div class="vb-presets">
              <span class="vb-presets__label">Quick mood covers:</span>
              <div class="vb-presets__row">
                ${CURATED_COVERS.map((c) => `
                  <button type="button" class="vb-preset-thumb ${imgPreview === c.url ? "is-picked" : ""}" data-pick-cover="${esc(c.url)}" title="${esc(c.label)}">
                    <img src="${esc(c.url)}" alt="${esc(c.label)}" loading="lazy" />
                    <span>${esc(c.label)}</span>
                  </button>
                `).join("")}
              </div>
            </div>

            ${imgPreview ? `
              <div class="vision-preview">
                <img src="${esc(imgPreview)}" alt="Cover preview" />
                <button type="button" class="vision-act-btn" id="clearVisionImgBtn">Remove photo (use Mantra card)</button>
              </div>
            ` : ""}
          </div>

          <div class="vb-modal__foot" style="justify-content:space-between;">
            ${editing
              ? `<button type="button" class="vision-act-btn vision-act-btn--del" id="modalDelVisionBtn">Delete pin</button>`
              : `<span></span>`}
            <div style="display:flex;gap:8px;">
              <button type="button" class="vision-btn-ghost" id="cancelVisionFormBtn2">Cancel</button>
              <button type="submit" class="vision-btn-primary">${editing ? "Save Pin" : "Pin to Board"}</button>
            </div>
          </div>
        </form>
      </section>
    </div>
  ` : "";

  appMain.innerHTML = `
    <div class="vb-canvas ${state.visionMode ? "is-poster" : ""}">
      <div class="vb-masthead">
        <div class="vb-masthead__left">
          <div class="vb-year-row">
            <span class="vb-year-display">${state.year}</span>
            <div class="vb-year-meta">
              <span class="vb-eyebrow">VISION BOARD</span>
              ${!state.visionMode ? `
                <div class="vb-year-tabs" role="tablist" aria-label="Vision year">
                  ${YEARS.map((y) => `<button type="button" class="vb-year-pill ${state.year === y ? "is-active" : ""}" data-year="${y}">${y}</button>`).join("")}
                </div>
              ` : ""}
            </div>
          </div>
          ${state.visionMode ? `
            ${mantra ? `<p class="vb-mantra-text">“${esc(mantra)}”</p>` : ""}
          ` : `
            <input type="text" id="vbMantraInput" class="vb-mantra-input" value="${esc(mantra)}" placeholder="Write your ${state.year} North Star mantra (e.g. Build bold things. Stay strong. Travel far.)…" />
          `}
        </div>

        <div class="vb-masthead__right">
          ${state.visionMode ? `
            <button type="button" class="vision-btn-ghost" id="exitVisionModeBtn">Exit Poster Mode (Esc)</button>
          ` : `
            <div class="vb-counters">
              <span><strong>${allTiles.length}</strong> ${allTiles.length === 1 ? "pin" : "pins"}</span>
              ${totalDone ? `<span>· <strong>${totalDone}×</strong> done</span>` : ""}
              ${achievedCount ? `<span>· <strong>${achievedCount}</strong> achieved</span>` : ""}
            </div>
            <div class="vb-masthead__btns">
              ${allTiles.length > 0 ? `<button type="button" class="vision-btn-ghost" id="enterVisionModeBtn" title="Full-screen clean poster view">✦ Poster Mode</button>` : ""}
              <button type="button" class="vision-btn-primary" id="toggleVisionFormBtn">+ Pin Vision</button>
            </div>
          `}
        </div>
      </div>

      ${!state.visionMode && allTiles.length > 0 ? `
        <div class="vb-filter-strip" role="tablist" aria-label="Filter by pillar">
          <button type="button" class="vb-filter-pill ${state.pillarFilter === "all" ? "is-active" : ""}" data-pillar="all">All</button>
          ${PILLARS.map((p) => {
            const c = allTiles.filter((t) => t.pillar === p.id).length;
            if (!c && state.pillarFilter !== p.id) return "";
            return `<button type="button" class="vb-filter-pill ${state.pillarFilter === p.id ? "is-active" : ""}" data-pillar="${p.id}"><span class="pillar-dot" style="background:${p.color}"></span>${p.label} <small>${c}</small></button>`;
          }).join("")}
        </div>
      ` : ""}

      ${filtered.length > 0 ? `
        <div class="vb-masonry">
          ${filtered.map((t, idx) => {
            const p = pillarInfo(t.pillar);
            const st = STATUS_META[t.status] || STATUS_META.dreaming;
            const hasImg = Boolean(t.imageUrl);
            const doneCount = Number(t.doneCount || 0);
            const tiltClass = idx % 3 === 0 ? "vb-tilt-a" : idx % 3 === 1 ? "vb-tilt-b" : "vb-tilt-c";

            if (hasImg) {
              return `
                <article class="vb-pin vb-pin--photo ${t.featured ? "is-hero" : ""} ${tiltClass} ${t.status === "achieved" ? "is-achieved" : ""}">
                  <div class="vb-photo-frame">
                    <img src="${esc(t.imageUrl)}" alt="${esc(t.title)}" loading="lazy" />
                    <div class="vb-photo-top">
                      <span class="vb-tag"><span class="pillar-dot" style="background:${p.color}"></span>${p.label}</span>
                      ${!state.visionMode ? `
                        <button type="button" class="vision-status vision-status--${esc(t.status || "dreaming")}" data-cycle-status="${esc(t.id)}" title="Click to advance status">${st.label}</button>
                      ` : (t.status === "achieved" ? `<span class="vision-status vision-status--achieved">Achieved ✓</span>` : "")}
                    </div>
                    ${!state.visionMode ? `
                      <div class="vb-pin-hover-actions">
                        <button type="button" class="vision-act-btn ${t.featured ? "is-on" : ""}" data-toggle-feat="${esc(t.id)}" title="${t.featured ? "Standard frame" : "Tall hero frame"}">${t.featured ? "★" : "☆"}</button>
                        <button type="button" class="vision-act-btn" data-edit-vision="${esc(t.id)}">Edit</button>
                      </div>
                    ` : ""}
                  </div>
                  <div class="vb-polaroid-caption">
                    <div class="vb-caption-text">
                      <h3 class="vb-pin-title">${esc(t.title)}</h3>
                      ${t.subtitle ? `<p class="vb-pin-sub">${esc(t.subtitle)}</p>` : ""}
                    </div>
                    <div class="vb-caption-foot">
                      <span class="vb-quarter">${esc(t.quarter || "All Year")}</span>
                      ${state.visionMode ? (
                        doneCount > 0 ? `<span class="vision-done-poster">✓ ${doneCount}×</span>` : ""
                      ) : `
                        <div class="vision-done-stepper ${doneCount > 0 ? "has-count" : ""}">
                          <button type="button" class="vision-done-minus" data-done-delta="${esc(t.id)}|-1" ${doneCount <= 0 ? "disabled" : ""} title="Undo one (−1)" aria-label="Decrease done count">−</button>
                          <button type="button" class="vision-done-btn" data-done-delta="${esc(t.id)}|1" title="Mark done (+1)">
                            <span class="vision-done-btn__check">✓</span>
                            <span>Done</span>
                            ${doneCount > 0 ? `<span class="vision-done-btn__count">${doneCount}×</span>` : ""}
                          </button>
                        </div>
                      `}
                    </div>
                  </div>
                </article>
              `;
            }

            // Editorial Mantra / Typography Pin (when no image is attached)
            return `
              <article class="vb-pin vb-pin--mantra vb-pin--${esc(t.pillar)} ${t.featured ? "is-hero" : ""} ${tiltClass} ${t.status === "achieved" ? "is-achieved" : ""}">
                <div class="vb-mantra-top">
                  <span class="vb-tag vb-tag--light"><span class="pillar-dot" style="background:${p.color}"></span>${p.label} · ${esc(t.quarter || "All Year")}</span>
                  ${!state.visionMode ? `
                    <button type="button" class="vision-status vision-status--${esc(t.status || "dreaming")}" data-cycle-status="${esc(t.id)}" title="Click to advance status">${st.label}</button>
                  ` : (t.status === "achieved" ? `<span class="vision-status vision-status--achieved">Achieved ✓</span>` : "")}
                </div>
                <div class="vb-mantra-body">
                  <h3 class="vb-mantra-quote">${esc(t.title)}</h3>
                  ${t.subtitle ? `<p class="vb-mantra-sub">${esc(t.subtitle)}</p>` : ""}
                </div>
                <div class="vb-caption-foot">
                  ${state.visionMode ? (
                    doneCount > 0 ? `<span class="vision-done-poster">✓ ${doneCount}×</span>` : `<span></span>`
                  ) : `
                    <div class="vision-done-stepper ${doneCount > 0 ? "has-count" : ""}">
                      <button type="button" class="vision-done-minus" data-done-delta="${esc(t.id)}|-1" ${doneCount <= 0 ? "disabled" : ""} title="Undo one (−1)" aria-label="Decrease done count">−</button>
                      <button type="button" class="vision-done-btn" data-done-delta="${esc(t.id)}|1" title="Mark done (+1)">
                        <span class="vision-done-btn__check">✓</span>
                        <span>Done</span>
                        ${doneCount > 0 ? `<span class="vision-done-btn__count">${doneCount}×</span>` : ""}
                      </button>
                    </div>
                    <div class="vb-mantra-actions">
                      <button type="button" class="vision-act-btn ${t.featured ? "is-on" : ""}" data-toggle-feat="${esc(t.id)}" title="${t.featured ? "Standard size" : "Tall hero card"}">${t.featured ? "★" : "☆"}</button>
                      <button type="button" class="vision-act-btn" data-edit-vision="${esc(t.id)}">Edit</button>
                    </div>
                  `}
                </div>
              </article>
            `;
          }).join("")}
        </div>
      ` : `
        <div class="vb-empty-stage">
          <div class="vb-empty-collage" aria-hidden="true">
            <div class="vb-ghost-card vb-ghost-card--1"></div>
            <div class="vb-ghost-card vb-ghost-card--2"><span>${state.year}</span></div>
            <div class="vb-ghost-card vb-ghost-card--3"></div>
          </div>
          <h2 class="vb-empty-title">${allTiles.length === 0 ? `Pin your ${state.year} life on this wall` : "No pins in this pillar yet"}</h2>
          <p class="vb-empty-sub">Mix real photos, places you want to visit, milestones, and typography mantra cards — then track how many times you actually do them.</p>
          ${!state.visionMode ? `<button type="button" class="vision-btn-primary" id="emptyAddVisionBtn">+ Pin your first ${state.year} vision</button>` : ""}
        </div>
      `}
    </div>
    ${modalHtml}
  `;

  document.getElementById("vbMantraInput")?.addEventListener("input", (e) => {
    saveMantra(state.year, e.target.value);
  });

  document.getElementById("enterVisionModeBtn")?.addEventListener("click", () => setVisionMode(true));
  document.getElementById("exitVisionModeBtn")?.addEventListener("click", () => setVisionMode(false));

  const openNewModal = () => {
    state.editingId = null;
    state.draftImageUrl = "";
    state.formOpen = true;
    render();
    document.querySelector("#visionForm input[name='title']")?.focus();
  };

  const closeModal = () => {
    state.formOpen = false;
    state.editingId = null;
    state.draftImageUrl = "";
    render();
  };

  document.getElementById("toggleVisionFormBtn")?.addEventListener("click", openNewModal);
  document.getElementById("emptyAddVisionBtn")?.addEventListener("click", openNewModal);
  document.getElementById("cancelVisionFormBtn")?.addEventListener("click", closeModal);
  document.getElementById("cancelVisionFormBtn2")?.addEventListener("click", closeModal);
  document.getElementById("vbModalBackdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "vbModalBackdrop") closeModal();
  });

  appMain.querySelectorAll("[data-year]").forEach((b) =>
    b.addEventListener("click", () => {
      state.year = Number(b.dataset.year);
      state.pillarFilter = "all";
      state.editingId = null;
      state.draftImageUrl = "";
      syncHeroTitle();
      render();
    }));

  appMain.querySelectorAll("[data-pillar]").forEach((b) =>
    b.addEventListener("click", () => {
      state.pillarFilter = b.dataset.pillar;
      render();
    }));

  appMain.querySelectorAll("[data-pick-cover]").forEach((b) =>
    b.addEventListener("click", () => {
      state.draftImageUrl = b.dataset.pickCover;
      const inp = document.getElementById("visionImageUrl");
      if (inp) inp.value = state.draftImageUrl;
      appMain.querySelectorAll("[data-pick-cover]").forEach((x) =>
        x.classList.toggle("is-picked", x.dataset.pickCover === state.draftImageUrl));
    }));

  document.getElementById("clearVisionImgBtn")?.addEventListener("click", () => {
    state.draftImageUrl = "";
    const inp = document.getElementById("visionImageUrl");
    if (inp) inp.value = "";
    if (editing) editing.imageUrl = "";
    appMain.querySelectorAll("[data-pick-cover]").forEach((x) => x.classList.remove("is-picked"));
    document.querySelector(".vision-preview")?.remove();
  });

  document.getElementById("visionFileInput")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    state.uploading = true;
    render();
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: file.name, dataUrl }),
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed");
      state.draftImageUrl = json.url || json.urlPath || "";
    } catch (err) {
      alert(err.message || "Could not upload image");
    } finally {
      state.uploading = false;
      render();
    }
  });

  document.getElementById("visionForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const title = String(fd.get("title") || "").trim();
    if (!title) return;
    await api("POST", "/api/lifeos/vision", {
      id: state.editingId || undefined,
      year: state.year,
      title,
      subtitle: String(fd.get("subtitle") || "").trim(),
      pillar: String(fd.get("pillar") || "experiences"),
      quarter: String(fd.get("quarter") || "All Year"),
      status: String(fd.get("status") || "dreaming"),
      imageUrl: String(fd.get("imageUrl") || "").trim(),
      featured: fd.get("featured") === "on",
    });
    closeModal();
  });

  appMain.querySelectorAll("[data-done-delta]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const [id, deltaStr] = btn.dataset.doneDelta.split("|");
      const delta = Number(deltaStr || 1);
      await api("POST", `/api/lifeos/vision/${encodeURIComponent(id)}/count`, { delta });
      render();
    }));

  appMain.querySelectorAll("[data-cycle-status]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const tile = (state.data.visionTiles || []).find((x) => x.id === btn.dataset.cycleStatus);
      if (!tile) return;
      const next = (STATUS_META[tile.status] || STATUS_META.dreaming).next;
      await api("POST", "/api/lifeos/vision", { ...tile, status: next });
      render();
    }));

  appMain.querySelectorAll("[data-toggle-feat]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const tile = (state.data.visionTiles || []).find((x) => x.id === btn.dataset.toggleFeat);
      if (!tile) return;
      await api("POST", "/api/lifeos/vision", { ...tile, featured: !tile.featured });
      render();
    }));

  appMain.querySelectorAll("[data-edit-vision]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const tile = (state.data.visionTiles || []).find((x) => x.id === btn.dataset.editVision);
      if (!tile) return;
      state.editingId = tile.id;
      state.draftImageUrl = tile.imageUrl || "";
      state.formOpen = true;
      render();
    }));

  document.getElementById("modalDelVisionBtn")?.addEventListener("click", async () => {
    if (!state.editingId) return;
    const tile = (state.data.visionTiles || []).find((x) => x.id === state.editingId);
    if (!confirm(`Delete "${tile?.title || "this pin"}" from your ${state.year} Vision Board?`)) return;
    const id = state.editingId;
    state.editingId = null;
    state.formOpen = false;
    state.draftImageUrl = "";
    await api("DELETE", `/api/lifeos/vision/${encodeURIComponent(id)}`);
    render();
  });
}

// ── RENDER: REVIEW (SWOT + MONTHLY REFLECTION) ────────────────────────────────
function renderReview() {
  const swot = state.data.swot?.[state.quarter] || { strengths: [], weaknesses: [], opportunities: [], threats: [] };
  const curMonth = new Date().toISOString().slice(0, 7);
  const ref = state.data.reflections?.[curMonth] || { topWin: "", keyLesson: "", nextFocus: "" };

  appMain.innerHTML = `
    <div class="stack">
      <section class="card">
        <div class="toolbar">
          <div>
            <h2 class="card__title">Quarterly SWOT · ${state.quarter}</h2>
            <span class="card__sub">Type an observation and press Enter — promote any insight directly onto your ${state.year} Vision Board.</span>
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
                        <button type="button" class="mini-btn" data-promote="${esc(txt)}" title="Add to ${state.year} Vision Board">→ Vision</button>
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

  appMain.querySelectorAll("[data-q]").forEach((b) =>
    b.addEventListener("click", () => {
      state.quarter = b.dataset.q;
      render();
    }));

  appMain.querySelectorAll("[data-swot-add]").forEach((inp) => {
    inp.addEventListener("keydown", async (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const val = inp.value.trim();
      if (!val) return;
      const key = inp.dataset.swotAdd;
      const updated = {
        strengths: [...(swot.strengths || [])],
        weaknesses: [...(swot.weaknesses || [])],
        opportunities: [...(swot.opportunities || [])],
        threats: [...(swot.threats || [])],
      };
      updated[key].push(val);
      await api("PUT", `/api/lifeos/swot/${state.quarter}`, updated);
      render();
    });
  });

  appMain.querySelectorAll("[data-swot-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const [key, idxStr] = btn.dataset.swotDel.split(":");
      const updated = {
        strengths: [...(swot.strengths || [])],
        weaknesses: [...(swot.weaknesses || [])],
        opportunities: [...(swot.opportunities || [])],
        threats: [...(swot.threats || [])],
      };
      updated[key].splice(Number(idxStr), 1);
      await api("PUT", `/api/lifeos/swot/${state.quarter}`, updated);
      render();
    });
  });

  appMain.querySelectorAll("[data-promote]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await api("POST", "/api/lifeos/vision", {
        year: state.year,
        title: btn.dataset.promote,
        subtitle: `Promoted from ${state.quarter} SWOT`,
        pillar: "career",
        quarter: "All Year",
        status: "in_motion",
        imageUrl: "",
        featured: false,
      });
      switchView("vision");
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
}

function switchView(v) {
  state.view = v;
  if (v !== "vision" && state.visionMode) {
    state.visionMode = false;
    document.body.classList.remove("is-vision-mode");
  }
  syncHeroTitle();
  navTabs.querySelectorAll("button").forEach((t) => t.classList.toggle("is-active", t.dataset.view === v));
  render();
}

function render() {
  if (state.view === "review") renderReview();
  else renderVision();
}

navTabs.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-view]");
  if (btn) switchView(btn.dataset.view);
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (state.formOpen) {
      state.formOpen = false;
      state.editingId = null;
      state.draftImageUrl = "";
      render();
    } else if (state.visionMode) {
      setVisionMode(false);
    }
  }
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
    }
    setSaving("Synced", false);
  } catch {
    setSaving("Offline", false);
  }
  syncHeroTitle();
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
