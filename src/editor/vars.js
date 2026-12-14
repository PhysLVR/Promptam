/* ═══ مودال پر کردن متغیرها — پیش‌نمایش زنده ═══ */
import { $, $$, esc, fillVars } from "../core/utils.js";
import { openBackdrop, closeBackdrop, pushOverlay, popOverlay } from "../core/dialogs.js";
import { doCopy, launchAI } from "../features/actions.js";
import { icon } from "../core/icons.js";

let varCtx = null;   /* { content, vars, aiTarget } */

export function openVarModal(prompt, varNames, opts = {}) {
  /* اسنپ‌شات از متن — نه مرجع زنده */
  varCtx = {
    content: String(prompt.content ?? ""),
    vars: [...varNames],
    aiTarget: opts.aiTarget || null,
  };
  $("#varTitle").textContent = prompt.title || "پر کردن متغیرها";

  const copyBtn = $("#varCopyBtn");
  if (copyBtn) {
    copyBtn.innerHTML = varCtx.aiTarget
      ? `${icon("send")}ارسال به ${esc(varCtx.aiTarget.name)}`
      : `${icon("copy")}کپی نهایی`;
  }

  const form = $("#varForm");
  form.innerHTML = varCtx.vars.map((name, i) => `
    <label class="fld">
      <span class="fld-l">{{${esc(name)}}}</span>
      <textarea data-var="${esc(name)}" rows="2" dir="auto" autocomplete="off"
        placeholder="مقدار «${esc(name)}»" data-idx="${i}"></textarea>
    </label>`).join("");

  updateVarPreview();
  const back = $("#varBack");
  openBackdrop(back);
  pushOverlay(back, closeVarNow);
  setTimeout(() => form.querySelector("textarea")?.focus(), 200);
}

export function closeVarNow() {
  varCtx = null;
  closeBackdrop($("#varBack"), 380);
}
export function closeVarModal() {
  popOverlay($("#varBack"), false);
  closeVarNow();
}

function currentMap() {
  const map = {};
  $$("#varForm textarea[data-var]").forEach((t) => { map[t.dataset.var] = t.value; });
  return map;
}

function renderPreviewText(txt) {
  const re = /\{\{\s*[\w\u0600-\u06FF][\w\u0600-\u06FF\- ]*\s*\}\}/g;
  let out = "";
  let last = 0;
  let m;
  while ((m = re.exec(txt))) {
    if (m.index > last) out += esc(txt.slice(last, m.index));
    out += `<span class="var">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  if (last < txt.length) out += esc(txt.slice(last));
  return out;
}

function updateVarPreview() {
  if (!varCtx) return;
  const filled = fillVars(varCtx.content, currentMap());
  const el = $("#varPreview");
  el.innerHTML = renderPreviewText(filled);
  el.dir = detectDir(filled);
}

function detectDir(s) {
  const t = String(s ?? "");
  const f = t.search(/[\u0590-\u08FF]/);
  const l = t.search(/[A-Za-z]/);
  if (f === -1) return l === -1 ? "rtl" : "ltr";
  if (l === -1) return "rtl";
  return f < l ? "rtl" : "ltr";
}

function copyFinal() {
  if (!varCtx) return;
  const ctx = varCtx;
  const filled = fillVars(ctx.content, currentMap());
  closeVarModal();
  if (ctx.aiTarget) {
    launchAI(filled, ctx.aiTarget);
    return;
  }
  doCopy(filled);
}

export function initVarModal() {
  $("#varForm").addEventListener("input", updateVarPreview);
  $("#varForm").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    const tas = $$("#varForm textarea");
    const i = tas.indexOf(e.target);
    if (i !== -1 && i < tas.length - 1) {
      e.preventDefault();
      tas[i + 1].focus();
    } else if (i === tas.length - 1) {
      e.preventDefault();
      copyFinal();
    }
  });
  $("#varCancelBtn").addEventListener("click", closeVarModal);
  $("#varClose").addEventListener("click", closeVarModal);
  $("#varBack").addEventListener("click", (e) => { if (e.target === $("#varBack")) closeVarModal(); });
  $("#varCopyBtn").addEventListener("click", copyFinal);
  $("#varCopyRawBtn").addEventListener("click", () => {
    if (!varCtx) return;
    const raw = varCtx.content;
    closeVarModal();
    doCopy(raw);
  });
}
