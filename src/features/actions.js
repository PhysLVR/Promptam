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

const AI_ICON_BASE = `${import.meta.env?.BASE_URL || "/Promptam/"}icons/ai/`;
const AI_LOGOS = {
  chatgpt:    { logo: `${AI_ICON_BASE}chatgpt.png`,    mono: true },
  claude:     { logo: `${AI_ICON_BASE}claude.png`,     mono: false },
  perplexity: { logo: `${AI_ICON_BASE}perplexity.png`, mono: true },
  grok:       { logo: `${AI_ICON_BASE}grok.png`,       mono: true },
  gemini:     { logo: `${AI_ICON_BASE}gemini.png`,     mono: false },
  deepseek:   { logo: `${AI_ICON_BASE}deepseek.png`,   mono: false },
  copilot:    { logo: `${AI_ICON_BASE}copilot.png`,    mono: false },
  qwen:       { logo: `${AI_ICON_BASE}qwen.png`,       mono: false },
};

/* نشانک لوگو یا حروف اختصاری سرویس هوش مصنوعی */
export function aiBadgeHtml(t) {
  if (!t) return "";
  const info = AI_LOGOS[t.id];
  if (info?.logo) {
    return `<span class="ai-ico${info.mono ? " mono" : ""}" style="--ai-c:${t.color}" aria-hidden="true"><img src="${info.logo}" alt="" loading="lazy" decoding="async" /></span>`;
  }
  return `<span class="ai-ico fallback" style="--ai-c:${t.color}" aria-hidden="true">${t.abbr}</span>`;
}

/* منوی ارسال به هوش مصنوعی */
export function renderAiMenu(menuEl, onSelect) {
  menuEl.innerHTML = AI_TARGETS.map((t, i) => `
    <button type="button" class="ai-item" role="menuitem" data-ai="${t.id}" style="--ai-c:${t.color};--i:${i}">
      ${aiBadgeHtml(t)}
      <span class="ai-name">${t.name}</span>
      ${t.noPrefill ? `<span class="ai-tag">کپی</span>` : `<span class="ai-tag prefill">پیش‌پر</span>`}
    </button>`).join("");
  menuEl.onclick = (e) => {
    const btn = e.target.closest("[data-ai]");
    if (!btn) return;
    menuEl.hidden = true;
    onSelect && onSelect(btn.dataset.ai);
  };
}
