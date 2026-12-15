/* ═══ تنظیمات — کشو + ناوبری + همهٔ ویوها ═══ */
import { $, $$, esc, fmtNum, faNum, fmtBytes, clamp, relTime } from "../core/utils.js";
import { PREFS, setPref, PREF_DEFAULTS, SKIN_DEFS, ACCENT_DEFS, AI_TARGETS, loadPrefs } from "../core/prefs.js";
import { aiBadgeHtml } from "../features/actions.js";
import { DATA, commit, catById, CAT_COLORS, DEFAULT_CATEGORIES } from "../core/store.js";
import { applyPrefs } from "../core/apply.js";
import { toast } from "../core/toast.js";
import { SFX } from "../core/sfx.js";
import { uiConfirm, uiChoice } from "../core/dialogs.js";
import { icon } from "../core/icons.js";
import { openBackdrop, closeBackdrop, pushOverlay, popOverlay } from "../core/dialogs.js";
import { renderChips, renderGrid, activeCat, setActiveCat } from "../features/grid.js";
import { loadCatalog, invalidateCatalog, syncWallpaper, clearWall, ensureWallLayer } from "../features/wallpaper.js";
import { compressImage } from "../../wallpapers/compress.js";
import { deleteWall, putWall } from "../../wallpapers/idb.js";
import { uid } from "../core/utils.js";
import { renderLibrary } from "../features/library.js";
import { checkForUpdate, applyUpdate, getUpdateState, onUpdateChange } from "../core/updater.js";

const VIEWS = [
  { id: "home", label: "تنظیمات", ic: "settings" },
  { id: "appearance", label: "ظاهر", ic: "paint", hint: "پوسته، رنگ، پس‌زمینه" },
  { id: "editor", label: "ویرایشگر", ic: "terminal", hint: "حالت تایپ، فونت" },
  { id: "sound", label: "صدا", ic: "volume", hint: "افکت‌ها و شدت" },
  { id: "library", label: "کتابخانه", ic: "library", hint: "پرامپت‌های آماده" },
  { id: "categories", label: "دسته‌ها", ic: "folder", hint: "ساختار و رنگ‌ها" },
  { id: "data", label: "داده‌ها", ic: "database", hint: "پشتیبان و بازیابی" },
  { id: "about", label: "درباره", ic: "info", hint: "نسخه و راهنما" },
];
const PARENT = {
  appearance: "home",
  editor: "home",
  sound: "home",
  library: "home",
  categories: "home",
  data: "home",
  about: "home",
  trash: "data",
  help: "about",
};

export const APP_VERSION = "2.0.0";

const CHANGELOG = [
  {
    v: "2.0.0", date: "۱۴۰۵/۰۹/۲۴", items: [
      "بازطراحی کامل رابط — چهار اسکین مینیمال: مینیمال، شیشه‌ای، تک‌رنگ، کاغذی",
      "ویرایشگر زنده: تایپ با استایل صحیح (عنوان، فهرست، نقل‌قول) + حالت کد با گاتر",
      "سامانهٔ ریسپانسیو سه‌گانه: عریض / کم‌عرض / موبایل",
      "بازسازی ماهی‌های حوض کوی: دم موج‌دار تک‌خط، باله‌های رشته‌ای، بلع واقع‌گرایانه",
      "مدیر والپیپر شخصی با فشرده‌سازی WebP (حالت توسعه)",
      "کتابخانهٔ پرامپت بازنویسی‌شده — ۱۱۵ مورد منتخب با متغیرهای آماده",
      "تنظیمات گسترده‌تر: چگالی، حرکت، عملکرد کلیک، دستهٔ پیش‌فرض و…",
    ],
  },
];

/* ── سازنده‌های ردیف و گروه ── */
function seg(pref, opts, { wrap = false } = {}) {
  return `<div class="seg ${wrap ? "wrap" : ""}" data-pref="${pref}" role="radiogroup">
    ${opts.map((o) => `<button type="button" data-v="${esc(o.v)}" ${o.color ? `style="--ai-c:${o.color}"` : ""} ${o.disabled ? "disabled" : ""}>${o.badge || (o.ic ? icon(o.ic) : "")}<span>${esc(o.l)}</span></button>`).join("")}
  </div>`;
}
function bool(pref) {
  return `<button type="button" class="bool" data-pref="${pref}" role="switch" aria-checked="false"></button>`;
}
function row(label, control, hint = "") {
  return `<div class="st-row">
    <div class="st-row-head"><span class="st-l">${label}</span>${control}</div>
    ${hint ? `<p class="st-hint">${hint}</p>` : ""}
  </div>`;
}
function colRow(label, control, hint = "") {
  return `<div class="st-row col">
    <div class="st-row-head"><span class="st-l">${label}</span></div>
    ${control}
    ${hint ? `<p class="st-hint">${hint}</p>` : ""}
  </div>`;
}
function group(title, content, badge = "") {
  return `<section class="st-group">
    <div class="st-group-head"><span class="st-group-title"><i class="sq-dot"></i>${title}</span>${badge ? `<span class="st-group-badge">${badge}</span>` : ""}</div>
    <div class="st-group-body">${content}</div>
  </section>`;
}

/* ── مارک‌آپ ویوها ── */
function viewHome() {
  const st = getUpdateState();
  return `<div class="st-view" data-view="home">
    <div class="upd-group" id="updateGroup" ${st.ready ? "" : "hidden"}>
      <span id="updateVerLabel">نسخهٔ جدید آمادهٔ نصب است</span>
      <button type="button" id="drawerUpdateBtn" class="btn sm g">نصب و رفرش</button>
    </div>
    ${[
      ["appearance", "ظاهر", "اسکین، رنگ، پس‌زمینه و والپیپر", "paint"],
      ["editor", "ویرایشگر", "حالت تایپ، فونت و رفتارهای ویرایش", "terminal"],
      ["sound", "صدا", "تم صوتی و شدت", "volume"],
      ["library", "کتابخانه", "پرامپت‌های آمادهٔ فارسی و جهانی", "library"],
      ["categories", "دسته‌ها", "ساختار، رنگ و ترتیب", "folder"],
      ["data", "داده‌ها", "پشتیبان‌گیری، بازیابی و زباله‌دان", "database"],
      ["about", "درباره", "نسخه، تغییرات و راهنما", "info"],
    ].map(([id, l, h, ic]) => `
      <button type="button" class="nav-row" data-nav="${id}">
        <span class="nav-ic">${icon(ic)}</span>
        <span class="nav-txt"><b>${l}</b><span>${h}</span></span>
        <span class="nav-chev">${icon("chevRight")}</span>
      </button>`).join("")}
  </div>`;
}

const SKIN_PREV_STYLES = {
  studio: "--skin-bg:color-mix(in srgb,var(--acc) 8%,#0b0c10);--skin-card:color-mix(in srgb,var(--acc) 12%,#161922);--skin-acc:var(--acc);--skin-line:color-mix(in srgb,var(--acc) 32%,rgba(255,255,255,0.12))",
  glass: "--skin-bg:linear-gradient(135deg,#0f172a,#1e1b4b);--skin-card:rgba(255,255,255,0.12);--skin-acc:var(--acc);--skin-line:rgba(255,255,255,0.24)",
  mono: "--skin-bg:#0d0e11;--skin-card:#1a1c21;--skin-acc:#a6aebc;--skin-line:rgba(255,255,255,0.16)",
  paper: "--skin-bg:#f4efe4;--skin-card:#fdfbf6;--skin-acc:var(--acc);--skin-line:rgba(70,60,40,0.22)",
};

