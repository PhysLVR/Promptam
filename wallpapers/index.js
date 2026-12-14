/* ═══════════ کاتالوگ والپیپرها ═══════════
   static: تصاویر بهینهٔ WebP در wallpapers/static/
   live:   ماژول‌های canvas در wallpapers/live/
   custom: تصاویر شخصی کاربر در IndexedDB (حالت توسعه) */

import { allWalls } from "./idb.js";

const STATIC_DESKTOP = [
  {
    id: "aurora",
    title: "شفق — طبیعت",
    category: "nature",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/aurora--nature.webp",
    thumb: "./wallpapers/static/desktop/aurora--nature--thumb.webp",
  },
  {
    id: "ac-blackflag",
    title: "Black Flag — Dark",
    category: "game",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/assassinscreed-blackflagresynced--game--assassin+dark-01.png",
    thumb: "./wallpapers/static/desktop/assassinscreed-blackflagresynced--game--assassin+dark-01--thumb.webp",
  },
  {
    id: "ac-unity-dark-01",
    title: "Unity — Dark 01",
    category: "game",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/assassinscreed-unity--game--assassin+dark-01.png",
    thumb: "./wallpapers/static/desktop/assassinscreed-unity--game--assassin+dark-01--thumb.webp",
  },
  {
    id: "ac-unity-dark-02",
    title: "Unity — Dark 02",
    category: "game",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/assassinscreed-unity--game--assassin+dark-02.png",
    thumb: "./wallpapers/static/desktop/assassinscreed-unity--game--assassin+dark-02--thumb.webp",
  },
  {
    id: "cyberpunk-01",
    title: "Cyberpunk 2077 — Neon 01",
    category: "game",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-01.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-01--thumb.webp",
  },
  {
    id: "cyberpunk-02",
    title: "Cyberpunk 2077 — Neon 02",
    category: "game",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-02.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-02--thumb.webp",
  },
  {
    id: "cyberpunk-03",
    title: "Cyberpunk 2077 — Neon 03",
    category: "game",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-03.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-03--thumb.webp",
  },
  {
    id: "cyberpunk-04",
    title: "Cyberpunk 2077 — Neon 04",
    category: "game",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-04.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-04--thumb.webp",
  },
  {
    id: "cyberpunk-05",
    title: "Cyberpunk 2077 — Neon 05",
    category: "game",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-05.png",
    thumb: "./wallpapers/static/desktop/cyberpunk-2077--game--night+neon+city-05--thumb.webp",
  },
  {
    id: "got-samurai",
    title: "Ghost of Tsushima — Samurai",
    category: "game",
    platform: "desktop",
    type: "static",
    src: "./wallpapers/static/desktop/ghost-of-tsushima--game--nature+samurai+katana-01.png",
    thumb: "./wallpapers/static/desktop/ghost-of-tsushima--game--nature+samurai+katana-01--thumb.webp",
  },
];

const STATIC_MOBILE = [
  {
    id: "aurora",
    title: "شفق — طبیعت",
    category: "nature",
    platform: "mobile",
    type: "static",
    src: "./wallpapers/static/mobile/aurora--nature.webp",
    thumb: "./wallpapers/static/mobile/aurora--nature--thumb.webp",
  },
];

const LIVE_ITEMS = [
  { id: "koi-pond", title: "حوض کوی", category: "nature", platform: "both", type: "live", path: "./wallpapers/live/koi-pond.js" },
  { id: "particles", title: "ذرات", category: "abstract", platform: "both", type: "live", path: "./wallpapers/live/particles.js" },
  { id: "constellation", title: "صورت فلکی", category: "space", platform: "both", type: "live", path: "./wallpapers/live/constellation.js" },
  { id: "flow", title: "جریان", category: "abstract", platform: "both", type: "live", path: "./wallpapers/live/flow.js" },
  { id: "circuit", title: "مدار", category: "tech", platform: "both", type: "live", path: "./wallpapers/live/circuit.js" },
];

const moduleCache = new Map();

export async function loadLiveModule(path) {
  const url = new URL(path, document.baseURI).href;
  if (moduleCache.has(url)) return moduleCache.get(url);
  const mod = await import(/* @vite-ignore */ url);
  moduleCache.set(url, mod);
  return mod;
}

function platformOf(path) {
  if (path.includes("/static/desktop/")) return "desktop";
  if (path.includes("/static/mobile/")) return "mobile";
  return "both";
}

export async function loadWallCatalog() {
  let customs = [];
  try {
    const rows = await allWalls();
    customs = rows
      .filter((r) => r && r.id)
      .map((r) => {
        const blobUrl = r.blob instanceof Blob ? URL.createObjectURL(r.blob) : r.blobUrl || "";
        const thumbUrl = r.thumb instanceof Blob ? URL.createObjectURL(r.thumb) : r.thumbUrl || blobUrl;
        return {
          id: r.id,
          title: r.title || "شخصی",
          category: "custom",
          platform: r.platform || "both",
          type: "custom",
          src: blobUrl,
          thumb: thumbUrl,
          size: r.size || 0,
        };
      });
  } catch (e) {
    console.warn("custom walls unavailable", e);
  }

  const statics = [...STATIC_DESKTOP, ...STATIC_MOBILE].map((it) => ({
    ...it,
    platform: it.platform || platformOf(it.src || ""),
  }));

  return { items: [...statics, ...LIVE_ITEMS, ...customs] };
}
