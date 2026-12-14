/* ═══ کتابخانهٔ آنلاین پرامپت ═══ */
import { $, $$, esc, faNum, norm } from "../core/utils.js";
import { commit, DATA, upsertPrompt } from "../core/store.js";
import { PREFS, setPref } from "../core/prefs.js";
import { toast } from "../core/toast.js";
import { SFX } from "../core/sfx.js";
import { icon } from "../core/icons.js";
import { openBackdrop, closeBackdrop, pushOverlay, popOverlay } from "../core/dialogs.js";
import { mdToHtml } from "../editor/markdown.js";

let _libraryCache = null;
let _libFailed = false;
let _libIndex = [];

export async function loadLibrary() {
  if (_libraryCache) return _libraryCache;
  if (_libFailed) return [];   /* خطاها کش نمی‌شوند؛ دفعهٔ بعد دوباره تلاش می‌کنیم */
  try {
    const res = await fetch("./library.json", { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    const json = await res.json();
    _libIndex = Array.isArray(json) ? json : (json.items || []);
    _libraryCache = _libIndex;
    _libFailed = false;
    return _libIndex;
  } catch (e) {
    console.warn("library load failed", e);
    _libFailed = true;
    return [];
  }
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function daySeed() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

const SHOWN = 8;
function pickDailyItems(all, n) {
  const rnd = mulberry32(PREFS.libMode === "daily" ? daySeed() : 900000000 + (PREFS.libOffset || 0) * 7919);
  const arr = [...all];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, n);
}

function isLibItemAdded(item) {
  const key = norm(item.title) + "|" + norm(item.content).slice(0, 80);
  return DATA.prompts.some((p) => norm(p.title) + "|" + norm(p.content).slice(0, 80) === key);
}

export function addLibraryItems(items) {
  let n = 0;
  commit((d) => {
    for (const it of items) {
      if (isLibItemAdded(it)) continue;
      const cat = d.categories.find((c) => c.id === it.category) ? it.category : (d.categories[0]?.id || "");
      d.prompts.unshift({
        id: it.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)),
        title: it.title,
        content: it.content,
        desc: it.description || "",
        cat,
        tags: Array.isArray(it.tags) ? [...it.tags] : [],
        pinned: !!it.pinned,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      n++;
    }
  });
  if (n) SFX.play("copy");
  return n;
}

/* ── رندر ── */
export async function renderLibrary() {
  const grid = $("#libGrid");
  if (!grid) return;
  grid.innerHTML = `<div class="wall-empty">در حال بارگذاری کتابخانه…</div>`;
  const items = await loadLibrary();
  if (!items.length) {
    grid.innerHTML = `<div class="wall-empty">کتابخانه در دسترس نیست — اتصال اینترنت را بررسی کن و دوباره باز کن.</div>`;
    return;
  }
  const shown = PREFS.libMode === "daily" ? pickDailyItems(items, SHOWN) : items;
  const CAT_FA = { write: "نوشتن", code: "کد", image: "تصویر", analyze: "تحلیل", general: "عمومی" };
  grid.innerHTML = shown.map((it, i) => {
    const added = isLibItemAdded(it);
    const idx = _libIndex.indexOf(it);
    return `
      <div class="lib-card ${added ? "added" : ""}" data-lib="${idx}" style="animation-delay:${Math.min(i * 30, 260)}ms" tabindex="0">
        <div class="lib-title">${esc(it.title)}</div>
        <div class="lib-desc">${esc(it.description || "")}</div>
        <div class="lib-foot">
          <span class="tag">${esc(CAT_FA[it.category] || it.category)}</span>
          ${(it.tags || []).slice(0, 1).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}
          <button class="lib-add" data-add="${idx}" aria-label="افزودن" ${added ? "hidden" : ""}>${added ? icon("check") : icon("plus")}</button>
        </div>
      </div>`;
  }).join("");
}

export function initLibrary() {
  /* تفویض سراسری — ویؤ کتابخانه ساختنِ تنبل دارد */
  document.addEventListener("click", (e) => {
    const addBtn = e.target.closest("[data-add]");
    if (addBtn) {
      const it = _libIndex[+addBtn.dataset.add];
      if (!it) return;
      const n = addLibraryItems([it]);
      if (n) {
        addBtn.hidden = true;
        addBtn.closest(".lib-card").classList.add("added");
        toast("افزوده شد ✓");
      } else toast("قبلاً اضافه شده", "err");
      return;
    }
    const card = e.target.closest("[data-lib]");
    if (card) openLibPreview(_libIndex[+card.dataset.lib]);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const card = e.target.closest("[data-lib]");
    if (card) openLibPreview(_libIndex[+card.dataset.lib]);
  });

  document.addEventListener("click", (e) => {
    if (e.target.closest("#libAddAll")) {
      const items = PREFS.libMode === "daily" ? pickDailyItems(_libIndex, SHOWN) : _libIndex;
      const n = addLibraryItems(items);
      toast(n ? `${faNum(n)} پرامپت اضافه شد ✓` : "همه از قبل اضافه بودند");
      renderLibrary();
      return;
    }
    if (e.target.closest("#libRefreshBtn")) {
      setPref("libOffset", (PREFS.libOffset || 0) + 1);
      SFX.play("tick");
      renderLibrary();
      return;
    }
    if (e.target.closest("#libSettingsBtn")) {
      syncLibSettings();
      openBackdrop($("#libSettingsBack"));
      pushOverlay($("#libSettingsBack"), () => closeBackdrop($("#libSettingsBack")));
    }
  });
  $("#libSettingsClose").addEventListener("click", () => { popOverlay($("#libSettingsBack")); closeBackdrop($("#libSettingsBack")); });
  $("#libSettingsBack").addEventListener("click", (e) => { if (e.target === $("#libSettingsBack")) { popOverlay($("#libSettingsBack")); closeBackdrop($("#libSettingsBack")); } });
  $("#libSettingsBack .pswitch")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-v]");
    if (!b) return;
    setPref("libMode", b.dataset.v);
    syncLibSettings();
    SFX.play("tick");
    renderLibrary();
  });
}

function syncLibSettings() {
  $$("#libSettingsBack .pswitch [data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === PREFS.libMode));
}

/* پیش‌نمایش پرامپت کتابخانه */
export function openLibPreview(item) {
  if (!item) return;
  $("#libPreviewTitle").textContent = item.title;
  $("#libPreviewMeta").textContent = item.description || "";
  $("#libPreviewBody").innerHTML = mdToHtml(item.content);
  const addBtn = $("#libPreviewAdd");
  const added = isLibItemAdded(item);
  addBtn.hidden = added;
  addBtn.onclick = () => {
    const n = addLibraryItems([item]);
    toast(n ? "افزوده شد ✓" : "قبلاً اضافه شده");
    if (n) { addBtn.hidden = true; renderLibrary(); }
  };
  const back = $("#libPreviewBack");
  openBackdrop(back);
  pushOverlay(back, () => closeBackdrop(back));
}
export function closeLibPreview() {
  popOverlay($("#libPreviewBack"));
  closeBackdrop($("#libPreviewBack"));
}

export function initLibPreviewUI() {
  $("#libPreviewX").addEventListener("click", closeLibPreview);
  $("#libPreviewClose").addEventListener("click", closeLibPreview);
  $("#libPreviewBack").addEventListener("click", (e) => { if (e.target === $("#libPreviewBack")) closeLibPreview(); });
}