function viewAppearance() {
  const skins = Object.entries(SKIN_DEFS).map(([id, def]) => `
    <button type="button" class="skin-opt" data-skin="${id}" data-tip="${esc(def.hint)}">
      <span class="skin-prev skin-prev-${id}" style="${SKIN_PREV_STYLES[id] || ''}"><i></i><i></i><i></i><i></i></span>
      <span class="skin-name">${esc(def.label)}</span>
    </button>`).join("");

  const swatches = Object.entries(ACCENT_DEFS).map(([id, def]) =>
    `<button type="button" class="swatch" data-accent="${id}" data-tip="${esc(def.label)}" aria-label="${esc(def.label)}" style="--sw:${def.sw}">${icon("check")}</button>`).join("");

  return `<div class="st-view" data-view="appearance">
    ${group("سبک و رنگ", `
      ${colRow("اسکین رابط", `<div class="skin-grid">${skins}</div>`)}
      ${row("پوسته", seg("theme", [
        { v: "dark", l: "تاریک", ic: "moon" },
        { v: "light", l: "روشن", ic: "sun" },
        { v: "system", l: "سیستم", ic: "cpu" },
      ]))}
      ${row("رنگ تأکید", `<div class="swatches-wrap"><div class="swatches" id="accentSwatches">${swatches}</div><span class="accent-lock-note" id="accentLockNote" hidden>اسکین تک‌رنگ بدون رنگ تأکید است</span></div>`)}
    `)}
    ${group("پس‌زمینه و والپیپر", `
      ${row("نوع پس‌زمینه", seg("bgType", [
        { v: "none", l: "یکدست" },
        { v: "pattern", l: "پترن" },
        { v: "static", l: "تصویر" },
        { v: "live", l: "زنده" },
      ]))}
      <div data-when="bgType-pattern">${colRow("الگوی پترن", seg("bg", [
        { v: "aurora", l: "شفق" },
        { v: "mesh", l: "تار" },
        { v: "grid", l: "شبکه" },
        { v: "dots", l: "نقطه" },
        { v: "stripes", l: "راه‌راه" },
      ]))}</div>
      <div data-when="bgType-wall">
        <div class="st-row col">
          <div class="st-row-head">
            <span class="st-l" id="wallGalleryTitle">گالری والپیپر</span>
            <button type="button" class="btn gh sm" id="wallClearBtn" hidden>${icon("x")}حذف والپیپر</button>
          </div>
          <div class="wall-cats" id="wallCats"></div>
          <div class="wall-grid" id="wallGrid"></div>
        </div>
        ${row("تیرگی", sliderHTML("wallDim", 0, 80, "%"), "تصویر را تیره‌تر می‌کند تا متن خوانا بماند")}
        ${row("محو", sliderHTML("wallBlur", 0, 20, "px"), "بلر پس‌زمینه؛ روی موبایل نصف اعمال می‌شود")}
      </div>
      <div id="devWallUpload"></div>
    `)}
    ${group("چیدمان و تایپوگرافی", `
      ${row("اندازهٔ متن", seg("fs", [
        { v: "small", l: "کوچک" },
        { v: "medium", l: "متوسط" },
        { v: "large", l: "بزرگ" },
      ]))}
      ${row("چگالی", seg("density", [
        { v: "cozy", l: "راحت" },
        { v: "compact", l: "فشرده" },
      ]))}
      ${row("ستون‌ها", seg("cols", [
        { v: "auto", l: "خودکار" },
        { v: "2", l: "۲" },
        { v: "3", l: "۳" },
        { v: "4", l: "۴" },
        { v: "5", l: "۵" },
      ]), "«خودکار» با عرض صفحه تنظیم می‌شود")}
      ${row("توضیح روی کارت‌ها", bool("descCards"))}
      ${row("حرکت", seg("motion", [
        { v: "auto", l: "سیستم" },
        { v: "full", l: "کامل" },
        { v: "reduced", l: "کم" },
      ]), "در حالت «کم» گذارها و انیمیشن‌ها حذف می‌شوند")}
    `)}
  </div>`;
}

function sliderHTML(pref, min, max, unit) {
  return `<div class="slider-row" data-slider="${pref}">
    <input type="range" min="${min}" max="${max}" value="${PREFS[pref]}" data-pref="${pref}" aria-label="${pref}" />
    <span class="slider-val" data-val="${pref}">${faNum(PREFS[pref])}${unit}</span>
  </div>`;
}

function viewEditor() {
  return `<div class="st-view" data-view="editor">
    ${group("محیط ویرایش", `
      ${row("حالت پیش‌فرض", seg("editorMode", [
        { v: "rich", l: "رندر زنده" },
        { v: "code", l: "کد و گاتر" },
      ]), "«رندر زنده»: تایپ با استایل صحیح؛ «کد»: متن خام مارک‌داون با شمارهٔ خط")}
      ${row("فونت ویرایشگر", seg("edFs", [
        { v: "small", l: "کوچک" },
        { v: "medium", l: "متوسط" },
        { v: "large", l: "بزرگ" },
      ]))}
      ${row("شمارهٔ خط در حالت کد", bool("gutter"))}
      ${row("تشخیص خودکار جهت متن", bool("autoDir"))}
    `)}
    ${group("رفتار و هوش مصنوعی", `
      ${row("تأیید پیش از حذف", bool("confirmDel"))}
      ${row("کلیک روی کارت", seg("clickAction", [
        { v: "preview", l: "پیش‌نمایش" },
        { v: "copy", l: "کپی فوری" },
      ]))}
      ${row("دستهٔ پیش‌فرض پرامپت جدید", seg("defaultCat", [
        { v: "", l: "بدون دسته" },
        ...DATA.categories.map((c) => ({ v: c.id, l: c.name })),
      ], { wrap: true }))}
      ${colRow("سرویس پیش‌فرض ارسال", seg("aiDefault", AI_TARGETS.map((t) => ({ v: t.id, l: t.name, badge: aiBadgeHtml(t), color: t.color })), { wrap: true }))}
    `)}
  </div>`;
}

function viewSound() {
  return `<div class="st-view" data-view="sound">
    ${group("صدا و بازخورد", `
      ${row("افکت صوتی", seg("sound", [
        { v: "off", l: "خاموش" },
        { v: "on", l: "روشن" },
      ]))}
      <div data-when="sound-on">
        ${row("تم صوتی", seg("soundTheme", [
          { v: "soft", l: "نرم" },
          { v: "crystal", l: "بلورین" },
          { v: "wood", l: "چوبی" },
          { v: "digital", l: "دیجیتال" },
        ]))}
        ${row("شدت صدا", sliderHTML("soundVol", 0, 100, "%"))}
        <div class="st-row"><button type="button" class="btn gh sm" id="soundTestBtn">${icon("volume")}تست صدا</button></div>
      </div>
    `)}
  </div>`;
}

