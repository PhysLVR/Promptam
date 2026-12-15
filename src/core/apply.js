/* ═══ اعمال ترجیحات روی سند ═══ */
import { PREFS, resolveTheme, savePrefs, ACCENT_DEFS, SKIN_DEFS } from "./prefs.js";
import { SFX } from "./sfx.js";
import { syncWallpaper, dispatchPalChange, invalidateCatalog } from "../features/wallpaper.js";

const ACCENT_LIGHT = {
  violet: ["#6a58e8", "#ffffff"],
  ocean:  ["#2c74d8", "#ffffff"],
  forest: ["#1b825e", "#ffffff"],
  sunset: ["#cf7c34", "#ffffff"],
  rose:   ["#cd4a6c", "#ffffff"],
  mono:   ["#343a46", "#f7f8fa"],
};
const ACCENT_DARK = {
  violet: ["#8b7cf6", "#ffffff"],
  ocean:  ["#5aa2f6", "#0c0d10"],
  forest: ["#5bc29a", "#0c0d10"],
  sunset: ["#ed9457", "#0c0d10"],
  rose:   ["#ee6d8d", "#ffffff"],
  mono:   ["#c4ccd9", "#0c0d10"],
};

export function applyPrefs() {
  const html = document.documentElement;
  const theme = resolveTheme();
  html.dataset.theme = theme;

  /* اسکین کاغذی به data-resolved نیاز دارد تا توکن‌های خودش فعال شود */
  html.dataset.skin = PREFS.skin;
  html.dataset.resolved = theme;
  html.dataset.accent = PREFS.accent;

  if (SKIN_DEFS[PREFS.skin]?.supportsAccent === false) {
    html.style.removeProperty("--acc");
    html.style.removeProperty("--acc-ink");
  } else {
    const pal = (theme === "light" ? ACCENT_LIGHT : ACCENT_DARK)[PREFS.accent] || ACCENT_DARK.violet;
    html.style.setProperty("--acc", pal[0]);
    html.style.setProperty("--acc-ink", pal[1]);
  }
  html.dataset.fs = PREFS.fs;
  html.dataset.density = PREFS.density;
  html.dataset.gutter = PREFS.gutter;
  html.dataset.motion = PREFS.motion;
  html.dataset.descCards = PREFS.descCards;
  html.dataset.cols = PREFS.cols === "auto" ? "" : PREFS.cols;
  if (!PREFS.cols || PREFS.cols === "auto") delete html.dataset.cols;

  html.dataset.bgType = PREFS.bgType;
  html.dataset.bg = PREFS.bgType === "pattern" ? PREFS.bg : "none";

  html.style.setProperty("--wall-dim", String((PREFS.wallDim ?? 35) / 100));
  html.style.setProperty("--wall-blur", String((PREFS.wallBlur ?? 6)) + "px");

  /* متا تم-کالر */
  const metas = document.querySelectorAll('meta[name="theme-color"]:not([media])');
  const color = getComputedStyle(html).getPropertyValue("--bg").trim() || "#0a0d14";
  metas.forEach((m) => m.setAttribute("content", color));
  const darkMeta = document.querySelector('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]');
  const lightMeta = document.querySelector('meta[name="theme-color"][media="(prefers-color-scheme: light)"]');
  if (darkMeta) darkMeta.setAttribute("content", color);
  if (lightMeta) lightMeta.setAttribute("content", color);

  /* صدا */
  SFX.setEnabled(PREFS.sound === "on");
  SFX.setVolume(PREFS.soundVol);
  SFX.setTheme(PREFS.soundTheme);

  /* والپیپر */
  syncWallpaper();
  dispatchPalChange();
  savePrefs();
}

/* ناظر تغییر پوستهٔ سیستم */
export function watchSystemTheme() {
  try {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const h = () => {
      if (PREFS.theme === "system") applyPrefs();
    };
    mq.addEventListener && mq.addEventListener("change", h);
  } catch { /* noop */ }
}
