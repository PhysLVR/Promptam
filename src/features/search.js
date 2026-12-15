/* ═══ جست‌وجو و فرمان سریع ═══ */
import { $, $$, esc, norm, isTypingContext } from "../core/utils.js";
import { filtered, setQuery, setActiveCat, renderGrid } from "./grid.js";
import { DATA } from "../core/store.js";
import { PREFS } from "../core/prefs.js";
import { icon } from "../core/icons.js";
import { SFX } from "../core/sfx.js";
import { openEditor } from "../editor/editor.js";
import { openPreview } from "./preview.js";

const ACTIONS = [
  { id: "new", label: "پرامپت جدید", ic: "plus", run: () => openEditor(null) },
  { id: "st-appearance", label: "تنظیمات — ظاهر", ic: "paint", run: () => openSettings("appearance") },
  { id: "st-editor", label: "تنظیمات — ویرایشگر", ic: "terminal", run: () => openSettings("editor") },
  { id: "st-sound", label: "تنظیمات — صدا", ic: "volume", run: () => openSettings("sound") },
  { id: "st-library", label: "تنظیمات — کتابخانه", ic: "library", run: () => openSettings("library") },
  { id: "st-data", label: "تنظیمات — داده‌ها", ic: "database", run: () => openSettings("data") },
  { id: "theme", label: "تعویض پوستهٔ روشن/تاریک", ic: "moon", run: () => window.__toggleTheme && window.__toggleTheme() },
  { id: "chlog", label: "چه چیزهایی تازه؟", ic: "spark", run: () => window.__openChangelog && window.__openChangelog() },
];

function openSettings(view) {
  import("../settings/settings.js").then(({ openDrawer }) => openDrawer(view));
}

function highlightTitle(t, q) {
  const src = String(t ?? "");
  const nq = norm(q);
  if (!nq) return esc(src);
  const lo = src.toLowerCase();
  let s = lo.indexOf(q.trim().toLowerCase());
  let len = q.trim().length;
  if (s === -1) {
    const nt = norm(src);
    const nIdx = nt.indexOf(nq);
    if (nIdx === -1) return esc(src);
    s = Math.min(nIdx, src.length);
    len = nq.length;
  }
  const e = Math.min(src.length, s + Math.max(len, 1));
  return esc(src.slice(0, s)) + "<mark class='hl'>" + esc(src.slice(s, e)) + "</mark>" + esc(src.slice(e));
}

let activeIdx = 0;
let currentResults = [];

function buildResults(q) {
  const res = [];
  const qq = norm(q);
  /* فرمان‌ها */
  for (const a of ACTIONS) {
    if (!qq || norm(a.label).includes(qq)) res.push({ kind: "فرمان", title: a.label, ic: a.ic, run: a.run });
  }
  /* پرامپت‌ها — جست‌وجوی سراسری در همهٔ دسته‌ها */
  if (qq) {
    for (const p of DATA.prompts) {
      const hay = norm(`${p.title} ${p.desc} ${p.content} ${(p.tags || []).join(" ")}`);
      if (hay.includes(qq)) res.push({ kind: "پرامپت", title: p.title, ic: "file", run: () => openPreview(p.id), promptId: p.id });
    }
  } else {
    for (const p of DATA.prompts.slice(0, 6)) res.push({ kind: "پرامپت", title: p.title, ic: "file", run: () => openPreview(p.id), promptId: p.id });
  }
  return res.slice(0, 12);
}

function renderResults(q) {
  const box = $("#searchRes");
  currentResults = buildResults(q);
  activeIdx = Math.min(activeIdx, Math.max(0, currentResults.length - 1));
  if (!currentResults.length) { box.hidden = true; return; }
  box.innerHTML = currentResults.map((r, i) => `
    <button type="button" class="sr-item ${i === activeIdx ? "act" : ""}" role="option" data-sr="${i}" aria-selected="${i === activeIdx}">
      <span class="sr-ic">${icon(r.ic)}</span>
      <span class="sr-title">${highlightTitle(r.title, q)}</span>
      <span class="sr-kind">${r.kind}</span>
    </button>`).join("");
  box.hidden = false;
  $("#searchIn")?.setAttribute("aria-expanded", "true");
  box.querySelector(".sr-item.act")?.scrollIntoView({ block: "nearest" });
}

function runResult(i) {
  const r = currentResults[i];
  if (!r) return;
  hideResults();
  SFX.play("tick");
  r.run();
}

