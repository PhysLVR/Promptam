import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import fs from "node:fs";
import path from "node:path";

function copyStaticAssets() {
  return {
    name: "copy-promptam-static-assets",
    closeBundle() {
      const root = process.cwd();
      const dist = path.join(root, "dist");
      if (!fs.existsSync(dist)) return;

      for (const file of ["library.json", "manifest.json"]) {
        const src = path.join(root, file);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dist, file));
      }
      for (const dir of ["icons", "wallpapers"]) {
        const src = path.join(root, dir);
        if (fs.existsSync(src)) {
          fs.cpSync(src, path.join(dist, dir), { recursive: true });
        }
      }
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE || "/Promptam/",
  server: {
    host: true,
    port: 3000,
    allowedHosts: true,
  },
  plugins: [
    VitePWA({
      registerType: "prompt",     // کاربر تأیید کنه برای آپدیت (مثل الان)
      injectRegister: false,      // خودت register می‌کنی (app.js داریش)
      strategies: "generateSW",
      srcDir: ".",
      filename: "sw.js",
      manifest: false,            // manifest خودت تو public/ هست
      workbox: {
        cacheId: "promptam",
        globPatterns: [
          "**/*.{js,css,html,ico,png,svg,woff2,json}"
        ],
        globIgnores: [
          "**/wallpapers/**",     // والپیپرها lazy load می‌شن
          "**/sw.js",
          "**/manifest.json"
        ],
        navigateFallback: "/Promptam/index.html",
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "promptam-cdn-fonts",
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "promptam-google-fonts-css" },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "promptam-google-fonts-woff",
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,              // تو dev، SW فعال نباشه
      },
    }),
    copyStaticAssets(),
  ],
  publicDir: "public",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});