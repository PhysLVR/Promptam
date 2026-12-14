/* ═══ اقدام‌های مشترک: کپی، ارسال به هوش مصنوعی ═══ */
import { extractVars, copyText } from "../core/utils.js";
import { AI_TARGETS } from "../core/prefs.js";
import { toast, toastWithUndo } from "../core/toast.js";
import { SFX } from "../core/sfx.js";
import { openVarModal } from "../editor/vars.js";
import { toTrash, restoreFromTrash } from "../core/store.js";

/* کپی با مدیریت متغیرها */
export function requestCopy(p, { silent = false } = {}) {
  if (!p) return;
  const vars = extractVars(p.content);
  if (vars.length) {
    openVarModal(p, vars);
    return;
  }
  doCopy(p.content, silent);
}

export async function doCopy(text, silent = false) {
  const ok = await copyText(text);
  if (ok) {
    SFX.play("copy");
    if (!silent) toast("کپی شد ✓");
  } else {
    toast("کپی ناموفق بود", "err");
    SFX.play("err");
  }
}

/* ارسال به سرویس هوش مصنوعی */
export function openInAI(p, targetOrId) {
  const target = typeof targetOrId === "string"
    ? AI_TARGETS.find((t) => t.id === targetOrId)
    : targetOrId;
  if (!p || !target) return;
  const vars = extractVars(p.content);
  if (vars.length) {
    openVarModal(p, vars, { aiTarget: target });
    return;
  }
  launchAI(p.content, target);
}

export function launchAI(text, targetOrId) {
  const target = typeof targetOrId === "string"
    ? AI_TARGETS.find((t) => t.id === targetOrId)
    : targetOrId;
  if (!target) return;
  const win = window.open("", "_blank");
  copyText(text).then((ok) => {
    if (!win) {
      if (ok) toast("کپی شد — سرویس در تب جدید باز نشد");
      else toast("کپی ناموفق بود", "err");
      try { window.open(target.url(text), "_blank"); } catch { /* noop */ }
      return;
    }
    if (ok && !target.noPrefill) {
      try { win.location.href = target.url(text); }
      catch { toast("کپی شد — صفحه مقصد باز نشد", "err"); }
    } else {
      toast(ok ? "کپی شد — در مقصد جای‌گذاری کن" : "کپی ناموفق بود", ok ? "ok" : "err");
      try { win.location.href = target.url(""); } catch { /* noop */ }
    }
  });
}

/* حذف با توست بازگردانی */
export function deleteWithUndo(id, { onDone } = {}) {
  const p = toTrash(id);
  if (!p) return;
  SFX.play("del");
  toastWithUndo("به زباله‌دان رفت", (undone) => {
    if (undone) {
      restoreFromTrash(id);
      SFX.play("undo");
      toast("بازگردانی شد ✓");
    }
    onDone && onDone(!!undone);
  });
}

/* منوی ارسال به هوش مصنوعی */
export function renderAiMenu(menuEl, onSelect) {
  menuEl.innerHTML = AI_TARGETS.map((t) => `
    <button type="button" class="ai-item" role="menuitem" data-ai="${t.id}">
      <b style="background:${t.color}">${t.abbr}</b>
      <span>${t.name}</span>
      ${t.noPrefill ? `<span class="ai-tag">کپی</span>` : `<span class="ai-tag">پیش‌پر</span>`}
    </button>`).join("");
  menuEl.onclick = (e) => {
    const btn = e.target.closest("[data-ai]");
    if (!btn) return;
    menuEl.hidden = true;
    onSelect && onSelect(btn.dataset.ai);
  };
}