function viewLibrary() {
  return `<div class="st-view" data-view="library">
    <div class="st-row" style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn g sm" id="libAddAll">${icon("plus")}افزودن همه</button>
      <button type="button" class="btn gh sm" id="libRefreshBtn" ${PREFS.libMode === "daily" ? "" : ""}>${icon("refresh")}تازه‌سازی</button>
      <button type="button" class="btn gh sm" id="libSettingsBtn">${icon("settings")}تنظیمات</button>
    </div>
    <p class="st-hint">پرامپت‌های منتخب با متغیرهای آماده — روی کارت بزن تا کامل ببینی.</p>
    <div id="libGrid" class="lib-grid"></div>
  </div>`;
}

function viewCategories() {
  return `<div class="st-view" data-view="categories">
    <div class="st-row" style="display:flex;gap:8px">
      <button type="button" class="btn g sm" id="addCatBtn">${icon("plus")}دستهٔ جدید</button>
    </div>
    <div class="cat-list" id="catList"></div>
  </div>`;
}

function viewData() {
  return `<div class="st-view" data-view="data">
    <div class="line-btns">
      <button type="button" class="line-btn" id="exportBtn">${icon("download")}خروجی JSON<span class="lb-sub">پشتیبان کامل</span></button>
      <button type="button" class="line-btn" id="importBtn">${icon("upload")}ورود / بازیابی<span class="lb-sub">ادغام یا جایگزینی</span></button>
      <button type="button" class="line-btn" data-nav="trash">${icon("trash")}زباله‌دان<span class="lb-sub" id="stValTrash"></span></button>
    </div>
    ${colRow("فضای مصرفی", `
      <div class="usage">
        <div class="usage-bar"><div class="usage-fill" id="usageFill"></div></div>
        <div class="usage-txt"><span id="usageTxt">—</span><span id="usageCount">—</span></div>
      </div>`)}
    <div class="st-title" style="color:var(--ros);margin-top:8px">منطقهٔ خطر</div>
    <div class="line-btns">
      <button type="button" class="line-btn dgr" id="resetBtn">${icon("warn")}پاک‌سازی همهٔ داده‌ها</button>
    </div>
  </div>`;
}

function viewTrash() {
  return `<div class="st-view" data-view="trash">
    <div class="st-row" style="display:flex;gap:8px">
      <button type="button" class="btn gh sm" id="trashRestoreAllBtn">${icon("restore")}بازگردانی همه</button>
      <button type="button" class="btn dgr sm" id="trashEmptyBtn">${icon("trash")}خالی کردن</button>
    </div>
    <p class="st-hint">پرامپت‌ها تا ۳۰ روز در زباله‌دان می‌مانند و بعد خودکار پاک می‌شوند.</p>
    <div class="trash-list" id="trashList"></div>
  </div>`;
}

function viewAbout() {
  return `<div class="st-view" data-view="about">
    <div class="about-head">
      <div class="about-logo"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M40 6 A 5 5 0 0 0 36.587891 14.650391L32.976562 21.191406 A 11 11 0 0 0 31 21 A 11 11 0 0 0 24.919922 22.841797L16.455078 15.875 A 5.5 5.5 0 0 0 11.5 8 A 5.5 5.5 0 0 0 11.5 19 A 5.5 5.5 0 0 0 14.132812 18.328125L21.539062 26.414062 A 11 11 0 0 0 21.09375 36.761719L14.410156 43.070312 A 6 6 0 0 0 11 42 A 6 6 0 0 0 11 54 A 6 6 0 0 0 16.554688 45.751953L24.173828 40.613281 A 11 11 0 0 0 31 43 A 11 11 0 0 0 33.808594 42.621094L38.318359 49.625 A 5 5 0 0 0 42 58 A 5 5 0 0 0 42 48 A 5 5 0 0 0 41.332031 48.050781L38.144531 40.359375 A 11 11 0 0 0 41.105469 36.316406L47.042969 36.685547 A 6 6 0 0 0 53 42 A 6 6 0 0 0 53 30 A 6 6 0 0 0 47.662109 33.261719L41.984375 31.521484 A 11 11 0 0 0 37.46875 23.109375L39.708984 15.988281 A 5 5 0 0 0 40 16 A 5 5 0 0 0 40 6 z"/></svg></div>
      <div class="about-name">پرامپتـام</div>
      <div class="about-ver">نسخهٔ ${APP_VERSION}</div>
      <div class="about-chips"><span>آفلاین</span><span>بدون سرور</span><span>داده‌ها در مرورگر تو</span></div>
    </div>
    <p class="about-p">مدیریت، دسته‌بندی و کپی سریع پرامپت‌ها؛ همهٔ داده‌ها فقط روی همین دستگاه ذخیره می‌شوند و هیچ‌جایی ارسال نمی‌شوند.</p>
    <div class="about-links">
      <button type="button" class="btn gh sm" data-nav="help">${icon("help")}راهنما</button>
      <button type="button" class="btn gh sm" id="chlogBtn">${icon("spark")}تغییرات</button>
      <a class="btn gh sm" href="https://github.com/PhysLVR/Promptam" target="_blank" rel="noopener">${icon("link")}گیت‌هاب</a>
    </div>
    <div class="upd-card" id="aboutUpdateCard">
      <div class="upd-card-info">
        <div class="upd-card-title" id="aboutUpdStatus">وضعیت به‌روزرسانی</div>
        <div class="upd-card-meta" id="aboutUpdMeta">نسخهٔ فعلی ${APP_VERSION}</div>
      </div>
      <div class="upd-card-actions">
        <button type="button" class="btn gh sm" id="checkUpdateBtn">${icon("refresh")}<span>بررسی</span></button>
        <button type="button" class="btn g sm" id="aboutInstallUpdateBtn" hidden>${icon("update")}<span>نصب</span></button>
      </div>
    </div>
    ${import.meta.env?.DEV ? `<div style="height:10px"></div>${row("حالت توسعه", bool("devMode"), "افزودن والپیپر شخصی با فشرده‌سازی و ابزارهای بیشتر را باز می‌کند")}` : ""}
  </div>`;
}

function viewHelp() {
  return `<div class="st-view" data-view="help">
    <div class="help-sec"><h4>${icon("type")}تایپ بدون دردسر</h4>
      <p>در ویرایشگرِ «رندر زنده» فقط بنویس: با تایپ <code># </code> در ابتدای خط، همان خط عنوان می‌شود؛ <code>- </code> فهرست می‌سازد و <code>&gt; </code> نقل‌قول. دکمه‌های بالای ویرایشگر هم همین‌ها را یک‌کلیکی انجام می‌دهند.</p></div>
    <div class="help-sec"><h4>${icon("wand")}متغیرها</h4>
      <p>در متن <code>{{نام}}</code> بنویس یا از دکمهٔ <code>{{ }}</code> تولبار درج کن. موقع کپی، فرم پر کردن باز می‌شود و مقدارها زنده پیش‌نمایش می‌شوند.</p></div>
    <div class="help-sec"><h4>${icon("terminal")}حالت کد</h4>
      <p>اگر مارک‌داون خام و شمارهٔ خط می‌خواهی، از نوار پایینِ ویرایشگر به «حالت کد» برو (میان‌بر <code>Ctrl+/</code>). انتخاب به‌صورت خودکار منتقل می‌شود.</p></div>
    <div class="help-sec"><h4>${icon("send")}ارسال به هوش مصنوعی</h4>
      <p>دکمهٔ <code>ارسال</code> در پیش‌نمایش و منوی راست‌کلیک هر کارت؛ ChatGPT و Claude و Perplexity و Grok متن را مستقیم در نوار پرامپت می‌گیرند، بقیه کپی می‌شوند.</p></div>
    <div class="help-sec"><h4>${icon("trash")}زباله‌دان</h4>
      <p>حذف‌ها ۳۰ روز قابل بازگردانی‌اند. نگه‌داشتن روی کارت (موبایل) حالت انتخاب گروهی را باز می‌کند.</p></div>
    <div class="help-sec"><h4>${icon("keyboard")}میان‌برها</h4>
      <div class="kbd-row"><kbd>/</kbd>جست‌وجو</div>
      <div class="kbd-row"><kbd>Ctrl+K</kbd>فرمان‌ها</div>
      <div class="kbd-row"><kbd>Ctrl+N</kbd>پرامپت جدید</div>
      <div class="kbd-row"><kbd>Ctrl+S</kbd>ذخیره</div>
      <div class="kbd-row"><kbd>Ctrl+/</kbd>تعویض حالت ویرایش</div>
      <div class="kbd-row"><kbd>Esc</kbd>بستن</div></div>
    <div class="help-sec"><h4>${icon("database")}پشتیبان</h4>
      <p>از «داده‌ها» خروجی JSON بگیر و هر وقت خواستی با «ورود» برش گردان؛ حالت ادغام تکراری‌ها را نگذارد.</p></div>
  </div>`;
}

