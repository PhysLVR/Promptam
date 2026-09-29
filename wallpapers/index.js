/* ═══════════════ Wallpapers Catalog ═══════════════
   کاتالوگ والپیپرها — بدون وابستگی به Vite.
   
   - static: تصاویر آماده در wallpapers/static/
   - live: ماژول‌های canvas در wallpapers/live/ که dynamic import می‌شن
*/

/* ── والپیپرهای استاتیک — دسکتاپ ──
   فایل‌ها تو wallpapers/static/desktop/ */
const STATIC_DESKTOP = [
  {
    id: "ac-blackflag",
    title: "Black Flag — Dark",
    category: "game",
    type: "static",
    src: "./wallpapers/static/desktop/assassinscreed-blackflagresynced--game--assassin+dark-01.png",
    thumb: "./wallpapers/static/desktop/assassinscreed-blackflagresynced--game--assassin+dark-01.png",
  },
  {
    id: "ac-unity-dark-01",
    title: "Unity — Dark 01",
    category: "game",
    type: "static",
    src: "./wallpapers/static/desktop/assassinscreed-unity--game--assassin+dark-01.png",
    thumb: "./wallpapers/static/desktop/assassinscreed-unity--game--assassin+dark-01.png",
  },
  {
    id: "ac-unity-dark-02",
    title: "Unity — Dark 02",
    category: "game",
    type: "static",
    src: "./wallpapers/static/desktop/assassinscreed-unity--game--assassin+dark-02.png",
    thumb: "./wallpapers/static/desktop/assassinscreed-unity--game--assassin+dark-02.png",
  },
  {
    id: "cyberpunk-01",
    title: "Cyberpunk 2077 — Neon 01",
    category: "game",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-01.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-01.png",
  },
  {
    id: "cyberpunk-02",
    title: "Cyberpunk 2077 — Neon 02",
    category: "game",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-02.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-02.png",
  },
  {
    id: "cyberpunk-03",
    title: "Cyberpunk 2077 — Neon 03",
    category: "game",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-03.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-03.png",
  },
  {
    id: "cyberpunk-04",
    title: "Cyberpunk 2077 — Neon 04",
    category: "game",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-04.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-04.png",
  },
  {
    id: "cyberpunk-05",
    title: "Cyberpunk 2077 — Neon 05",
    category: "game",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-05.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-05.png",
  },
  {
    id: "got-samurai",
    title: "Ghost of Tsushima — Samurai",
    category: "game",
    type: "static",
    src: "./wallpapers/static/desktop/ghost-of-tsushima--game--nature+samurai+katana-01.png",
    thumb: "./wallpapers/static/desktop/ghost-of-tsushima--game--nature+samurai+katana-01.png",
  },
];

/* ── والپیپرهای استاتیک — موبایل ── */
const STATIC_MOBILE = [];

const LIVE_ITEMS = [
  { id: "circuit",       title: "مدار",      category: "tech",     path: "./live/circuit.js" },
  { id: "constellation", title: "صورت فلکی", category: "space",    path: "./live/constellation.js" },
  { id: "flow",          title: "جریان",     category: "abstract", path: "./live/flow.js" },
  { id: "koi-pond",      title: "حوض کوی",   category: "nature",   path: "./live/koi-pond.js" },
  { id: "particles",     title: "ذرات",      category: "abstract", path: "./live/particles.js" },
];

/* تشخیص پلتفرم از روی مسیر فایل.
   static/desktop/... → "desktop"
   static/mobile/...  → "mobile"
   هر چیز دیگه        → "both" */
function _platformFromPath(path) {
  const p = String(path || "").replace(/\\/g, "/");
  if (p.includes("/static/mobile/")) return "mobile";
  if (p.includes("/static/desktop/")) return "desktop";
  return "both";
}

export async function loadWallpaperCatalog() {
  /* پلتفرم بر اساس همون بریک‌پوینت سراسری اپ */
  const isMobile =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 760px)").matches;

  const items = isMobile ? [...STATIC_MOBILE] : [...STATIC_DESKTOP];

  /* live — eager resolve با try/catch تا یه ماژول خراب بقیه رو نکشه */
  await Promise.all(
    LIVE_ITEMS.map(async (live) => {
      try {
        const mod = await import(live.path);
        const resolved = mod.default || mod;
        if (resolved && typeof resolved.mount === "function") {
          items.push({
            id: live.id,
            title: live.title,
            category: live.category,
            type: "live",
            /* live همیشه هر دو — ریسپانسیو بودن با خود ماژوله */
            platform: "both",
            module: resolved,
          });
        } else {
          console.warn(
            `live wallpaper "${live.id}" has no mount() — skipped`
          );
        }
      } catch (e) {
        console.warn(`live wallpaper "${live.id}" failed to load:`, e);
      }
    })
  );

  return { items };
}