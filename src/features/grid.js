/* ═══ شبکهٔ کارت‌ها + چیپ دسته‌ها + انتخاب گروهی + منوی زمینه ═══ */
import { $, $$, esc, norm, faNum, fmtNum, relTime, debounce, uid, extractVars } from "../core/utils.js";
import { DATA, commit, catById, CAT_COLORS, restoreFromTrash, onDataChange } from "../core/store.js";
import { PREFS, setPref } from "../core/prefs.js";
import { toast, toastWithUndo } from "../core/toast.js";
import { SFX } from "../core/sfx.js";
import { uiConfirm, openBackdrop, closeBackdrop } from "../core/dialogs.js";
import { icon } from "../core/icons.js";
import { requestCopy, deleteWithUndo } from "./actions.js";
import { openPreview } from "./preview.js";
import { openEditor } from "../editor/editor.js";

export let activeCat = "all";
export let query = "";
export let selectMode = false;
export let pinnedOnly = false;
export const selectedIds = new Set();

const hayCache = new Map();
function haystack(p) {
  let h = hayCache.get(p.id);
  if (h === undefined) {
    h = norm(`${p.title} ${p.desc} ${p.content} ${(p.tags || []).join(" ")}`);
    hayCache.set(p.id, h);
  }
  return h;
}
export function pruneHay(id) { hayCache.delete(id); }

export function setActiveCat(id) {
  activeCat = id;
  renderChips();
  renderGrid();
}

export function setQuery(q) {
  query = q;
  renderGrid();
}

/* ── فیلتر + مرتب‌سازی ── */
export function filtered() {
  let list = DATA.prompts;
  if (pinnedOnly) list = list.filter((p) => !!p.pinned);
  if (activeCat !== "all") list = list.filter((p) => (p.cat || "") === activeCat);
  if (query) {
    const q = norm(query);
    list = list.filter((p) => haystack(p).includes(q));
  }
  const dir = PREFS.sortDir === "asc" ? 1 : -1;
  const key = PREFS.sort;
  list = [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    let r = 0;
    if (key === "title") r = norm(a.title).localeCompare(norm(b.title), "fa");
    else if (key === "created") r = (a.createdAt || 0) - (b.createdAt || 0);
    else if (key === "uses") r = (a.uses || 0) - (b.uses || 0);
    else r = (a.updatedAt || 0) - (b.updatedAt || 0);
    return r * dir;
  });
  return list;
}

/* ── چیپ‌ها ── */
export function renderChips() {
  const wrap = $("#chips");
  if (!wrap) return;
  const counts = new Map();
  for (const p of DATA.prompts) counts.set(p.cat || "", (counts.get(p.cat || "") || 0) + 1);
  const cats = DATA.categories;
  const allN = DATA.prompts.length;
  let i = 0;
  let html = `
    <button class="chip ${activeCat === "all" ? "on" : ""}" data-cat="all" style="animation-delay:${i * 25}ms">
      ${icon("layers")}<span>همه</span><span class="cnt">${faNum(allN)}</span>
    </button>`;
  for (const c of cats) {
    i++;
    const n = counts.get(c.id) || 0;
    const col = CAT_COLORS[c.color] || "var(--acc)";
    html += `
      <button class="chip ${activeCat === c.id ? "on" : ""}" data-cat="${esc(c.id)}" style="animation-delay:${i * 25}ms">
        <span class="cdot" style="background:${col}"></span>
        <span>${esc(c.name)}</span><span class="cnt">${faNum(n)}</span>
      </button>`;
  }
  wrap.innerHTML = html;
}

/* ── کارت‌ها ── */
function highlight(text, q) {
  const src = String(text ?? "");
  const nq = norm(q);
  if (!nq) return esc(src);
  const lo = src.toLowerCase();
  let idx = lo.indexOf(q.trim().toLowerCase());
  let len = q.trim().length;
  if (idx === -1) {
    const nt = norm(src);
    const nIdx = nt.indexOf(nq);
    if (nIdx === -1) return esc(src);
    idx = Math.min(nIdx, src.length);
    len = nq.length;
  }
  const end = Math.min(src.length, idx + Math.max(len, 1));
  return esc(src.slice(0, idx)) + "<mark class='hl'>" + esc(src.slice(idx, end)) + "</mark>" + esc(src.slice(end));
}

