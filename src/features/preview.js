/* ═══ کشوی پیش‌نمایش ═══ */
import { $, esc, extractVars, relTime, faNum } from "../core/utils.js";
import { getPrompt, catById, CAT_COLORS } from "../core/store.js";
import { openBackdrop, closeBackdrop, pushOverlay, popOverlay } from "../core/dialogs.js";
import { icon } from "../core/icons.js";
import { requestCopy, openInAI, renderAiMenu } from "./actions.js";
import { PREFS } from "../core/prefs.js";
import { SFX } from "../core/sfx.js";
import { mdToHtml } from "../editor/markdown.js";

let currentId = null;

export function openPreview(id) {
  const p = getPrompt(id);
  if (!p) return;
  currentId = id;
  const back = $("#pvBack");
  $("#pvTitle").textContent = p.title;
  const c = catById(p.cat);
  const nvars = extractVars(p.content).length;
  $("#pvMeta").innerHTML = `
    ${c ? `<span class="cdot" style="background:${CAT_COLORS[c.color] || "var(--acc)"}"></span><span>${esc(c.name)}</span>` : ""}
    <span>·</span><span>${relTime(p.updatedAt)}</span>
    ${nvars ? `<span>·</span><span>${faNum(nvars)} متغیر</span>` : ""}
    ${p.pinned ? `<span class="pv-pin-tag"><i aria-hidden="true"></i>سنجاق‌شده</span>` : ""}`;
  const desc = $("#pvDesc");
  if (p.desc) { desc.hidden = false; desc.textContent = p.desc; }
  else desc.hidden = true;
  $("#pvBody").innerHTML = mdToHtml(p.content);
  $("#pvBody").dir = detectPvDir(p.content);

  const menu = $("#pvAiMenu");
  menu.hidden = true;
  renderAiMenu(menu, (tid) => {
    import("../core/prefs.js").then(({ AI_TARGETS }) => {
      openInAI(p, AI_TARGETS.find((t) => t.id === tid));
      closePreview();
    });
  });

  $("#pvEdit").onclick = () => { closePreview(); setTimeout(() => import("../editor/editor.js").then(({ openEditor }) => openEditor(id)), 180); };
  $("#pvCopy").onclick = () => { requestCopy(p); closePreview(); };
  $("#pvOpenInAI").onclick = () => {
    menu.hidden = !menu.hidden;
    if (!menu.hidden) SFX.play("tick");
  };

  openBackdrop(back);
  pushOverlay(back, closePreviewNow);
}

function detectPvDir(s) {
  const t = String(s ?? "");
  const f = t.search(/[\u0590-\u08FF]/);
  const l = t.search(/[A-Za-z]/);
  if (f === -1) return l === -1 ? "rtl" : "ltr";
  if (l === -1) return "rtl";
  return f < l ? "rtl" : "ltr";
}

export function closePreviewNow() {
  closeBackdrop($("#pvBack"), 380);
  const menu = $("#pvAiMenu");
  if (menu) menu.hidden = true;
}
export function closePreview() {
  popOverlay($("#pvBack"), false);
  closePreviewNow();
}

export function initPreview() {
  $("#pvClose").addEventListener("click", closePreview);
  $("#pvBack").addEventListener("click", (e) => {
    if (e.target === $("#pvBack")) closePreview();
  });
  document.addEventListener("click", (e) => {
    if (!$("#pvAiMenu").hidden && !e.target.closest("#pvOpenInAI") && !e.target.closest("#pvAiMenu")) {
      $("#pvAiMenu").hidden = true;
    }
  });
}
