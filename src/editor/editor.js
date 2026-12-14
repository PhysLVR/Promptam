/* ═══ ویرایشگر — پوستهٔ مودال + دو حالت: رندر زنده / کد ═══ */
import { $, $$, esc, fmtNum, extractVars, faNum, debounce, platform } from "../core/utils.js";
import { getPrompt, commit, catById, upsertPrompt, DATA, CAT_COLORS } from "../core/store.js";
import { PREFS, setPref } from "../core/prefs.js";
import { toast } from "../core/toast.js";
import { SFX } from "../core/sfx.js";
import { openBackdrop, closeBackdrop, pushOverlay, popOverlay } from "../core/dialogs.js";
import { icon } from "../core/icons.js";
import { initRich, setRichContent, getRichMarkdown, focusRich } from "./rich.js";
import { initCode, setCodeContent, getCodeContent, focusCode, refreshGutter } from "./code.js";
import { buildToolbar, setToolbarMode } from "./toolbar.js";

export let editId = null;
export let editMode = "rich";
let opened = false;
let saving = false;

export function openEditor(id) {
  editId = id || null;
  const p = editId ? getPrompt(editId) : null;

  /* مشخصات */
  $("#pTitle").value = p ? p.title : "";
  $("#pTags").value = p && p.tags ? p.tags.join("، ") : "";
  $("#pDesc").value = p ? p.desc : "";
  setCatSelect(p ? p.cat : (PREFS.defaultCat || ""));
  $("#editorTitle").textContent = p ? `ویرایش: ${p.title}` : "پرامپت جدید";

  /* حالت */
  editMode = PREFS.editorMode === "code" ? "code" : "rich";
  applyModeUI();
  buildToolbar();

  const md = p ? p.content : "";
  if (editMode === "rich") setRichContent(md);
  else setCodeContent(md);
  updateStats();

  /* ریل مشخصات باز */
  $("#editorMeta").classList.remove("hide");
  $("#metaToggle").setAttribute("aria-pressed", "true");

  const back = $("#editorBack");
  const wasOpen = opened;
  opened = true;
  openBackdrop(back);
  if (!wasOpen) pushOverlay(back, closeEditorNow);
  else { stackTop(); }

  setTimeout(() => { (editMode === "rich" ? focusRich : focusCode)("end"); }, 220);
}

function stackTop() {
  import("../core/dialogs.js").then(({ pushOverlay }) => pushOverlay($("#editorBack"), closeEditorNow));
}

export function closeEditorNow() {
  opened = false;
  closeBackdrop($("#editorBack"), 380);
}
export function closeEditor() {
  popOverlay($("#editorBack"), false);
  closeEditorNow();
}

/* ── محتوا از حالت فعال ── */
export function getContent() {
  return editMode === "rich" ? getRichMarkdown() : getCodeContent();
}
export function switchMode(mode) {
  if (mode === editMode) return;
  const md = getContent();
  editMode = mode;
  setPref("editorMode", mode);
  applyModeUI();
  if (mode === "rich") setRichContent(md);
  else setCodeContent(md);
  updateStats();
  SFX.play("tick");
  setTimeout(() => { (mode === "rich" ? focusRich : focusCode)("end"); }, 60);
}

function applyModeUI() {
  $("#richEd").hidden = editMode !== "rich";
  $("#codeEd").hidden = editMode !== "code";
  $("#modeLabel").textContent = editMode === "rich" ? "حالت کد" : "نمایش زنده";
  $("#modeToggle").classList.toggle("on", editMode === "code");
  setToolbarMode(editMode);
  if (editMode === "code") refreshGutter();
}

