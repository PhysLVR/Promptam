/* ═══ حالت رندر زنده — تایپ با استایل صحیح از همان ابتدا ═══
   مدل محتوا همان مارک‌داون است؛ نمایش WYSIWYG، ذخیرهٔ Markdown. */
import { $, esc } from "../core/utils.js";
import { uiConfirm } from "../core/dialogs.js";
import { SFX } from "../core/sfx.js";

const richEl = () => $("#richEd");

/* ─────────────────── مارک‌داون → DOM ─────────────────── */
function mk(tag) { return document.createElement(tag); }

function inlineHTML(text) {
  let t = esc(text);
  t = t.replace(/\{\{\s*([\w\u0600-\u06FF][\w\u0600-\u06FF\- ]*?)\s*\}\}/g, (m, n) => `<span class="vchip" data-var="${n.trim()}">{{${n.trim()}}}</span>`);
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[\s(«])\*([^*\n]+)\*(?=[\s)».,؛:!؟]|$)/g, "$1<em>$2</em>");
  t = t.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
  t = t.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  return t;
}

export function mdToFragment(md) {
  const frag = document.createDocumentFragment();
  const lines = String(md ?? "").replace(/\r\n?/g, "\n").split("\n");
  let i = 0;
  const push = (el) => frag.appendChild(el);

  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();

    if (/^```/.test(t)) {
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) { buf.push(lines[i]); i++; }
      i++;
      const pre = mk("pre");
      const code = mk("code");
      code.textContent = buf.join("\n");
      pre.appendChild(code);
      push(pre);
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(t)) { push(mk("hr")); i++; continue; }

    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
      const h = mk("h" + Math.min(m[1].length, 3));
      h.innerHTML = inlineHTML(m[2]) || "<br>";
      push(h); i++; continue;
    }
    if ((m = line.match(/^>\s?(.*)$/))) {
      const bq = mk("blockquote");
      const p = mk("p");
      let qtext = m[1];
      i++;
      while (i < lines.length) {
        const m2 = lines[i].match(/^>\s?(.*)$/);
        if (!m2) break;
        qtext += "\n" + m2[1];
        i++;
      }
      p.innerHTML = inlineHTML(qtext).replace(/\n/g, "<br>") || "<br>";
      bq.appendChild(p);
      push(bq);
      continue;
    }
    if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) {
      const ul = mk("ul");
      while (i < lines.length) {
        const m2 = lines[i].match(/^\s*[-*+]\s+(.*)$/);
        if (!m2) break;
        const li = mk("li");
        li.innerHTML = inlineHTML(m2[1]) || "<br>";
        ul.appendChild(li);
        i++;
      }
      push(ul);
      continue;
    }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      const ol = mk("ol");
      let n = 1;
      while (i < lines.length) {
        const m2 = lines[i].match(/^\s*\d+[.)]\s+(.*)$/);
        if (!m2) break;
        const li = mk("li");
        li.innerHTML = inlineHTML(m2[1]) || "<br>";
        ol.appendChild(li);
        n++; i++;
      }
      push(ol);
      continue;
    }
    if (!t) { i++; continue; }
    const p = mk("p");
    p.innerHTML = inlineHTML(line) || "<br>";
    push(p);
    i++;
  }

  if (!frag.childNodes.length) {
    const p = mk("p");
    frag.appendChild(p);
  }
  return frag;
}

/* ─────────────────── DOM → مارک‌داون ─────────────────── */
function inlineMd(node) {
  let out = "";
  for (const c of node.childNodes) {
    if (c.nodeType === 3) { out += c.nodeValue.replace(/\u00A0/g, " "); continue; }
    if (c.nodeName === "BR") { out += "\n"; continue; }
    const inner = inlineMd(c);
    switch (c.nodeName) {
      case "STRONG": case "B": out += inner ? `**${inner}**` : ""; break;
      case "EM": case "I": out += inner ? `*${inner}*` : ""; break;
      case "CODE": out += inner ? `\`${inner}\`` : ""; break;
      case "DEL": case "S": out += inner ? `~~${inner}~~` : ""; break;
      case "A": out += `[${inner}](${c.getAttribute("href") || ""})`; break;
      case "SPAN":
        if (c.classList.contains("vchip")) {
          const txt = c.textContent.replace(/^\{\{|\}\}$/g, "").trim();
          out += `{{${txt}}}`;
        } else out += inner;
        break;
      default: out += inner;
    }
  }
  return out;
}