/* ── رندر کل کشو ── */
let built = false;
let currentView = "home";
let stHistoryDepth = 0;
let suppressPop = false;

function canGoBack(id) {
  if (!PARENT[id]) return false;
  return window.innerWidth < 1200 || id === "trash" || id === "help";
}

function goSettingsBack() {
  if (canGoBack(currentView)) {
    SFX.play("tick");
    if (stHistoryDepth > 1) {
      history.back();
    } else {
      setView(PARENT[currentView] || "home");
    }
    return true;
  }
  if (window.innerWidth < 1200 && currentView === "home") {
    SFX.play("tick");
    closeDrawer();
    return true;
  }
  return false;
}

export function openDrawer(view = "home") {
  const back = $("#stBack");
  if (!built) buildDrawer();
  const targetView = (view === "home" && window.innerWidth >= 1200) ? "appearance" : view;
  setView(targetView);
  openBackdrop(back);
  pushOverlay(back, closeDrawerNow);
  try {
    history.pushState({ stDrawer: targetView }, "");
    stHistoryDepth = 1;
    if (targetView !== "home" && window.innerWidth < 1200) {
      history.pushState({ stDrawer: targetView }, "");
      stHistoryDepth = 2;
    }
  } catch { /* noop */ }
}

export function closeDrawerNow({ fromPop = false } = {}) {
  closeBackdrop($("#stBack"), 400);
  currentView = "home";
  if (!fromPop && stHistoryDepth > 0) {
    const d = stHistoryDepth;
    stHistoryDepth = 0;
    suppressPop = true;
    try { history.go(-d); } catch { /* noop */ }
    setTimeout(() => { suppressPop = false; }, 120);
  } else {
    stHistoryDepth = 0;
  }
}
export function closeDrawer(opts) {
  popOverlay($("#stBack"), false);
  closeDrawerNow(opts);
}

function buildDrawer() {
  built = true;
  const drawer = $("#drawer");
  drawer.innerHTML = `
    <div class="drawer-head">
      <button id="stBackBtn" class="hbtn sm" aria-label="بازگشت" hidden>${icon("chevRight")}</button>
      <h2 id="drawerTitle">تنظیمات</h2>
      <span class="es-flex"></span>
      <button id="closeDrawer" class="hbtn" aria-label="بستن">${icon("x")}</button>
    </div>
    <div class="drawer-shell">
      <nav class="drawer-nav" id="drawerNav"></nav>
      <div class="drawer-body" id="drawerBody">
        ${viewHome()}${viewAppearance()}${viewEditor()}${viewSound()}${viewLibrary()}${viewCategories()}${viewData()}${viewTrash()}${viewAbout()}${viewHelp()}
      </div>
    </div>`;

  /* ناوبری عریض */
  $("#drawerNav").innerHTML = VIEWS.filter((v) => v.id !== "home").map((v) => `
    <button type="button" class="nav-row" data-nav="${v.id}">
      <span class="nav-ic">${icon(v.ic)}</span>
      <span class="nav-txt"><b>${v.label}</b><span>${v.hint || ""}</span></span>
    </button>`).join("");

  bindDrawer();
  syncValues();
}

function setView(id) {
  currentView = id;
  const drawer = $("#drawer");
  drawer.dataset.view = id;
  $$("#drawerBody .st-view").forEach((v) => v.classList.toggle("on", v.dataset.view === id));
  const meta = VIEWS.find((v) => v.id === id) || { label: "تنظیمات" };
  $("#drawerTitle").textContent = id === "trash" ? "زباله‌دان" : id === "help" ? "راهنما" : meta.label;
  $("#stBackBtn").hidden = !canGoBack(id);
  $$("#drawerNav .nav-row").forEach((b) => b.classList.toggle("on", b.dataset.nav === id));
  $("#drawerBody").scrollTop = 0;

  /* بخش‌های شرطی */
  syncConditionals();
  if (id === "appearance" && ["static", "live"].includes(PREFS.bgType)) renderWallpaperGrid();
  if (id === "library") renderLibrary();
  if (id === "categories") renderCatList();
  if (id === "trash") renderTrash();
  if (id === "data") renderUsage();
  if (id === "home") syncHomeValues();
}

function syncConditionals() {
  $$("[data-when]").forEach((el) => {
    const [pref, val] = el.dataset.when.split("-");
    const show = (pref === "bgType" && val === "wall" && ["static", "live"].includes(PREFS.bgType)) ||
                 (pref === "bgType" && val === "pattern" && PREFS.bgType === "pattern") ||
                 (pref === "sound" && val === "on" && PREFS.sound === "on");
    el.hidden = !show;
  });
}

function syncValues() {
  $$("#drawer [data-pref]").forEach((el) => {
    const pref = el.dataset.pref;
    if (!(pref in PREF_DEFAULTS)) return;
    const v = PREFS[pref];
    if (el.classList.contains("seg")) {
      $$("button[data-v]", el).forEach((b) => b.classList.toggle("on", String(b.dataset.v) === String(v)));
    } else if (el.classList.contains("bool")) {
      el.classList.toggle("on", v === "on" || v === true);
      el.setAttribute("aria-checked", v === "on" || v === true ? "true" : "false");
    } else if (el.type === "range") {
      el.value = v;
      const valEl = $(`[data-val="${pref}"]`);
      const unit = pref === "wallBlur" ? "px" : "%";
      if (valEl) valEl.textContent = faNum(v) + unit;
      el.style.setProperty("--val", ((v - el.min) / (el.max - el.min)) * 100 + "%");
    }
  });
  $$("#drawer .skin-opt[data-skin]").forEach((b) => b.classList.toggle("on", b.dataset.skin === PREFS.skin));
  $$("#drawer .swatch[data-accent]").forEach((b) => b.classList.toggle("on", b.dataset.accent === PREFS.accent));
  const noAccent = SKIN_DEFS[PREFS.skin]?.supportsAccent === false;
  const swWrap = $("#accentSwatches");
  const lockNote = $("#accentLockNote");
  if (swWrap) swWrap.classList.toggle("locked", noAccent);
  if (lockNote) lockNote.hidden = !noAccent;
  const clearWallBtn = $("#wallClearBtn");
  if (clearWallBtn) clearWallBtn.hidden = !PREFS.wall;
  syncConditionals();
  renderDevUpload();
}