function catColorOf(p) {
  const c = catById(p.cat);
  return c ? (CAT_COLORS[c.color] || "var(--acc)") : "var(--dim)";
}

function cardHTML(p, idx) {
  const c = catById(p.cat);
  const nvars = extractVars(p.content).length;
  const excerpt = p.content.replace(/[#>*`\-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
  const delay = Math.min(idx * 24, 280);
  return `
  <article class="card" data-id="${p.id}" ${p.pinned ? 'data-pinned="true"' : ""} tabindex="0" style="animation-delay:${delay}ms"
           data-tip="${esc(p.title)}">
    <div class="card-check">${icon("check")}</div>
    <div class="card-actions">
      <button class="cbtn copy" data-act="copy" aria-label="کپی">${icon("copy")}</button>
      <button class="cbtn" data-act="ai" aria-label="ارسال به هوش مصنوعی">${icon("send")}</button>
      <button class="cbtn" data-act="edit" aria-label="ویرایش">${icon("edit")}</button>
      <button class="cbtn" data-act="menu" aria-label="بیشتر">${icon("grip")}</button>
    </div>
    <div class="card-head">
      ${p.pinned ? `<span class="pin-badge" title="سنجاق‌شده">${icon("pin")}</span>` : ""}
      <h3 class="card-title">${highlight(p.title, query)}</h3>
    </div>
    ${p.desc ? `<p class="card-desc">${highlight(p.desc, query)}</p>` : `<div class="card-content">${esc(excerpt)}…</div>`}
    <div class="card-foot">
      ${c ? `<span class="cat-dot" style="background:${catColorOf(p)}"></span><span class="card-cat">${esc(c.name)}</span>` : `<span class="card-cat"></span>`}
      ${p.uses ? `<span class="tag uses" title="تعداد استفاده">×${faNum(p.uses)}</span>` : ""}
      ${nvars ? `<span class="tag" title="متغیرها">${icon("wand")}${faNum(nvars)}</span>` : ""}
      ${(p.tags || []).slice(0, 2).map((t) => `<span class="tag">${esc(t)}</span>`).join("")}
    </div>
  </article>`;
}

export function renderGrid() {
  const grid = $("#grid");
  const empty = $("#empty");
  if (!grid) return;
  const list = filtered();
  grid.innerHTML = list.map((p, i) => cardHTML(p, i)).join("");
  $$("article.card", grid).forEach((el) => {
    el.classList.toggle("selectable", selectMode);
    el.classList.toggle("sel-ring", selectedIds.has(el.dataset.id));
  });

  const statusCount = $("#gridStatusCount");
  if (statusCount) {
    statusCount.textContent = list.length === DATA.prompts.length
      ? `${faNum(DATA.prompts.length)} پرامپت`
      : `${faNum(list.length)} از ${faNum(DATA.prompts.length)} پرامپت`;
  }

  empty.hidden = list.length > 0;
  const isFirst = !list.length && !query && activeCat === "all" && DATA.prompts.length === 0;
  empty.classList.toggle("first", isFirst);
  if (!list.length) {
    const h2 = empty.querySelector("h2");
    const p = empty.querySelector("p");
    const acts = empty.querySelector(".empty-actions");
    if (isFirst) {
      if (h2) h2.textContent = "هنوز چیزی اینجا نیست";
      if (p) p.textContent = "اولین پرامپتت را بساز یا از کتابخانه اضافه کن.";
      if (acts) acts.hidden = false;
    } else {
      if (h2) h2.textContent = "نتیجه‌ای پیدا نشد";
      if (p) p.textContent = "فیلتر یا عبارت جست‌وجو را تغییر بده.";
      if (acts) acts.hidden = true;
    }
  }
}

/* ── رویدادها ── */
export function initGrid() {
  $("#pinFilterBtn")?.addEventListener("click", (e) => {
    pinnedOnly = !pinnedOnly;
    const b = e.currentTarget;
    b.classList.toggle("on", pinnedOnly);
    b.setAttribute("aria-pressed", String(pinnedOnly));
    SFX.play("tick");
    renderGrid();
  });
  $("#chips").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    SFX.play("tick");
    setActiveCat(chip.dataset.cat);
  });

  const grid = $("#grid");
  grid.addEventListener("click", (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    const id = card.dataset.id;
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (selectMode) {
      toggleSel(id);
      return;
    }
    if (act === "copy") { requestCopy(getCard(id)); bumpUses(id); return; }
    if (act === "edit") { openEditor(id); return; }
    if (act === "ai") { openAiMenuForCard(card, id); return; }
    if (act === "menu") {
      const r = card.getBoundingClientRect();
      openCtxMenu(r.left + r.width / 2, r.bottom + 6, id, card);
      return;
    }
    if (e.target.closest(".cbtn")) return;
    if (PREFS.clickAction === "copy") { requestCopy(getCard(id)); bumpUses(id); }
    else openPreview(id);
  });

  /* کیبورد: Enter روی کارت */
  grid.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const card = e.target.closest(".card");
    if (!card || selectMode) return;
    openPreview(card.dataset.id);
  });

  /* long-press موبایل → حالت انتخاب */
  let lpTimer = 0;
  let lpStart = null;
  grid.addEventListener("touchstart", (e) => {
    if (!e.touches.length) return;
    const card = e.target.closest(".card");
    if (!card) return;
    lpStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    lpTimer = setTimeout(() => {
      enterSelect();
      toggleSel(card.dataset.id);
      if (navigator.vibrate) navigator.vibrate(24);
      SFX.play("tick");
    }, 480);
  }, { passive: true });
  grid.addEventListener("touchmove", (e) => {
    if (!lpStart || !e.touches.length) return;
    const dx = e.touches[0].clientX - lpStart.x, dy = e.touches[0].clientY - lpStart.y;
    if (dx * dx + dy * dy > 500) clearTimeout(lpTimer);
  }, { passive: true });
  grid.addEventListener("touchend", () => { clearTimeout(lpTimer); lpStart = null; }, { passive: true });

  /* کلیک راست → منو */
  grid.addEventListener("contextmenu", (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    e.preventDefault();
    openCtxMenu(e.clientX, e.clientY, card.dataset.id, card);
  });
}

