/* ═══ مخزن داده — همهٔ پرامپت‌ها در localStorage ═══
   کلید همان نسخهٔ قبل است تا داده‌های کاربر بدون تغییر منتقل شود. */
import { uid, extractVars } from "./utils.js";

export const DATA_KEY = "promptam_vault";
const LEGACY_DATA_KEY = "promptManager_public_v1";
export const CURRENT_VERSION = 4;
export const TRASH_TTL = 30 * 24 * 3600 * 1000;

export const DEFAULT_CATEGORIES = [
  { id: "write", name: "نوشتن و محتوا", color: "b-blu" },
  { id: "code", name: "کد و فنی", color: "b-grn" },
  { id: "image", name: "تصویرسازی", color: "b-vio" },
  { id: "analyze", name: "تحلیل و بررسی", color: "b-cyn" },
  { id: "general", name: "عمومی", color: "b-amb" },
];

function createDefaultPrompts() {
  const now = Date.now();
  return [
    {
      id: uid(),
      title: "بازبینی و بهینه‌سازی کد",
      desc: "بررسی باگ‌ها، خوانایی و پیشنهاد نسخهٔ تمیزتر با متغیرهای آماده",
      cat: "code",
      tags: ["کدنویسی", "دیباگ"],
      pinned: true,
      uses: 0,
      createdAt: now - 3000,
      updatedAt: now - 3000,
      content: `# نقش
تو یک مهندس نرم‌افزار ارشد و متخصص {{زبان}} هستی.

# وظیفه
کد زیر را با تمرکز بر **{{هدف}}** بررسی کن:
- باگ‌های احتمالی و لبه‌های خطا (Edge Cases) را مشخص کن.
- پیچیدگی زمانی/فضایی را در صورت امکان کاهش بده.
- نسخهٔ بازنویسی‌شده و تمیز کد را با توضیح کوتاه تغییرات ارائه بده.

\`\`\`
{{کد}}
\`\`\``,
    },
    {
      id: uid(),
      title: "خلاصه‌ساز و استخراج نکات کلیدی",
      desc: "تبدیل متن‌های طولانی به خلاصهٔ ساختاریافته و موارد قابل اقدام",
      cat: "analyze",
      tags: ["خلاصه", "تحلیل"],
      pinned: false,
      uses: 0,
      createdAt: now - 2000,
      updatedAt: now - 2000,
      content: `متن زیر را برای **{{مخاطب}}** به شکل دقیق و بدون حاشیه خلاصه کن:

1. **چکیده در ۲ جمله**
2. **نکات کلیدی** (حداکثر ۵ مورد کوتاه)
3. **اقدام‌های پیشنهادی یا تصمیم‌ها**

متن:
{{متن}}`,
    },
    {
      id: uid(),
      title: "نگارش پیام یا ایمیل حرفه‌ای",
      desc: "تنظیم سریع ایمیل و پیام کاری با لحن و موضوع دلخواه",
      cat: "write",
      tags: ["ایمیل", "نگارش"],
      pinned: false,
      uses: 0,
      createdAt: now - 1000,
      updatedAt: now - 1000,
      content: `یک پیام حرفه‌ای دربارهٔ **{{موضوع}}** با لحن **{{لحن}}** بنویس.

نکات و جزئیاتی که حتماً باید در متن بیاید:
- {{نکات}}

در پایان، یک خط موضوع (Subject) کوتاه و واضح هم پیشنهاد بده.`,
    },
  ];
}

export const CAT_COLORS = {
  "b-vio": "var(--vio)", "b-blu": "var(--blu)", "b-cyn": "var(--cyn)",
  "b-grn": "var(--grn)", "b-amb": "var(--amb)", "b-ros": "var(--ros)",
};

export let DATA = { version: CURRENT_VERSION, categories: [], prompts: [], trash: [] };

const subscribers = new Set();
export function onDataChange(fn) { subscribers.add(fn); return () => subscribers.delete(fn); }

/* ── ذخیره ── */
export function save() {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(DATA));
  } catch (e) {
    console.error("save failed", e);
    try {
      localStorage.setItem(DATA_KEY + "_corrupted_" + Date.now(), localStorage.getItem(DATA_KEY) || "");
    } catch { /* بی‌خیال */ }
  }
}