function syncHomeValues() {
  const c = catById("") ;
  $("#stValTheme") && ($("#stValTheme").textContent = { dark: "تاریک", light: "روشن", system: "سیستم" }[PREFS.theme] || "تاریک");
  $("#stValSound") && ($("#stValSound").textContent = PREFS.sound === "on" ? "روشن" : "خاموش");
  $("#stValCat") && ($("#stValCat").textContent = fmtNum(DATA.categories.length) + " دسته");
  $("#stValVer") && ($("#stValVer").textContent = "v" + APP_VERSION);
  $("#stValTrash") && ($("#stValTrash").textContent = faNum(DATA.trash.length) + " مورد");
  $("#stAboutVer") && ($("#stAboutVer").textContent = "v" + APP_VERSION);
}

/* ── اتصال رویدادها ── */
function bindDrawer() {
  const body = $("#drawerBody");
  const drawerEl = $("#drawer");

  /* ناوبری و کنترل‌ها — روی کل کشو تا ستون ناوبری عریض هم کار کند */
  drawerEl.addEventListener("click", async (e) => {
    /* ناوبری */
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      const nextId = nav.dataset.nav;
      SFX.play("tick");
      if (nextId !== currentView) {
        setView(nextId);
        if (window.innerWidth < 1200) {
          try { history.pushState({ stDrawer: nextId }, ""); stHistoryDepth++; } catch { /* noop */ }
        }
      }
      return;
    }

    /* سگمنت‌ها */
    const segBtn = e.target.closest(".seg button[data-v]");
    if (segBtn && !segBtn.disabled) {
      const pref = segBtn.closest(".seg").dataset.pref;
      setPref(pref, segBtn.dataset.v);
      SFX.play("tick");
      if (pref === "bgType" && ["static", "live"].includes(PREFS.bgType)) {
        wallCatFilter = "all";
        const c = await loadCatalog();
        const isLive = PREFS.bgType === "live";
        const match = c.items.filter((x) => (isLive ? x.type === "live" : x.type !== "live"));
        const cur = match.find((x) => x.id === PREFS.wall);
        if (!cur && match.length) setPref("wall", match[0].id);
        else if (!cur) setPref("wall", "");
      }
      applyPrefs();
      syncValues();
      if (pref === "bgType" && ["static", "live"].includes(PREFS.bgType)) renderWallpaperGrid();
      return;
    }
    /* سوییچ‌ها */
    const boolBtn = e.target.closest(".bool[data-pref]");
    if (boolBtn) {
      const pref = boolBtn.dataset.pref;
      const nv = (PREFS[pref] === "on" || PREFS[pref] === true) ? "off" : "on";
      setPref(pref, nv);
      SFX.play("tick");
      applyPrefs();
      if (pref === "devMode") {
        renderDevUpload();
        import("../features/dev-dashboard.js").then(({ syncDevButton }) => syncDevButton());
      }
      syncValues();
      return;
    }
    /* اسکین‌ها */
    const skin = e.target.closest(".skin-opt[data-skin]");
    if (skin) {
      setPref("skin", skin.dataset.skin);
      SFX.play("tick");
      applyPrefs();
      syncValues();
      toast(`اسکین «${SKIN_DEFS[skin.dataset.skin]?.label || ""}» فعال شد`);
      return;
    }
    /* رنگ‌ها */
    const sw = e.target.closest(".swatch[data-accent]");
    if (sw) {
      setPref("accent", sw.dataset.accent);
      SFX.play("tick");
      applyPrefs();
      syncValues();
      toast(`رنگ تأکید «${ACCENT_DEFS[sw.dataset.accent]?.label || ""}» فعال شد`);
      return;
    }
  });

  /* اسلایدرها */
  body.addEventListener("input", (e) => {
    const r = e.target;
    if (r.type !== "range" || !r.dataset.pref) return;
    const pref = r.dataset.pref;
    const v = Number(r.value);
    PREFS[pref] = v;
    const valEl = $(`[data-val="${pref}"]`);
    if (valEl) valEl.textContent = faNum(v) + (pref === "wallBlur" ? "px" : "%");
    r.style.setProperty("--val", ((v - r.min) / (r.max - r.min)) * 100 + "%");
    applyPrefs();
  });
  body.addEventListener("change", (e) => {
    if (e.target.type === "range" && e.target.dataset.pref) setPref(e.target.dataset.pref, Number(e.target.value));
  });

  /* بازگشت (دکمه + سوایپ چپ/راست + دکمه/ژست برگشت سیستم) */
  $("#stBackBtn").addEventListener("click", () => { goSettingsBack(); });
  $("#closeDrawer").addEventListener("click", () => closeDrawer());
  $("#stBack").addEventListener("click", (e) => { if (e.target === $("#stBack")) closeDrawer(); });

  let swStart = null;
  drawerEl.addEventListener("touchstart", (e) => {
    if (window.innerWidth >= 1200 || e.touches.length !== 1) return;
    if (e.target.closest('input[type="range"], .slider-row, .wall-cats, .chips, .wall-grid')) return;
    swStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  drawerEl.addEventListener("touchend", (e) => {
    if (!swStart || window.innerWidth >= 1200 || !e.changedTouches.length) { swStart = null; return; }
    const dx = e.changedTouches[0].clientX - swStart.x;
    const dy = e.changedTouches[0].clientY - swStart.y;
    swStart = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      goSettingsBack();
    }
  }, { passive: true });

  window.addEventListener("popstate", () => {
    if (suppressPop) return;
    const back = $("#stBack");
    if (!back || back.hidden) return;
    stHistoryDepth = Math.max(0, stHistoryDepth - 1);
    if (canGoBack(currentView)) {
      SFX.play("tick");
      setView(PARENT[currentView] || "home");
    } else {
      closeDrawer({ fromPop: true });
    }
  });
  window.addEventListener("resize", () => {
    const back = $("#stBack");
    if (back && !back.hidden) $("#stBackBtn").hidden = !canGoBack(currentView);
  });

  /* صدا: تست */
  $("#soundTestBtn")?.addEventListener("click", () => { SFX.play("copy"); setTimeout(() => SFX.play("undo"), 260); });

  /* دسته‌ها */
  $("#addCatBtn")?.addEventListener("click", () => openCatModal(null));
  $("#catList")?.addEventListener("click", (e) => {
    const edit = e.target.closest("[data-cat-edit]");
    if (edit) { openCatModal(edit.dataset.catEdit); return; }
    const del = e.target.closest("[data-cat-del]");
    if (del) delCategory(del.dataset.catDel);
  });

  /* داده‌ها */
  $("#exportBtn")?.addEventListener("click", exportData);
  $("#importBtn")?.addEventListener("click", () => $("#importFile").click());
  $("#importFile")?.addEventListener("change", importData);
  $("#resetBtn")?.addEventListener("click", resetAll);

  /* زباله‌دان */
  $("#trashRestoreAllBtn")?.addEventListener("click", () => {
    import("../core/store.js").then(({ restoreAllTrash, commit }) => {
      const n = restoreAllTrash();
      toast(n ? `${faNum(n)} پرامپت بازگشت ✓` : "زباله‌دان خالی است");
      renderTrash(); renderChips(); renderGrid(); syncHomeValues();
    });
  });
  $("#trashEmptyBtn")?.addEventListener("click", async () => {
    if (!DATA.trash.length) { toast("زباله‌دان خالی است"); return; }
    const ok = await uiConfirm({ title: "خالی کردن زباله‌دان", msg: `${faNum(DATA.trash.length)} پرامپت برای همیشه پاک می‌شود.`, okText: "پاک کن", danger: true, okIcon: "trash" });
    if (!ok) return;
    import("../core/store.js").then(({ emptyTrash }) => { emptyTrash(); renderTrash(); syncHomeValues(); toast("زباله‌دان خالی شد"); SFX.play("del"); });
  });
  $("#trashList")?.addEventListener("click", (e) => {
    const res = e.target.closest("[data-trash-restore]");
    if (res) {
      import("../core/store.js").then(({ restoreFromTrash }) => {
        restoreFromTrash(res.dataset.trashRestore);
        renderTrash(); renderChips(); renderGrid(); syncHomeValues(); toast("بازگشت ✓"); SFX.play("undo");
      });
      return;
    }
    const pur = e.target.closest("[data-trash-purge]");
    if (pur) {
      import("../core/store.js").then(({ purgeFromTrash }) => {
        purgeFromTrash(pur.dataset.trashPurge);
        renderTrash(); syncHomeValues(); SFX.play("del");
      });
    }
  });

  /* درباره و به‌روزرسانی */
  $("#chlogBtn")?.addEventListener("click", openChangelog);
  $("#checkUpdateBtn")?.addEventListener("click", () => { SFX.play("tick"); checkForUpdate({ manual: true }); });
  $("#aboutInstallUpdateBtn")?.addEventListener("click", () => { SFX.play("tick"); applyUpdate(); });
  $("#drawerUpdateBtn")?.addEventListener("click", () => { SFX.play("tick"); applyUpdate(); });
  onUpdateChange(syncUpdateUI);
  window.addEventListener("devmodechange", () => { if (built) syncValues(); });

}