/* ── کپی، کات و پیست هوشمند (با پشتیبانی از متن انتخاب‌شده) ── */
async function writeClip(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export async function editorClipboardCommand(action) {
  if (editMode === "code") {
    const ta = $("#pContent");
    const s = ta.selectionStart ?? 0;
    const e = ta.selectionEnd ?? 0;
    const hasSel = s !== e;

    if (action === "copy") {
      const text = hasSel ? ta.value.slice(s, e) : ta.value;
      if (!text) { toast("متنی برای کپی نیست", "warn"); return; }
      const ok = await writeClip(text);
      if (ok) {
        SFX.play("copy");
        toast(hasSel ? "بخش انتخاب‌شده کپی شد" : "کل متن کپی شد");
      } else {
        toast("کپی انجام نشد", "err");
      }
      return;
    }

    if (action === "cut") {
      const text = hasSel ? ta.value.slice(s, e) : ta.value;
      if (!text) { toast("متنی برای کات نیست", "warn"); return; }
      const ok = await writeClip(text);
      if (!ok) { toast("کات انجام نشد", "err"); return; }
      if (hasSel) {
        ta.setRangeText("", s, e, "start");
      } else {
        ta.value = "";
      }
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.focus();
      refreshGutter();
      updateStats();
      SFX.play("tick");
      toast(hasSel ? "بخش انتخاب‌شده کات شد" : "کل متن کات شد");
      return;
    }

    if (action === "paste") {
      let clip = "";
      try {
        clip = await navigator.clipboard.readText();
      } catch {
        toast("دسترسی به کلیپ‌بورد مجاز نشد — با Ctrl+V جای‌گذاری کن", "warn");
        ta.focus();
        return;
      }
      if (!clip) { toast("کلیپ‌بورد خالی است", "warn"); return; }
      if (hasSel) {
        ta.setRangeText(clip, s, e, "end");
      } else {
        ta.value = clip;
        ta.selectionStart = ta.selectionEnd = clip.length;
      }
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.focus();
      refreshGutter();
      updateStats();
      SFX.play("copy");
      toast(hasSel ? "جای‌گذاری روی بخش انتخاب‌شده انجام شد" : "متن جای‌گذاری شد");
      return;
    }
    return;
  }

  /* حالت رندر زنده (rich) */
  const rich = $("#richEd");
  const sel = window.getSelection();
  const hasSel = !!(sel && sel.rangeCount > 0 && !sel.isCollapsed && rich.contains(sel.anchorNode));

  if (action === "copy") {
    const text = hasSel ? sel.toString() : getRichMarkdown();
    if (!text.trim()) { toast("متنی برای کپی نیست", "warn"); return; }
    const ok = await writeClip(text);
    if (ok) {
      SFX.play("copy");
      toast(hasSel ? "بخش انتخاب‌شده کپی شد" : "کل متن کپی شد");
    } else {
      toast("کپی انجام نشد", "err");
    }
    return;
  }

  if (action === "cut") {
    const text = hasSel ? sel.toString() : getRichMarkdown();
    if (!text.trim()) { toast("متنی برای کات نیست", "warn"); return; }
    const ok = await writeClip(text);
    if (!ok) { toast("کات انجام نشد", "err"); return; }
    if (hasSel) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      rich.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      setRichContent("");
      focusRich("end");
    }
    updateStats();
    SFX.play("tick");
    toast(hasSel ? "بخش انتخاب‌شده کات شد" : "کل متن کات شد");
    return;
  }

  if (action === "paste") {
    let clip = "";
    try {
      clip = await navigator.clipboard.readText();
    } catch {
      toast("دسترسی به کلیپ‌بورد مجاز نشد — با Ctrl+V جای‌گذاری کن", "warn");
      rich.focus();
      return;
    }
    if (!clip) { toast("کلیپ‌بورد خالی است", "warn"); return; }
    if (hasSel) {
      rich.focus();
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const node = document.createTextNode(clip);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      rich.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      setRichContent(clip);
      focusRich("end");
    }
    updateStats();
    SFX.play("copy");
    toast(hasSel ? "جای‌گذاری روی بخش انتخاب‌شده انجام شد" : "متن جای‌گذاری شد");
  }
}

/* ── انتخاب دسته ── */
export function setCatSelect(catId) {
  $("#pCat").value = catId || "";
  const c = catById(catId);
  $("#pCatDot").style.background = c ? (CAT_COLORS[c.color] || "var(--acc)") : "var(--dim)";
  $("#pCatLabel").textContent = c ? c.name : "بدون دسته";
}

function buildCatMenu() {
  const menu = $("#pCatMenu");
  menu.innerHTML = `
    <button type="button" class="cselect-item" data-cat=""><span class="cdot" style="background:var(--dim)"></span>بدون دسته</button>
    ${DATA.categories.map((c) => `
      <button type="button" class="cselect-item" data-cat="${esc(c.id)}">
        <span class="cdot" style="background:${CAT_COLORS[c.color] || "var(--acc)"}"></span>
        <span>${esc(c.name)}</span>
        <span class="ck">${icon("check")}</span>
      </button>`).join("")}`;
}
function refreshCatMenu() {
  buildCatMenu();
  const cur = $("#pCat").value;
  $$("#pCatMenu .cselect-item").forEach((b) => b.classList.toggle("on", b.dataset.cat === cur));
}

/* ── آمار ── */
export function updateStats() {
  const md = getContent();
  const chars = md.length;
  const words = md.trim() ? md.trim().split(/\s+/).length : 0;
  const lines = md ? md.split("\n").length : 0;
  const tokens = Math.round(chars / 3.5);
  const nvars = extractVars(md).length;
  $("#statChars").textContent = `${fmtNum(chars)} نویسه`;
  $("#statWords").textContent = `${fmtNum(words)} واژه`;
  $("#statLines").textContent = `${fmtNum(lines)} خط`;
  $("#statTokens").textContent = `~${fmtNum(tokens)} توکن`;
  $("#statVars").textContent = nvars ? `${faNum(nvars)} متغیر` : "";
}

