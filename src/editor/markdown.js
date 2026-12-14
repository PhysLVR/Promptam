/* ═══ رندر مارک‌داون → HTML (امن، سفارشی) ═══
   ساختار مشترک برای پیش‌نمایش، کتابخانه و متغیرها. */
import { esc } from "../core/utils.js";

const TOKEN = "\u0001";

export function mdToHtml(src) {
  let s = String(src ?? "");

  /* بلوک کد محصور */
  const blocks = [];
  s = s.replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (m, lang, code) => {
    blocks.push(`<pre><code>${esc(code.replace(/\n$/, ""))}</code></pre>`);
    return `\n${TOKEN}CB${blocks.length - 1}${TOKEN}\n`;
  });

  /* کد درون‌خطی */
  const inlines = [];
  s = s.replace(/`([^`\n]+)`/g, (m, c) => {
    inlines.push(c);
    return `${TOKEN}IC${inlines.length - 1}${TOKEN}`;
  });

  s = esc(s);

  /* متغیرها {{نام}} */
  s = s.replace(/\{\{\s*([\w\u0600-\u06FF][\w\u0600-\u06FF\- ]*)\s*\}\}/g, (m, n) => `<span class="var">{{${esc(n.trim())}}}</span>`);

  /* خط به خط */
  const lines = s.split("\n");
  let out = [];
  let list = null;        // "ul" | "ol"
  let para = [];
  let quote = [];

  const flushPara = () => {
    if (para.length) { out.push(`<p>${inline(para.join("<br>"))}</p>`); para = []; }
  };
  const flushQuote = () => {
    if (quote.length) { out.push(`<blockquote><p>${inline(quote.join("<br>"))}</p></blockquote>`); quote = []; }
  };
  const flushList = () => {
    if (list) { out.push(`</${list}>`); list = null; }
  };

  for (const raw of lines) {
    const line = raw.trimEnd();

    /* جایگاه‌دار بلوک کد */
    const cb = line.match(new RegExp(`${TOKEN}CB(\\d+)${TOKEN}`));
    if (cb) { flushPara(); flushQuote(); flushList(); out.push(blocks[+cb[1]]); continue; }

    if (!line.trim()) { flushPara(); flushQuote(); flushList(); continue; }

    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
      flushPara(); flushQuote(); flushList();
      const lvl = Math.min(m[1].length, 3);
      out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`);
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      flushPara(); flushQuote(); flushList();
      out.push("<hr>");
      continue;
    }
    if ((m = line.match(/^&gt;\s?(.*)$/))) {
      flushPara(); flushList();
      quote.push(m[1]);
      continue;
    }
    if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) {
      flushPara(); flushQuote();
      if (list !== "ul") { flushList(); out.push("<ul>"); list = "ul"; }
      out.push(`<li>${inline(m[1])}</li>`);
      continue;
    }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      flushPara(); flushQuote();
      if (list !== "ol") { flushList(); out.push("<ol>"); list = "ol"; }
      out.push(`<li>${inline(m[1])}</li>`);
      continue;
    }
    flushQuote(); flushList();
    para.push(line);
  }
  flushPara(); flushQuote(); flushList();

  return out.join("\n").replace(new RegExp(`${TOKEN}(CB|IC)(\\d+)${TOKEN}`, "g"), (m, k, i) => (k === "CB" ? blocks[+i] : `<code>${esc(inlines[+i])}</code>`));

  function inline(t) {
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/(^|\W)\*([^*\n]+)\*(?=\W|$)/g, "$1<em>$2</em>");
    t = t.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    return t;
  }
}