function syncUpdateUI(st) {
  const ug = $("#updateGroup");
  if (ug) ug.hidden = !st.ready;
  const card = $("#aboutUpdateCard");
  if (!card) return;
  card.dataset.state = st.status;
  const statusEl = $("#aboutUpdStatus");
  const metaEl = $("#aboutUpdMeta");
  const chkBtn = $("#checkUpdateBtn");
  const instBtn = $("#aboutInstallUpdateBtn");

  const labels = {
    idle: "بررسی خودکار فعال است",
    checking: "در حال بررسی نسخهٔ جدید…",
    downloading: "در حال دریافت و آماده‌سازی…",
    ready: "نسخهٔ جدید آمادهٔ نصب است",
    "up-to-date": "برنامه به آخرین نسخه به‌روز است",
    offline: "اتصال اینترنت برقرار نیست",
    unsupported: "سرویس‌ورکر در این حالت فعال نیست",
    error: "خطا در بررسی به‌روزرسانی",
  };
  if (statusEl) statusEl.textContent = labels[st.status] || labels.idle;
  if (metaEl) {
    metaEl.textContent = st.lastChecked
      ? `نسخهٔ ${APP_VERSION} · آخرین بررسی: ${relTime(st.lastChecked)}`
      : `نسخهٔ فعلی: ${APP_VERSION}`;
  }
  if (chkBtn) {
    chkBtn.disabled = st.checking;
    chkBtn.classList.toggle("is-spinning", st.checking);
  }
  if (instBtn) instBtn.hidden = !st.ready;
}

/* ── والپیپرها ── */
let wallCatFilter = "all";
const LIVE_PREV = {
  "koi-pond": "radial-gradient(circle at 30% 35%, rgba(237,148,87,0.45), transparent 45%), radial-gradient(circle at 72% 65%, rgba(70,197,148,0.35), transparent 55%), linear-gradient(135deg, #0b1c22, #102a33)",
  "particles": "radial-gradient(circle at 25% 30%, rgba(139,124,246,0.45), transparent 35%), radial-gradient(circle at 75% 70%, rgba(90,162,246,0.35), transparent 40%), linear-gradient(135deg, #0b0d18, #14182a)",
  "constellation": "radial-gradient(circle at 60% 28%, rgba(255,255,255,0.22), transparent 28%), radial-gradient(circle at 22% 72%, rgba(139,124,246,0.3), transparent 45%), linear-gradient(135deg, #080a12, #101526)",
  "flow": "linear-gradient(135deg, rgba(111,214,210,0.25), rgba(139,124,246,0.28), rgba(238,109,141,0.2)), #0d1018",
  "circuit": "linear-gradient(90deg, rgba(91,194,154,0.14) 1px, transparent 1px), linear-gradient(rgba(91,194,154,0.14) 1px, transparent 1px), linear-gradient(135deg, #08120e, #0e1e18)",
};

