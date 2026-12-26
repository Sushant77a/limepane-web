// Obsidian-style Note-Taking Workspace for The System
// Zero-dependency: localStorage persistence, [[Wiki-links]], #tags, Backlinks,
// Markdown live preview, 4-line SD template, .md export, and interactive Graph View.

const STORAGE_KEY = "dts_notes_v1";

export const NOTE_FOLDERS = ["Inbox", "System Design", "Nginx", "DSA", "Daily Notes"];

const STARTER_NOTES = [
  {
    id: "welcome-notes",
    title: "How to Study Here",
    folder: "Inbox",
    tags: ["workflow", "active-recall"],
    updatedAt: "2026-12-23",
    content: `# How to Study with Notes

Use this workspace like **Obsidian** to lock in concepts from **The System**.

## The 4-Step Loop
- [x] Predict what breaks before clicking Next
- [ ] Close the screen & sketch on paper
- [ ] Write **4 lines**: Bottleneck, Fix, Trade-off, Number
- [ ] Test yourself in Practice & link related ideas with \`[[Wiki-links]]\`

## Linked Concepts
Start here: [[Caching]], [[Load Balancing]], [[BST Search & Insert]], and [[Rat in a Maze]].

> Spending 30% reading and 70% recalling beats copying whole lessons.`,
  },
  {
    id: "note-caching",
    title: "Caching",
    folder: "System Design",
    tags: ["system-design", "scaling"],
    updatedAt: "2026-12-23",
    content: `# Caching

- **Bottleneck:** Database CPU hits 96% on repeated hot reads.
- **Fix:** Add a read-through Redis cache in front of Postgres.
- **Trade-off:** Risk of stale reads, cache invalidation complexity, stampedes.
- **Key Number:** RAM/Redis hop ~0.5–1 ms vs DB disk read ~5–50 ms.

Related: [[Load Balancing]], [[Nginx proxy_cache]], [[How to Study Here]].`,
  },
  {
    id: "note-lb",
    title: "Load Balancing",
    folder: "System Design",
    tags: ["system-design", "scaling"],
    updatedAt: "2026-12-23",
    content: `# Load Balancing

- **Bottleneck:** A single app server saturates CPU & becomes a single point of failure.
- **Fix:** Place Nginx / L7 LB across stateless app nodes.
- **Trade-off:** Extra hop + requires shared session store (like [[Caching]]).
- **Key Number:** Keep health checks fast (2–5 s).

Also see: [[Nginx proxy_cache]].`,
  },
  {
    id: "note-ngx-cache",
    title: "Nginx proxy_cache",
    folder: "Nginx",
    tags: ["nginx", "caching"],
    updatedAt: "2026-12-23",
    content: `# Nginx proxy_cache

Edge HTTP response caching right inside Nginx.

- **Key directives:** \`proxy_cache_path\`, \`proxy_cache_lock on;\` (stops stampede).
- **Compare with:** [[Caching]] (application-level Redis cache).`,
  },
  {
    id: "note-bst",
    title: "BST Search & Insert",
    folder: "DSA",
    tags: ["dsa", "trees"],
    updatedAt: "2026-12-23",
    content: `# BST Search & Insert

Invariant: \`left < root < right\`.

\`\`\`java
TreeNode searchBST(TreeNode node, int target) {
  if (node == null) return null;
  if (node.val == target) return node;
  return target < node.val
    ? searchBST(node.left, target)
    : searchBST(node.right, target);
}
\`\`\`

- **Time:** O(log n) avg, O(n) worst if skewed (use AVL!).
- Compare recursion style with [[Rat in a Maze]].`,
  },
  {
    id: "note-rat",
    title: "Rat in a Maze",
    folder: "DSA",
    tags: ["dsa", "backtracking"],
    updatedAt: "2026-12-23",
    content: `# Rat in a Maze

Classic backtracking template: **mark → recurse → undo**.

- **Time:** O(4^(n²)) worst case
- **Space:** O(n²) visited grid + recursion stack
- Remember to reset \`vis[r][c] = false;\` on backtrack!

See also: [[BST Search & Insert]], [[How to Study Here]].`,
  },
];

export function loadNotes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch { /* fallback to starter notes */ }
  return STARTER_NOTES.map((n) => ({ ...n }));
}

export function saveNotes(notes) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

export function extractWikiLinks(content = "") {
  const out = [];
  const re = /\[\[([^\]]+)\]\]/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const name = m[1].trim();
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}

export function extractTags(content = "") {
  const out = new Set();
  const re = /(^|\s)#([a-zA-Z0-9_-]+)/g;
  let m;
  while ((m = re.exec(content)) !== null) out.add(m[2].toLowerCase());
  return [...out];
}