function getCard(id) { return DATA.prompts.find((x) => x.id === id); }

function bumpUses(id) {
  commit((d) => {
    const p = d.prompts.find((x) => x.id === id);
    if (p) p.uses = (p.uses || 0) + 1;
  });
}

/* ── منوی ارسال به AI روی کارت ── */
let aiFloat = null;
function openAiMenuForCard(card, id) {
  closeAiFloat();
  aiFloat = document.createElement("div");
  aiFloat.className = "ctx-menu";
  aiFloat.innerHTML = `
    <div class="ctx-label">ارسال به…</div>
    ${["chatgpt", "claude", "perplexity", "grok", "gemini"].map((x) => {
      const t = { chatgpt: ["ChatGPT", "G", "#10a37f"], claude: ["Claude", "Cl", "#d97757"], perplexity: ["Perplexity", "P", "#20808d"], grok: ["Grok", "X", "#1f2937"], gemini: ["Gemini", "Ge", "#4285f4"] }[x];
      return `<button type="button" class="ctx-item" data-ai="${x}"><b style="width:22px;height:22px;border-radius:50%;background:${t[2]};color:#fff;display:grid;place-items:center;font-size:.62rem">${t[1]}</b>${t[0]}</button>`;
    }).join("")}`;
  document.body.appendChild(aiFloat);
  const r = card.getBoundingClientRect();
  const mw = 210, mh = aiFloat.offsetHeight || 190;
  let x = Math.min(r.left, window.innerWidth - mw - 10);
  let y = r.bottom + 6;
  if (y + mh > window.innerHeight - 8) y = Math.max(8, r.top - mh - 6);
  aiFloat.style.insetInlineStart = "auto";
  aiFloat.style.left = x + "px";
  aiFloat.style.top = y + "px";
  aiFloat.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ai]");
    if (!b) return;
    closeAiFloat();
    import("./actions.js").then(({ openInAI }) => openInAI(getCard(id), b.dataset.ai));
  });
  setTimeout(() => document.addEventListener("pointerdown", closeAiFloatOnce, { once: true }), 0);
}
function closeAiFloatOnce(e) {
  if (aiFloat && !aiFloat.contains(e.target)) closeAiFloat();
  else if (aiFloat) setTimeout(() => document.addEventListener("pointerdown", closeAiFloatOnce, { once: true }), 0);
}
function closeAiFloat() {
  if (aiFloat) { aiFloat.remove(); aiFloat = null; }
}

