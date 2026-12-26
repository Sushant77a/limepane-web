const projectGrid = document.getElementById("projectGrid");
const filterInput = document.getElementById("filterInput");
const quickLinks = document.getElementById("quickLinks");
const emptyResults = document.getElementById("emptyResults");
const onlineStrip = document.getElementById("onlineStrip");
const refreshBtn = document.getElementById("refreshBtn");
const clockDisplay = document.getElementById("clockDisplay");
const dateDisplay = document.getElementById("dateDisplay");
const workspace = document.getElementById("workspace");
let lastData;

function updateClock() {
  const now = new Date();
  clockDisplay.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  dateDisplay.textContent = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}
updateClock();
setInterval(updateClock, 15000);

function linkTo(url, label) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = label;
  return link;
}

function renderProjects() {
  const query = filterInput.value.trim().toLowerCase();
  projectGrid.replaceChildren();
  quickLinks.replaceChildren();
  for (const project of lastData.projects) {
    const status = lastData.statuses[project.id];
    const url = status?.activeUrl || project.url;
    const links = (project.quickLinks || []).filter(link => link.label.toLowerCase().includes(query));
    const terms = [project.name, project.tagline, project.category, ...(project.stack || [])].join(" ").toLowerCase();
    if (!terms.includes(query) && !links.length) continue;

    const card = document.createElement("article");
    card.className = "project";
    card.style.setProperty("--accent", project.accent);
    const open = linkTo(url, "");
    open.className = "project-link";
    if (project.cover) {
      const cover = document.createElement("img");
      cover.src = project.cover;
      cover.alt = "";
      open.append(cover);
    }
    const caption = document.createElement("div");
    caption.className = "project-caption";
    const title = document.createElement("h2");
    title.textContent = project.name;
    const description = document.createElement("p");
    description.textContent = project.tagline;
    caption.append(title, description);
    open.append(caption);
    card.append(open);
    if (!status?.online && project.startCmd) {
      const start = document.createElement("button");
      start.textContent = "Start";
      start.onclick = async () => {
        start.disabled = true;
        start.textContent = "Starting…";
        await fetch("/api/start/" + project.id, { method: "POST" }).catch(() => {});
        setTimeout(fetchStatus, 1800);
      };
      card.append(start);
    }
    projectGrid.append(card);
    for (const link of links) {
      if (query || link.url !== url) quickLinks.append(linkTo(link.url, link.label));
    }
  }
  quickLinks.hidden = !quickLinks.childElementCount;
  emptyResults.hidden = Boolean(projectGrid.childElementCount);
}

async function fetchStatus() {
  try {
    const response = await fetch("/api/status");
    if (!response.ok) throw new Error("Status unavailable");
    const data = await response.json();
    const changed = !lastData || JSON.stringify([data.projects, data.statuses]) !==
      JSON.stringify([lastData.projects, lastData.statuses]);
    lastData = data;
    if (changed) renderProjects();

    const online = data.projects.filter(project => data.statuses[project.id]?.online).length;
    onlineStrip.textContent = online === data.projects.length ? "All online" : online + " of " + data.projects.length + " online";
    document.getElementById("panelToggle").classList.toggle("offline", online !== data.projects.length);
    document.getElementById("ramDetail").textContent = data.ram
      ? data.ram.usedGb + " / " + data.ram.totalGb + " GB" : "Unavailable";
    document.getElementById("ramFill").value = data.ram?.pct || 0;
    document.getElementById("dbPills").textContent = data.dbs.map(db => db.name).join("\n") || "No databases running";
  } catch {
    onlineStrip.textContent = "Offline";
    document.getElementById("panelToggle").classList.add("offline");
  }
}

filterInput.addEventListener("input", () => { if (lastData) renderProjects(); });
document.getElementById("searchForm").addEventListener("submit", event => {
  event.preventDefault();
  const query = filterInput.value.trim().toLowerCase();
  const exact = [...projectGrid.querySelectorAll("a")].find(link => link.querySelector("h2").textContent.toLowerCase() === query);
  const match = exact || (query && quickLinks.querySelector("a")) || projectGrid.querySelector("a");
  match?.click();
});
refreshBtn.addEventListener("click", fetchStatus);
window.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && authGate.hidden) {
    event.preventDefault();
    workspace.hidePopover();
    document.getElementById("profile").hidePopover();
    filterInput.focus();
    filterInput.select();
  }
});

