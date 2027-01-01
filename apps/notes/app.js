import {
  NOTE_FOLDERS, loadNotes, saveNotes,
  extractWikiLinks, computeBacklinks, renderMarkdown,
  renderNotesGraphSVG, htmlToMarkdown, buildFolderTree,
} from "./notes.js";

const FOLDERS_KEY = "limepane_note_folders";
const VAULTS_KEY = "limepane_note_vaults";
const ACTIVE_VAULT_KEY = "limepane_active_vault";
const VAULT_FOLDERS_KEY = "limepane_vault_folders_map";
const OPEN_FOLDERS_KEY = "limepane_open_folders";

const root = document.getElementById("notesRoot");
const userBadge = document.getElementById("userBadge");

let notes = loadNotes().map((n) => ({ ...n, vault: n.vault || "Personal" }));
let trashNotes = [];
let showTrash = false;

let vaults = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(VAULTS_KEY) || "null");
    if (Array.isArray(saved) && saved.length) return saved;
  } catch {}
  return ["Personal"];
})();

let activeVault = (() => {
  try {
    const v = localStorage.getItem(ACTIVE_VAULT_KEY);
    if (v && vaults.includes(v)) return v;
  } catch {}
  return vaults[0] || "Personal";
})();

let vaultFoldersMap = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(VAULT_FOLDERS_KEY) || "null");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) return saved;
  } catch {}
  // Migrate any legacy flat folders into Personal vault
  try {
    const legacy = JSON.parse(localStorage.getItem(FOLDERS_KEY) || "null");
    if (Array.isArray(legacy)) return { Personal: legacy };
  } catch {}
  return { Personal: [] };
})();

function getVaultFolders(v = activeVault) {
  if (!Array.isArray(vaultFoldersMap[v])) vaultFoldersMap[v] = [];
  return vaultFoldersMap[v];
}

function setVaultFolders(list, v = activeVault) {
  vaultFoldersMap[v] = list;
}

function vaultNotes(v = activeVault) {
  return notes.filter((n) => (n.vault || "Personal") === v);
}

function vaultTrash(v = activeVault) {
  return trashNotes.filter((t) => (t.vault || "Personal") === v);
}

let openFolders = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(OPEN_FOLDERS_KEY) || "null");
    if (Array.isArray(saved)) return new Set(saved);
  } catch {}
  return new Set();
})();

let activeNoteId = vaultNotes()[0]?.id || null;
let noteMode = "write";
let noteFilter = "";
let saveStatus = "saved"; // saved | saving | offline
let dbSaveTimer = null;

function persistFolders() {
  localStorage.setItem(VAULTS_KEY, JSON.stringify(vaults));
  localStorage.setItem(ACTIVE_VAULT_KEY, activeVault);
  localStorage.setItem(VAULT_FOLDERS_KEY, JSON.stringify(vaultFoldersMap));
  localStorage.setItem(OPEN_FOLDERS_KEY, JSON.stringify([...openFolders]));
}

function setSaveBadge(status) {
  saveStatus = status;
  const el = document.getElementById("saveBadge");
  if (!el) return;
  el.className = `save-pill save-pill--${status}`;
  el.textContent = status === "saving" ? "Saving…" : status === "offline" ? "Local" : "Saved";
}