/* ── منوی زمینه ── */
let ctxEl = null;
export function openCtxMenu(x, y, id, anchorCard) {
  closeCtxMenu();
  const p = getCard(id);
  if (!p) return;
  ctxEl = document.createElement("div");
  ctxEl.className = "ctx-menu";
  ctxEl.innerHTML = `
    <button type="button" class="ctx-item" data-c="copy">${icon("copy")}کپی</button>
    <button type="button" class="ctx-item" data-c="edit">${icon("edit")}ویرایش</button>
    <button type="button" class="ctx-item" data-c="dup">${icon("duplicate")}تکثیر</button>
    <button type="button" class="ctx-item" data-c="pin">${icon("pin")}${p.pinned ? "برداشتن سنجاق" : "سنجاق کردن"}</button>
    <div class="ctx-sep"></div>
    <div class="ctx-label">ارسال به…</div>
    <div class="ctx-row">
      ${["chatgpt", "claude", "perplexity", "grok", "gemini"].map((k) => {
        const t = { chatgpt: ["ChatGPT", "G", "#10a37f"], claude: ["Claude", "Cl", "#d97757"], perplexity: ["Perplexity", "P", "#20808d"], grok: ["Grok", "X", "#1f2937"], gemini: ["Gemini", "Ge", "#4285f4"] }[k];
        return `<button type="button" class="ctx-ai" data-ai="${k}"><b style="background:${t[2]}">${t[1]}</b>${t[0]}</button>`;
      }).join("")}
    </div>
    <div class="ctx-sep"></div>
    <button type="button" class="ctx-item dgr" data-c="del">${icon("trash")}حذف</button>`;
  document.body.appendChild(ctxEl);
  const mw = 240, mh = ctxEl.offsetHeight || 300;
  let px = clampX(x, mw);
  let py = y + 8;
  if (py + mh > window.innerHeight - 8) py = Math.max(8, y - mh - 12);
  ctxEl.style.left = px + "px";
  ctxEl.style.top = py + "px";

  ctxEl.addEventListener("click", async (e) => {
    const ai = e.target.closest("[data-ai]");
    if (ai) {
      closeCtxMenu();
      const { openInAI } = await import("./actions.js");
      openInAI(p, ai.dataset.ai);
      return;
    }
    const b = e.target.closest("[data-c]");
    if (!b) return;
    closeCtxMenu();
    const act = b.dataset.c;
    if (act === "copy") { requestCopy(p); bumpUses(id); }
    else if (act === "edit") openEditor(id);
    else if (act === "dup") {
      commit((d) => {
        const src = d.prompts.find((q) => q.id === id);
        if (!src) return;
        d.prompts.unshift({ ...JSON.parse(JSON.stringify(src)), id: uid(), title: src.title + " (کپی)", pinned: false, uses: 0, createdAt: Date.now(), updatedAt: Date.now() });
      });
      toast("تکثیر شد ✓"); SFX.play("copy");
    } else if (act === "pin") {
      commit((d) => { const q = d.prompts.find((q) => q.id === id); if (q) q.pinned = !q.pinned; });
      SFX.play("tick");
    } else if (act === "del") {
      if (PREFS.confirmDel === "on") {
        const ok = await uiConfirm({ title: "حذف پرامپت", msg: `«${p.title}» به زباله‌دان می‌رود و تا ۳۰ روز قابل بازگردانی است.`, okText: "حذف", danger: true, okIcon: "trash" });
        if (!ok) return;
      }
      deleteWithUndo(id);
      renderChips(); renderGrid();
    }
  });
  setTimeout(() => document.addEventListener("pointerdown", closeCtxOnce, { once: true }), 0);
  window.addEventListener("resize", closeCtxMenu, { once: true });
}
function closeCtxOnce(e) {
  if (ctxEl && !ctxEl.contains(e.target)) closeCtxMenu();
  else if (ctxEl) setTimeout(() => document.addEventListener("pointerdown", closeCtxOnce, { once: true }), 0);
}
function clampX(x, w) { return Math.max(8, Math.min(x - w / 2, window.innerWidth - w - 8)); }
export function closeCtxMenu() {
  if (ctxEl) { ctxEl.remove(); ctxEl = null; }
}

