const mainView = document.getElementById("mainView");
const todayLabel = document.getElementById("todayLabel");
const userBadge = document.getElementById("userBadge");

let tab = "today";
let data = null;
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
  if (!r.ok) throw new Error(await r.text());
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
  userBadge.textContent = `● ${currentUser.displayName || currentUser.email || "User #" + currentUser.id}`;
}

async function load() {
  data = await api("/api/tin/overview");
  todayLabel.textContent = data.today;
  render();
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const money = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

function renderToday() {
  const openTodos = data.todos.filter((t) => !t.is_done);
  const doneHabits = data.habits.filter((h) => h.done_today).length;
  const income = data.finance.filter((f) => f.kind === "income").reduce((s, f) => s + f.amount, 0);
  const expense = data.finance.filter((f) => f.kind === "expense").reduce((s, f) => s + f.amount, 0);
  return `
    <div class="kpi-row">
      <div class="card"><div class="kpi__label">OPEN TODOS</div><div class="kpi__val">${openTodos.length}</div></div>
      <div class="card"><div class="kpi__label">HABITS TODAY</div><div class="kpi__val lime">${doneHabits} / ${data.habits.length}</div></div>
      <div class="card"><div class="kpi__label">INCOME</div><div class="kpi__val">${money(income)}</div></div>
      <div class="card"><div class="kpi__label">EXPENSE</div><div class="kpi__val" style="color:var(--coral)">${money(expense)}</div></div>
    </div>
    <div class="grid-2">
      <section class="card">
        <h2>Open Todos <small>${openTodos.length} left</small></h2>
        <div class="item-list">
          ${openTodos.slice(0, 6).map((t) => `
            <div class="item">
              <input type="checkbox" data-toggle-todo="${t.id}" ${t.is_done ? "checked" : ""} />
              <span class="title">${esc(t.title)}</span>
              <span class="pill">${esc(t.category)}</span>
            </div>`).join("") || `<div class="empty">All caught up! Add one in Todos.</div>`}
        </div>
      </section>
      <section class="card">
        <h2>Habits <small>${data.today}</small></h2>
        <div class="item-list">
          ${data.habits.map((h) => `
            <div class="item ${h.done_today ? "is-done" : ""}">
              <input type="checkbox" data-toggle-habit="${h.id}" ${h.done_today ? "checked" : ""} />
              <span class="title">${esc(h.title)}</span>
              <span class="pill">${h.total_logs} logs</span>
            </div>`).join("") || `<div class="empty">No active habits yet.</div>`}
        </div>
      </section>
    </div>
    <section class="card">
      <h2>Goals Progress <small>${data.goals.length} active</small></h2>
      <div class="item-list">
        ${data.goals.map((g) => `
          <div class="item">
            <span class="title">${esc(g.title)}</span>
            <div class="bar"><i style="width:${g.progress_pct}%"></i></div>
            <span class="pill">${g.progress_pct}%</span>
          </div>`).join("") || `<div class="empty">No goals yet.</div>`}
      </div>
    </section>
  `;
}

function renderTodos() {
  return `
    <section class="card">
      <h2>Todos <small>${data.todos.length} total</small></h2>
      <form class="add-row" id="todoForm">
        <input class="grow" name="title" placeholder="What needs doing?" required />
        <select name="category"><option>Personal</option><option>Study</option><option>Work</option></select>
        <select name="priority"><option>High</option><option selected>Medium</option><option>Low</option></select>
        <input type="date" name="due_date" />
        <button class="btn" type="submit">+ Add</button>
      </form>
      <div class="item-list">
        ${data.todos.map((t) => `
          <div class="item ${t.is_done ? "is-done" : ""}">
            <input type="checkbox" data-toggle-todo="${t.id}" ${t.is_done ? "checked" : ""} />
            <span class="title">${esc(t.title)}</span>
            <span class="pill">${esc(t.category)}</span>
            <span class="pill">${esc(t.priority)}</span>
            ${t.due_date ? `<span class="pill">${t.due_date}</span>` : ""}
            <button type="button" class="btn-del" data-del-todo="${t.id}">Del</button>
          </div>`).join("") || `<div class="empty">No todos yet.</div>`}
      </div>
    </section>
  `;
}

function renderHabits() {
  return `
    <div class="grid-2">
      <section class="card">
        <h2>Daily Habits</h2>
        <form class="add-row" id="habitForm">
          <input class="grow" name="title" placeholder="New habit…" required />
          <button class="btn" type="submit">+ Add</button>
        </form>
        <div class="item-list">
          ${data.habits.map((h) => `
            <div class="item ${h.done_today ? "is-done" : ""}">
              <input type="checkbox" data-toggle-habit="${h.id}" ${h.done_today ? "checked" : ""} />
              <span class="title">${esc(h.title)}</span>
              <span class="pill">${h.total_logs} logs</span>
              <button type="button" class="btn-del" data-del-habit="${h.id}">Del</button>
            </div>`).join("") || `<div class="empty">No habits yet.</div>`}
        </div>
      </section>
      <section class="card">
        <h2>Goals</h2>
        <form class="add-row" id="goalForm">
          <input class="grow" name="title" placeholder="New goal…" required />
          <button class="btn" type="submit">+ Add</button>
        </form>
        <div class="item-list">
          ${data.goals.map((g) => `
            <div class="item">
              <span class="title">${esc(g.title)}</span>
              <input type="range" min="0" max="100" value="${g.progress_pct}" data-goal-pct="${g.id}" style="width:90px;accent-color:var(--accent);" />
              <span class="pill">${g.progress_pct}%</span>
              <button type="button" class="btn-del" data-del-goal="${g.id}">Del</button>
            </div>`).join("") || `<div class="empty">No goals yet.</div>`}
        </div>
      </section>
    </div>
  `;
}

function renderFinance() {
  const income = data.finance.filter((f) => f.kind === "income").reduce((s, f) => s + f.amount, 0);
  const expense = data.finance.filter((f) => f.kind === "expense").reduce((s, f) => s + f.amount, 0);
  return `
    <div class="kpi-row">
      <div class="card"><div class="kpi__label">INCOME</div><div class="kpi__val lime">${money(income)}</div></div>
      <div class="card"><div class="kpi__label">EXPENSE</div><div class="kpi__val" style="color:var(--coral)">${money(expense)}</div></div>
      <div class="card"><div class="kpi__label">NET</div><div class="kpi__val">${money(income - expense)}</div></div>
      <div class="card"><div class="kpi__label">ENTRIES</div><div class="kpi__val">${data.finance.length}</div></div>
    </div>
    <section class="card">
      <h2>Add Entry</h2>
      <form class="add-row" id="finForm">
        <select name="kind"><option value="expense">Expense</option><option value="income">Income</option></select>
        <input type="number" step="0.01" name="amount" placeholder="Amount" required style="width:120px" />
        <input class="grow" name="label" placeholder="Description" required />
        <input name="category" placeholder="Category" value="Personal" style="width:120px" />
        <input type="date" name="entry_date" value="${data.today}" />
        <button class="btn" type="submit">+ Save</button>
      </form>
      <div class="item-list">
        ${data.finance.map((f) => `
          <div class="item">
            <span class="pill pill--${f.kind}">${f.kind}</span>
            <span class="title">${esc(f.label || f.category)}</span>
            <span class="pill">${esc(f.category)}</span>
            <span class="pill">${f.entry_date}</span>
            <strong style="font-family:var(--mono)">${money(f.amount)}</strong>
            <button type="button" class="btn-del" data-del-fin="${f.id}">Del</button>
          </div>`).join("") || `<div class="empty">No finance entries yet.</div>`}
      </div>
    </section>
  `;
}

function renderJournal() {
  return `
    <section class="card">
      <h2>Daily Log &amp; Journal</h2>
      <form id="journalForm" style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
        <div class="add-row" style="margin-bottom:0">
          <input class="grow" name="title" placeholder="Title (e.g. Daily Log)" />
          <select name="mood"><option value="">Mood</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select>
          <select name="energy"><option value="">Energy</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select>
        </div>
        <textarea name="content" rows="3" placeholder="What did you get done or reflect on today?" required></textarea>
        <div><button class="btn" type="submit">+ Save Entry</button></div>
      </form>
      <div class="item-list">
        ${data.journal.map((j) => `
          <div class="card" style="padding:12px 14px;background:#ffffff05">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <strong>${esc(j.title || "Entry")} <span class="pill">${j.entry_date}</span></strong>
              <div style="display:flex;gap:6px;align-items:center;">
                ${j.mood ? `<span class="pill">Mood ${j.mood}/5</span>` : ""}
                ${j.energy ? `<span class="pill">Energy ${j.energy}/5</span>` : ""}
                <button type="button" class="btn-del" data-del-journal="${j.id}">Del</button>
              </div>
            </div>
            <div class="journal-body">${esc(j.content)}</div>
          </div>`).join("") || `<div class="empty">No journal entries yet.</div>`}
      </div>
    </section>
  `;
}

function render() {
  document.querySelectorAll(".tin-nav button").forEach((b) => b.classList.toggle("is-active", b.dataset.tab === tab));
  mainView.innerHTML =
    tab === "today" ? renderToday() :
    tab === "todos" ? renderTodos() :
    tab === "habits" ? renderHabits() :
    tab === "finance" ? renderFinance() :
    renderJournal();
  bind();
}

function bind() {
  mainView.querySelectorAll("[data-toggle-todo]").forEach((el) =>
    el.addEventListener("change", async () => { await api(`/api/tin/todos/${el.dataset.toggleTodo}`, "PATCH", { is_done: el.checked }); load(); }));
  mainView.querySelectorAll("[data-del-todo]").forEach((el) =>
    el.addEventListener("click", async () => { await api(`/api/tin/todos/${el.dataset.delTodo}`, "DELETE"); load(); }));
  mainView.querySelectorAll("[data-toggle-habit]").forEach((el) =>
    el.addEventListener("change", async () => { await api(`/api/tin/habits/${el.dataset.toggleHabit}/toggle`, "POST", { done: el.checked }); load(); }));
  mainView.querySelectorAll("[data-del-habit]").forEach((el) =>
    el.addEventListener("click", async () => { await api(`/api/tin/habits/${el.dataset.delHabit}`, "DELETE"); load(); }));
  mainView.querySelectorAll("[data-goal-pct]").forEach((el) =>
    el.addEventListener("change", async () => { await api(`/api/tin/goals/${el.dataset.goalPct}`, "PATCH", { progress_pct: Number(el.value) }); load(); }));
  mainView.querySelectorAll("[data-del-goal]").forEach((el) =>
    el.addEventListener("click", async () => { await api(`/api/tin/goals/${el.dataset.delGoal}`, "DELETE"); load(); }));
  mainView.querySelectorAll("[data-del-fin]").forEach((el) =>
    el.addEventListener("click", async () => { await api(`/api/tin/finance/${el.dataset.delFin}`, "DELETE"); load(); }));
  mainView.querySelectorAll("[data-del-journal]").forEach((el) =>
    el.addEventListener("click", async () => { await api(`/api/tin/journal/${el.dataset.delJournal}`, "DELETE"); load(); }));

  document.getElementById("todoForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    await api("/api/tin/todos", "POST", f); load();
  });
  document.getElementById("habitForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await api("/api/tin/habits", "POST", Object.fromEntries(new FormData(e.target))); load();
  });
  document.getElementById("goalForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await api("/api/tin/goals", "POST", Object.fromEntries(new FormData(e.target))); load();
  });
  document.getElementById("finForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await api("/api/tin/finance", "POST", Object.fromEntries(new FormData(e.target))); load();
  });
  document.getElementById("journalForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await api("/api/tin/journal", "POST", Object.fromEntries(new FormData(e.target))); load();
  });
}

document.querySelectorAll(".tin-nav button").forEach((b) =>
  b.addEventListener("click", () => { tab = b.dataset.tab; render(); }));

(async () => {
  await hydrateUser();
  await load();
})();
