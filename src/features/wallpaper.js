/* ═══ موتور والپیپر — لایه، پالت، اشاره‌گر، چرخهٔ عمر ═══
   شنونده‌ها فقط یک‌بار ثبت می‌شوند؛ هر سوئیچ unmount کامل. */
import { loadWallCatalog, loadLiveModule } from "../../wallpapers/index.js";
import { resolveTheme } from "../core/prefs.js";

let catalog = null;
let catalogPromise = null;
let layer = null;
let instance = null;          // { start, stop, resize, unmount, pal? }
let currentKey = "";          // "<bgType>:<id>"
let platform = "desktop";

const pointer = { x: 0, y: 0, inside: false, down: false };

/* ── پالت از CSS اپ ── */
function readWallPal() {
  const cs = getComputedStyle(document.documentElement);
  const get = (n) => cs.getPropertyValue(n).trim() || "#888";
  const light = resolveTheme() === "light";
  return {
    light,
    bg: get("--bg"),
    deep: get("--deep"),
    card: get("--card"),
    txt: get("--txt"),
    mut: get("--mut"),
    dim: get("--dim"),
    acc: get("--acc"),
    vio: get("--vio"),
    blu: get("--blu"),
    cyn: get("--cyn"),
    grn: get("--grn"),
    amb: get("--amb"),
    ros: get("--ros"),
  };
}

export function ensureWallLayer() {
  if (layer) return layer;
  layer = document.createElement("div");
  layer.id = "wallpaperLayer";
  layer.hidden = true;
  document.body.prepend(layer);
  return layer;
}

export function clearWall() {
  if (instance) {
    try { instance.stop(); instance.unmount(); } catch (e) { console.warn(e); }
    instance = null;
  }
  if (layer) { layer.innerHTML = ""; layer.hidden = true; }
  delete document.documentElement.dataset.wall;
  currentKey = "";
}

export async function loadCatalog() {
  if (catalog) return catalog;
  if (!catalogPromise) {
    catalogPromise = loadWallCatalog().then((c) => { catalog = c; return c; });
  }
  return catalogPromise;
}

export function invalidateCatalog() {
  catalog = null;
  catalogPromise = null;
}

export async function applyWallpaper(id) {
  const c = await loadCatalog();
  const item = c.items.find((x) => x.id === id && (x.platform === "both" || x.platform === platform))
    || c.items.find((x) => x.id === id);
  if (!item) { clearWall(); return; }
  if (instance) {
    try { instance.stop && instance.stop(); instance.unmount && instance.unmount(); } catch (e) { console.warn(e); }
    instance = null;
  }
  const layerEl = ensureWallLayer();
  layerEl.innerHTML = "";
  layerEl.hidden = false;
  document.documentElement.dataset.wall = item.type;
  const pal = readWallPal();
  const RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (item.type === "static" || item.type === "custom") {
    const img = new Image();
    img.decoding = "async";
    img.src = item.src;
    layerEl.appendChild(img);
    img.addEventListener("load", () => img.classList.add("on"));
    if (img.complete) img.classList.add("on");
    instance = {
      start() {}, stop() {}, resize() {}, unmount() { img.src = ""; },
    };
  } else {
    try {
      const mod = await loadLiveModule(item.path);
      const mount = mod.default?.mount || mod.mount;
      if (!mount) throw new Error("no mount");
      const ctx = {
        pal,
        pointer,
        theme: resolveTheme(),
        RM,
        platform,
        on: () => {},
      };
      const inst = mount(layerEl, ctx);
      instance = inst;
      inst.start && inst.start();
    } catch (e) {
      console.error("wallpaper mount failed", e);
      layerEl.hidden = true;
      instance = null;
    }
  }
}

/* اعمال از ترجیحات — با ضد دوباره‌کاری */
export function syncWallpaper() {
  const gp = window.__PREFS;
  const prefs = typeof gp === "function" ? gp() : gp;
  if (!prefs) return;
  const t = prefs.bgType;
  const id = prefs.wall || "";
  const key = `${t}:${id}`;
  if (key === currentKey) return;
  currentKey = key;
  if (t === "static" || t === "live") {
    if (id) applyWallpaper(id);
    else clearWall();
  } else {
    clearWall();
  }
}

/* ── شنونده‌های سراسری — یک‌بار ── */
let inited = false;
export function initWallEngine(getPrefs) {
  if (inited) return;
  inited = true;
  if (getPrefs) window.__PREFS = getPrefs;

  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.inside = true;
  }, { passive: true });
  window.addEventListener("pointerdown", (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY;
    pointer.inside = true; pointer.down = true;
  }, { passive: true });
  window.addEventListener("pointerup", () => { pointer.down = false; }, { passive: true });
  window.addEventListener("pointerleave", () => { pointer.inside = false; });

  document.addEventListener("visibilitychange", () => {
    if (!instance) return;
    if (document.hidden) instance.stop && instance.stop();
    else instance.start && instance.start();
  });

  /* پلتفرم برای کاتالوگ */
  const setPlatform = () => {
    platform = window.innerWidth <= 760 ? "mobile" : "desktop";
    document.documentElement.dataset.platform = platform;
  };
  setPlatform();
  window.addEventListener("resize", debouncePlatform(() => {
    const before = platform;
    setPlatform();
    if (before !== platform) { invalidateCatalog(); catalog = null; catalogPromise = null; }
  }, 150));

  window.addEventListener("wallpal", () => {
    const pal = readWallPal();
    try { instance && instance.pal && instance.pal(pal); } catch { /* noop */ }
  });
}

function debouncePlatform(fn, ms) {
  let t = 0;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/* رویداد پالت → والپیپرهای زنده */
export function dispatchPalChange() {
  window.dispatchEvent(new Event("wallpal"));
}