export function computeBacklinks(notes, targetTitle) {
  const needle = (targetTitle || "").toLowerCase();
  if (!needle) return [];
  return notes.filter((n) =>
    n.title.toLowerCase() !== needle &&
    extractWikiLinks(n.content).some((w) => w.toLowerCase() === needle)
  );
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inlineMd(text) {
  let s = escapeHtml(text);
  // Inline code
  s = s.replace(/`([^`]+)`/g, `<code class="md-code">$1</code>`);
  // Bold & italic
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  // [[Wiki-links]] — text is already HTML-escaped above, so don't double-escape
  s = s.replace(/\[\[([^\]]+)\]\]/g, (_, name) =>
    `<button type="button" class="wiki-link" contenteditable="false" data-wiki="${name.trim()}">${name.trim()}</button>`
  );
  // #tags
  s = s.replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, `$1<span class="note-tag" data-note-tag="$2">#$2</span>`);
  return s;
}

export function renderMarkdown(md = "") {
  const lines = String(md).split("\n");
  let html = "";
  let inCode = false;
  let codeBuf = [];
  let inList = false;

  const closeList = () => { if (inList) { html += "</ul>"; inList = false; } };

  for (const raw of lines) {
    if (raw.trim().startsWith("```")) {
      closeList();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        html += `<pre class="md-pre"><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`;
        inCode = false;
      }
      continue;
    }
    if (inCode) { codeBuf.push(raw); continue; }

    const line = raw.trimEnd();
    if (!line.trim()) { closeList(); continue; }

    if (line.startsWith("### ")) { closeList(); html += `<h3>${inlineMd(line.slice(4))}</h3>`; }
    else if (line.startsWith("## ")) { closeList(); html += `<h2>${inlineMd(line.slice(3))}</h2>`; }
    else if (line.startsWith("# ")) { closeList(); html += `<h1>${inlineMd(line.slice(2))}</h1>`; }
    else if (line.startsWith("> ")) { closeList(); html += `<blockquote>${inlineMd(line.slice(2))}</blockquote>`; }
    else if (/^- \[(x| )\] /i.test(line)) {
      if (!inList) { html += `<ul class="md-list md-check">`; inList = true; }
      const checked = line[3].toLowerCase() === "x";
      html += `<li class="${checked ? "is-done" : ""}"><span class="md-box" contenteditable="false">${checked ? "✓" : ""}</span><span>${inlineMd(line.slice(6))}</span></li>`;
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!inList) { html += `<ul class="md-list">`; inList = true; }
      html += `<li>${inlineMd(line.slice(2))}</li>`;
    } else {
      closeList();
      html += `<p>${inlineMd(line)}</p>`;
    }
  }
  closeList();
  if (inCode) html += `<pre class="md-pre"><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`;
  return html || `<p class="md-empty">Start typing Markdown, <code>[[Wiki-links]]</code>, or <code>#tags</code>…</p>`;
}

export function renderNotesGraphSVG(notes, activeNoteId) {
  const w = 240, h = 210, cx = w / 2, cy = h / 2;
  const r = Math.min(w, h) * 0.34;
  const pos = new Map();
  const byTitle = new Map(notes.map((n) => [n.title.toLowerCase(), n]));

  notes.forEach((n, i) => {
    const angle = (i / Math.max(1, notes.length)) * Math.PI * 2 - Math.PI / 2;
    pos.set(n.id, { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r });
  });

  let edges = "";
  for (const n of notes) {
    const p1 = pos.get(n.id);
    for (const wl of extractWikiLinks(n.content)) {
      const target = byTitle.get(wl.toLowerCase());
      if (target && target.id !== n.id) {
        const p2 = pos.get(target.id);
        const hi = n.id === activeNoteId || target.id === activeNoteId;
        edges += `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${hi ? "#8b68c9" : "#b7afa3"}" stroke-width="${hi ? 1.8 : 1.1}" opacity="${hi ? 0.95 : 0.45}"/>`;
      }
    }
  }

  let nodes = "";
  for (const n of notes) {
    const p = pos.get(n.id);
    const active = n.id === activeNoteId;
    const short = n.title.length > 15 ? n.title.slice(0, 14) + "…" : n.title;
    nodes += `
      <g class="graph-node" data-open-note="${n.id}" style="cursor:pointer;">
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${active ? 8.5 : 6}" fill="${active ? "#8b68c9" : "#cfe3b2"}" stroke="#1d1b18" stroke-width="1.4"/>
        <text x="${p.x.toFixed(1)}" y="${(p.y + 20).toFixed(1)}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="7.2" font-weight="${active ? 800 : 600}" fill="currentColor">${escapeHtml(short)}</text>
      </g>`;
  }

  return `<svg class="notes-graph" viewBox="0 0 ${w} ${h}" aria-label="Note link graph">${edges}${nodes}</svg>`;
}