export function domToMarkdown(root) {
  let md = "";
  for (const b of root.childNodes) {
    switch (b.nodeName) {
      case "H1": md += `# ${inlineMd(b).trim()}\n`; break;
      case "H2": md += `## ${inlineMd(b).trim()}\n`; break;
      case "H3": md += `### ${inlineMd(b).trim()}\n`; break;
      case "H4": md += `#### ${inlineMd(b).trim()}\n`; break;
      case "P": case "DIV": {
        const t = inlineMd(b).replace(/^\n+|\n+$/g, "");
        md += `${t}\n`;
        break;
      }
      case "UL":
        for (const li of b.children) md += `- ${inlineMd(li).trim()}\n`;
        break;
      case "OL": {
        let n = 1;
        for (const li of b.children) md += `${n++}. ${inlineMd(li).trim()}\n`;
        break;
      }
      case "BLOCKQUOTE":
        for (const q of b.children) {
          const t = inlineMd(q).replace(/^\n+|\n+$/g, "");
          for (const ln of t.split("\n")) md += `> ${ln}\n`;
        }
        break;
      case "PRE":
        md += "```\n" + (b.textContent || "") + (b.textContent.endsWith("\n") ? "" : "\n") + "```\n";
        break;
      case "HR": md += "---\n"; break;
      case "TEXT": if (b.nodeValue.trim()) md += b.nodeValue.trim() + "\n"; break;
    }
  }
  return md.replace(/\n{3,}/g, "\n\n").trim() + (md.trim() ? "\n" : "");
}

/* ─────────────────── کمک‌ caret ─────────────────── */
function currentBlock(sel) {
  if (!sel.rangeCount) return null;
  let n = sel.getRangeAt(0).startContainer;
  if (n.nodeType === 3) n = n.parentElement;
  const root = richEl();
  while (n && n.parentElement && n !== root && n.parentElement !== root) n = n.parentElement;
  return n && n !== root ? n : null;
}

function setCaretEnd(el) {
  const sel = window.getSelection();
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(false);
  sel.removeAllRanges();
  sel.addRange(r);
}

function caretTextBefore(sel, block) {
  if (!sel.rangeCount || !block) return "";
  const r = sel.getRangeAt(0);
  const r2 = document.createRange();
  r2.selectNodeContents(block);
  try { r2.setEnd(r.startContainer, r.startOffset); } catch { return ""; }
  return r2.toString();
}

function textAfterCaretInBlock(sel, block) {
  if (!sel.rangeCount || !block) return "";
  const r = sel.getRangeAt(0);
  const r2 = document.createRange();
  try { r2.setStart(r.startContainer, r.startOffset); } catch { return ""; }
  r2.selectNodeContents(block);
  try { r2.setStart(r.startContainer, r.startOffset); } catch { /* noop */ }
  return r2.toString();
}

/* ─────────────────── تبدیل بلوک ─────────────────── */
function replaceBlock(old, make, caret = "end") {
  const root = richEl();
  const nu = make();
  root.insertBefore(nu, old);
  root.removeChild(old);
  if (caret === "start") {
    const sel = window.getSelection();
    const r = document.createRange();
    r.setStart(nu, 0);
    r.collapse(true);
    sel.removeAllRanges(); sel.addRange(r);
  } else setCaretEnd(nu);
  return nu;
}

function wrapInList(block, type) {
  const list = mk(type);
  const li = mk("li");
  list.appendChild(li);
  if (block && (block.nodeName === "P" || /^H[1-4]$/.test(block.nodeName))) {
    li.innerHTML = block.innerHTML || "<br>";
    richEl().insertBefore(list, block);
    richEl().removeChild(block);
  } else if (block) {
    richEl().insertBefore(list, block);
    li.innerHTML = block.innerHTML || "<br>";
    richEl().removeChild(block);
  } else {
    richEl().appendChild(list);
  }
  setCaretEnd(li);
}