/* ── مهاجرت ── */
function migrate(d) {
  if (!d || typeof d !== "object") d = {};
  if (!Array.isArray(d.categories)) d.categories = [];
  if (!Array.isArray(d.prompts)) d.prompts = [];
  if (!Array.isArray(d.trash)) d.trash = [];
  if (!d.categories.length) d.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
  d.version = CURRENT_VERSION;
  for (const p of d.prompts) {
    p.id ||= uid();
    p.title ||= "بدون عنوان";
    p.content ||= "";
    p.cat ||= "";
    p.tags ||= [];
    p.desc ||= "";
    p.pinned = !!p.pinned;
    p.createdAt ||= Date.now();
    p.updatedAt ||= p.createdAt;
  }
  for (const p of d.trash) {
    p.id ||= uid();
    p.deletedAt ||= Date.now();
    p.title ||= "بدون عنوان";
    p.content ||= "";
    p.tags ||= [];
    p.desc ||= "";
  }
  return d;
}

export function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(DATA_KEY);
    if (!raw) {
      const legacy = localStorage.getItem(LEGACY_DATA_KEY);
      if (legacy) {
        localStorage.setItem(DATA_KEY, legacy);
        raw = legacy;
      }
    }
  } catch { raw = null; }
  if (!raw) {
    DATA = migrate({ version: CURRENT_VERSION, categories: [], prompts: createDefaultPrompts(), trash: [] });
    save();
    return DATA;
  }
  try {
    DATA = migrate(JSON.parse(raw));
  } catch (e) {
    console.error("data corrupted", e);
    try { localStorage.setItem(DATA_KEY + "_corrupted_" + Date.now(), raw); } catch { /* noop */ }
    DATA = migrate({});
  }
  /* پاک‌سازی زباله‌دان قدیمی */
  const cutoff = Date.now() - TRASH_TTL;
  const before = DATA.trash.length;
  DATA.trash = DATA.trash.filter((p) => (p.deletedAt || 0) > cutoff);
  if (DATA.trash.length !== before) save();
  return DATA;
}

/* ── دروازهٔ تغییر: همهٔ CRUD از اینجا می‌گذرد ── */
export function commit(mutator) {
  mutator(DATA);
  for (const p of DATA.prompts) {
    if (!p.id) p.id = uid();
  }
  save();
  notify();
}

function notify() {
  subscribers.forEach((fn) => {
    try { fn(DATA); } catch (e) { console.error(e); }
  });
}

/* ── CRUD پرامپت ── */
export function upsertPrompt(p) {
  const now = Date.now();
  if (p.id) {
    const cur = DATA.prompts.find((x) => x.id === p.id);
    if (cur) {
      Object.assign(cur, p, { updatedAt: now });
      save();
      notify();
      return cur;
    }
  }
  const np = {
    id: p.id || uid(),
    title: p.title || "بدون عنوان",
    content: p.content || "",
    desc: p.desc || "",
    cat: p.cat || "",
    tags: Array.isArray(p.tags) ? [...p.tags] : [],
    pinned: !!p.pinned,
    createdAt: p.createdAt || now,
    updatedAt: now,
  };
  DATA.prompts.unshift(np);
  save();
  notify();
  return np;
}

export function getPrompt(id) {
  return DATA.prompts.find((x) => x.id === id) || null;
}

export function toTrash(id) {
  const idx = DATA.prompts.findIndex((x) => x.id === id);
  if (idx === -1) return null;
  const [p] = DATA.prompts.splice(idx, 1);
  p.deletedAt = Date.now();
  DATA.trash.unshift(p);
  save();
  notify();
  return p;
}

export function restoreFromTrash(id) {
  const idx = DATA.trash.findIndex((x) => x.id === id);
  if (idx === -1) return null;
  const [p] = DATA.trash.splice(idx, 1);
  delete p.deletedAt;
  p.updatedAt = Date.now();
  DATA.prompts.unshift(p);
  save();
  notify();
  return p;
}

export function purgeFromTrash(id) {
  DATA.trash = DATA.trash.filter((x) => x.id !== id);
  save();
  notify();
}

export function emptyTrash() {
  DATA.trash = [];
  save();
  notify();
}

export function restoreAllTrash() {
  const items = DATA.trash.splice(0);
  for (const p of items.reverse()) {
    delete p.deletedAt;
    p.updatedAt = Date.now();
    DATA.prompts.push(p);
  }
  save();
  notify();
  return items.length;
}

export function catById(id) {
  return DATA.categories.find((c) => c.id === id) || null;
}

export function countVars(p) {
  return extractVars(p.content).length;
}

/* ذخیرهٔ خام برای خروجی */
export function exportPayload() {
  return JSON.stringify(DATA, null, 1);
}