/* ── حالت انتخاب ── */
export function enterSelect() {
  selectMode = true;
  $("#selBar").hidden = false;
  $("#fab").style.display = "none";
  renderGrid();
}
export function exitSelect() {
  selectMode = false;
  selectedIds.clear();
  $("#selBar").hidden = true;
  $("#fab").style.display = "";
  renderGrid();
}
export function toggleSel(id) {
  if (selectedIds.has(id)) selectedIds.delete(id);
  else selectedIds.add(id);
  const card = $(`.card[data-id="${CSS.escape(id)}"]`);
  if (card) card.classList.toggle("sel-ring", selectedIds.has(id));
  $("#selCount").textContent = faNum(selectedIds.size);
  if (!selectedIds.size && selectMode) exitSelect();
}

export function initSelBar() {
  $("#selCancelBtn").addEventListener("click", exitSelect);
  $("#selAllBtn").addEventListener("click", () => {
    const list = filtered();
    if (selectedIds.size === list.length) selectedIds.clear();
    else list.forEach((p) => selectedIds.add(p.id));
    $("#selCount").textContent = faNum(selectedIds.size);
    renderGrid();
  });
  $("#selPinBtn").addEventListener("click", () => {
    const any = [...selectedIds].some((id) => { const p = getCard(id); return p && !p.pinned; });
    commit((d) => {
      for (const id of selectedIds) { const p = d.prompts.find((x) => x.id === id); if (p) p.pinned = any; }
    });
    toast(any ? "سنجاق شد ✓" : "سنجاق برداشته شد ✓"); SFX.play("copy");
    exitSelect();
  });
  $("#selDupBtn").addEventListener("click", () => {
    commit((d) => {
      for (const id of [...selectedIds]) {
        const src = d.prompts.find((x) => x.id === id);
        if (!src) continue;
        d.prompts.unshift({ ...JSON.parse(JSON.stringify(src)), id: uid(), title: src.title + " (کپی)", pinned: false, uses: 0, createdAt: Date.now(), updatedAt: Date.now() });
      }
    });
    toast("تکثیر شد ✓"); SFX.play("copy");
    exitSelect();
  });
  $("#selDelBtn").addEventListener("click", async () => {
    const n = selectedIds.size;
    if (!n) return;
    if (PREFS.confirmDel === "on") {
      const ok = await uiConfirm({ title: `حذف ${faNum(n)} پرامپت`, msg: "همه به زباله‌دان می‌روند و تا ۳۰ روز قابل بازگردانی‌اند.", okText: "حذف", danger: true, okIcon: "trash" });
      if (!ok) return;
    }
    const deletedIds = [...selectedIds];
    commit((d) => {
      for (const id of deletedIds) {
        const idx = d.prompts.findIndex((x) => x.id === id);
        if (idx !== -1) { const [p] = d.prompts.splice(idx, 1); p.deletedAt = Date.now(); d.trash.unshift(p); }
      }
    });
    SFX.play("del");
    toastWithUndo(`${faNum(n)} پرامپت به زباله‌دان رفت`, (undone) => {
      if (undone) {
        for (const id of deletedIds) restoreFromTrash(id);
        SFX.play("undo");
        toast("بازگردانی شد ✓");
      }
    });
    exitSelect();
    renderChips();
  });
  $("#selMoveBtn").addEventListener("click", () => {
    const back = $("#bulkMoveBack");
    const list = $("#bulkMoveList");
    list.innerHTML = DATA.categories.map((c) => `
      <button type="button" class="bulk-item" data-cat="${esc(c.id)}">
        <span class="cdot" style="background:${CAT_COLORS[c.color] || "var(--acc)"}"></span>
        <span>${esc(c.name)}</span>
      </button>`).join("");
    $("#bulkMoveDesc").textContent = `${faNum(selectedIds.size)} پرامپت انتخاب شده است.`;
    openBackdrop(back);
    list.onclick = (e) => {
      const b = e.target.closest("[data-cat]");
      if (!b) return;
      commit((d) => {
        for (const id of selectedIds) { const p = d.prompts.find((x) => x.id === id); if (p) p.cat = b.dataset.cat; }
      });
      closeBackdrop(back);
      toast("منتقل شد ✓"); SFX.play("copy");
      exitSelect(); renderChips();
    };
  });
  $("#bulkMoveCancelBtn").addEventListener("click", () => closeBackdrop($("#bulkMoveBack")));
}