function unwrapList(block) {
  /* block = LI */
  const list = block.parentElement;
  const p = mk("p");
  p.innerHTML = block.innerHTML || "<br>";
  if (list.children.length === 1) {
    list.parentElement.insertBefore(p, list);
    list.remove();
  } else {
    let next = block.nextElementSibling;
    if (next) list.insertBefore(p, next); else list.appendChild(p);
    block.remove();
  }
  setCaretEnd(p);
}

/* ─────────────────── قالب‌بندی درون‌خطی ─────────────────── */
function wrapSelection(tagName) {
  const sel = window.getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return;
  const r = sel.getRangeAt(0);
  const txt = r.toString();
  if (!txt) return;
  const el = mk(tagName);
  el.textContent = txt;
  r.deleteContents();
  r.insertNode(el);
  sel.removeAllRanges();
  const r2 = document.createRange();
  r2.selectNodeContents(el);
  sel.addRange(r2);
}

export function richCmdInline(kind) {
  richEl().focus();
  const sel = window.getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return;
  if (kind === "bold") document.execCommand("bold");
  else if (kind === "italic") document.execCommand("italic");
  else if (kind === "strike") wrapSelection("DEL");
  else if (kind === "code") wrapSelection("CODE");
  emitChange();
}

export function richCmdBlock(kind) {
  richEl().focus();
  const sel = window.getSelection();
  const block = currentBlock(sel);
  if (kind === "h1" || kind === "h2" || kind === "h3" || kind === "p") {
    const tag = kind === "p" ? "P" : kind.toUpperCase();
    if (block && block.nodeName !== tag && block.parentElement === richEl() && !["UL", "OL", "BLOCKQUOTE", "PRE"].includes(block.nodeName)) {
      const nu = mk(tag);
      nu.innerHTML = block.innerHTML || "<br>";
      replaceBlockEl(block, nu);
    }
  } else if (kind === "ul" || kind === "ol") {
    if (block && block.parentElement === richEl() && ["UL", "OL"].includes(block.nodeName)) {
      /* خارج کردن از فهرست */
      const li = currentLI(sel);
      if (li) unwrapList(li);
    } else if (block && ["UL", "OL"].includes(block.parentElement?.nodeName || "")) {
      unwrapList(block);
    } else {
      wrapInList(block, kind === "ul" ? "UL" : "OL");
    }
  } else if (kind === "quote") {
    if (block && block.parentElement === richEl()) {
      if (block.nodeName === "BLOCKQUOTE") {
        const p = mk("p");
        p.innerHTML = block.innerHTML || "<br>";
        replaceBlockEl(block, p);
      } else if (!["UL", "OL", "PRE"].includes(block.nodeName)) {
        const bq = mk("blockquote");
        const p = mk("p");
        p.innerHTML = block.innerHTML || "<br>";
        bq.appendChild(p);
        replaceBlockEl(block, bq);
        setCaretEnd(p);
      }
    }
  } else if (kind === "codeblock") {
    if (block && block.nodeName === "PRE") {
      const p = mk("p");
      p.innerHTML = "<br>";
      replaceBlockEl(block, p);
    } else if (block) {
      const pre = mk("pre");
      const code = mk("code");
      code.textContent = block.textContent || "";
      pre.appendChild(code);
      replaceBlockEl(block, pre);
      setCaretEnd(code);
    }
  } else if (kind === "hr") {
    const hr = mk("hr");
    const p = mk("p");
    if (block && block.parentElement === richEl()) {
      block.after(hr);
      hr.after(p);
    } else {
      richEl().appendChild(hr); richEl().appendChild(p);
    }
    setCaretEnd(p);
  }
  emitChange();
}
function replaceBlockEl(old, nu) {
  const root = richEl();
  root.insertBefore(nu, old);
  root.removeChild(old);
  if (nu.nodeName !== "HR") setCaretEnd(nu);
}
function currentLI(sel) {
  if (!sel.rangeCount) return null;
  let n = sel.getRangeAt(0).startContainer;
  if (n.nodeType === 3) n = n.parentElement;
  while (n && n.nodeName !== "LI" && n !== richEl()) n = n.parentElement;
  return n && n.nodeName === "LI" ? n : null;
}