async function renderWallpaperGrid() {
  const catsEl = $("#wallCats");
  const gridEl = $("#wallGrid");
  const titleEl = $("#wallGalleryTitle");
  if (!gridEl) return;
  const isLiveMode = PREFS.bgType === "live";
  if (titleEl) titleEl.textContent = isLiveMode ? "والپیپرهای زنده" : "گالری تصاویر";

  const c = await loadCatalog();
  const curPlat = window.innerWidth <= 760 ? "mobile" : "desktop";
  const platItems = c.items.filter((x) =>
    (!x.platform || x.platform === "both" || x.platform === curPlat) &&
    (isLiveMode ? x.type === "live" : x.type !== "live")
  );
  const cats = [...new Set(platItems.map((x) => x.category))];
  if (wallCatFilter !== "all" && !cats.includes(wallCatFilter)) wallCatFilter = "all";
  const CAT_LABELS = { nature: "طبیعت", tech: "تکنولوژی", space: "فضا", abstract: "انتزاعی", game: "بازی", custom: "شخصی" };
  catsEl.hidden = cats.length <= 1;
  catsEl.innerHTML = cats.length > 1 ? `
    <button class="chip ${wallCatFilter === "all" ? "on" : ""}" data-wcat="all">همه</button>
    ${cats.map((k) => `<button class="chip ${wallCatFilter === k ? "on" : ""}" data-wcat="${esc(k)}">${CAT_LABELS[k] || esc(k)}</button>`).join("")}` : "";

  const items = platItems.filter((x) => wallCatFilter === "all" || x.category === wallCatFilter);
  const prefsWall = PREFS.wall;
  gridEl.innerHTML = items.length ? items.map((it) => {
    const isOn = prefsWall === it.id;
    const liveBg = LIVE_PREV[it.id] || "linear-gradient(135deg, color-mix(in srgb, var(--acc) 26%, #0b0c10), #141720)";
    return `
    <button type="button" class="wall-item ${isOn ? "on" : ""}" data-wall="${esc(it.id)}" data-wtype="${esc(it.type)}" data-tip="${esc(it.title)}">
      ${it.type === "live"
        ? `<span class="wall-live-prev" style="background:${liveBg};${it.id === "circuit" ? "background-size:14px 14px,14px 14px,100% 100%;" : ""}">${icon("zap")}</span><span class="wall-live-tag">زنده</span><span class="wall-name">${esc(it.title)}</span>`
        : `<img src="${it.thumb || it.src}" alt="${esc(it.title)}" loading="lazy" decoding="async"><span class="wall-name">${esc(it.title)}</span>`}
      ${isOn ? `<span class="wall-active-mark">${icon("check")}</span>` : ""}
      ${it.type === "custom" ? `<span class="wall-del" data-wdel="${esc(it.id)}" data-tip="حذف">${icon("trash")}</span>` : ""}
    </button>`;
  }).join("")
    : `<div class="wall-empty">${isLiveMode ? "والپیپر زنده‌ای موجود نیست" : "هنوز تصویری نیست"}</div>`;

  const clearBtn = $("#wallClearBtn");
  if (clearBtn && !clearBtn.dataset.bound) {
    clearBtn.dataset.bound = "1";
    clearBtn.addEventListener("click", () => {
      setPref("bgType", "none");
      setPref("wall", "");
      SFX.play("tick");
      applyPrefs();
      syncValues();
      renderWallpaperGrid();
      toast("والپیپر برداشته شد");
    });
  }
  if (!catsEl.dataset.bound) {
    catsEl.dataset.bound = "1";
    catsEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-wcat]");
      if (!b) return;
      wallCatFilter = b.dataset.wcat;
      renderWallpaperGrid();
    });
  }
  if (!gridEl.dataset.bound) {
    gridEl.dataset.bound = "1";
    gridEl.addEventListener("click", async (e) => {
      const del = e.target.closest("[data-wdel]");
      if (del) {
        e.stopPropagation();
        const ok = await uiConfirm({ title: "حذف والپیپر شخصی", msg: "از حافظهٔ مرورگر پاک می‌شود.", okText: "حذف", danger: true, okIcon: "trash" });
        if (!ok) return;
        await deleteWall(del.dataset.wdel);
        invalidateCatalog();
        if (PREFS.wall === del.dataset.wdel) { setPref("wall", ""); applyPrefs(); }
        renderWallpaperGrid();
        toast("حذف شد");
        return;
      }
      const b = e.target.closest("[data-wall]");
      if (!b) return;
      const wtype = b.dataset.wtype === "live" ? "live" : "static";
      setPref("bgType", wtype);
      setPref("wall", b.dataset.wall);
      SFX.play("tick");
      applyPrefs();
      syncValues();
      renderWallpaperGrid();
    });
  }
}

function renderDevUpload() {
  const slot = $("#devWallUpload");
  if (!slot) return;
  if (!import.meta.env?.DEV || PREFS.devMode !== "on") { slot.innerHTML = ""; return; }
  slot.innerHTML = `
    <div class="st-title" style="margin-top:10px">افزودن والپیپر <span class="dev-badge">${icon("cpu")}توسعه</span></div>
    <div class="drop-zone" id="wallDrop" role="button" tabindex="0">
      ${icon("upload")}
      <span>تصویر را اینجا بکش یا کلیک کن — چندتایی هم می‌شود</span>
      <span class="compress-note">خودکار به <b>WebP</b> فشرده می‌شود (حداکثر ۲۵۶۰px، کیفیت ۸۲٪) و در همین مرورگر ذخیره می‌ماند.</span>
    </div>
    <input type="file" id="wallFile" accept="image/*" multiple hidden />`;
  const dz = $("#wallDrop");
  const input = $("#wallFile");
  dz.addEventListener("click", () => input.click());
  dz.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); }
  });
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("over"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("over"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("over");
    if (e.dataTransfer?.files?.length) processWallFiles(e.dataTransfer.files);
  });
  input.addEventListener("change", () => {
    if (input.files?.length) {
      processWallFiles(input.files);
      input.value = "";
    }
  });
}

async function processWallFiles(files) {
  let done = 0;
  let lastId = "";
  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;
    try {
      toast(`فشرده‌سازی «${file.name}»…`);
      const before = file.size;
      const res = await compressImage(file, { maxSide: 2560, q: 0.82 });
      const id = "custom-" + uid();
      await putWall({
        id,
        title: file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "شخصی",
        blob: res.blob,
        thumb: res.thumb,
        size: res.size,
        w: res.w,
        h: res.h,
        platform: "both",
        createdAt: Date.now(),
      });
      lastId = id;
      const saved = Math.max(0, Math.round((1 - res.size / before) * 100));
      toast(`${file.name}: ${fmtBytes(before)} → ${fmtBytes(res.size)} (−${faNum(saved)}٪)`);
      done++;
    } catch (e) {
      console.error(e);
      toast(`پردازش «${file.name}» ناموفق بود`, "err");
    }
  }
  if (done) {
    invalidateCatalog();
    if (lastId) {
      setPref("bgType", "static");
      setPref("wall", lastId);
      applyPrefs();
      syncValues();
    }
    renderWallpaperGrid();
    SFX.play("copy");
  }
}

/* ── دسته‌ها ── */
function renderCatList() {
  const list = $("#catList");
  if (!list) return;
  list.innerHTML = DATA.categories.map((c) => {
    const n = DATA.prompts.filter((p) => p.cat === c.id).length;
    return `<div class="cat-row">
      <span class="cdot" style="background:${CAT_COLORS[c.color] || "var(--acc)"}"></span>
      <b>${esc(c.name)}</b>
      <span class="cnt">${faNum(n)}</span>
      <span class="cat-acts">
        <button class="hbtn sm" data-cat-edit="${esc(c.id)}" aria-label="ویرایش">${icon("edit")}</button>
        <button class="hbtn sm" data-cat-del="${esc(c.id)}" aria-label="حذف">${icon("trash")}</button>
      </span>
    </div>`;
  }).join("");
}

async function openCatModal(id) {
  const isNew = !id;
  const cur = id ? DATA.categories.find((c) => c.id === id) : null;
  const name = await uiConfirm({
    title: isNew ? "دستهٔ جدید" : "ویرایش دسته",
    msg: "",
    okText: "ذخیره",
    withField: { label: "نام دسته", value: cur?.name || "", placeholder: "مثلاً: یادگیری" },
    okIcon: "check",
  });
  if (!name) return;
  if (isNew) {
    const colors = ["b-vio", "b-blu", "b-cyn", "b-grn", "b-amb", "b-ros"];
    commit((d) => {
      d.categories.push({ id: "cat-" + uid(), name, color: colors[d.categories.length % colors.length] });
    });
    toast("دسته ساخته شد ✓");
  } else {
    commit((d) => { const c = d.categories.find((c) => c.id === id); if (c) c.name = name; });
    toast("ذخیره شد ✓");
  }
  renderCatList(); renderChips(); renderGrid(); syncHomeValues();
}

async function delCategory(id) {
  const n = DATA.prompts.filter((p) => p.cat === id).length;
  const ok = await uiConfirm({
    title: "حذف دسته",
    msg: n ? `${faNum(n)} پرامپت در این دسته «بی‌دسته» می‌شوند. دسته حذف می‌شود.` : "این دسته حذف شود؟",
    okText: "حذف",
    danger: true,
    okIcon: "trash",
  });
  if (!ok) return;
  commit((d) => {
    d.categories = d.categories.filter((c) => c.id !== id);
    for (const p of d.prompts) if (p.cat === id) p.cat = "";
  });
  if (activeCat === id) setActiveCat("all");
  renderCatList(); renderChips(); renderGrid(); syncHomeValues();
  SFX.play("del");
}

