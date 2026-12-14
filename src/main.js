/* ═══ پرامپتـام v2 — راه‌اندازی ═══ */
import { $, $$, faNum, debounce } from "./core/utils.js";
import { loadPrefs, PREFS, resolveTheme } from "./core/prefs.js";
import { load, onDataChange } from "./core/store.js";
import { applyPrefs, watchSystemTheme } from "./core/apply.js";
import { initDialogInfra, initDialogUI } from "./core/dialogs.js";
import { initToastUndo } from "./core/toast.js";
import { hydrateIcons, icon } from "./core/icons.js";
import { SFX } from "./core/sfx.js";

import { initGrid, initFab, initSelBar, initSortSelect, renderChips, renderGrid, bindDataRefresh } from "./features/grid.js";
import { initPreview } from "./features/preview.js";
import { initSearch } from "./features/search.js";
import { initEditor, openEditor } from "./editor/editor.js";
import { initVarModal } from "./editor/vars.js";
import { initToolbar } from "./editor/toolbar.js";
import { initLibrary, initLibPreviewUI, renderLibrary } from "./features/library.js";
import { openDrawer, closeDrawer, initSettingsUI, APP_VERSION, openChangelog, closeChangelog } from "./settings/settings.js";
import { initWallEngine, applyWallpaper } from "./features/wallpaper.js";
import { initDevDashboard } from "./features/dev-dashboard.js";

/* ── آماده‌سازی اولیه صفحه ── */
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

/* ارتفاع واقعی ویوپورت (کیبورد موبایل) */
const vv = window.visualViewport;
if (vv) {
  const setVvh = () => document.documentElement.style.setProperty("--vvh", vv.height + "px");
  setVvh();
  vv.addEventListener("resize", setVvh);
}

function boot() {
  loadPrefs();
  load();

  initWallEngine(() => PREFS);
  applyPrefs();

  hydrateIcons();
  initDialogInfra();
  initDialogUI();
  initToastUndo();
  initGrid();
  initFab();
  initSelBar();
  initSortSelect();
  initSearch();
  initPreview();
  initEditor();
  initToolbar();
  initVarModal();
  initLibrary();
  initLibPreviewUI();
  initSettingsUI();
  initDevDashboard();
  initTooltips();
  initHeader();
  initPWA();
  initShortcuts();

  renderChips();
  renderGrid();

  bindDataRefresh();
  watchSystemTheme();

  /* تغییرات نسخه */
  if (PREFS.chlogSeen !== APP_VERSION) {
    PREFS.chlogSeen = APP_VERSION;
    setTimeout(() => { openChangelog(); }, 700);
    import("./core/prefs.js").then(({ savePrefs }) => savePrefs());
  }

  /* iOS hint */
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (isIOS && !standalone && !PREFS.iosHintDismissed) {
    setTimeout(() => { $("#iosHint").hidden = false; }, 2200);
  }
  $("#iosHintClose").addEventListener("click", () => {
    $("#iosHint").hidden = true;
    PREFS.iosHintDismissed = true;
    import("./core/prefs.js").then(({ savePrefs }) => savePrefs());
  });

  console.info("%cپرامپتـام v" + APP_VERSION, "color:#8b7cf6;font-weight:bold");
}

/* ── هدر ── */
function initHeader() {
  $("#hdrNewBtn")?.addEventListener("click", () => { SFX.play("tick"); openEditor(null); });
  $("#settingsBtn").addEventListener("click", () => { SFX.play("tick"); openDrawer("home"); });
  $("#themeBtn").addEventListener("click", () => {
    const cur = resolveTheme();
    PREFS.theme = cur === "dark" ? "light" : "dark";
    import("./core/prefs.js").then(({ savePrefs }) => savePrefs());
    applyPrefs();
    syncThemeBtn();
    SFX.play("tick");
  });
  window.__toggleTheme = () => $("#themeBtn").click();
  window.__openChangelog = () => openChangelog();

  syncThemeBtn();
}

function syncThemeBtn() {
  const btn = $("#themeBtn");
  const light = resolveTheme() === "light";
  btn.innerHTML = icon(light ? "moon" : "sun");
  btn.dataset.tip = light ? "پوستهٔ تاریک" : "پوستهٔ روشن";
}

/* ── تولتیپ سراسری ── */
function initTooltips() {
  const tip = $("#gtip");
  let t = 0;
  document.addEventListener("mouseover", (e) => {
    const el = e.target.closest("[data-tip]");
    if (!el || window.matchMedia("(hover: none)").matches) return;
    clearTimeout(t);
    t = setTimeout(() => {
      tip.textContent = el.dataset.tip;
      tip.hidden = false;
      const r = el.getBoundingClientRect();
      const tw = tip.offsetWidth;
      let x = r.left + r.width / 2 - tw / 2;
      x = Math.max(6, Math.min(x, window.innerWidth - tw - 6));
      let y = r.bottom + 8;
      if (y + tip.offsetHeight > window.innerHeight - 8) y = r.top - tip.offsetHeight - 8;
      tip.style.left = x + "px";
      tip.style.top = y + "px";
    }, 380);
  });
  document.addEventListener("mouseout", (e) => {
    if (e.target.closest && e.target.closest("[data-tip]")) {
      clearTimeout(t);
      tip.hidden = true;
    }
  });
  document.addEventListener("pointerdown", () => { tip.hidden = true; }, true);
}

/* ── میان‌برها ── */
function initShortcuts() {
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const msb = $("#mSearchBack");
      if (msb && !msb.hidden) {
        import("./features/search.js").then(({ closeMobileSearch }) => closeMobileSearch());
      }
    }
  });
}

/* ── PWA ── */
let deferredPrompt = null;
let waitingSW = null;

function markUpdateReady(sw) {
  waitingSW = sw;
  window.__swUpdateReady = true;
  const hUpd = $("#updateBtn");
  if (hUpd) hUpd.hidden = false;
  const ug = $("#updateGroup");
  if (ug) ug.hidden = false;
}

function initPWA() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    $("#installBtn").hidden = false;
  });
  $("#installBtn").addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    $("#installBtn").hidden = true;
  });
  window.matchMedia("(display-mode: standalone)").addEventListener?.("change", () => {
    $("#installBtn").hidden = !!(window.matchMedia("(display-mode: standalone)").matches);
  });

  /* ثبت Service Worker + جریان به‌روزرسانی */
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) {
        markUpdateReady(reg.waiting);
      }
      reg.addEventListener("updatefound", () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener("statechange", () => {
          if (nw.state === "installed" && navigator.serviceWorker.controller) {
            markUpdateReady(nw);
          }
        });
      });
    }).catch(() => {});

    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing) return;
      refreshing = true;
      /* پشتیبان اضطراری پیش از رفرش */
      try {
        const data = localStorage.getItem("promptManager_public_v1");
        if (data) localStorage.setItem("promptManager_public_v1_autobackup", data);
      } catch { /* noop */ }
      location.reload();
    });
    /* دکمهٔ به‌روزرسانی (هدر یا تنظیمات) */
    document.addEventListener("click", (e) => {
      if (e.target.closest("#updateBtn, #drawerUpdateBtn")) {
        waitingSW?.postMessage({ type: "SKIP_WAITING" });
      }
    });
  }
}

boot();
