/* ═══ حالت کد — textarea + گاتر شمارهٔ خط واقف به wrap ═══ */
import { $, debounce } from "../core/utils.js";

const ta = () => $("#pContent");
const gutter = () => $("#editorGutter");

let measure = null;
let onChange = null;
let rowCache = [];

function ensureMeasure() {
  if (measure) return measure;
  measure = document.createElement("div");
  measure.setAttribute("aria-hidden", "true");
  measure.style.cssText = "position:absolute;visibility:hidden;white-space:pre-wrap;word-break:break-word;top:-9999px;left:-9999px;";
  document.body.appendChild(measure);
  return measure;
}

/* محاسبهٔ ردیف‌های بصری هر خط */
function computeRows() {
  const t = ta();
  const m = ensureMeasure();
  const cs = getComputedStyle(t);
  m.style.width = t.clientWidth + "px";
  m.style.font = cs.font;
  m.style.lineHeight = cs.lineHeight;
  m.style.letterSpacing = cs.letterSpacing;
  m.style.padding = "0";
  m.style.border = "none";
  const lines = t.value.split("\n");
  const rows = [];
  let total = 0;
  for (const ln of lines) {
    m.textContent = ln || "x";
    const h = m.offsetHeight;
    const lh = parseFloat(cs.lineHeight) || 1.95 * parseFloat(cs.fontSize);
    const n = Math.max(1, Math.round(h / lh));
    rows.push(n);
    total += n;
  }
  rowCache = rows;
  return rows;
}

function renderGutter() {
  const t = ta();
  const g = gutter();
  if (!t || !g) return;
  const rows = computeRows();
  const cs = getComputedStyle(t);
  const lh = parseFloat(cs.lineHeight) || 1.95 * parseFloat(cs.fontSize) || 32;
  let out = "";
  for (let i = 0; i < rows.length; i++) {
    const padLines = Math.max(0, rows[i] - 1);
    out += (i + 1) + "\n".repeat(1 + padLines);
  }
  g.textContent = out;
  g.scrollTop = t.scrollTop;
}

export const refreshGutter = debounce(renderGutter, 60);

export function setCodeContent(md) {
  ta().value = md ?? "";
  refreshGutter();
}

export function getCodeContent() {
  return ta().value;
}

export function focusCode(pos = "end") {
  const t = ta();
  t.focus();
  if (pos === "end") {
    t.selectionStart = t.selectionEnd = t.value.length;
  }
  t.scrollTop = t.scrollHeight;
  refreshGutter();
}

export function initCode(changeCb) {
  onChange = changeCb;
  const t = ta();

  t.addEventListener("input", () => { refreshGutter(); onChange && onChange(); });
  t.addEventListener("scroll", refreshGutter);
  window.addEventListener("resize", refreshGutter);

  /* Tab: دو فاصله یا تورفتگی انتخاب */
  t.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const { selectionStart: s, selectionEnd: en, value } = t;
      if (s === en) {
        t.value = value.slice(0, s) + "  " + value.slice(en);
        t.selectionStart = t.selectionEnd = s + 2;
      } else {
        const st = value.lastIndexOf("\n", s - 1) + 1;
        const seg = value.slice(st, en);
        const add = e.shiftKey
          ? seg.replace(/^ {1,2}/gm, "")
          : seg.replace(/^/gm, "  ");
        t.value = value.slice(0, st) + add + value.slice(en);
        t.selectionStart = st;
        t.selectionEnd = st + add.length;
      }
      refreshGutter();
      onChange && onChange();
      return;
    }
    /* ادامهٔ فهرست/نقل‌قول در Enter */
    if (e.key === "Enter" && !e.shiftKey) {
      const { selectionStart: s, value } = t;
      const st = value.lastIndexOf("\n", s - 1) + 1;
      const cur = value.slice(st, s);
      let m;
      if ((m = cur.match(/^(\s*)([-*+])\s+(.*)$/))) {
        if (!m[3].trim()) return; /* خالی → Enter عادی */
        e.preventDefault();
        const ins = `\n${m[1]}${m[2]} `;
        t.value = value.slice(0, s) + ins + value.slice(s);
        t.selectionStart = t.selectionEnd = s + ins.length;
        refreshGutter(); onChange && onChange();
      } else if ((m = cur.match(/^(\s*)(\d+)[.)]\s+(.*)$/))) {
        if (!m[3].trim()) return;
        e.preventDefault();
        const ins = `\n${m[1]}${Number(m[2]) + 1}. `;
        t.value = value.slice(0, s) + ins + value.slice(s);
        t.selectionStart = t.selectionEnd = s + ins.length;
        refreshGutter(); onChange && onChange();
      } else if ((m = cur.match(/^(\s*)>\s?(.*)$/))) {
        if (!m[2].trim()) return;
        e.preventDefault();
        const ins = `\n${m[1]}> `;
        t.value = value.slice(0, s) + ins + value.slice(s);
        t.selectionStart = t.selectionEnd = s + ins.length;
        refreshGutter(); onChange && onChange();
      }
    }
  });

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshGutter);
}
