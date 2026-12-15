/* ═══ زیرساخت دیالوگ‌ها — قفل اسکرول، فوکوس، uiConfirm/uiChoice ═══ */
import { $, $$, esc } from "./utils.js";
import { icon } from "./icons.js";
import { SFX } from "./sfx.js";

const stack = [];
let prevFocus = null;

export function lockScroll(on) {
  document.documentElement.classList.toggle("has-overlay", on);
  document.body.classList.toggle("kb-lock", on);
}

export function openBackdrop(back) {
  if (!back) return;
  if (!back.hidden) return;
  back.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => back.classList.add("on")));
  document.body.classList.add("has-overlay");
  document.documentElement.classList.add("has-overlay");
  lockScroll(true);
}

export function closeBackdrop(back, after = 400) {
  if (!back || back.hidden) return;
  back.classList.remove("on");
  setTimeout(() => {
    back.hidden = true;
    if (!$$(".oback:not([hidden])").length) {
      document.body.classList.remove("has-overlay");
      document.documentElement.classList.remove("has-overlay");
      lockScroll(false);
    }
  }, after);
}

export function pushOverlay(el, onClose) {
  if (!stack.some((x) => x.el === el)) {
    prevFocus = document.activeElement;
    stack.push({ el, onClose });
  }
}

export function popOverlay(el, runCallback = false) {
  const idx = stack.findIndex((x) => x.el === el);
  if (idx !== -1) {
    const [ov] = stack.splice(idx, 1);
    if (runCallback && ov.onClose) {
      try { ov.onClose(false); } catch (e) { console.error(e); }
    }
  }
  if (!stack.length) {
    try { prevFocus && prevFocus.focus && prevFocus.focus(); } catch { /* noop */ }
    prevFocus = null;
  }
}

/* فوکوس تله‌ای داخل یک روکش */
function trapFocus(back, e) {
  const els = $$('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select, [tabindex]:not([tabindex="-1"])', back)
    .filter((el) => el.offsetParent !== null);
  if (!els.length) return;
  const first = els[0];
  const last = els[els.length - 1];
  if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
  else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
}

export function initDialogInfra() {
  document.addEventListener("keydown", (e) => {
    if (!stack.length) return;
    const top = stack[stack.length - 1];
    if (!top.el || top.el.hidden || top.el.closest("[hidden]")) return;
    if (e.key === "Tab") {
      trapFocus(top.el, e);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      const i = stack.findIndex((x) => x === top);
      if (i !== -1) stack.splice(i, 1);
      try { top.onClose && top.onClose(true); } catch (err) { console.error(err); }
      if (!stack.length) {
        try { prevFocus && prevFocus.focus && prevFocus.focus(); } catch { /* noop */ }
        prevFocus = null;
      }
    }
  }, true);
}

/* ── وضعیت واحد برای دیالوگ عمومی (uiConfirm و uiChoice) ── */
let dlgState = null; // { resolve, mode: "confirm" | "choice", withField: boolean }

function resolveDialog(val) {
  const back = $("#dialogBack");
  popOverlay(back, false);
  closeBackdrop(back);
  const st = dlgState;
  dlgState = null;
  if (st && st.resolve) st.resolve(val);
}

/* ── انتخاب چندگزینه‌ای ── */
export function uiChoice({ title, msg, options }) {
  return new Promise((resolve) => {
    const back = $("#dialogBack");
    if (!back) { resolve("cancel"); return; }
    if (dlgState) resolveDialog("cancel");
    dlgState = { resolve, mode: "choice", withField: false };

    const hic = $("#dialogIcon");
    hic.className = "dialog-hic";
    hic.innerHTML = icon("help");
    $("#dialogTitle").textContent = title;
    $("#dialogMsg").textContent = msg || "";
    $("#dialogFieldWrap").hidden = true;
    $("#dialogX").hidden = false;

    const ok = $("#dialogOk");
    const cancel = $("#dialogCancel");
    ok.className = "btn g";
    ok.innerHTML = icon("check") + esc(options?.[0]?.label || "تأیید");
    cancel.textContent = options?.[1]?.label || "انصراف";

    openBackdrop(back);
    pushOverlay(back, () => resolveDialog("cancel"));
    setTimeout(() => ok.focus(), 60);
  });
}

/* ── تأیید عمومی ── */
export function uiConfirm({ title, msg, okText = "تأیید", danger = false, withField = null, okIcon = "check" }) {
  return new Promise((resolve) => {
    const back = $("#dialogBack");
    if (!back) { resolve(withField !== null ? null : false); return; }
    if (dlgState) resolveDialog(dlgState.withField ? null : false);
    dlgState = { resolve, mode: "confirm", withField: withField !== null };

    const hic = $("#dialogIcon");
    hic.className = "dialog-hic" + (danger ? " is-danger" : "");
    hic.innerHTML = icon(danger ? "warn" : "info");

    $("#dialogTitle").textContent = title;
    $("#dialogMsg").textContent = msg || "";
    const ok = $("#dialogOk");
    ok.innerHTML = icon(okIcon) + esc(okText);
    ok.className = "btn " + (danger ? "dgr" : "g");
    $("#dialogCancel").textContent = "انصراف";

    const wrap = $("#dialogFieldWrap");
    const field = $("#dialogField");
    if (withField !== null) {
      wrap.hidden = false;
      $("#dialogFieldLabel").textContent = withField.label || "مقدار";
      field.value = withField.value || "";
      field.placeholder = withField.placeholder || "";
    } else {
      wrap.hidden = true;
    }
    $("#dialogX").hidden = false;

    openBackdrop(back);
    pushOverlay(back, () => resolveDialog(withField !== null ? null : false));
    setTimeout(() => { (withField !== null ? field : ok).focus(); }, 60);
  });
}

export function initDialogUI() {
  const back = $("#dialogBack");
  const cancelCurrent = () => {
    if (!dlgState) return;
    if (dlgState.mode === "choice") resolveDialog("cancel");
    else resolveDialog(dlgState.withField ? null : false);
  };

  back.addEventListener("click", (e) => {
    if (e.target === back) cancelCurrent();
  });
  $("#dialogX").addEventListener("click", cancelCurrent);
  $("#dialogCancel").addEventListener("click", () => {
    SFX.play("tick");
    cancelCurrent();
  });
  $("#dialogOk").addEventListener("click", () => {
    if (!dlgState) return;
    SFX.play("tick");
    if (dlgState.mode === "choice") {
      resolveDialog("ok");
      return;
    }
    if (dlgState.withField) {
      const field = $("#dialogField");
      const val = field.value.trim();
      if (!val) {
        field.parentElement.classList.add("field-error");
        setTimeout(() => field.parentElement.classList.remove("field-error"), 700);
        return;
      }
      resolveDialog(val);
    } else {
      resolveDialog(true);
    }
  });
  $("#dialogField").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); $("#dialogOk").click(); }
  });
}