// ── Single Sign-On (SSO) powered by shared `tin_refresh` cookie on localhost ──
const authGate = document.getElementById("authGate");
const authForm = document.getElementById("authForm");
const authNameField = document.getElementById("authNameField");
const authName = document.getElementById("authName");
const authToggle = document.getElementById("authToggle");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authReveal = document.getElementById("authReveal");
const authError = document.getElementById("authError");
const authSubmit = document.getElementById("authSubmit");
const userPill = document.getElementById("userPill");
const userLabel = document.getElementById("userLabel");
const signOutBtn = document.getElementById("signOutBtn");

function applyUser(user) {
  if (user && (user.displayName || user.email)) {
    const label = user.displayName || user.email;
    userLabel.textContent = label;
    document.getElementById("profileButton").textContent = label.trim().slice(0, 1).toUpperCase();
    userPill.hidden = false;
    authGate.hidden = true;
    localStorage.setItem("limepane_sso_user", JSON.stringify(user));
  } else {
    document.getElementById("profile").hidePopover();
    workspace.hidePopover();
    userPill.hidden = true;
    authGate.hidden = false;
    localStorage.removeItem("limepane_sso_user");
  }
}

async function checkSsoSession() {
  try {
    const res = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
    if (!res.ok) {
      applyUser(null);
      return;
    }
    const json = await res.json();
    const user = json?.data?.user || json?.data || null;
    applyUser(user);
  } catch {
    // If TimeIsNow API is stopped, don't trap the user behind a broken gate
    authGate.hidden = true;
  }
}

function showPassword(visible) {
  authPassword.type = visible ? "text" : "password";
  authReveal.textContent = visible ? "Hide" : "Show";
}

authReveal.addEventListener("click", () => showPassword(authPassword.type === "password"));

function setRegistrationMode(register) {
  authNameField.hidden = !register;
  authName.disabled = !register;
  authPassword.autocomplete = register ? "new-password" : "current-password";
  authPassword.minLength = register ? 6 : 1;
  authPassword.value = "";
  showPassword(false);
  authError.hidden = true;
  document.getElementById("authTitle").textContent = register ? "Create your account" : "Welcome back";
  document.getElementById("authSubtitle").textContent = register
    ? "Use at least 6 characters for your password."
    : "Sign in to your LimePane account.";
  authSubmit.textContent = register ? "Create account" : "Sign in";
  authToggle.textContent = register ? "Back to sign in" : "Create account";
}

authToggle.addEventListener("click", () => {
  setRegistrationMode(authNameField.hidden);
  (authName.disabled ? authEmail : authName).focus();
});

function showAuthError(message, input) {
  authError.textContent = message;
  authError.hidden = false;
  input?.focus();
}

authForm.addEventListener("input", () => { authError.hidden = true; });
authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const register = !authName.disabled;
  const credentials = { email: authEmail.value.trim(), password: authPassword.value };
  if (register) {
    credentials.displayName = authName.value.trim();
    if (!credentials.displayName) return showAuthError("Enter your display name.", authName);
  }
  if (!authEmail.validity.valid) return showAuthError("Enter a valid email address.", authEmail);
  if (!credentials.password.trim()) return showAuthError("Enter your password.", authPassword);
  if (register && credentials.password.length < 6) {
    return showAuthError("Use at least 6 characters for your password.", authPassword);
  }
  authError.hidden = true;
  authSubmit.disabled = true;
  authToggle.disabled = true;
  authSubmit.textContent = register ? "Creating account…" : "Signing in…";
  try {
    const res = await fetch(register ? "/api/auth/register" : "/api/auth/login", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (register && res.status === 409) {
        setRegistrationMode(false);
        showAuthError("This email already has an account. Sign in with your password.", authPassword);
      } else {
        showAuthError(json?.message || (register ? "Could not create account." : "Invalid email or password."));
      }
      return;
    }
    applyUser(json?.data?.user || { email: credentials.email });
    setRegistrationMode(false);
  } catch {
    showAuthError("Could not reach the sign-in service. Try again.");
  } finally {
    authSubmit.disabled = false;
    authToggle.disabled = false;
    authSubmit.textContent = authName.disabled ? "Sign in" : "Create account";
  }
});

signOutBtn?.addEventListener("click", async () => {
  await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
  applyUser(null);
});

checkSsoSession();
fetchStatus();
setInterval(fetchStatus, 6000);
