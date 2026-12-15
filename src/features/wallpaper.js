/* ═══ موتور والپیپر — لایه، پالت، اشاره‌گر، چرخهٔ عمر + نوار بارگذاری ═══
   شنونده‌ها فقط یک‌بار ثبت می‌شوند؛ هر سوئیچ unmount کامل بدون گلیچ. */
import { loadWallCatalog, loadLiveModule } from "../../wallpapers/index.js";
import { resolveTheme } from "../core/prefs.js";

let catalog = null;
let catalogPromise = null;
let layer = null;
let instance = null;          // { start, stop, resize, unmount, pal? }
let currentKey = "";          // "<bgType>:<id>"
let platform = "desktop";
let mountSeq = 0;

let progressEl = null;
let progressFill = null;
let progressHideTimer = 0;

const pointer = { x: 0, y: 0, inside: false, down: false };

function ensureWallProgress() {
  if (progressEl) return;
  progressEl = document.createElement("div");
  progressEl.id = "wallProgressBar";
  progressEl.className = "wall-progress";
  progressEl.setAttribute("aria-hidden", "true");
  progressFill = document.createElement("span");
  progressEl.appendChild(progressFill);
  document.body.appendChild(progressEl);
}

function setWallProgress(pct) {
  ensureWallProgress();
  clearTimeout(progressHideTimer);
  if (pct > 0 && pct < 100) {
    progressEl.classList.add("on");
    progressFill.style.width = pct + "%";
  } else if (pct >= 100) {
    progressEl.classList.add("on");
    progressFill.style.width = "100%";
    progressHideTimer = setTimeout(() => {
      progressEl.classList.remove("on");
      setTimeout(() => {
        if (!progressEl.classList.contains("on")) progressFill.style.width = "0%";
      }, 240);
    }, 220);
  } else {
    progressEl.classList.remove("on");
    progressFill.style.width = "0%";
  }
}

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
  mountSeq++;
  setWallProgress(0);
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
  const seq = ++mountSeq;
  setWallProgress(22);

  const c = await loadCatalog();
  if (seq !== mountSeq) return;

  const item = c.items.find((x) => x.id === id && (x.platform === "both" || x.platform === platform))
    || c.items.find((x) => x.id === id);
  if (!item) { clearWall(); return; }

  setWallProgress(48);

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

    const reveal = () => {
      if (seq !== mountSeq) return;
      setWallProgress(100);
      requestAnimationFrame(() => img.classList.add("on"));
    };

    if (img.complete) {
      reveal();
    } else {
      img.addEventListener("load", () => {
        if (img.decode) img.decode().then(reveal, reveal);
        else reveal();
      }, { once: true });
      img.addEventListener("error", () => {
        if (seq === mountSeq) setWallProgress(100);
      }, { once: true });
    }

    instance = {
      start() {}, stop() {}, resize() {}, unmount() { img.src = ""; },
    };
  } else {
    try {
      const mod = await loadLiveModule(item.path);
      if (seq !== mountSeq) return;
      setWallProgress(78);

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
      if (seq !== mountSeq) {
        try { inst.stop && inst.stop(); inst.unmount && inst.unmount(); } catch {}
        return;
      }
      instance = inst;
      inst.start && inst.start();

      /* صبر برای رندر ۲ فریم نخست بوم تا ظاهر شدن بدون گلیچ و نرم باشد */
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (seq !== mountSeq) return;
          layerEl.querySelectorAll("canvas").forEach((cv) => cv.classList.add("on"));
          setWallProgress(100);
        });
      });
    } catch (e) {
      console.error("wallpaper mount failed", e);
      if (seq === mountSeq) {
        layerEl.hidden = true;
        instance = null;
        setWallProgress(100);
      }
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