export function richCmdClear() {
  richEl().focus();
  const sel = window.getSelection();
  const block = currentBlock(sel);
  if (block && block.parentElement === richEl() && !["P", "HR"].includes(block.nodeName)) {
    const p = mk("p");
    p.textContent = block.textContent || "";
    replaceBlockEl(block, p);
  }
  try { document.execCommand("removeFormat"); } catch { /* noop */ }
  emitChange();
}

export async function richCmdVar() {
  const name = await uiConfirm({
    title: "متغیر جدید",
    msg: "نام متغیر را بنویس؛ در پر کردن نهایی به‌صورت فرم درمی‌آید.",
    okText: "درج",
    withField: { label: "نام متغیر", placeholder: "مثلاً: موضوع", value: "" },
    okIcon: "wand",
  });
  if (!name) return;
  richEl().focus();
  const chip = mk("span");
  chip.className = "vchip";
  chip.dataset.var = name;
  chip.textContent = `{{${name}}}`;
  const sel = window.getSelection();
  if (sel.rangeCount) {
    const r = sel.getRangeAt(0);
    r.deleteContents();
    r.insertNode(chip);
    r.setStartAfter(chip);
    r.collapse(true);
    sel.removeAllRanges(); sel.addRange(r);
  }
  emitChange();
}