/* ── داده‌ها ── */
function exportData() {
  const payload = JSON.stringify(DATA, null, 1);
  const blob = new Blob([payload], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `promptam-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("خروجی گرفته شد ✓");
  SFX.play("copy");
}

async function importData(e) {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  let json;
  try { json = JSON.parse(await file.text()); }
  catch { toast("فایل JSON معتبر نیست", "err"); SFX.play("err"); return; }
  const items = Array.isArray(json) ? json : (json.prompts || []);
  const cats = json.categories || [];
  if (!items.length && !cats.length) { toast("پرامپتی در فایل نیست", "err"); return; }
  const choice = await uiChoice({
    title: "بازیابی داده‌ها",
    msg: `${faNum(items.length)} پرامپت در فایل است. چطور اضافه شود؟`,
    options: [
      { id: "merge", label: "ادغام" },
      { id: "replace", label: "جایگزینی کامل" },
    ],
  });
  if (choice === "cancel") return;
  if (choice === "replace") {
    const ok = await uiConfirm({ title: "جایگزینی کامل", msg: "همهٔ پرامپت‌های فعلی حذف و با فایل جایگزین می‌شوند.", okText: "جایگزین کن", danger: true, okIcon: "warn" });
    if (!ok) return;
    commit((d) => {
      d.prompts = [];
      d.trash = [];
      if (cats.length) {
        d.categories = cats.map((c) => ({ id: c.id, name: c.name || c.id, color: c.color || "b-vio" })).filter((c) => c.id);
      }
      for (const it of items) {
        d.prompts.unshift({
          id: uid(), title: it.title || "بدون عنوان", content: it.content || "",
          desc: it.desc || "", cat: d.categories.some((c) => c.id === it.cat) ? it.cat : "",
          tags: Array.isArray(it.tags) ? it.tags.slice(0, 8) : [], pinned: !!it.pinned,
          createdAt: it.createdAt || Date.now(), updatedAt: Date.now(),
        });
      }
    });
    toast("داده‌ها جایگزین شد ✓");
    SFX.play("copy");
    renderChips(); renderGrid(); renderTrash(); renderUsage(); syncHomeValues();
    return;
  }
  mergeImport(items, cats);
}

function mergeImport(items, cats) {
  let added = 0, skipped = 0;
  commit((d) => {
    for (const c of cats || []) {
      if (c && c.id && !d.categories.some((x) => x.id === c.id)) d.categories.push({ id: c.id, name: c.name || c.id, color: c.color || "b-vio" });
    }
    for (const it of items) {
      const t = String(it.title || "").trim();
      const cont = String(it.content || "");
      if (!t && !cont) { skipped++; continue; }
      if (d.prompts.some((p) => p.title === t && p.content === cont)) { skipped++; continue; }
      d.prompts.unshift({
        id: uid(),
        title: t || "بدون عنوان",
        content: cont,
        desc: it.desc || "",
        cat: d.categories.some((c) => c.id === it.cat) ? it.cat : "",
        tags: Array.isArray(it.tags) ? it.tags.slice(0, 8) : [],
        pinned: !!it.pinned,
        createdAt: it.createdAt || Date.now(),
        updatedAt: Date.now(),
      });
      added++;
    }
  });
  renderChips(); renderGrid(); renderTrash(); renderUsage(); syncHomeValues();
  toast(`${faNum(added)} اضافه شد${skipped ? ` · ${faNum(skipped)} تکراری رد شد` : ""} ✓`);
  SFX.play("copy");
}

async function resetAll() {
  const ok = await uiConfirm({
    title: "پاک‌سازی کامل",
    msg: "همهٔ پرامپت‌ها، دسته‌ها و ترجیحات پاک می‌شوند و اپ به حالت اول برمی‌گردد. قبل از این کار خروجی بگیر!",
    okText: "همه‌چیز پاک شود",
    danger: true,
    okIcon: "trash",
  });
  if (!ok) return;
  const ok2 = await uiConfirm({ title: "مطمئنی؟", msg: "این کار بازگشتی ندارد.", okText: "بله، پاک کن", danger: true, okIcon: "warn" });
  if (!ok2) return;
  localStorage.removeItem("promptam_vault");
  localStorage.removeItem("promptam_prefs");
  localStorage.removeItem("promptManager_public_v1");
  localStorage.removeItem("promptManagerPrefs_public_v1");
  location.reload();
}

async function renderUsage() {
  const fill = $("#usageFill");
  const txt = $("#usageTxt");
  const count = $("#usageCount");
  if (!fill) return;
  const bytes = new Blob([JSON.stringify(DATA)]).size;
  count.textContent = `${faNum(DATA.prompts.length)} پرامپت · ${fmtBytes(bytes)}`;
  try {
    const est = await navigator.storage?.estimate?.();
    if (est && est.quota) {
      const pct = clamp((est.usage / est.quota) * 100, 1, 100);
      fill.style.width = pct + "%";
      txt.textContent = `${fmtBytes(est.usage)} از ${fmtBytes(est.quota)}`;
      return;
    }
  } catch { /* noop */ }
  const limit = 5 * 1024 * 1024;
  fill.style.width = clamp((bytes / limit) * 100, 1, 100) + "%";
  txt.textContent = fmtBytes(bytes);
}

/* ── زباله‌دان ── */
function renderTrash() {
  const list = $("#trashList");
  if (!list) return;
  list.innerHTML = DATA.trash.length ? DATA.trash.map((p) => {
    const days = Math.max(0, 30 - Math.floor((Date.now() - (p.deletedAt || Date.now())) / 86400000));
    return `<div class="trash-row">
      <b>${esc(p.title)}</b>
      <span class="tr-when">${faNum(days)} روز مانده</span>
      <button class="hbtn sm" data-trash-restore="${esc(p.id)}" aria-label="بازگردانی">${icon("restore")}</button>
      <button class="hbtn sm dgr" data-trash-purge="${esc(p.id)}" aria-label="حذف همیشگی" style="color:var(--ros)">${icon("trash")}</button>
    </div>`;
  }).join("") : `<div class="wall-empty">زباله‌دان خالی است</div>`;
  $("#stValTrash") && ($("#stValTrash").textContent = faNum(DATA.trash.length) + " مورد");
}

/* ── تغییرات ── */
export function openChangelog() {
  $("#chlogList").innerHTML = CHANGELOG.map((c) => `
    <div class="chlog-ver">
      <h4><span>v${c.v}</span> ${c.items.length ? "تغییرات" : ""}<time>${c.date}</time></h4>
      <ul>${c.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>
    </div>`).join("");
  const back = $("#chlogBack");
  openBackdrop(back);
  pushOverlay(back, () => closeBackdrop(back));
}
export function closeChangelog() {
  popOverlay($("#chlogBack"));
  closeBackdrop($("#chlogBack"));
}

export function initSettingsUI() {
  $("#chlogX").addEventListener("click", closeChangelog);
  $("#chlogCloseBtn").addEventListener("click", closeChangelog);
  $("#chlogBack").addEventListener("click", (e) => { if (e.target === $("#chlogBack")) closeChangelog(); });
}