let blurTimer = 0;

function hideResults() {
  clearTimeout(blurTimer);
  $("#searchRes").hidden = true;
  $("#searchIn")?.setAttribute("aria-expanded", "false");
  activeIdx = 0;
}

export function initSearch() {
  const input = $("#searchIn");
  const wrap = $("#searchWrap");
  const clearBtn = $("#searchClear");

  const syncClear = () => {
    const has = !!input.value;
    if (clearBtn) clearBtn.hidden = !has;
    wrap?.classList.toggle("has-val", has);
  };
  syncClear();

  if (clearBtn) {
    clearBtn.addEventListener("pointerdown", (e) => e.preventDefault());
    clearBtn.addEventListener("click", () => {
      input.value = "";
      syncClear();
      setQuery("");
      renderResults("");
      input.focus();
      SFX.play("tick");
    });
  }

  input.addEventListener("input", () => {
    syncClear();
    setQuery(input.value);
    renderResults(input.value);
  });
  input.addEventListener("focus", () => {
    clearTimeout(blurTimer);
    renderResults(input.value);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, currentResults.length - 1); renderResults(input.value); }
    else if (e.key === "ArrowUp") { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); renderResults(input.value); }
    else if (e.key === "Enter") { e.preventDefault(); runResult(activeIdx); }
    else if (e.key === "Escape") { hideResults(); input.blur(); }
  });
  input.addEventListener("blur", (e) => {
    if (e.relatedTarget && wrap?.contains(e.relatedTarget)) return;
    clearTimeout(blurTimer);
    blurTimer = setTimeout(hideResults, 120);
  });
  $("#searchRes").addEventListener("pointerdown", (e) => {
    const b = e.target.closest("[data-sr]");
    if (b) { e.preventDefault(); runResult(+b.dataset.sr); }
  });

  document.addEventListener("pointerdown", (e) => {
    if (wrap && !wrap.contains(e.target)) hideResults();
  });
  window.addEventListener("blur", hideResults);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hideResults();
  });

  /* کلید سراسری */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#searchRes").hidden) {
      hideResults();
      input.blur();
      return;
    }
    if (isTypingContext(e.target)) return;
    if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
      e.preventDefault();
      if (window.innerWidth <= 760) openMobileSearch();
      else { $("#searchIn").focus(); $("#searchIn").select(); }
    }
    if (e.key === "n" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openEditor(null); }
  });

  initMobileSearch();
}

function renderMobileResults(q) {
  const res = filtered();
  $("#mSearchBody").innerHTML = res.length ? res.map((p) => `
    <button type="button" class="sr-item" data-mp="${p.id}">
      <span class="sr-ic">${icon("file")}</span>
      <span class="sr-title">${highlightTitle(p.title, q)}</span>
    </button>`).join("") : `<div class="wall-empty">چیزی پیدا نشد</div>`;
}

/* ── موبایل: روکش تمام‌صفحه ── */
export function openMobileSearch() {
  const back = $("#mSearchBack");
  renderMobileResults($("#mSearchIn")?.value || "");
  back.hidden = false;
  requestAnimationFrame(() => back.classList.add("on"));
  document.body.classList.add("has-overlay");
  setTimeout(() => $("#mSearchIn").focus(), 180);
}
export function closeMobileSearch() {
  const back = $("#mSearchBack");
  back.classList.remove("on");
  setTimeout(() => {
    back.hidden = true;
    if (!$$(".oback:not([hidden])").length) document.body.classList.remove("has-overlay");
  }, 300);
  $("#mSearchIn").value = "";
  setQuery("");
}

function initMobileSearch() {
  if (!$("#mSearchBack")) return;
  $("#mSearchBtn").addEventListener("click", () => {
    if ($("#mSearchBack").hidden) openMobileSearch();
    else closeMobileSearch();
  });
  $("#mSearchIn").addEventListener("input", (e) => {
    setQuery(e.target.value);
    renderMobileResults(e.target.value);
  });
  $("#mSearchBody").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mp]");
    if (!b) return;
    closeMobileSearch();
    openPreview(b.dataset.mp);
  });
  $("#mSearchClose").addEventListener("click", closeMobileSearch);
  $("#mSearchBack").addEventListener("click", (e) => {
    if (e.target === $("#mSearchBack")) closeMobileSearch();
  });
}
