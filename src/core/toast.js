/* ═══ توست‌ها — صفِ پُشته‌ایِ زنده و بدون هم‌پوشانی ═══ */
import { $, esc } from "./utils.js";
import { icon } from "./icons.js";

const ICONS = {
  ok: "check",
  err: "warn",
  warn: "warn",
  info: "info",
};

function ensureStack() {
  let stack = $("#toastStack");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "toastStack";
    stack.className = "toast-stack";
    stack.setAttribute("aria-live", "polite");
    document.body.appendChild(stack);
  }
  return stack;
}

function dismissToast(el) {
  if (!el || el.dataset.closing) return;
  el.dataset.closing = "1";
  el.classList.add("out");
  setTimeout(() => el.remove(), 220);
}

export function toast(msg, kind = "ok", dur = 2600) {
  const stack = ensureStack();
  while (stack.children.length >= 4) {
    stack.firstElementChild?.remove();
  }
  const el = document.createElement("div");
  const k = ICONS[kind] ? kind : "ok";
  el.className = `toast is-${k}`;
  el.setAttribute("role", "status");
  el.innerHTML = `
    <span class="toast-ic">${icon(ICONS[k])}</span>
    <span class="toast-txt">${esc(msg)}</span>
    <button type="button" class="toast-x" aria-label="بستن">${icon("x")}</button>`;
  el.querySelector(".toast-x").addEventListener("click", () => dismissToast(el));
  stack.appendChild(el);

  const timer = setTimeout(() => dismissToast(el), dur);
  el.addEventListener("pointerenter", () => clearTimeout(timer), { once: true });
  return el;
}

/* توست با بازگردانی */
export function toastWithUndo(msg, fn, dur = 5000) {
  const stack = ensureStack();
  const prev = stack.querySelector(".toast.undo");
  if (prev) prev.remove();

  const el = document.createElement("div");
  el.className = "toast undo is-warn";
  el.setAttribute("role", "status");
  el.style.setProperty("--undo-dur", dur + "ms");
  el.innerHTML = `
    <span class="toast-ic">${icon("trash")}</span>
    <span class="toast-txt">${esc(msg)}</span>
    <button type="button" class="toast-undo-btn">بازگردانی</button>
    <span class="undo-progress"></span>`;

  let settled = false;
  const finish = (undone) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    dismissToast(el);
    try { fn && fn(undone); } catch (e) { console.error(e); }
  };

  el.querySelector(".toast-undo-btn").addEventListener("click", () => finish(true));
  const timer = setTimeout(() => finish(false), dur);
  stack.appendChild(el);
  return el;
}

export function initToastUndo() {
  ensureStack();
}
