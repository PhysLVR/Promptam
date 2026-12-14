/* ═══ ابزارهای عمومی ═══ */

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const faNum = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);

export const fmtNum = (n) => faNum(Number(n ?? 0).toLocaleString("en-US"));

export function norm(s) {
  return String(s ?? "")
    .toLowerCase()
    .replace(/[\u064A\u0649]/g, "\u06CC")
    .replace(/[\u0643]/g, "\u06A9")
    .replace(/[\u200B-\u200F\u202A-\u202E\u064B-\u0652]/g, "")
    .replace(/[گژپچخ]/g, (c) => ({ "گ": "گ", "ژ": "ژ", "پ": "پ", "چ": "چ", "خ": "خ" }[c]))
    .replace(/\s+/g, " ")
    .trim();
}

export const debounce = (fn, ms = 200) => {
  let t = 0;
  const w = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  w.cancel = () => clearTimeout(t);
  return w;
};

export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

export function relTime(ts) {
  if (!ts) return "";
  const d = Date.now() - ts;
  const m = Math.floor(d / 60000);
  if (m < 1) return "همین حالا";
  if (m < 60) return `${faNum(m)} دقیقه پیش`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${faNum(h)} ساعت پیش`;
  const days = Math.floor(h / 24);
  if (days < 31) return `${faNum(days)} روز پیش`;
  try {
    const j = new Intl.DateTimeFormat("fa-IR-u-nu-latn", { year: "numeric", month: "short", day: "numeric" });
    return j.format(new Date(ts));
  } catch { return new Date(ts).toLocaleDateString("fa-IR"); }
}

export function isTypingContext(t) {
  const tag = t && t.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || (t && t.isContentEditable) || tag === "SELECT";
}

export function fmtBytes(b) {
  if (!b) return "۰";
  const units = ["بایت", "کیلوبایت", "مگابایت", "گیگابایت"];
  let i = 0, v = b;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}

/* جهت متن: اولین کاراکتر قوی تعیین می‌کند */
export function detectTextDir(s) {
  const t = String(s ?? "");
  const f = t.search(/[\u0590-\u08FF]/);
  const l = t.search(/[A-Za-z]/);
  if (f === -1 && l === -1) return "rtl";
  if (f === -1) return "ltr";
  if (l === -1) return "rtl";
  return f < l ? "rtl" : "ltr";
}

/* متغیرهای {{نام}} */
export const VAR_RE = /\{\{\s*([\w\u0600-\u06FF][\w\u0600-\u06FF\- ]*)\s*\}\}/g;
export function extractVars(s) {
  const out = [];
  const re = new RegExp(VAR_RE.source, "g");
  let m;
  while ((m = re.exec(String(s ?? "")))) {
    const name = m[1].trim();
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}
export function fillVars(s, map) {
  return String(s ?? "").replace(new RegExp(VAR_RE.source, "g"), (whole, name) => {
    const k = name.trim();
    return map && map[k] != null && String(map[k]).trim() !== "" ? String(map[k]) : whole;
  });
}

/* کپی با fallback */
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* ادامه با روش قدیمی */ }
  return legacyCopy(text);
}
export function legacyCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.cssText = "position:fixed;inset-inline-start:-9999px;top:0;opacity:0";
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); } catch { /* noop */ }
  ta.remove();
  return true;
}

/* پلتفرم */
export function platform() {
  return window.matchMedia("(max-width: 760px)").matches ? "mobile" : "desktop";
}

/* تاریخ جلالی کوتاه */
export function jalali(ts) {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian-nu-latn", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ts));
  } catch { return ""; }
}
