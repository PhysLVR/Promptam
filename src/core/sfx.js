/* ═══ موتور صدا — سنتز سبک، ۴ تم ═══
   فقط بعد از اولین حرکت واقعی کاربر اجرا می‌شود (سیاست autoplay). */

const BASE_VOL = 0.22;
let ctx = null;
let master = null;
let enabled = false;
let volume = 60;
let themeName = "soft";

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 1;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass"; hp.frequency.value = 70;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = 14000;
  master.connect(hp); hp.connect(lp); lp.connect(ctx.destination);
  return ctx;
}

function vol() { return BASE_VOL * (volume / 100); }

/* یک نُت — سنتز جمعی هارمونیک‌ها */
function tone({ freq, dur = 0.12, delay = 0, sweep = 0, vol: v = 1, wave = "sine", lpf = 8000, partials = null, attack = 0.004, release = null }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const out = ctx.createGain();
  out.gain.value = 0;
  const fl = ctx.createBiquadFilter();
  fl.type = "lowpass"; fl.frequency.value = lpf;
  out.connect(fl); fl.connect(master);

  const rel = release ?? dur * 2.2;
  const peak = v * vol();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.linearRampToValueAtTime(peak, t0 + attack);
  out.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + rel);

  const parts = partials || [1];
  const falloff = 0.38;
  parts.forEach((mult, i) => {
    const o = ctx.createOscillator();
    o.type = wave;
    const f = freq * mult;
    o.frequency.setValueAtTime(f, t0);
    if (sweep) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + sweep), t0 + dur);
    const g = ctx.createGain();
    g.gain.value = i === 0 ? 1 : falloff ** i;
    o.connect(g); g.connect(out);
    o.start(t0);
    o.stop(t0 + dur + rel + 0.05);
  });
}

/* نویز فیلترشده — برای ضربه‌ها */
function noise({ dur = 0.06, vol: v = 1, lpf = 6000, hpf = 0, bp = 0, bpQ = 8, delay = 0 }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  let node = src;
  if (bp) {
    const f = ctx.createBiquadFilter();
    f.type = "bandpass"; f.frequency.value = bp; f.Q.value = bpQ;
    node.connect(f); node = f;
  } else {
    if (lpf) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lpf; node.connect(f); node = f; }
    if (hpf) { const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hpf; node.connect(f); node = f; }
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(v * vol(), t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  node.connect(g); g.connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

const GLASS = [1, 2.76, 5.4];
const BELL = [1, 2, 2.92, 4.1];

const THEMES = {
  soft: {
    copy() { tone({ freq: 523, dur: 0.1, vol: 0.9, partials: [1, 1.5] }); tone({ freq: 784, dur: 0.12, delay: 0.045, vol: 0.55, partials: [1, 1.5] }); },
    del() { tone({ freq: 196, dur: 0.14, vol: 0.85, sweep: -60, lpf: 2600 }); noise({ dur: 0.08, vol: 0.3, lpf: 1600 }); },
    undo() { tone({ freq: 440, dur: 0.08, vol: 0.7 }); tone({ freq: 659, dur: 0.12, delay: 0.07, vol: 0.6 }); tone({ freq: 880, dur: 0.14, delay: 0.14, vol: 0.45 }); },
    err() { tone({ freq: 233, dur: 0.13, vol: 0.9, wave: "triangle" }); tone({ freq: 207, dur: 0.16, delay: 0.11, vol: 0.85, wave: "triangle" }); },
    tick() { noise({ dur: 0.025, vol: 0.42, hpf: 4800 }); tone({ freq: 1318, dur: 0.03, vol: 0.28 }); },
  },
  crystal: {
    copy() { tone({ freq: 1046, dur: 0.16, vol: 0.75, partials: GLASS, lpf: 12000 }); tone({ freq: 1568, dur: 0.2, delay: 0.05, vol: 0.4, partials: GLASS, lpf: 12000 }); },
    del() { tone({ freq: 494, dur: 0.14, vol: 0.7, partials: GLASS, sweep: -180 }); noise({ dur: 0.06, vol: 0.22, hpf: 3200 }); },
    undo() { [784, 1046, 1318].forEach((f, i) => tone({ freq: f, dur: 0.14, delay: i * 0.06, vol: 0.5, partials: GLASS })); },
    err() { tone({ freq: 415, dur: 0.12, vol: 0.7, partials: GLASS }); tone({ freq: 370, dur: 0.15, delay: 0.09, vol: 0.65, partials: GLASS }); },
    tick() { tone({ freq: 1975, dur: 0.05, vol: 0.3, partials: GLASS }); },
  },
  wood: {
    copy() { noise({ dur: 0.05, vol: 0.9, bp: 900, bpQ: 5 }); noise({ dur: 0.04, vol: 0.5, bp: 1400, bpQ: 6, delay: 0.05 }); },
    del() { noise({ dur: 0.09, vol: 1, bp: 480, bpQ: 3 }); tone({ freq: 130, dur: 0.1, vol: 0.5, sweep: -40, lpf: 900 }); },
    undo() { noise({ dur: 0.045, vol: 0.7, bp: 800, bpQ: 5 }); noise({ dur: 0.05, vol: 0.7, bp: 1050, bpQ: 5, delay: 0.07 }); },
    err() { noise({ dur: 0.07, vol: 0.9, bp: 320, bpQ: 4 }); noise({ dur: 0.09, vol: 0.8, bp: 260, bpQ: 4, delay: 0.1 }); },
    tick() { noise({ dur: 0.02, vol: 0.5, bp: 1700, bpQ: 7 }); },
  },
  digital: {
    copy() { tone({ freq: 660, dur: 0.05, vol: 0.6, wave: "square", lpf: 5200 }); tone({ freq: 990, dur: 0.05, delay: 0.055, vol: 0.55, wave: "square", lpf: 5200 }); },
    del() { tone({ freq: 330, dur: 0.07, vol: 0.7, wave: "square", sweep: -140, lpf: 3600 }); noise({ dur: 0.05, vol: 0.3, lpf: 4200, delay: 0.06 }); },
    undo() { tone({ freq: 587, dur: 0.05, vol: 0.5, wave: "square", lpf: 5200 }); tone({ freq: 880, dur: 0.05, delay: 0.06, vol: 0.5, wave: "square", lpf: 5200 }); tone({ freq: 1174, dur: 0.06, delay: 0.12, vol: 0.45, wave: "square", lpf: 5200 }); },
    err() { tone({ freq: 220, dur: 0.09, vol: 0.7, wave: "sawtooth", lpf: 2600 }); tone({ freq: 220, dur: 0.09, delay: 0.12, vol: 0.7, wave: "sawtooth", lpf: 2600 }); },
    tick() { tone({ freq: 1760, dur: 0.02, vol: 0.3, wave: "square", lpf: 9000 }); },
  },
};

let _unlocked = false;
function _unlock() {
  if (_unlocked) return;
  _unlocked = true;
  const c = ensureCtx();
  if (c && c.state === "suspended") c.resume().catch(() => {});
}
window.addEventListener("pointerdown", _unlock, { capture: true, once: true });
window.addEventListener("keydown", _unlock, { capture: true, once: true });

export const SFX = {
  play(name) {
    if (!enabled || !ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const th = THEMES[themeName] || THEMES.soft;
    try { th[name] && th[name](); } catch { /* بی‌صدا */ }
  },
  setEnabled(v) { enabled = !!v; },
  setVolume(v) { volume = Number(v) || 0; },
  setTheme(t) { if (THEMES[t]) themeName = t; },
  isEnabled() { return enabled; },
};
