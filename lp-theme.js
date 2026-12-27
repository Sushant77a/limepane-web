// Synced LimePane Daylight Studio / Warm Graphite Controller + Live Clock Helper
(function () {
  const KEY = "lp_theme";

  function getTheme() {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  }

  function applyTheme(theme) {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-lp-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-lp-theme");
    }
    document.querySelectorAll("[data-lp-theme-toggle]").forEach((btn) => {
      btn.textContent = theme === "dark" ? "☀ Light" : "☾ Dark";
      btn.setAttribute("aria-label", theme === "dark" ? "Switch to Daylight theme" : "Switch to Graphite dark theme");
    });
    window.dispatchEvent(new CustomEvent("lp-theme-change", { detail: { theme } }));
  }

  applyTheme(getTheme());

  function tickClocks() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const dateStr = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    document.querySelectorAll("[data-lp-clock]").forEach((el) => { el.textContent = timeStr; });
    document.querySelectorAll("[data-lp-date]").forEach((el) => { el.textContent = dateStr; });
  }

  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(getTheme());
    tickClocks();
    setInterval(tickClocks, 15000);

    document.querySelectorAll("[data-lp-theme-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = getTheme() === "dark" ? "light" : "dark";
        localStorage.setItem(KEY, next);
        applyTheme(next);
      });
    });
  });

  window.addEventListener("storage", (e) => {
    if (e.key === KEY) applyTheme(getTheme());
  });
})();
