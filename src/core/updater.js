/* ═══ سیستم به‌روزرسانی PWA — بررسی خودکار و دستی + نصب امن ═══ */

const LAST_CHECK_KEY = "promptam_upd_last_check";
const AUTO_CHECK_INTERVAL = 60 * 60 * 1000; // ۱ ساعت
const VISIBILITY_COOLDOWN = 30 * 60 * 1000; // ۳۰ دقیقه

let reg = null;
let waitingSW = null;
let status = "idle"; // idle | checking | downloading | ready | up-to-date | offline | unsupported | error
let lastChecked = Number(localStorage.getItem(LAST_CHECK_KEY) || localStorage.getItem("pm_upd_last_check") || 0);
let refreshing = false;
let initialized = false;
const listeners = new Set();

function notify() {
  const snap = getUpdateState();
  window.__swUpdateReady = snap.status === "ready";
  listeners.forEach((fn) => {
    try { fn(snap); } catch (e) { console.error(e); }
  });
}

function setStatus(next) {
  if (status === next) return;
  status = next;
  notify();
}

function saveLastChecked() {
  lastChecked = Date.now();
  try { localStorage.setItem(LAST_CHECK_KEY, String(lastChecked)); } catch { /* noop */ }
}

function backupBeforeReload() {
  try {
    const data = localStorage.getItem("promptam_vault") || localStorage.getItem("promptManager_public_v1");
    if (data) localStorage.setItem("promptam_vault_autobackup", data);
  } catch { /* noop */ }
}

function showToast(msg, kind = "info") {
  import("./toast.js").then(({ toast }) => toast(msg, kind)).catch(() => {});
}

function attachInstalling(sw, { manual = false } = {}) {
  if (!sw) return;
  setStatus("downloading");
  sw.addEventListener("statechange", () => {
    if (sw.state === "installed") {
      if (navigator.serviceWorker.controller) {
        waitingSW = sw;
        setStatus("ready");
        showToast("نسخهٔ جدید پرامپتـام آمادهٔ نصب است", "info");
      } else {
        setStatus("up-to-date");
        if (manual) showToast("برنامه برای استفادهٔ آفلاین آماده شد", "ok");
      }
    } else if (sw.state === "redundant" && status === "downloading") {
      setStatus("error");
      if (manual) showToast("نصب نسخهٔ جدید ناموفق بود", "err");
    }
  });
}

export function getUpdateState() {
  return {
    status,
    lastChecked,
    ready: status === "ready",
    checking: status === "checking" || status === "downloading",
  };
}

export function onUpdateChange(fn) {
  listeners.add(fn);
  try { fn(getUpdateState()); } catch { /* noop */ }
  return () => listeners.delete(fn);
}

export async function checkForUpdate({ manual = false } = {}) {
  if (!navigator.onLine) {
    setStatus("offline");
    if (manual) showToast("اتصال اینترنت برقرار نیست", "warn");
    return getUpdateState();
  }
  if (!("serviceWorker" in navigator)) {
    setStatus("unsupported");
    if (manual) showToast("مرورگر از به‌روزرسانی خودکار پشتیبانی نمی‌کند", "warn");
    return getUpdateState();
  }

  try {
    if (!reg) {
      reg = await navigator.serviceWorker.getRegistration();
    }
    if (!reg) {
      setStatus("unsupported");
      if (manual) showToast("سرویس‌ورکر در این حالت فعال نیست", "info");
      return getUpdateState();
    }

    if (reg.waiting && navigator.serviceWorker.controller) {
      waitingSW = reg.waiting;
      setStatus("ready");
      if (manual) showToast("نسخهٔ جدید آمادهٔ نصب است", "info");
      return getUpdateState();
    }

    setStatus("checking");
    await reg.update();
    saveLastChecked();

    if (reg.waiting && navigator.serviceWorker.controller) {
      waitingSW = reg.waiting;
      setStatus("ready");
      if (manual) showToast("نسخهٔ جدید آمادهٔ نصب است", "info");
    } else if (reg.installing) {
      attachInstalling(reg.installing, { manual });
    } else {
      setStatus("up-to-date");
      if (manual) showToast("برنامه به‌روز است", "ok");
    }
  } catch (err) {
    console.warn("Update check failed:", err);
    setStatus("error");
    if (manual) showToast("خطا در بررسی به‌روزرسانی", "err");
  }
  return getUpdateState();
}

export async function applyUpdate() {
  const sw = waitingSW || reg?.waiting;
  if (!sw) {
    return checkForUpdate({ manual: true });
  }
  setStatus("downloading");
  backupBeforeReload();

  const fallback = setTimeout(() => {
    if (!refreshing) {
      refreshing = true;
      location.reload();
    }
  }, 2500);

  try {
    sw.postMessage({ type: "SKIP_WAITING" });
  } catch {
    clearTimeout(fallback);
    location.reload();
  }
}

export function initUpdater() {
  if (initialized) return;
  initialized = true;

  if (!("serviceWorker" in navigator)) {
    setStatus("unsupported");
    return;
  }

  const swBase = location.pathname.startsWith("/Promptam") ? "/Promptam/" : "./";
  navigator.serviceWorker.register(swBase + "sw.js", { scope: swBase }).then((registration) => {
    reg = registration;
    saveLastChecked();

    if (reg.waiting && navigator.serviceWorker.controller) {
      waitingSW = reg.waiting;
      setStatus("ready");
    }

    reg.addEventListener("updatefound", () => {
      if (reg.installing) attachInstalling(reg.installing);
    });
  }).catch(() => {
    setStatus("unsupported");
  });

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    backupBeforeReload();
    location.reload();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      if (Date.now() - lastChecked > VISIBILITY_COOLDOWN && status !== "ready") {
        checkForUpdate({ manual: false });
      }
    }
  });

  setInterval(() => {
    if (navigator.onLine && document.visibilityState === "visible" && status !== "ready") {
      checkForUpdate({ manual: false });
    }
  }, AUTO_CHECK_INTERVAL);
}