/* ── سِلکت مرتب‌سازی ── */
const SORTS = [
  { v: "updated", l: "آخرین تغییر" },
  { v: "created", l: "تاریخ ساخت" },
  { v: "title", l: "عنوان" },
  { v: "uses", l: "بیشترین استفاده" },
];

export function initSortSelect() {
  const sel = $("#sortSel");
  const btn = sel.querySelector(".cselect-btn");
  const menu = $("#sortSelMenu");
  const dirBtn = $("#sortDirBtn");

  const render = () => {
    menu.innerHTML = SORTS.map((s) => `
      <button type="button" class="cselect-item ${PREFS.sort === s.v ? "on" : ""}" data-sort="${s.v}">
        <span>${s.l}</span>
        <span class="ck">${icon("check")}</span>
      </button>`).join("");
    $("#sortSelLabel").textContent = (SORTS.find((s) => s.v === PREFS.sort) || SORTS[0]).l;
    const dirIcon = PREFS.sortDir === "asc" ? "arrowUp" : "arrowDown";
    dirBtn.innerHTML = icon(dirIcon);
  };

  btn.addEventListener("click", () => {
    render();
    menu.hidden = !menu.hidden;
    sel.classList.toggle("on", !menu.hidden);
    btn.setAttribute("aria-expanded", String(!menu.hidden));
  });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sort]");
    if (!b) return;
    setPref("sort", b.dataset.sort);
    SFX.play("tick");
    menu.hidden = true;
    sel.classList.remove("on");
    btn.setAttribute("aria-expanded", "false");
    render();
    renderGrid();
  });
  dirBtn.addEventListener("click", () => {
    setPref("sortDir", PREFS.sortDir === "asc" ? "desc" : "asc");
    SFX.play("tick");
    render();
    renderGrid();
  });
  document.addEventListener("pointerdown", (e) => {
    if (!menu.hidden && !e.target.closest("#sortSel")) {
      menu.hidden = true;
      sel.classList.remove("on");
      btn.setAttribute("aria-expanded", "false");
    }
  });
  render();
}

/* سریع‌سازها برای FAB */
export function initFab() {
  $("#fab").addEventListener("click", (e) => {
    const b = e.target.closest("[data-qf]");
    if (!b) return;
    if (b.dataset.qf === "add") openEditor(null);
    if (b.dataset.qf === "select") { selectMode ? exitSelect() : enterSelect(); }
  });
  $("#emptyAddBtn").addEventListener("click", () => openEditor(null));
  $("#emptyLibBtn").addEventListener("click", () => {
    import("../settings/settings.js").then(({ openDrawer }) => openDrawer("library"));
  });
}

/* ناظر تغییر داده → رندر مجدد */
export function bindDataRefresh() {
  const ref = debounce(() => {
    hayCache.clear();
    renderChips();
    renderGrid();
  }, 30);
  onDataChange(ref);
}