function syncToDb(note, immediate = false) {
  if (!note) return;
  setSaveBadge("saving");
  const run = () => {
    fetch(`/api/notes/${encodeURIComponent(note.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(note),
    })
      .then((r) => setSaveBadge(r.ok ? "saved" : "offline"))
      .catch(() => setSaveBadge("offline"));
  };
  clearTimeout(dbSaveTimer);
  if (immediate) run();
  else dbSaveTimer = setTimeout(run, 400);
}

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const FOLDER_COLORS = ["#c9ff45", "#c4adfb", "#7de3ff", "#f6cd82", "#f3a07f", "#8fe0a8", "#f09ab8", "#a9c5e8"];
const NAMED_COLORS = {
  "inbox": "#d2b48c",
  "system design": "#8fe0a8",
  "nginx": "#7de3ff",
  "dsa": "#c4adfb",
  "daily notes": "#f6cd82",
};
function folderColor(path) {
  const top = (path || "").split("/")[0].trim().toLowerCase();
  if (NAMED_COLORS[top]) return NAMED_COLORS[top];
  let h = 0;
  for (let i = 0; i < top.length; i++) h = (h * 31 + top.charCodeAt(i)) >>> 0;
  return FOLDER_COLORS[h % FOLDER_COLORS.length];
}
function folderIconSvg(color, open) {
  return `<svg class="obs-ficon" viewBox="0 0 18 18" fill="${color}" opacity="${open ? 0.95 : 0.78}" aria-hidden="true"><path d="M2 4.2A1.7 1.7 0 0 1 3.7 2.5h3.5l1.6 1.8h5.5A1.7 1.7 0 0 1 16 6v7.8a1.7 1.7 0 0 1-1.7 1.7H3.7A1.7 1.7 0 0 1 2 13.8V4.2Z"/></svg>`;
}

function folderPlusSvg() {
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 10v6"/><path d="M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>`;
}

function renderFolderNode(node, depth = 0) {
  let html = "";
  for (const [, child] of node.children) {
    const isOpen = Boolean(noteFilter.trim()) || openFolders.has(child.path);
    const pad = 8 + depth * 12;
    const col = folderColor(child.path);
    html += `
      <div class="obs-folder" style="--f-col:${col}">
        <div class="obs-folder__row" style="padding-left:${pad}px">
          <button type="button" class="obs-folder__btn" data-toggle-folder="${esc(child.path)}" title="${esc(child.path)}">
            <span class="obs-folder__left">
              <span class="obs-chev">${isOpen ? "▾" : "▸"}</span>
              ${folderIconSvg(col, isOpen)}
              <span class="obs-folder__name">${esc(child.name)}</span>
            </span>
          </button>
          <span class="obs-folder__right">
            <span class="obs-folder__count">${child.count}</span>
            <button type="button" class="obs-folder__add" data-add-subfolder="${esc(child.path)}" title="New subfolder inside ${esc(child.path)}">${folderPlusSvg()}</button>
            <button type="button" class="obs-folder__add" data-add-in-folder="${esc(child.path)}" title="New note in ${esc(child.path)}">+</button>
            <button type="button" class="obs-folder__del" data-del-folder="${esc(child.path)}" title="Delete folder ${esc(child.path)}">×</button>
          </span>
        </div>
        ${isOpen ? `
          <div class="obs-folder__children" style="border-left-color:${col}40;margin-left:${pad + 11}px">
            ${child.notes.map((n) => {
              const bl = computeBacklinks(notes, n.title).length;
              return `<div class="obs-file-row ${n.id === activeNoteId ? "is-active" : ""}">
                <button type="button" class="obs-file" data-open-note="${esc(n.id)}" style="padding-left:10px">
                  <span class="obs-file__title">${esc(n.title)}</span>
                  ${bl > 0 ? `<span class="obs-badge">${bl}</span>` : ""}
                </button>
                <button type="button" class="obs-file__del" data-del-note-side="${esc(n.id)}" title="Delete note ${esc(n.title)}">×</button>
              </div>`;
            }).join("")}
            ${renderFolderNode(child, depth + 1)}
          </div>` : ""}
      </div>`;
  }
  return html;
}

function getActiveBlockTag(wys) {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !wys) return "";
  let node = sel.anchorNode;
  while (node && node !== wys) {
    if (node.nodeType === 1) {
      const t = node.tagName.toUpperCase();
      if (["H1", "H2", "H3", "BLOCKQUOTE", "PRE", "P"].includes(t)) return t;
    }
    node = node.parentNode;
  }
  return "P";
}

function toggleBlock(wys, tag) {
  if (!wys) return;
  wys.focus();
  const cur = getActiveBlockTag(wys);
  document.execCommand("formatBlock", false, cur === tag ? "P" : tag);
}

function placeCaretInside(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(true);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

function allFolderChoices() {
  const vNotes = vaultNotes();
  const set = new Set([...getVaultFolders(), ...vNotes.map((n) => n.folder || "Inbox")]);
  return [...set].sort((a, b) => a.localeCompare(b));
}

function render() {
  const vNotes = vaultNotes();
  const vTrash = vaultTrash();
  const active = vNotes.find((n) => n.id === activeNoteId) || vNotes[0];
  activeNoteId = active ? active.id : null;

  const q = noteFilter.trim().toLowerCase();
  const visible = vNotes.filter((n) =>
    !q || n.title.toLowerCase().includes(q) || (n.content || "").toLowerCase().includes(q) || (n.folder || "").toLowerCase().includes(q)
  );
  const tree = buildFolderTree(q ? [] : getVaultFolders(), visible);
  const backlinks = active ? computeBacklinks(vNotes, active.title) : [];
  const outgoing = active ? extractWikiLinks(active.content) : [];
  const folderOptions = allFolderChoices();

  root.innerHTML = `
    <aside class="obs-sidebar">
      <div class="obs-vault-bar">
        <select class="obs-vault-select" id="obsVaultSelect" aria-label="Active vault">
          ${vaults.map((v) => `<option value="${esc(v)}" ${v === activeVault ? "selected" : ""}>${esc(v)}</option>`).join("")}
        </select>
        <button type="button" class="obs-btn" id="obsNewVaultBtn" title="Create a separate vault">+ Vault</button>
        ${vaults.length > 1 ? `<button type="button" class="obs-mini-btn" id="obsDelVaultBtn" title="Remove vault ${esc(activeVault)}">×</button>` : ""}
      </div>
      <div class="obs-side__head">
        <strong>${esc(activeVault)} <span class="obs-vault-count">${vNotes.length}</span></strong>
        <div class="obs-side__actions">
          <button type="button" class="obs-btn" id="obsNewFolderBtn" title="Create folder (supports nested paths like DSA/Trees)">+ Folder</button>
          <button type="button" class="obs-btn obs-btn--primary" id="obsNewBtn">+ Note</button>
        </div>
      </div>
      <div class="obs-filter-row">
        <input type="text" class="obs-search" id="obsFilterInput" placeholder="Search in ${esc(activeVault)}…" value="${esc(noteFilter)}" />
        <button type="button" class="obs-mini-btn" id="obsCollapseBtn" title="Collapse all folders">⊟</button>
      </div>
      <div class="obs-tree">
        ${renderFolderNode(tree) || `<p class="obs-empty">No folders or notes in ${esc(activeVault)} yet.</p>`}
      </div>
      <div class="obs-trash-bar">
        <button type="button" class="obs-btn obs-trash-btn ${showTrash ? "is-open" : ""}" id="obsTrashToggleBtn">
          <span>Trash</span>
          <span class="obs-folder__count">${vTrash.length}</span>
        </button>
        ${showTrash ? `
          <div class="obs-trash-list">
            ${vTrash.map((t) => `
              <div class="obs-trash-row">
                <div class="obs-trash-row__info">
                  <strong>${esc(t.title)}</strong>
                  <small>${esc(t.folder || "Inbox")} · ${esc(t.deletedAt || "")}</small>
                </div>
                <button type="button" class="obs-btn" data-restore-note="${esc(t.id)}">Restore</button>
              </div>
            `).join("") || `<p class="obs-empty" style="margin:6px 0;">Trash is empty.</p>`}
          </div>
        ` : ""}
      </div>
    </aside>

    <section class="obs-main">
      ${active ? `
        <div class="obs-ribbon">
          <div class="obs-ribbon__left">
            <select class="obs-select" id="obsFolderSelect" aria-label="Folder">
              ${folderOptions.map((f) => `<option value="${esc(f)}" ${f === active.folder ? "selected" : ""}>${esc(f)}</option>`).join("")}
            </select>
            ${noteMode === "write" ? `
              <div class="obs-fmtbar" role="toolbar" aria-label="Formatting">
                <button type="button" class="fmt-btn" data-cmd="bold" title="Bold (Ctrl+B)"><b>B</b></button>
                <button type="button" class="fmt-btn" data-cmd="italic" title="Italic (Ctrl+I)"><i>I</i></button>
                <button type="button" class="fmt-btn" data-cmd="underline" title="Underline (Ctrl+U)"><u>U</u></button>
                <span class="fmt-sep"></span>
                <button type="button" class="fmt-btn" data-block="H1" title="Heading 1 (# + Space)">H1</button>
                <button type="button" class="fmt-btn" data-block="H2" title="Heading 2 (## + Space)">H2</button>
                <button type="button" class="fmt-btn" data-block="P" title="Paragraph">P</button>
                <span class="fmt-sep"></span>
                <button type="button" class="fmt-btn" data-cmd="insertUnorderedList" title="Bullet list (- + Space)">List</button>
                <button type="button" class="fmt-btn" id="fmtCheckBtn" title="Task ([] + Space)">Task</button>
                <button type="button" class="fmt-btn" data-block="BLOCKQUOTE" title="Quote (> + Space)">Quote</button>
                <button type="button" class="fmt-btn" id="fmtCodeBtn" title="Code block">Code</button>
                <button type="button" class="fmt-btn" id="fmtImgBtn" title="Insert image">Image</button>
                <input type="file" id="fmtImgInput" accept="image/*" hidden />
                <button type="button" class="fmt-btn fmt-btn--wiki" id="fmtWikiBtn" title="Insert [[Wiki-link]]">[[Link]]</button>
              </div>
            ` : ""}
          </div>

          <div class="obs-ribbon__right">
            <span class="save-pill save-pill--${saveStatus}" id="saveBadge">${saveStatus === "saving" ? "Saving…" : saveStatus === "offline" ? "Local" : "Saved"}</span>
            <div class="obs-modes">
              ${[["write", "Write"], ["source", "Markdown"]].map(([m, lbl]) =>
                `<button type="button" class="obs-mode ${noteMode === m ? "is-active" : ""}" data-note-mode="${m}">${lbl}</button>`
              ).join("")}
            </div>
            <details class="obs-more">
              <summary title="More note actions">⋯</summary>
              <div class="obs-more__menu">
                <button type="button" id="obsSaveBtn">Save now (Ctrl+S)</button>
                <button type="button" id="obsTemplateBtn">Insert study template</button>
                <button type="button" id="obsExportBtn">Export .md</button>
                <button type="button" class="is-danger" id="obsDeleteBtn">Delete note</button>
              </div>
            </details>
          </div>
        </div>

        <div class="obs-editor-scroll">
          <div class="obs-page">
            <input type="text" class="obs-title-input" id="obsTitleInput" value="${esc(active.title)}" placeholder="Untitled note" aria-label="Note title" />
            ${noteMode === "write"
              ? `<article class="obs-wysiwyg" id="obsWysiwyg" contenteditable="true" spellcheck="true">${active.html || renderMarkdown(active.content)}</article>`
              : `<textarea class="obs-editor" id="obsEditor" placeholder="# Heading, **bold**, - [ ] task, [[Wiki-link]]">${esc(active.content)}</textarea>`}
          </div>
        </div>
      ` : `<div class="obs-empty" style="padding:36px">Click <strong>+ Note</strong> to start writing.</div>`}
    </section>

    <aside class="obs-right">
      <div class="obs-panel"><div class="obs-panel__head">Note graph</div>${renderNotesGraphSVG(notes, activeNoteId)}</div>
      <div class="obs-panel">
        <div class="obs-panel__head">Backlinks <span>${backlinks.length}</span></div>
        ${backlinks.map((b) => `<button type="button" class="obs-link-row" data-open-note="${esc(b.id)}">← ${esc(b.title)}</button>`).join("") || `<p class="obs-empty-sm">No notes link here yet.</p>`}
      </div>
      <div class="obs-panel">
        <div class="obs-panel__head">Outgoing <span>${outgoing.length}</span></div>
        ${outgoing.map((w) => `<button type="button" class="obs-link-row" data-wiki="${esc(w)}">→ [[${esc(w)}]]</button>`).join("") || `<p class="obs-empty-sm">Type [[Topic]] to connect notes.</p>`}
      </div>
      <div class="obs-panel obs-tips">
        <div class="obs-panel__head">Shortcuts</div>
        <div><code>#</code> Heading 1 &nbsp; <code>##</code> Heading 2</div>
        <div><code>-</code> List &nbsp; <code>[]</code> Task &nbsp; <code>&gt;</code> Quote</div>
        <div><code>Ctrl+S</code> Save note</div>
        <div><code>Ctrl+Enter</code> Exit code block</div>
      </div>
    </aside>
  `;

  try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch {}
  bind(active);
}

function bind(active) {
  root.querySelectorAll("[data-open-note]").forEach((el) =>
    el.addEventListener("click", () => { activeNoteId = el.dataset.openNote; render(); }));
  root.querySelectorAll("[data-toggle-folder]").forEach((el) =>
    el.addEventListener("click", () => {
      const path = el.dataset.toggleFolder;
      if (openFolders.has(path)) openFolders.delete(path);
      else openFolders.add(path);
      persistFolders();
      render();
    }));
  document.getElementById("obsVaultSelect")?.addEventListener("change", (e) => {
    activeVault = e.target.value;
    activeNoteId = vaultNotes()[0]?.id || null;
    noteFilter = "";
    persistFolders();
    render();
  });

  document.getElementById("obsNewVaultBtn")?.addEventListener("click", () => {
    const name = prompt("New vault name (e.g. Work, System Design, Business, Books):", "");
    const clean = String(name || "").trim();
    if (!clean) return;
    if (!vaults.includes(clean)) vaults.push(clean);
    activeVault = clean;
    getVaultFolders(clean);
    activeNoteId = vaultNotes(clean)[0]?.id || null;
    persistFolders();
    render();
  });

  document.getElementById("obsDelVaultBtn")?.addEventListener("click", async () => {
    if (vaults.length <= 1) return;
    const vNotes = vaultNotes();
    const msg = vNotes.length > 0
      ? `Delete vault "${activeVault}" and soft-delete its ${vNotes.length} note(s) to Trash?`
      : `Remove empty vault "${activeVault}"?`;
    if (!confirm(msg)) return;
    const targetVault = activeVault;
    const toDelete = vaultNotes(targetVault);
    notes = notes.filter((n) => (n.vault || "Personal") !== targetVault);
    vaults = vaults.filter((v) => v !== targetVault);
    delete vaultFoldersMap[targetVault];
    activeVault = vaults[0] || "Personal";
    activeNoteId = vaultNotes()[0]?.id || null;
    persistFolders();
    saveNotes(notes);
    render();
    for (const n of toDelete) {
      fetch(`/api/notes/${encodeURIComponent(n.id)}`, { method: "DELETE" }).catch(() => {});
    }
    await refreshTrash();
    render();
  });

  root.querySelectorAll("[data-add-subfolder]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      const parent = el.dataset.addSubfolder;
      const sub = prompt(`New subfolder inside "${parent}":`, "");
      if (!sub) return;
      const cleanSub = sub.split("/").map((p) => p.trim()).filter(Boolean).join("/");
      if (!cleanSub) return;
      const fullPath = `${parent}/${cleanSub}`;
      const list = getVaultFolders();
      if (!list.includes(fullPath)) list.push(fullPath);
      openFolders.add(parent);
      openFolders.add(fullPath);
      persistFolders();
      render();
    }));

  root.querySelectorAll("[data-add-in-folder]").forEach((el) =>
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      const folder = el.dataset.addInFolder;
      const id = "note-" + Date.now();
      const n = { id, title: `Untitled ${vaultNotes().length + 1}`, folder, vault: activeVault, tags: [], updatedAt: new Date().toISOString().slice(0, 10), content: "", html: "<p><br></p>" };
      notes.unshift(n); activeNoteId = id; openFolders.add(folder); persistFolders();
      saveNotes(notes); syncToDb(n, true); render();
      document.getElementById("obsTitleInput")?.select();
    }));
  root.querySelectorAll("[data-del-folder]").forEach((el) =>
    el.addEventListener("click", async (e) => {
      e.stopPropagation();
      const target = el.dataset.delFolder;
      const prefix = target + "/";
      const affected = vaultNotes().filter((n) => n.folder === target || (n.folder || "").startsWith(prefix));
      if (affected.length > 0) {
        if (!confirm(`Delete folder "${target}" and soft-delete its ${affected.length} note(s) to Trash?`)) return;
      }
      notes = notes.filter((n) => (n.vault || "Personal") !== activeVault || (n.folder !== target && !(n.folder || "").startsWith(prefix)));
      if (!vaultNotes().some((n) => n.id === activeNoteId)) activeNoteId = vaultNotes()[0]?.id || null;
      setVaultFolders(getVaultFolders().filter((f) => f !== target && !f.startsWith(prefix)));
      for (const f of [...openFolders]) {
        if (f === target || f.startsWith(prefix)) openFolders.delete(f);
      }
      persistFolders();
      saveNotes(notes);
      render();
      try {
        await fetch("/api/notes/folders/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ folder: target, vault: activeVault }),
        });
        await refreshTrash();
        render();
      } catch { /* offline */ }
    }));
  root.querySelectorAll("[data-del-note-side]").forEach((el) =>
    el.addEventListener("click", async (e) => {
      e.stopPropagation();
      const id = el.dataset.delNoteSide;
      const n = notes.find((x) => x.id === id);
      if (!n || !confirm(`Move note "${n.title}" to Trash?`)) return;
      notes = notes.filter((x) => x.id !== id);
      if (activeNoteId === id) activeNoteId = notes[0]?.id || null;
      saveNotes(notes);
      render();
      try {
        await fetch(`/api/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
        await refreshTrash();
        render();
      } catch { /* offline */ }
    }));
  document.getElementById("obsTrashToggleBtn")?.addEventListener("click", async () => {
    showTrash = !showTrash;
    if (showTrash) await refreshTrash();
    render();
  });
  root.querySelectorAll("[data-restore-note]").forEach((el) =>
    el.addEventListener("click", async () => {
      const id = el.dataset.restoreNote;
      await fetch(`/api/notes/${encodeURIComponent(id)}/restore`, { method: "POST" });
      await reloadFromDb();
    }));
  document.getElementById("obsCollapseBtn")?.addEventListener("click", () => {
    if (openFolders.size > 0) openFolders.clear();
    else allFolderChoices().forEach((f) => openFolders.add(f));
    persistFolders();
    render();
  });
  document.getElementById("obsNewFolderBtn")?.addEventListener("click", () => {
    const name = prompt("New folder path (nested allowed, e.g. System Design/Scaling):", "");
    if (!name) return;
    const clean = name.split("/").map((p) => p.trim()).filter(Boolean).join("/");
    if (!clean) return;
    const list = getVaultFolders();
    if (!list.includes(clean)) list.push(clean);
    openFolders.add(clean);
    const parts = clean.split("/");
    for (let i = 1; i < parts.length; i++) openFolders.add(parts.slice(0, i).join("/"));
    persistFolders();
    render();
  });
  root.querySelectorAll("[data-note-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      const next = b.dataset.noteMode;
      const wys = document.getElementById("obsWysiwyg");
      if (active && wys && next === "source") {
        active.html = wys.innerHTML;
        active.content = htmlToMarkdown(wys);
        saveNotes(notes);
      }
      noteMode = next;
      render();
    }));
  root.querySelectorAll("[data-wiki]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const name = btn.dataset.wiki;
      const hit = vaultNotes().find((n) => n.title.toLowerCase() === name.toLowerCase());
      if (hit) { activeNoteId = hit.id; render(); return; }
      const id = "note-" + Date.now();
      const n = { id, title: name, folder: "Inbox", vault: activeVault, tags: [], updatedAt: new Date().toISOString().slice(0, 10), content: "", html: "<p><br></p>" };
      notes.unshift(n); activeNoteId = id; openFolders.add("Inbox"); persistFolders();
      saveNotes(notes); syncToDb(n, true); render();
    }));

  document.getElementById("obsFilterInput")?.addEventListener("input", (e) => {
    noteFilter = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const nf = document.getElementById("obsFilterInput");
    if (nf) { nf.focus(); nf.setSelectionRange(pos, pos); }
  });

  document.getElementById("obsNewBtn")?.addEventListener("click", () => {
    const id = "note-" + Date.now();
    const folder = active?.folder || getVaultFolders()[0] || "Inbox";
    const n = { id, title: `Untitled ${vaultNotes().length + 1}`, folder, vault: activeVault, tags: [], updatedAt: new Date().toISOString().slice(0, 10), content: "", html: "<p><br></p>" };
    notes.unshift(n); activeNoteId = id; openFolders.add(folder); persistFolders();
    saveNotes(notes); syncToDb(n, true); render();
    document.getElementById("obsTitleInput")?.select();
  });

  // Live title sync into sidebar & active object on every keystroke
  document.getElementById("obsTitleInput")?.addEventListener("input", (e) => {
    if (!active) return;
    active.title = e.target.value.trim() || "Untitled";
    const sideBtn = root.querySelector(`.obs-file[data-open-note="${CSS.escape(active.id)}"] .obs-file__title`);
    if (sideBtn) sideBtn.textContent = active.title;
    saveNotes(notes);
    syncToDb(active);
  });

  document.getElementById("obsFolderSelect")?.addEventListener("change", (e) => {
    if (!active) return;
    active.folder = e.target.value;
    openFolders.add(active.folder);
    persistFolders();
    saveNotes(notes);
    syncToDb(active, true);
    render();
  });

  document.getElementById("obsSaveBtn")?.addEventListener("click", () => {
    if (!active) return;
    const wys = document.getElementById("obsWysiwyg");
    if (wys) { active.html = wys.innerHTML; active.content = htmlToMarkdown(wys); }
    saveNotes(notes);
    syncToDb(active, true);
  });

  document.getElementById("obsEditor")?.addEventListener("input", (e) => {
    if (!active) return;
    active.content = e.target.value;
    active.html = renderMarkdown(active.content);
    saveNotes(notes);
    syncToDb(active);
  });

  const wys = document.getElementById("obsWysiwyg");
  const updateFmt = () => {
    if (!wys) return;
    root.querySelectorAll("[data-cmd]").forEach((btn) => {
      let on = false;
      try { on = document.queryCommandState(btn.dataset.cmd); } catch {}
      btn.classList.toggle("is-active", Boolean(on));
    });
    const curBlock = getActiveBlockTag(wys);
    root.querySelectorAll("[data-block]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.block === curBlock);
    });
  };

  const syncWys = (immediate = false) => {
    if (!active || !wys) return;
    active.html = wys.innerHTML;
    active.content = htmlToMarkdown(wys);
    active.updatedAt = new Date().toISOString().slice(0, 10);
    saveNotes(notes);
    syncToDb(active, immediate);
  };

  // Real clickable checkboxes (works for both .task-line and seeded .md-check li)
  wys?.addEventListener("click", (e) => {
    const box = e.target.closest(".md-box");
    if (box) {
      e.preventDefault();
      const row = box.closest("li, .task-line");
      const nowDone = !(box.textContent.trim() === "✓");
      box.textContent = nowDone ? "✓" : "";
      row?.classList.toggle("is-done", nowDone);
      syncWys(true);
      return;
    }
    const wiki = e.target.closest(".wiki-link");
    if (wiki) {
      const name = wiki.dataset.wiki || wiki.textContent.trim();
      const hit = notes.find((n) => n.title.toLowerCase() === name.toLowerCase());
      if (hit) { activeNoteId = hit.id; render(); }
    }
  });

  // Smart Enter / Ctrl+Enter / Markdown shortcuts
  wys?.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      syncWys(true);
      return;
    }
    const curBlock = getActiveBlockTag(wys);
    // Ctrl+Enter exits code block cleanly
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && curBlock === "PRE") {
      e.preventDefault();
      const pre = window.getSelection()?.anchorNode?.parentElement?.closest("pre");
      if (pre) {
        const p = document.createElement("p");
        p.innerHTML = "<br>";
        pre.after(p);
        placeCaretInside(p);
        syncWys();
      }
      return;
    }
    // Enter inside a task line auto-creates the next checkbox
    if (e.key === "Enter" && !e.shiftKey) {
      const sel = window.getSelection();
      const row = sel?.anchorNode?.parentElement?.closest?.(".task-line, ul.md-check > li");
      if (row) {
        e.preventDefault();
        const textOnly = (row.textContent || "").replace("✓", "").trim();
        if (!textOnly) {
          const p = document.createElement("p");
          p.innerHTML = "<br>";
          row.replaceWith(p);
          placeCaretInside(p);
        } else {
          const next = document.createElement(row.tagName === "LI" ? "li" : "div");
          if (row.tagName !== "LI") next.className = "task-line";
          next.innerHTML = `<span class="md-box" contenteditable="false"></span>&nbsp;`;
          row.after(next);
          const range = document.createRange();
          range.selectNodeContents(next);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }
        syncWys();
        return;
      }
    }
    // Space-triggered Markdown shortcuts on empty block start
    if (e.key === " ") {
      const sel = window.getSelection();
      const node = sel?.anchorNode;
      if (node && node.nodeType === 3) {
        const before = node.nodeValue.slice(0, sel.anchorOffset);
        const map = { "#": "H1", "##": "H2", ">": "BLOCKQUOTE" };
        if (map[before]) {
          e.preventDefault();
          node.nodeValue = node.nodeValue.slice(sel.anchorOffset);
          document.execCommand("formatBlock", false, map[before]);
          syncWys();
          updateFmt();
        } else if (before === "-") {
          e.preventDefault();
          node.nodeValue = node.nodeValue.slice(sel.anchorOffset);
          document.execCommand("insertUnorderedList", false, null);
          syncWys();
          updateFmt();
        } else if (before === "[]") {
          e.preventDefault();
          node.nodeValue = node.nodeValue.slice(sel.anchorOffset);
          document.execCommand("insertHTML", false, `<div class="task-line"><span class="md-box" contenteditable="false"></span>&nbsp;</div>`);
          syncWys();
        }
      }
    }
  });

  wys?.addEventListener("input", () => { syncWys(); updateFmt(); });
  wys?.addEventListener("keyup", updateFmt);
  wys?.addEventListener("mouseup", updateFmt);
  wys?.addEventListener("focus", updateFmt);

  root.querySelectorAll("[data-cmd]").forEach((b) => {
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => {
      wys?.focus();
      document.execCommand(b.dataset.cmd, false, null);
      syncWys();
      updateFmt();
    });
  });

  root.querySelectorAll("[data-block]").forEach((b) => {
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", () => {
      toggleBlock(wys, b.dataset.block);
      syncWys();
      updateFmt();
    });
  });

  document.getElementById("fmtCheckBtn")?.addEventListener("mousedown", (e) => e.preventDefault());
  document.getElementById("fmtCheckBtn")?.addEventListener("click", () => {
    wys?.focus();
    document.execCommand("insertHTML", false, `<div class="task-line"><span class="md-box" contenteditable="false"></span>&nbsp;</div>`);
    syncWys();
  });

  // Smart code block: never nests inside blockquote & focuses caret inside!
  document.getElementById("fmtCodeBtn")?.addEventListener("mousedown", (e) => e.preventDefault());
  document.getElementById("fmtCodeBtn")?.addEventListener("click", () => {
    if (!wys) return;
    wys.focus();
    if (getActiveBlockTag(wys) === "BLOCKQUOTE") {
      document.execCommand("formatBlock", false, "P");
    }
    const pre = document.createElement("pre");
    pre.className = "md-pre";
    const code = document.createElement("code");
    code.innerHTML = "<br>";
    pre.appendChild(code);
    const after = document.createElement("p");
    after.innerHTML = "<br>";
    const sel = window.getSelection();
    const anchorEl = sel?.anchorNode?.nodeType === 1 ? sel.anchorNode : sel?.anchorNode?.parentElement;
    const block = anchorEl?.closest("p, div, h1, h2, h3, blockquote");
    if (block && wys.contains(block) && block !== wys) block.after(pre, after);
    else wys.append(pre, after);
    placeCaretInside(code);
    syncWys();
  });

  document.getElementById("fmtWikiBtn")?.addEventListener("mousedown", (e) => e.preventDefault());
  document.getElementById("fmtWikiBtn")?.addEventListener("click", () => {
    const t = prompt("Link to which note?", "Caching");
    if (!t) return;
    wys?.focus();
    document.execCommand("insertHTML", false, `<button type="button" class="wiki-link" contenteditable="false" data-wiki="${esc(t)}">${esc(t)}</button>&nbsp;`);
    if (active) { syncWys(true); render(); }
  });

  const uploadImg = (file) => {
    if (!file || !file.type.startsWith("image/") || !active || !wys) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const res = await fetch("/api/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl: reader.result, fileName: file.name || "pasted.png", noteId: active.id }),
      });
      const j = await res.json();
      if (res.ok && j.url) {
        wys.focus();
        document.execCommand("insertHTML", false, `<p><img class="obs-img" src="${j.url}" alt="" /></p><p><br></p>`);
        syncWys(true);
      }
    };
    reader.readAsDataURL(file);
  };
  document.getElementById("fmtImgBtn")?.addEventListener("click", () => document.getElementById("fmtImgInput")?.click());
  document.getElementById("fmtImgInput")?.addEventListener("change", (e) => {
    if (e.target.files?.[0]) uploadImg(e.target.files[0]);
    e.target.value = "";
  });
  wys?.addEventListener("paste", (e) => {
    for (const it of e.clipboardData?.items || []) {
      if (it.type.startsWith("image/")) { e.preventDefault(); uploadImg(it.getAsFile()); return; }
    }
  });
  wys?.addEventListener("dragover", (e) => { e.preventDefault(); wys.classList.add("is-drop-hover"); });
  wys?.addEventListener("dragleave", () => wys.classList.remove("is-drop-hover"));
  wys?.addEventListener("drop", (e) => {
    e.preventDefault(); wys.classList.remove("is-drop-hover");
    if (e.dataTransfer?.files?.[0]) uploadImg(e.dataTransfer.files[0]);
  });

  document.getElementById("obsTemplateBtn")?.addEventListener("click", () => {
    if (!active) return;
    const tpl = `<h2>${esc(active.title)} — 4-Line Summary</h2><ul class="md-list"><li><strong>Bottleneck:</strong> </li><li><strong>Fix:</strong> </li><li><strong>Trade-off:</strong> </li><li><strong>Key Number:</strong> </li></ul>`;
    if (wys) { wys.insertAdjacentHTML("beforeend", tpl); syncWys(true); }
    else { active.content += `\n\n## ${active.title} — 4-Line Summary\n- **Bottleneck:** \n- **Fix:** \n- **Trade-off:** \n- **Key Number:** \n`; syncToDb(active, true); render(); }
  });

  document.getElementById("obsExportBtn")?.addEventListener("click", () => {
    if (!active) return;
    const md = wys ? htmlToMarkdown(wys) : active.content;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    a.download = `${active.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "note"}.md`;
    a.click();
  });

  document.getElementById("obsDeleteBtn")?.addEventListener("click", () => {
    if (!active) return;
    if (!confirm(`Move note "${active.title}" to Trash?`)) return;
    const id = active.id;
    notes = notes.filter((n) => n.id !== id);
    activeNoteId = notes[0]?.id || null;
    saveNotes(notes);
    render();
    fetch(`/api/notes/${encodeURIComponent(id)}`, { method: "DELETE" })
      .then(() => refreshTrash())
      .then(() => render())
      .catch(() => {});
  });
}

// Global Ctrl+S save shortcut
window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    document.getElementById("obsSaveBtn")?.click();
  }
});

