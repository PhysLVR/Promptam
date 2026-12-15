/* ═══ تولبار قالب‌بندی — دستورها بسته به حالت (رندر زنده / کد) ═══ */
import { $ } from "../core/utils.js";
import { icon } from "../core/icons.js";
import { richCmdInline, richCmdBlock, richCmdClear, richCmdVar } from "./rich.js";
import { editMode, editorClipboardCommand, flushHist, recordHist } from "./editor.js";

const BUTTONS = [
  { group: "block" },
  { id: "h1", label: "H1", tip: "عنوان ۱", kind: "block" },
  { id: "h2", label: "H2", tip: "عنوان ۲", kind: "block" },
  { id: "h3", label: "H3", tip: "عنوان ۳", kind: "block" },
  { id: "p", label: "متن", tip: "پاراگراف عادی", kind: "block" },
  { sep: true },
  { id: "bold", ic: "bold", tip: "ضخیم (Ctrl+B)", kind: "inline" },
  { id: "italic", ic: "italic", tip: "کج", kind: "inline" },
  { id: "strike", ic: "minus", tip: "خط‌خورده", kind: "inline" },
  { id: "code", ic: "code", tip: "کد درون‌خطی", kind: "inline" },
  { sep: true },
  { id: "ul", ic: "listUl", tip: "فهرست نقطه‌ای", kind: "block" },
  { id: "ol", ic: "listOl", tip: "فهرست شماره‌دار", kind: "block" },
  { id: "quote", ic: "quote", tip: "نقل‌قول", kind: "block" },
  { id: "codeblock", ic: "terminal", tip: "بلوک کد", kind: "block" },
  { id: "hr", ic: "minus", tip: "خط جداکننده", kind: "block" },
  { sep: true },
  { id: "var", label: "{{}}", tip: "درج متغیر", kind: "var" },
  { id: "clear", ic: "rotate", tip: "پاک‌سازی قالب", kind: "clear" },
];

let mode = "rich";

export function setToolbarMode(m) { mode = m; }

export function buildToolbar() {
  const bar = $("#edToolbar");
  if (!bar) return;
  const fmtHtml = BUTTONS.map((b) => {
    if (b.sep) return `<span class="tb-sep"></span>`;
    if (b.group === "block") return "";
    const cls = b.kind === "block" ? "tb-btn txt" : "tb-btn";
    const inner = b.ic ? icon(b.ic) : `<span>${b.label}</span>`;
    return `<button type="button" class="${cls}" data-tb="${b.id}" data-tip="${b.tip}" aria-label="${b.tip}">${inner}</button>`;
  }).join("");
  const clipHtml = `<span class="tb-flex"></span><div class="tb-clip" role="group" aria-label="کلیپ‌بورد">` +
    `<button type="button" class="tb-btn" data-clip="cut" data-tip="کات (برش)" aria-label="کات">${icon("scissors")}</button>` +
    `<button type="button" class="tb-btn" data-clip="copy" data-tip="کپی" aria-label="کپی">${icon("copy")}</button>` +
    `<button type="button" class="tb-btn" data-clip="paste" data-tip="پیست (جای‌گذاری)" aria-label="پیست">${icon("clipboard")}</button>` +
    `</div>`;
  bar.innerHTML = fmtHtml + clipHtml;
}

export function toolbarCommand(id) {
  if (mode === "rich") {
    switch (id) {
      case "h1": case "h2": case "h3": case "p":
      case "ul": case "ol": case "quote": case "codeblock": case "hr":
        return richCmdBlock(id);
      case "bold": case "italic": case "strike": case "code":
        return richCmdInline(id);
      case "clear": return richCmdClear();
      case "var": return richCmdVar();
    }
  } else {
    insertMarkdown(id);
  }
}

/* حالت کد: درج نشانه‌های مارک‌داون */
function insertMarkdown(id) {
  const ta = $("#pContent");
  const s = ta.selectionStart, e = ta.selectionEnd;
  const sel = ta.value.slice(s, e);
  const put = (txt, selStart = 0, selLen = 0) => {
    ta.setRangeText(txt, s, e, "end");
    if (selLen) { ta.selectionStart = s + selStart; ta.selectionEnd = s + selStart + selLen; }
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    ta.focus();
  };
  switch (id) {
    case "h1": put(`# ${sel}`); break;
    case "h2": put(`## ${sel}`); break;
    case "h3": put(`### ${sel}`); break;
    case "p": put(sel.replace(/^#{1,4}\s/gm, "")); break;
    case "bold": put(`**${sel || "ضخیم"}**`, 2, (sel || "ضخیم").length); break;
    case "italic": put(`*${sel || "کج"}*`, 1, (sel || "کج").length); break;
    case "strike": put(`~~${sel || "خط‌خورده"}~~`, 2, (sel || "خط‌خورده").length); break;
    case "code": put(`\`${sel || "کد"}\``, 1, (sel || "کد").length); break;
    case "ul": put(sel ? sel.split("\n").map((l) => `- ${l}`).join("\n") : "- "); break;
    case "ol": put(sel ? sel.split("\n").map((l, i) => `${i + 1}. ${l}`).join("\n") : "1. "); break;
    case "quote": put(sel ? sel.split("\n").map((l) => `> ${l}`).join("\n") : "> "); break;
    case "codeblock": put("```\n" + (sel || "") + "\n```", 4, (sel || "").length); break;
    case "hr": put(`\n---\n`); break;
    case "clear": put(sel); break;
    case "var": {
      import("../core/dialogs.js").then(async ({ uiConfirm }) => {
        const name = await uiConfirm({
          title: "متغیر جدید", msg: "نام متغیر را بنویس.", okText: "درج",
          withField: { label: "نام متغیر", placeholder: "مثلاً: موضوع", value: "" }, okIcon: "wand",
        });
        if (name) put(`{{${name}}}`);
      });
      break;
    }
  }
}

export function initToolbar() {
  const bar = $("#edToolbar");
  bar.addEventListener("mousedown", (e) => {
    if (e.target.closest("button")) e.preventDefault();
  });
  bar.addEventListener("click", (e) => {
    const clip = e.target.closest("[data-clip]");
    if (clip) {
      SFXClick();
      editorClipboardCommand(clip.dataset.clip);
      return;
    }
    const b = e.target.closest("[data-tb]");
    if (!b) return;
    SFXClick();
    flushHist();
    toolbarCommand(b.dataset.tb);
    if (b.dataset.tb !== "var") recordHist(true);
  });
  function SFXClick() {
    import("../core/sfx.js").then(({ SFX }) => SFX.play("tick"));
  }
}
