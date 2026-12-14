/* ═══ داشبورد جمع‌وجور توسعه (Dev Dashboard) ═══ */
import { $, faNum } from "../core/utils.js";
import { PREFS, PREF_DEFAULTS, setPref, savePrefs, SKIN_DEFS, ACCENT_DEFS } from "../core/prefs.js";
import { DATA } from "../core/store.js";
import { applyPrefs } from "../core/apply.js";
import { toast } from "../core/toast.js";
import { SFX } from "../core/sfx.js";
import { icon } from "../core/icons.js";

const IS_VITE_DEV = Boolean(import.meta.env && import.meta.env.DEV);
let panel = null;

export function shouldShowDevBtn() {
  return IS_VITE_DEV;
}

export function syncDevButton() {
  const btn = $("#devDashBtn");
  if (!btn) return;
  btn.hidden = !shouldShowDevBtn();
  btn.classList.toggle("active", PREFS.devMode === "on");
  if (panel && !panel.hidden) renderDevDashContent();
}

function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement("aside");
  panel.id = "devDash";
  panel.className = "dev-dash";
  panel.hidden = true;
  panel.setAttribute("aria-label", "داشبورد توسعه");
  document.body.appendChild(panel);

  panel.addEventListener("click", (e) => {
    if (e.target.closest("#devDashClose")) {
      toggleDevDash(false);
      return;
    }
    if (e.target.closest("#devModeSwitch")) {
      const nv = PREFS.devMode === "on" ? "off" : "on";
      setPref("devMode", nv);
      SFX.play("tick");
      applyPrefs();
      syncDevButton();
      renderDevDashContent();
      window.dispatchEvent(new Event("devmodechange"));
      toast(nv === "on" ? "حالت توسعه فعال شد" : "حالت توسعه غیرفعال شد");
      return;
    }
    if (e.target.closest("#devOpenWall")) {
      toggleDevDash(false);
      if (PREFS.devMode !== "on") {
        setPref("devMode", "on");
        applyPrefs();
        syncDevButton();
        window.dispatchEvent(new Event("devmodechange"));
      }
      import("../settings/settings.js").then(({ openDrawer }) => {
        openDrawer("appearance");
      });
      return;
    }
    if (e.target.closest("#devResetPrefs")) {
      Object.assign(PREFS, PREF_DEFAULTS);
      savePrefs();
      applyPrefs();
      syncDevButton();
      renderDevDashContent();
      window.dispatchEvent(new Event("devmodechange"));
      SFX.play("undo");
      toast("تنظیمات به پیش‌فرض برگشت");
      return;
    }
    if (e.target.closest("#devReload")) {
      location.reload();
    }
  });

  document.addEventListener("pointerdown", (e) => {
    if (panel && !panel.hidden && !e.target.closest("#devDash") && !e.target.closest("#devDashBtn")) {
      toggleDevDash(false);
    }
  });

  return panel;
}

function renderDevDashContent() {
  if (!panel) return;
  const isOn = PREFS.devMode === "on";
  const skinLabel = SKIN_DEFS[PREFS.skin]?.label || PREFS.skin;
  const accLabel = ACCENT_DEFS[PREFS.accent]?.label || PREFS.accent;
  const bgVal = PREFS.bgType === "none" ? "ساده"
    : PREFS.bgType === "pattern" ? `پترن:${PREFS.bg}`
    : `${PREFS.bgType}:${PREFS.wall || "—"}`;

  panel.innerHTML = `
    <div class="dev-dash-head">
      <span class="mono-label"><i class="sq-dot"></i>DEV // CONSOLE</span>
      <span class="dev-env-tag">${IS_VITE_DEV ? "VITE DEV" : "PROD"}</span>
      <span class="es-flex"></span>
      <button type="button" class="hbtn sm" id="devDashClose" aria-label="بستن">${icon("x")}</button>
    </div>
    <div class="dev-dash-body">
      <div class="dev-toggle-row">
        <span>حالت توسعه (Dev Mode)</span>
        <button type="button" id="devModeSwitch" class="bool ${isOn ? "on" : ""}" role="switch" aria-checked="${isOn}"></button>
      </div>
      <div class="dev-stats">
        <div class="dev-stat"><span>پرامپت / دسته</span><b>${faNum(DATA.prompts.length)} / ${faNum(DATA.categories.length)}</b></div>
        <div class="dev-stat"><span>اسکین / اکسنت</span><b>${skinLabel} · ${accLabel}</b></div>
        <div class="dev-stat"><span>پس‌زمینه</span><b>${bgVal}</b></div>
        <div class="dev-stat"><span>زباله‌دان</span><b>${faNum(DATA.trash.length)} مورد</b></div>
      </div>
      <div class="dev-actions">
        <button type="button" class="btn gh sm" id="devOpenWall">${icon("upload")}آپلود والپیپر</button>
        <button type="button" class="btn gh sm" id="devResetPrefs">${icon("rotate")}ریست ظاهر</button>
        <button type="button" class="btn gh sm" id="devReload" style="grid-column:1/-1">${icon("refresh")}بارگذاری مجدد صفحه</button>
      </div>
    </div>`;
}

export function toggleDevDash(force) {
  const p = ensurePanel();
  const next = typeof force === "boolean" ? force : p.hidden;
  if (next) {
    renderDevDashContent();
    p.hidden = false;
    $("#devDashBtn")?.classList.add("on");
  } else {
    p.hidden = true;
    $("#devDashBtn")?.classList.remove("on");
  }
}

export function initDevDashboard() {
  const btn = $("#devDashBtn");
  if (!btn) return;
  syncDevButton();
  btn.addEventListener("click", () => {
    SFX.play("tick");
    toggleDevDash();
  });
}
