/* Small, dependency-free controls for the redesigned vault shell.
   All data and vault actions remain in app.js; this file only handles presentation. */
(() => {
  const $ = (id) => document.getElementById(id);

  function renderCalendar() {
    const grid = $("calendar-grid"), today = $("calendar-today");
    if (!grid || !today) return;
    const now = new Date(), y = now.getFullYear(), m = now.getMonth();
    const first = new Date(y, m, 1);
    const start = new Date(y, m, 1 - first.getDay());
    today.textContent = now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    today.dateTime = `${y}-${String(m + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    grid.innerHTML = Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const current = d.getFullYear() === y && d.getMonth() === m && d.getDate() === now.getDate();
      const outside = d.getMonth() !== m;
      const label = d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
      return `<span class="calendar-day${outside ? " outside" : ""}${current ? " is-today" : ""}" title="${label}"${current ? ' aria-current="date"' : ""}>${d.getDate()}</span>`;
    }).join("");
  }

  function initTheme() {
    const button = $("btn-theme"), root = document.documentElement;
    if (!button) return;
    let saved = "dark";
    try { saved = localStorage.getItem("vault-theme") || "dark"; } catch {}
    const apply = (theme) => {
      root.dataset.theme = theme;
      button.setAttribute("aria-pressed", String(theme === "light"));
      button.title = theme === "light" ? "Switch to dark glass" : "Switch to light glass";
    };
    apply(saved === "light" ? "light" : "dark");
    button.addEventListener("click", () => {
      const next = root.dataset.theme === "light" ? "dark" : "light";
      apply(next);
      try { localStorage.setItem("vault-theme", next); } catch {}
    });
  }

  function initPanels() {
    const notificationButton = $("btn-notifications"), notificationPanel = $("notification-panel");
    const profileButton = $("profile-trigger"), profilePanel = $("profile-menu");
    const close = (button, panel) => { if (!button || !panel) return; panel.classList.add("hidden"); button.setAttribute("aria-expanded", "false"); };
    const toggle = (button, panel) => {
      if (!button || !panel) return;
      const opening = panel.classList.contains("hidden");
      close(notificationButton, notificationPanel); close(profileButton, profilePanel);
      if (opening) { panel.classList.remove("hidden"); button.setAttribute("aria-expanded", "true"); }
    };
    notificationButton?.addEventListener("click", (e) => { e.stopPropagation(); toggle(notificationButton, notificationPanel); });
    profileButton?.addEventListener("click", (e) => { e.stopPropagation(); toggle(profileButton, profilePanel); });
    document.addEventListener("click", (e) => {
      if (notificationPanel && !e.target.closest(".notification-wrap")) close(notificationButton, notificationPanel);
      if (profilePanel && !e.target.closest(".profile-wrap")) close(profileButton, profilePanel);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      close(notificationButton, notificationPanel); close(profileButton, profilePanel);
    });
    addEventListener("hashchange", () => { close(notificationButton, notificationPanel); close(profileButton, profilePanel); });
  }

  function initShortcuts() {
    const search = $("searchInput"), explore = $("explore-vault");
    explore?.addEventListener("click", () => {
      if (location.hash === "#files") dispatchEvent(new Event("hashchange"));
      else location.hash = "files";
    });
    document.addEventListener("keydown", (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "k") return;
      if (!$("lightbox")?.classList.contains("hidden")) return;
      e.preventDefault(); search?.focus(); search?.select();
    });
  }

  function initMobileNav() {
    const sidebar = $("sidebar");
    if (!sidebar) return;
    const reveal = () => {
      if (innerWidth >= 768) return;
      const active = sidebar.querySelector(".nav-btn.nav-active"), top = sidebar.querySelector(".sidebar-top");
      if (!active || !top) return;
      requestAnimationFrame(() => {
        const a = active.getBoundingClientRect(), t = top.getBoundingClientRect();
        if (a.top < t.top || a.bottom > t.bottom) top.scrollTop += a.top - t.top - 8;
      });
    };
    new MutationObserver(reveal).observe(sidebar, { subtree: true, attributes: true, attributeFilter: ["class", "open"] });
    addEventListener("hashchange", () => setTimeout(reveal, 0));
    addEventListener("resize", reveal);
    setTimeout(reveal, 0);
  }

  function init() { renderCalendar(); initTheme(); initPanels(); initShortcuts(); initMobileNav(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
