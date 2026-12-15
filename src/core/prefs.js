/* ═══ ترجیحات کاربر — با مهاجرت از کلید نسخهٔ قبل ═══ */

export const PREF_KEY = "promptam_prefs";
const LEGACY_PREF_KEY = "promptManagerPrefs_public_v1";

/* اسکین‌های v1 → v2 */
const SKIN_MAP = {
  studio: "studio", minimal: "studio", glass: "glass", mono: "mono", paper: "paper",
  default: "studio", sharp: "studio", soft: "studio", brutalist: "studio",
  terminal: "mono", editorial: "paper",
};
const ACCENT_MAP = {
  "crt-green": "forest", "crt-amber": "sunset", "crt-cyan": "ocean",
  "crt-white": "mono", "crt-magenta": "rose",
};
const SOUND_MAP = { watch: "soft", bell: "crystal", deep: "soft" };

export const PREF_DEFAULTS = {
  /* ظاهر */
  skin: "studio",             // studio | glass | mono | paper
  theme: "dark",              // dark | light | system
  accent: "violet",           // violet | ocean | forest | sunset | rose | mono
  bgType: "none",             // none | pattern | static | live
  bg: "aurora",               // aurora | mesh | grid | dots | stripes
  wall: "",                   // شناسهٔ والپیپر
  wallDim: 35,                // 0–80 درصد
  wallBlur: 6,                // 0–20 پیکسل
  fs: "medium",               // small | medium | large
  density: "cozy",            // cozy | compact
  cols: "auto",               // auto | 2 | 3 | 4 | 5
  descCards: "on",            // on | off
  motion: "auto",             // auto | reduced | full
  /* ویرایشگر */
  editorMode: "rich",         // rich | code
  edFs: "medium",             // small | medium | large
  gutter: "on",
  autoDir: "on",
  confirmDel: "on",
  clickAction: "preview",     // preview | copy
  defaultCat: "",
  /* صدا */
  sound: "on",
  soundTheme: "soft",         // soft | crystal | wood | digital
  soundVol: 60,
  /* رفتار */
  sort: "updated",            // updated | created | title | uses
  sortDir: "desc",
  aiDefault: "chatgpt",
  /* کتابخانه */
  libMode: "daily",
  libOffset: 0,
  /* سیستم */
  devMode: "off",
  varHintSeen: false,
  chlogSeen: "",
  iosHintDismissed: false,
};

export let PREFS = { ...PREF_DEFAULTS };

export function loadPrefs() {
  let raw = {};
  try {
    let stored = localStorage.getItem(PREF_KEY);
    if (!stored) {
      const legacy = localStorage.getItem(LEGACY_PREF_KEY);
      if (legacy) {
        localStorage.setItem(PREF_KEY, legacy);
        stored = legacy;
      }
    }
    raw = JSON.parse(stored || "{}");
  } catch { raw = {}; }
  const merged = { ...PREF_DEFAULTS };
  for (const [k, v] of Object.entries(raw)) {
    if (k in PREF_DEFAULTS && v !== null && v !== undefined) merged[k] = v;
  }
  /* مهاجرت */
  merged.skin = SKIN_MAP[merged.skin] || "studio";
  merged.accent = ACCENT_MAP[merged.accent] || merged.accent;
  if (!["violet", "ocean", "forest", "sunset", "rose", "mono"].includes(merged.accent)) merged.accent = "violet";
  merged.soundTheme = SOUND_MAP[merged.soundTheme] || merged.soundTheme;
  if (!["soft", "crystal", "wood", "digital"].includes(merged.soundTheme)) merged.soundTheme = "soft";
  if (!["dark", "light", "system"].includes(merged.theme)) merged.theme = "dark";
  if (!["none", "pattern", "static", "live"].includes(merged.bgType)) merged.bgType = "none";
  if (!(import.meta.env && import.meta.env.DEV)) merged.devMode = "off";
  PREFS = merged;
  return PREFS;
}

export function savePrefs() {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(PREFS)); } catch { /* noop */ }
}

export function setPref(key, val) {
  if (!(key in PREF_DEFAULTS)) return;
  PREFS[key] = val;
  savePrefs();
}

/* پوستهٔ مؤثر (با توجه به system) */
export function resolveTheme() {
  if (PREFS.theme !== "system") return PREFS.theme;
  try {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export const SKIN_DEFS = {
  studio: { label: "استودیو", hint: "ظریف، زنده و هماهنگ با رنگ تأکید", themes: ["dark", "light", "system"], supportsAccent: true },
  glass:  { label: "شیشه‌ای", hint: "شفاف با بلر نرم و رنگ تأکید", themes: ["dark", "light", "system"], supportsAccent: true },
  mono:   { label: "تک‌رنگ", hint: "خاکستری خالص، بدون رنگ تأکید", themes: ["dark", "light", "system"], supportsAccent: false },
  paper:  { label: "کاغذی", hint: "گرم و سریف، حس کاغذ و جوهر", themes: ["dark", "light", "system"], supportsAccent: true },
};

export const ACCENT_DEFS = {
  violet: { label: "بنفش", sw: "#8b7cf6" },
  ocean:  { label: "اقیانوس", sw: "#5aa2f6" },
  forest: { label: "جنگل", sw: "#46c594" },
  sunset: { label: "غروب", sw: "#ed9457" },
  rose:   { label: "گلگون", sw: "#ee6d8d" },
  mono:   { label: "بی‌رنگ", sw: "#98a1b3" },
};

export const AI_TARGETS = [
  { id: "chatgpt", name: "ChatGPT", abbr: "G", color: "#10a37f", url: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}` },
  { id: "claude", name: "Claude", abbr: "Cl", color: "#d97757", url: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}` },
  { id: "perplexity", name: "Perplexity", abbr: "P", color: "#20808d", url: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}` },
  { id: "grok", name: "Grok", abbr: "X", color: "#1f2937", url: (q) => `https://grok.com/?q=${encodeURIComponent(q)}` },
  { id: "gemini", name: "Gemini", abbr: "Ge", color: "#4285f4", noPrefill: true, url: () => "https://gemini.google.com/app" },
  { id: "deepseek", name: "DeepSeek", abbr: "D", color: "#4d6bfe", noPrefill: true, url: () => "https://chat.deepseek.com/" },
  { id: "copilot", name: "Copilot", abbr: "Co", color: "#0a7cd6", noPrefill: true, url: () => "https://copilot.microsoft.com/" },
  { id: "qwen", name: "Qwen", abbr: "Q", color: "#615ced", noPrefill: true, url: () => "https://chat.qwen.ai/" },
  { id: "mistral", name: "Le Chat", abbr: "M", color: "#fa520f", noPrefill: true, url: () => "https://chat.mistral.ai/chat" },
];