/* ── ذخیره ── */
function flashField(sel) {
  const el = $(sel);
  const fld = el.closest(".fld");
  fld && fld.classList.add("field-error");
  el.focus();
  setTimeout(() => fld && fld.classList.remove("field-error"), 900);
}

export function saveEditor() {
  if (saving) return;
  const title = $("#pTitle").value.trim();
  const content = getContent();
  if (!title) { flashField("#pTitle"); toast("عنوان لازم است", "err"); SFX.play("err"); return; }
  if (!content.trim()) { (editMode === "rich" ? flashRich : flashCode)(); toast("متن پرامپت خالی است", "err"); SFX.play("err"); return; }
  saving = true;
  const tags = $("#pTags").value.split(/[،,]/).map((s) => s.trim()).filter(Boolean).slice(0, 8);
  const p = {
    id: editId || undefined,
    title,
    content,
    desc: $("#pDesc").value.trim(),
    cat: $("#pCat").value,
    tags,
  };
  const saved = upsertPrompt(p);
  import("../features/grid.js").then(({ pruneHay }) => pruneHay(saved.id));
  editId = saved.id;
  saving = false;
  SFX.play("copy");
  toast("ذخیره شد ✓");
  $("#saveHint").classList.add("on");
  $("#saveHint").textContent = "ذخیره شد";
  setTimeout(() => { $("#saveHint").classList.remove("on"); $("#saveHint").textContent = ""; }, 1600);
  closeEditor();
}
function flashRich() {
  $("#richEd").parentElement.classList.add("field-error");
  setTimeout(() => $("#richEd").parentElement.classList.remove("field-error"), 900);
}
function flashCode() {
  $("#codeEd").parentElement.classList.add("field-error");
  $("#pContent").focus();
  setTimeout(() => $("#codeEd").parentElement.classList.remove("field-error"), 900);
}

/* ── رویدادها ── */
export function initEditor() {
  initRich(updateStats);
  initCode(updateStats);
  buildCatMenu();

  $("#saveBtn").addEventListener("click", saveEditor);
  $("#cancelBtn").addEventListener("click", closeEditor);
  $("#editorCloseBtn").addEventListener("click", closeEditor);
  $("#modeToggle").addEventListener("click", () => switchMode(editMode === "rich" ? "code" : "rich"));
  $("#metaToggle").addEventListener("click", () => {
    const meta = $("#editorMeta");
    const hidden = meta.classList.toggle("hide");
    $("#metaToggle").setAttribute("aria-pressed", hidden ? "false" : "true");
    SFX.play("tick");
  });

  $("#editorBack").addEventListener("click", (e) => {
    if (e.target === $("#editorBack")) closeEditor();
  });

  /* انتخاب دسته */
  const catSel = $("#pCatSel");
  catSel.querySelector(".cselect-btn").addEventListener("click", () => {
    refreshCatMenu();
    const menu = $("#pCatMenu");
    menu.hidden = !menu.hidden;
    catSel.classList.toggle("on", !menu.hidden);
  });
  $("#pCatMenu").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    setCatSelect(b.dataset.cat);
    $("#pCatMenu").hidden = true;
    catSel.classList.remove("on");
    SFX.play("tick");
  });
  document.addEventListener("pointerdown", (e) => {
    if (!$("#pCatMenu").hidden && !e.target.closest("#pCatSel")) {
      $("#pCatMenu").hidden = true;
      catSel.classList.remove("on");
    }
  });

  /* موبایل: فوکوس روی متن → جمع کردن ریل مشخصات */
  const isMobile = () => platform() === "mobile";
  ["#richEd", "#pContent"].forEach((sel) => {
    $(sel).addEventListener("focusin", () => {
      if (isMobile() && !$("#editorMeta").classList.contains("hide")) {
        $("#editorMeta").classList.add("hide");
        $("#metaToggle").setAttribute("aria-pressed", "false");
      }
    });
  });

  /* کلیدهای میان‌بر داخل ویرایشگر */
  document.addEventListener("keydown", (e) => {
    if ($("#editorBack").hidden) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === "s" || e.key === "S")) { e.preventDefault(); saveEditor(); }
    else if (e.key === "Enter" && mod && e.altKey) { e.preventDefault(); saveEditor(); }
    else if (mod && (e.key === "/" || (e.shiftKey && e.key === "/"))) {
      const t = e.target;
      if (t === $("#richEd") || t === $("#pContent") || t === document.body) {
        e.preventDefault();
        switchMode(editMode === "rich" ? "code" : "rich");
      }
    }
  });
}
