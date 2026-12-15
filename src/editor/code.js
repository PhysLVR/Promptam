/* ═══ حالت کد — textarea + گاتر شمارهٔ خط دقیقاً هم‌تراز (الگوی VS Code) ═══ */
import { $, debounce } from "../core/utils.js";

const ta = () => $("#pContent");
const gutter = () => $("#editorGutter");

let measure = null;
let onChange = null;
let ro = null;

function ensureMeasure() {
  if (measure) return measure;
  measure = document.createElement("div");
  measure.setAttribute("aria-hidden", "true");
  measure.style.cssText =
    "position:absolute;visibility:hidden;pointer-events:none;white-space:pre-wrap;top:-9999px;left:-9999px;margin:0;border:0;";
  document.body.appendChild(measure);
  return measure;
}

function getActiveLineIndex(t) {
  const pos = t.selectionStart ?? 0;
  let line = 0;
  const val = t.value;
  for (let i = 0; i < pos && i < val.length; i++) {
    if (val.charCodeAt(i) === 10) line++;
  }
  return line;
}

/* محاسبهٔ ردیف‌های بصری هر خط با تطابق دقیق عرض و فونت textarea */
function computeRows() {
  const t = ta();
  const m = ensureMeasure();
  const cs = getComputedStyle(t);
  const lh = parseFloat(cs.lineHeight) || 26;

  m.style.boxSizing = "border-box";
  m.style.width = t.clientWidth + "px";
  m.style.paddingLeft = cs.paddingLeft;
  m.style.paddingRight = cs.paddingRight;
  m.style.paddingTop = "0";
  m.style.paddingBottom = "0";
  m.style.fontFamily = cs.fontFamily;
  m.style.fontSize = cs.fontSize;
  m.style.fontWeight = cs.fontWeight;
  m.style.lineHeight = lh + "px";
  m.style.letterSpacing = cs.letterSpacing;
  m.style.wordBreak = cs.wordBreak;
  m.style.overflowWrap = cs.overflowWrap;
  m.style.tabSize = cs.tabSize;
  m.style.direction = cs.direction;

  const lines = t.value.split("\n");
  const rows = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (!ln) {
      rows[i] = 1;
      continue;
    }
    m.textContent = ln;
    const h = m.getBoundingClientRect().height;
    rows[i] = Math.max(1, Math.round(h / lh));
  }
  return { rows, lh };
}

function renderGutter() {
  const t = ta();
  const g = gutter();
  if (!t || !g || t.clientWidth === 0) return;

  const { rows, lh } = computeRows();
  const act = getActiveLineIndex(t);

  const frag = document.createDocumentFragment();
  for (let i = 0; i < rows.length; i++) {
    const d = document.createElement("div");
    d.className = i === act ? "g-ln act" : "g-ln";
    d.style.height = (rows[i] * lh) + "px";
    d.style.lineHeight = lh + "px";
    d.textContent = String(i + 1);
    frag.appendChild(d);
  }
  g.replaceChildren(frag);
  g.scrollTop = t.scrollTop;
}

export const refreshGutter = debounce(renderGutter, 24);

function syncScroll() {
  const t = ta();
  const g = gutter();
  if (t && g) g.scrollTop = t.scrollTop;
}

function syncActiveLine() {
  const t = ta();
  const g = gutter();
  if (!t || !g || !g.children.length) return;
  const act = getActiveLineIndex(t);
  for (let i = 0; i < g.children.length; i++) {
    g.children[i].classList.toggle("act", i === act);
  }
}

export function setCodeContent(md) {
  ta().value = md ?? "";
  requestAnimationFrame(renderGutter);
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
  renderGutter();
  syncScroll();
}

export function initCode(changeCb) {
  onChange = changeCb;
  const t = ta();

  t.addEventListener("input", () => { renderGutter(); onChange && onChange(); });
  t.addEventListener("scroll", syncScroll, { passive: true });
  t.addEventListener("click", syncActiveLine);
  t.addEventListener("keyup", syncActiveLine);
  window.addEventListener("resize", refreshGutter);

  if (typeof ResizeObserver !== "undefined" && !ro) {
    ro = new ResizeObserver(() => refreshGutter());
    ro.observe(t);
  }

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
      renderGutter();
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
        if (!m[3].trim()) return;
        e.preventDefault();
        const ins = `\n${m[1]}${m[2]} `;
        t.value = value.slice(0, s) + ins + value.slice(s);
        t.selectionStart = t.selectionEnd = s + ins.length;
        renderGutter(); onChange && onChange();
      } else if ((m = cur.match(/^(\s*)(\d+)[.)]\s+(.*)$/))) {
        if (!m[3].trim()) return;
        e.preventDefault();
        const ins = `\n${m[1]}${Number(m[2]) + 1}. `;
        t.value = value.slice(0, s) + ins + value.slice(s);
        t.selectionStart = t.selectionEnd = s + ins.length;
        renderGutter(); onChange && onChange();
      } else if ((m = cur.match(/^(\s*)>\s?(.*)$/))) {
        if (!m[2].trim()) return;
        e.preventDefault();
        const ins = `\n${m[1]}> `;
        t.value = value.slice(0, s) + ins + value.slice(s);
        t.selectionStart = t.selectionEnd = s + ins.length;
        renderGutter(); onChange && onChange();
      }
    }
  });

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshGutter);
}