// Lossless HTML -> Markdown serializer so Write <-> Markdown never loses formatting
export function htmlToMarkdown(elOrHtml) {
  let root;
  if (typeof elOrHtml === "string") {
    root = document.createElement("div");
    root.innerHTML = elOrHtml;
  } else {
    root = elOrHtml;
  }
  if (!root) return "";

  const walk = (node) => {
    if (node.nodeType === 3) return node.nodeValue || "";
    if (node.nodeType !== 1) return "";
    const tag = node.tagName.toUpperCase();
    const inner = () => Array.from(node.childNodes).map(walk).join("");

    if (tag === "BUTTON" && node.classList.contains("wiki-link")) {
      return `[[${(node.dataset.wiki || node.textContent || "").trim()}]]`;
    }
    if (tag === "IMG") {
      return `![${node.getAttribute("alt") || "image"}](${node.getAttribute("src") || ""})`;
    }
    if (tag === "STRONG" || tag === "B") {
      const t = inner(); return t ? `**${t}**` : "";
    }
    if (tag === "EM" || tag === "I") {
      const t = inner(); return t ? `*${t}*` : "";
    }
    if (tag === "U") {
      const t = inner(); return t ? `<u>${t}</u>` : "";
    }
    if (tag === "CODE" && node.parentElement?.tagName.toUpperCase() !== "PRE") {
      return `\`${node.textContent || ""}\``;
    }
    if (tag === "PRE") {
      const code = node.textContent || "";
      return `\n\`\`\`\n${code.replace(/\n$/, "")}\n\`\`\`\n\n`;
    }
    if (tag === "H1") return `# ${inner().trim()}\n\n`;
    if (tag === "H2") return `## ${inner().trim()}\n\n`;
    if (tag === "H3") return `### ${inner().trim()}\n\n`;
    if (tag === "BLOCKQUOTE") {
      return inner().trim().split("\n").map((l) => `> ${l}`).join("\n") + "\n\n";
    }
    if (tag === "LI") {
      const box = node.querySelector(":scope > .md-box");
      if (box) {
        const done = node.classList.contains("is-done") || box.textContent.trim() === "✓";
        const rest = Array.from(node.childNodes).filter((c) => c !== box).map(walk).join("").trim();
        return `- [${done ? "x" : " "}] ${rest}\n`;
      }
      return `- ${inner().trim()}\n`;
    }
    if (tag === "UL" || tag === "OL") return `${inner()}\n`;
    if (tag === "BR") return "\n";
    if (tag === "DIV" || tag === "P") {
      const txt = inner();
      if (node.classList.contains("task-line")) {
        const box = node.querySelector(".md-box");
        const done = node.classList.contains("is-done") || box?.textContent.trim() === "✓";
        const rest = Array.from(node.childNodes).filter((c) => c !== box).map(walk).join("").trim();
        return `- [${done ? "x" : " "}] ${rest}\n`;
      }
      return txt.trim() ? `${txt.replace(/\n$/, "")}\n\n` : "\n";
    }
    return inner();
  };

  return Array.from(root.childNodes).map(walk).join("").replace(/\n{3,}/g, "\n\n").trim();
}

// Nested folder tree builder for 100+ notes (supports paths like "System Design/Scaling")
export function buildFolderTree(folders, notes) {
  const allPaths = new Set(folders);
  for (const n of notes) allPaths.add(n.folder || "Inbox");
  const root = { name: "", path: "", children: new Map(), notes: [], count: 0 };

  for (const path of [...allPaths].sort((a, b) => a.localeCompare(b))) {
    const parts = path.split("/").map((p) => p.trim()).filter(Boolean);
    let cur = root;
    let acc = "";
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      if (!cur.children.has(part)) {
        cur.children.set(part, { name: part, path: acc, children: new Map(), notes: [], count: 0 });
      }
      cur = cur.children.get(part);
    }
  }
  for (const n of notes) {
    const parts = (n.folder || "Inbox").split("/").map((p) => p.trim()).filter(Boolean);
    let cur = root;
    cur.count++;
    for (const part of parts) {
      cur = cur.children.get(part);
      if (cur) cur.count++;
    }
    if (cur) cur.notes.push(n);
  }
  return root;
}