render();

// Honest auth avatar
fetch("/api/auth/refresh", { method: "POST", credentials: "include" })
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => {
    const u = j?.data?.user;
    if (u && userBadge) {
      const name = u.displayName || u.email || "S";
      userBadge.textContent = String(name).trim().charAt(0).toUpperCase();
      userBadge.title = `Signed in as ${name}`;
    }
  })
  .catch(() => {});

async function refreshTrash() {
  try {
    const r = await fetch("/api/notes/trash");
    if (r.ok) {
      const rows = await r.json();
      if (Array.isArray(rows)) trashNotes = rows;
    }
  } catch { /* ignore */ }
}

async function reloadFromDb() {
  try {
    const [notesRes, trashRes] = await Promise.all([fetch("/api/notes"), fetch("/api/notes/trash")]);
    if (notesRes.ok) {
      const rows = await notesRes.json();
      if (Array.isArray(rows)) {
        notes = rows.map((n) => ({ ...n, vault: n.vault || "Personal" }));
        for (const n of notes) {
          if (!vaults.includes(n.vault)) vaults.push(n.vault);
          if (n.folder) openFolders.add(n.folder);
        }
        if (!vaultNotes().some((n) => n.id === activeNoteId)) activeNoteId = vaultNotes()[0]?.id || null;
        persistFolders();
        saveNotes(notes);
      }
    }
    if (trashRes.ok) {
      const trows = await trashRes.json();
      if (Array.isArray(trows)) trashNotes = trows;
    }
    render();
  } catch {
    setSaveBadge("offline");
  }
}

reloadFromDb();