/* ─────────────────── autoformat ─────────────────── */
function handleSpace(e) {
  const sel = window.getSelection();
  const block = currentBlock(sel);
  if (!block || block.parentElement !== richEl()) return;
  const before = caretTextBefore(sel, block);

  /* بلوکی — کلید فاصله قبل از درج می‌رسد، پس پیشوند بدون فاصله سنجیده می‌شود */
  let m;
  if (block.nodeName === "P") {
    if ((m = before.match(/^(#{1,3})$/))) {
      e.preventDefault();
      const rest = block.textContent.slice(m[0].length);
      const h = mk("h" + m[1].length);
      h.textContent = rest;
      replaceBlock(block, () => h, "start");
      SFX.play("tick");
      emitChange();
      return;
    }
    if ((m = before.match(/^[-*]$/))) {
      e.preventDefault();
      const rest = block.textContent.slice(1);
      const ul = mk("ul"); const li = mk("li");
      li.textContent = rest;
      ul.appendChild(li);
      replaceBlock(block, () => ul);
      emitChange();
      return;
    }
    if ((m = before.match(/^\d+[.)]$/))) {
      e.preventDefault();
      const rest = block.textContent.slice(m[0].length);
      const ol = mk("ol"); const li = mk("li");
      li.textContent = rest;
      ol.appendChild(li);
      replaceBlock(block, () => ol);
      emitChange();
      return;
    }
    if ((m = before.match(/^>$/))) {
      e.preventDefault();
      const rest = block.textContent.slice(1);
      const bq = mk("blockquote"); const p = mk("p");
      p.textContent = rest;
      bq.appendChild(p);
      replaceBlock(block, () => bq);
      setCaretEnd(p);
      emitChange();
      return;
    }
    if (/^---$/.test(before)) {
      e.preventDefault();
      const hr = mk("hr");
      const p2 = mk("p");
      replaceBlock(block, () => hr);
      richEl().appendChild(p2);
      setCaretEnd(p2);
      emitChange();
      return;
    }
  }

  /* درون‌خطی: **x** و … */
  const inline = [
    [/\*\*([^*\n]+)\*\*$/, "STRONG"],
    [/(^|[^*])\*([^*\n]+)\*$/, "EM"],
    [/~~([^~\n]+)~~$/, "DEL"],
    [/`([^`\n]+)`$/, "CODE"],
  ];
  for (const [re, tag] of inline) {
    m = before.match(re);
    if (m) {
      e.preventDefault();
      /* حذف متن خام و درج المان */
      const r = sel.getRangeAt(0);
      const start = r.startContainer;
      const off = r.startOffset;
      const raw = m[0];
      /* بازهٔ متن تطبیق‌شده */
      const r2 = document.createRange();
      const nodeText = start.nodeType === 3 ? start : null;
      if (nodeText) {
        const st = off - raw.length;
        if (st >= 0) {
          r2.setStart(nodeText, st);
          r2.setEnd(nodeText, off);
          r2.deleteContents();
          const el = mk(tag.toLowerCase() === "strong" ? "strong" : tag.toLowerCase());
          if (tag === "EM") { const em = mk("em"); em.textContent = m[2]; r2.insertNode(em); }
          else if (tag === "DEL") { const d = mk("del"); d.textContent = m[1]; r2.insertNode(d); }
          else if (tag === "CODE") { const c = mk("code"); c.textContent = m[1]; r2.insertNode(c); }
          else { const s = mk("strong"); s.textContent = m[1]; r2.insertNode(s); }
          const sp = document.createTextNode("\u00A0");
          r2.collapse(false);
          r2.insertNode(sp);
          sel.removeAllRanges();
          const r3 = document.createRange();
          r3.setStartAfter(sp); r3.collapse(true);
          sel.addRange(r3);
          SFX.play("tick");
        }
      }
      emitChange();
      return;
    }
  }

  /* متغیر {{نام}} */
  if ((m = before.match(/\{\{\s*([\w\u0600-\u06FF][\w\u0600-\u06FF\- ]*?)\s*\}\}$/))) {
    e.preventDefault();
    const r = sel.getRangeAt(0);
    const start = r.startContainer;
    if (start.nodeType === 3) {
      const off = r.startOffset;
      const raw = m[0];
      const st = off - raw.length;
      if (st >= 0) {
        const r2 = document.createRange();
        r2.setStart(start, st);
        r2.setEnd(start, off);
        r2.deleteContents();
        const chip = mk("span");
        chip.className = "vchip";
        chip.dataset.var = m[1].trim();
        chip.textContent = `{{${m[1].trim()}}}`;
        r2.insertNode(chip);
        const sp = document.createTextNode("\u00A0");
        r2.collapse(false);
        r2.insertNode(sp);
        sel.removeAllRanges();
        const r3 = document.createRange();
        r3.setStartAfter(sp); r3.collapse(true);
        sel.addRange(r3);
        SFX.play("tick");
      }
    }
    emitChange();
    return;
  }

  /* فاصلهٔ ساده: اجازهٔ ادامه */
}

function handleEnter(e) {
  const sel = window.getSelection();
  const block = currentBlock(sel);
  if (!block) return;
  const tag = block.nodeName;

  if (tag === "PRE") {
    e.preventDefault();
    const r = sel.getRangeAt(0);
    r.deleteContents();
    r.insertNode(document.createTextNode("\n"));
    r.collapse(false);
    sel.removeAllRanges(); sel.addRange(r);
    return;
  }
  if (tag === "LI") {
    if (!block.textContent.trim()) {
      e.preventDefault();
      unwrapList(block);
      emitChange();
      return;
    }
    return; /* رفتار پیش‌فرض مرورگر: li تازه */
  }
  if (tag === "BLOCKQUOTE") {
    const p = block.querySelector("p:last-child") || block;
    if (!p.textContent.trim()) {
      e.preventDefault();
      const np = mk("p");
      np.innerHTML = "<br>";
      if (p.parentElement === block && block.children.length === 1) {
        block.after(np);
        block.remove();
      } else {
        p.remove();
        block.after(np);
      }
      setCaretEnd(np);
      emitChange();
      return;
    }
    return;
  }
  if (/^H[1-4]$/.test(tag)) {
    e.preventDefault();
    const np = mk("p");
    np.innerHTML = "<br>";
    block.after(np);
    setCaretEnd(np);
    emitChange();
    return;
  }
}

function handleBackspace(e) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !sel.getRangeAt(0).collapsed) return;
  const block = currentBlock(sel);
  if (!block || block.parentElement !== richEl()) return;
  const tag = block.nodeName;
  if (["P", "DIV"].includes(tag)) {
    const before = caretTextBefore(sel, block);
    if (!before) {
      const prev = block.previousElementSibling;
      if (prev && prev.nodeName === "HR") { e.preventDefault(); prev.remove(); return; }
    }
    return;
  }
  const before = caretTextBefore(sel, block);
  const after = textAfterCaretInBlock(sel, block);
  if (before || after) return;
  e.preventDefault();
  if (tag === "LI") unwrapList(block);
  else if (tag === "BLOCKQUOTE") {
    const p = mk("p");
    p.innerHTML = block.innerHTML || "<br>";
    replaceBlockEl(block, p);
  } else {
    const p = mk("p");
    p.textContent = block.textContent || "";
    replaceBlockEl(block, p);
  }
  emitChange();
}

/* ─────────────────── پیوست ─────────────────── */
function handlePaste(e) {
  const txt = e.clipboardData?.getData("text/plain");
  if (!txt) return;
  e.preventDefault();
  const looksMd = /(^\s*#{1,4}\s)|(^\s*[-*+]\s)|(^\s*\d+[.)]\s)|(^\s*>\s)|(^```)/m.test(txt);
  const sel = window.getSelection();
  if (!looksMd && !txt.includes("\n")) {
    document.execCommand("insertText", false, txt);
    emitChange();
    return;
  }
  const frag = mdToFragment(txt);
  const block = currentBlock(sel);
  const root = richEl();
  let anchor = block && block.parentElement === root ? block : null;
  if (anchor) {
    const empty = !anchor.textContent.trim() && !["HR"].includes(anchor.nodeName);
    anchor.after(frag);
    if (empty && !["UL", "OL"].includes(anchor.nodeName)) anchor.remove();
  } else {
    root.appendChild(frag);
  }
  /* caret به انتها */
  const last = root.lastElementChild;
  if (last) setCaretEnd(last);
  emitChange();
}

/* ─────────────────── API ─────────────────── */
let onChange = null;
const debouncedEmit = (() => {
  let t = 0;
  return () => { clearTimeout(t); t = setTimeout(emitNow, 220); };
})();

function emitNow() {
  emptyClass();
  onChange && onChange();
}
function emitChange() { debouncedEmit(); }

function emptyClass() {
  const el = richEl();
  const empty = !el.textContent.trim();
  el.classList.toggle("is-empty", empty);
}

export function setRichContent(md) {
  const el = richEl();
  el.innerHTML = "";
  const frag = mdToFragment(md);
  el.appendChild(frag);
  emptyClass();
}

export function getRichMarkdown() {
  return domToMarkdown(richEl());
}

export function focusRich(pos = "end") {
  const el = richEl();
  el.focus();
  if (pos === "end") setCaretEnd(el.lastElementChild || el);
}

export function initRich(changeCb) {
  onChange = changeCb;
  const el = richEl();

  el.addEventListener("keydown", (e) => {
    if (e.key === " ") { handleSpace(e); }
    else if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey) { handleEnter(e); }
    else if (e.key === "Backspace") { handleBackspace(e); }
    else if (e.key === "Tab") {
      e.preventDefault();
      const sel = window.getSelection();
      if (sel && sel.rangeCount) {
        const r = sel.getRangeAt(0);
        r.insertNode(document.createTextNode("  "));
        r.collapse(false);
        sel.removeAllRanges(); sel.addRange(r);
      }
    }
  });

  el.addEventListener("beforeinput", (e) => {
    /* مدیریت Enter از پیش از تغییر DOM تا رفتار پیش‌فرض قابل کنترل باشد */
    if (e.inputType === "insertParagraph" && e.key === undefined) {
      /* برخی مرورگرها beforeinput می‌دهند؛ چون keydown هم می‌گیریم، اینجا فقط PRE را مدیریت می‌کنیم */
    }
  });

  el.addEventListener("input", () => emitChange());
  el.addEventListener("paste", handlePaste, true);
  el.addEventListener("focus", () => {
    if (!el.firstElementChild) {
      const p = mk("p");
      el.appendChild(p);
    }
  });
  el.addEventListener("blur", () => emptyClass());

  /* بازگردانی سریع برای iframe-less execCommand در RTL */
  try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch { /* noop */ }
}
