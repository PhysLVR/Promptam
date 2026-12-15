/* @wallpaper
   title: حوض کوی
   category: nature
   tags: canvas, koi, fish, pond, calm
   engine: Canvas 2D
   cost: medium
*/

import {
  TAU, clamp, wrapAng, toRgb, rgba, makeCanvas, fit2d, watchSize, localPointer,
} from "../shared/canvas.js";

/* ═══════════════ ابزارها ═══════════════ */

const N = 13;

/* پروفایل بدن کوی (نسبت عرض در هر مهره):
   پوزهٔ گرد پهن → بیشینه عرض ~۲۵٪ طول → ساقهٔ دم باریک */
const PROFILE = new Float32Array([
  0.64, 0.92, 1.04, 1.10, 1.08, 1.02, 0.94,
  0.82, 0.68, 0.53, 0.39, 0.26, 0.17,
]);

let C = {};

function mix(a, b, k) {
  const A = toRgb(a), B = toRgb(b);
  return "rgb(" +
    Math.round(A[0] + (B[0] - A[0]) * k) + "," +
    Math.round(A[1] + (B[1] - A[1]) * k) + "," +
    Math.round(A[2] + (B[2] - A[2]) * k) + ")";
}

function h2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi);
  const c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/* Chaikin روی چندضلعی بسته */
function chaikin(src, sn, dst) {
  let d = 0;
  for (let i = 0; i < sn; i++) {
    const j = i + 1 === sn ? 0 : i + 1;
    const ax = src[i * 2], ay = src[i * 2 + 1];
    const bx = src[j * 2], by = src[j * 2 + 1];
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    dst[d++] = ax + (mx - ax) * 0.25; dst[d++] = ay + (my - ay) * 0.25;
    dst[d++] = bx - (bx - mx) * 0.25; dst[d++] = by - (by - my) * 0.25;
  }
  return d >> 1;
}

function pathFrom(g, pts, n) {
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 1; i < n; i++) g.lineTo(pts[i * 2], pts[i * 2 + 1]);
  g.closePath();
}

/* ═══════════════ ماهی ═══════════════ */
class Fish {
  constructor(x, y, size) {
    this.maxR = size;
    this.link = size * 1.02;
    this.len = this.link * (N - 1);
    this.jx = new Float32Array(N);
    this.jy = new Float32Array(N);
    this.ja = new Float32Array(N);
    this.jr = new Float32Array(N);
    for (let i = 0; i < N; i++) this.jr[i] = PROFILE[i] * size;

    this.head = Math.random() * TAU;
    this.hx = x; this.hy = y;
    for (let i = 0; i < N; i++) {
      this.ja[i] = this.head;
      this.jx[i] = x - Math.cos(this.head) * this.link * i;
      this.jy[i] = y - Math.sin(this.head) * this.link * i;
    }

    this.spd0 = size * (2.8 + Math.random() * 0.9);
    this.spd = this.spd0 * 0.65;
    this.wander = this.head;
    this.seed = Math.random() * 97;
    this.phase = Math.random() * TAU;
    this.boost = 0;
    this.lastTurn = 0;            // نرم‌شدهٔ نرخ چرخش برای باله‌ها

    /* ماشین حالت حرکتی: ۰ گشت‌زنی، ۱ ایست‌وشنا */
    this.mode = 0;
    this.modeT = 4 + Math.random() * 8;

    /* ماشین حالت بلع */
    this.gulp = 0;                // 0 none | 1 open | 2 snap | 3 swallow
    this.gulpT = 0;
    this.gulpFood = null;
    this.gillBeat = 0;            // 0..1 ضربهٔ آبشش
    this.mouthOpen = 0;

    this.raw = new Float32Array(256);
    this.bufA = new Float32Array(1024);
    this.bufB = new Float32Array(1024);
    this.sil = this.bufA;
    this.silN = 0;

    this.buildPattern();
  }

  /* ── الگوی کوی: چهار سبک هنری اصیل (کوهاکو، بنی‌گوی، شوا، سانکه) ── */
  buildPattern() {
    const rand = Math.random;
    const P = [];
    const blob = (r0) => {
      const arr = [{ du: 0, dv: 0, dr: r0 }];
      const bn = 2 + (rand() * 3 | 0);
      for (let k = 0; k < bn; k++) {
        arr.push({
          du: (rand() - 0.5) * 0.14,
          dv: (rand() - 0.5) * 0.42,
          dr: r0 * (0.58 + rand() * 0.42),
        });
      }
      return arr;
    };
    const add = (color, n, rmin, rmax, umin, umax) => {
      for (let i = 0; i < n; i++) {
        P.push({
          color,
          u: umin + rand() * (umax - umin),
          v: (rand() - 0.5) * 0.95,
          blobs: blob(rmin + rand() * (rmax - rmin)),
        });
      }
    };

    const style = rand();
    if (style < 0.32) {
      /* کوهاکو: سفید صدفی + لکه‌های قرمز لاکی */
      this.baseKey = "koiBase";
      this.finStyle = "pearl";
      add("red", 2 + (rand() * 2 | 0), 0.22, 0.36, 0.08, 0.86);
      if (rand() < 0.45) add("red", 1, 0.17, 0.23, 0.0, 0.08);
    } else if (style < 0.56) {
      /* بنی‌گوی: قرمز لاکی یکدست با خط پشتی روشن */
      this.baseKey = "koiCrimson";
      this.finStyle = "crimson";
      if (rand() < 0.35) add("white", 1, 0.10, 0.16, 0.72, 0.90);
    } else if (style < 0.80) {
      /* شوا / سرمه‌ای-مشکی با پوزهٔ سفید و خال‌های قرمز کناری */
      this.baseKey = "koiInk";
      this.finStyle = "ink";
      add("white", 1, 0.14, 0.22, -0.02, 0.09);
      if (rand() < 0.65) add("red", 2, 0.11, 0.18, 0.28, 0.78);
    } else {
      /* سانکه: سفید صدفی + قرمز لاکی + خال‌های جوهر مشکی */
      this.baseKey = "koiBase";
      this.finStyle = "pearl";
      add("red", 2, 0.20, 0.32, 0.10, 0.82);
      add("black", 2, 0.08, 0.14, 0.22, 0.84);
    }
    this.patches = P;
  }

  update(dt, W, H, px, py, pActive, foods, fishes, t) {
    /* ── ۱) سرگردانی نرم ── */
    this.wander = wrapAng(this.wander +
      (vnoise(t * 0.055 + this.seed, this.seed * 0.37) - 0.5) * 2.0 * dt);
    let sx = Math.cos(this.wander);
    let sy = Math.sin(this.wander);

    /* ── ۲) ماشین حالت حرکت ── */
    this.modeT -= dt;
    if (this.modeT <= 0) {
      if (this.mode === 0) { this.mode = 1; this.modeT = 1.6 + Math.random() * 2.4; }
      else { this.mode = 0; this.modeT = 5 + Math.random() * 9; }
    }
    if (this.boost > 0.3 && this.mode === 1) {
      this.mode = 0; this.modeT = 3 + Math.random() * 2;
    }

    /* ── ۳) مرز با پیش‌بینی مسیر ── */
    const m = Math.min(150, Math.min(W, H) * 0.20);
    const la = 1.6 + this.spd * 0.018;
    const fx = this.hx + Math.cos(this.head) * this.spd * la;
    const fy = this.hy + Math.sin(this.head) * this.spd * la;
    let wall = 0;
    if (fx < m) wall = Math.max(wall, (m - fx) / m);
    if (fx > W - m) wall = Math.max(wall, (fx - (W - m)) / m);
    if (fy < m) wall = Math.max(wall, (m - fy) / m);
    if (fy > H - m) wall = Math.max(wall, (fy - (H - m)) / m);
    if (wall > 0) {
      const dx = W * 0.5 - this.hx, dy = H * 0.5 - this.hy;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const w = wall * 3.4;
      sx += (dx / d) * w; sy += (dy / d) * w;
      if (wall > 0.3 && this.mode === 1) { this.mode = 0; this.modeT = 4; }
    }

    /* ── ۴) گریز از اشاره‌گر ── */
    if (pActive) {
      const ax = this.hx - px, ay = this.hy - py;
      const d2 = ax * ax + ay * ay;
      const R = 230;
      if (d2 < R * R && d2 > 4) {
        const d = Math.sqrt(d2);
        const w = 1 - d / R;
        sx += (ax / d) * w * 5;
        sy += (ay / d) * w * 5;
        this.boost = Math.max(this.boost, w * 0.9);
      }
    }

    /* ── ۵) غذا ── */
    let best = null, bd = Infinity;
    for (let i = 0; i < foods.length; i++) {
      const f = foods[i];
      if (f.claimed && f.claimed !== this) continue;
      const dx = f.x - this.hx, dy = f.y - this.hy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = f; }
    }
    const chaseR = 660;
    let foodD = Infinity;
    if (best) {
      foodD = Math.sqrt(bd) || 1;
      if (foodD < chaseR && this.gulp === 0) {
        const w = 3.0 + 6.5 * Math.pow(1 - foodD / chaseR, 1.4);
        sx += ((best.x - this.hx) / foodD) * w;
        sy += ((best.y - this.hy) / foodD) * w;
        if (this.mode === 1) { this.mode = 0; this.modeT = 6; }
        if (foodD < 200) this.boost = Math.max(this.boost, 1.15);
        else if (foodD < 420) this.boost = Math.max(this.boost, 0.75);
        else this.boost = Math.max(this.boost, 0.40);

        /* شروع بلع: نزدیک + رو به غذا */
        const eatR = this.maxR * 2.15;
        const hd = Math.cos(this.head) * (best.x - this.hx) + Math.sin(this.head) * (best.y - this.hy);
        if (foodD < eatR && hd > foodD * 0.35) {
          this.gulp = 1; this.gulpT = 0; this.gulpFood = best;
          best.claimed = this;
        }
      }
    }

    /* ── فیزیک بلع ── */
    this.updateGulp(dt, foods);

    /* ── ۶) جدایی اجتماعی نرم ── */
    for (let i = 0; i < fishes.length; i++) {
      const o = fishes[i];
      if (o === this) continue;
      const ax = this.hx - o.hx, ay = this.hy - o.hy;
      const d2 = ax * ax + ay * ay;
      const R = this.maxR + o.maxR + 48;
      if (d2 < R * R && d2 > 0.5) {
        const d = Math.sqrt(d2);
        const w = (1 - d / R) * 3.8;
        sx += (ax / d) * w; sy += (ay / d) * w;
      }
    }

    /* ── ۷) چرخش نرم و باوقار ── */
    const desired = Math.atan2(sy, sx);
    const da = wrapAng(desired - this.head);
    const chasing = foodD < chaseR;
    const baseTurn = this.spd / (this.len * 0.40);
    const turnCap = clamp(baseTurn * (chasing ? 2.2 : 1.05), 0.45, 5.5);
    const turnStep = clamp(da, -turnCap * dt, turnCap * dt);
    this.head = wrapAng(this.head + turnStep);
    /* نرخ چرخش نرم‌شده — برای حرکت پویا باله‌ها */
    this.lastTurn += (turnStep / Math.max(dt, 1e-4) - this.lastTurn) * Math.min(1, dt * 6);

    /* ── ۸) سرعت: شتاب متعادل + سر خوردن آرام در آب ── */
    const turnSlow = 1 - 0.30 * Math.min(1, Math.abs(da) / 1.5);
    const modeF = this.mode === 1 ? 0.30 : 1;
    let target = this.spd0 * modeF * (1 + this.boost) * turnSlow;
    if (this.gulp === 1) target *= 0.60;
    else if (this.gulp === 2) target *= 1.25;
    else if (this.gulp === 3) target *= 0.48;
    const k = target < this.spd ? 1.5 : 3.8;
    this.spd += (target - this.spd) * Math.min(1, dt * k);
    this.boost *= Math.exp(-dt * 1.6);

    this.hx += Math.cos(this.head) * this.spd * dt;
    this.hy += Math.sin(this.head) * this.spd * dt;

    /* جلوگیری ملایم از روی هم افتادن کامل */
    for (let i = 0; i < fishes.length; i++) {
      const o = fishes[i];
      if (o === this) continue;
      const ax = this.hx - o.hx, ay = this.hy - o.hy;
      const d2 = ax * ax + ay * ay;
      const minD = (this.maxR + o.maxR) * 0.95;
      if (d2 < minD * minD && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const push = (minD - d) * 0.18;
        this.hx += (ax / d) * push;
        this.hy += (ay / d) * push;
      }
    }

    this.hx = clamp(this.hx, 24, Math.max(24, W - 24));
    this.hy = clamp(this.hy, 24, Math.max(24, H - 24));

    /* ── ۹) ستون فقرات: موج آرام و متناسب با سرعت ── */
    const gait = clamp(this.spd / this.spd0, 0.20, 1.65);
    this.phase += dt * (1.9 + gait * 3.8);
    let amp = 0.055 + 0.13 * Math.min(gait, 1.45);
    if (this.gulp === 3) {
      const s = this.gulpT / 0.45;
      amp *= 1 - 0.35 * Math.sin(s * Math.PI);
    }
    this.ja[0] = this.head;
    this.jx[0] = this.hx;
    this.jy[0] = this.hy;

    const kS = 1 - Math.exp(-dt * 15);
    for (let i = 1; i < N; i++) {
      const env = 0.16 + 0.84 * Math.pow(i / (N - 1), 1.32);
      const bend = Math.sin(this.phase - i * 0.55) * amp * env;
      this.ja[i] = wrapAng(this.ja[i] +
        wrapAng(this.ja[i - 1] + bend - this.ja[i]) * kS);
      this.jx[i] = this.jx[i - 1] - Math.cos(this.ja[i]) * this.link;
      this.jy[i] = this.jy[i - 1] - Math.sin(this.ja[i]) * this.link;
    }

    /* ضربهٔ آبشش */
    if (this.gillBeat > 0) this.gillBeat = Math.max(0, this.gillBeat - dt * 1.6);
  }

  /* ── ماشین حالت بلع: open → snap → swallow ── */
  updateGulp(dt, foods) {
    const R = this.maxR;
    if (this.gulp === 0) {
      /* دهان در حرکت عادی کمی نفس می‌کشد */
      this.mouthOpen += (0.02 + 0.025 * Math.sin(this.phase * 0.9) - this.mouthOpen) * Math.min(1, dt * 4);
      return;
    }
    this.gulpT += dt;
    const f = this.gulpFood;

    if (this.gulp === 1) {
      /* باز شدن دهان + مکش */
      const T = 0.30;
      const p = clamp(this.gulpT / T, 0, 1);
      this.mouthOpen = p * p * (3 - 2 * p);            /* ease */
      if (f) {
        const mx = this.jx[0] + Math.cos(this.ja[0]) * R * 1.15;
        const my = this.jy[0] + Math.sin(this.ja[0]) * R * 1.15;
        const pull = Math.min(1, dt * 9);
        f.x += (mx - f.x) * pull;
        f.y += (my - f.y) * pull;
      }
      if (this.gulpT >= T) { this.gulp = 2; this.gulpT = 0; }
    } else if (this.gulp === 2) {
      /* بسته شدن سریع — غذا گرقته می‌شود */
      const T = 0.13;
      const p = clamp(this.gulpT / T, 0, 1);
      this.mouthOpen = 1 - p;
      if (p >= 1) {
        if (f && foods.includes(f)) {
          const idx = foods.indexOf(f);
          foods.splice(idx, 1);
        }
        this.gillBeat = 1;
        this.gulp = 3; this.gulpT = 0;
      }
    } else if (this.gulp === 3) {
      /* هضم: دهان بسته، آبشش دو ضربه */
      const T = 0.5;
      const p = clamp(this.gulpT / T, 0, 1);
      this.mouthOpen = 0.04 * (1 - p);
      if (p >= 1) {
        this.gulp = 0; this.gulpT = 0; this.gulpFood = null;
        this.boost = Math.max(this.boost, 0.3);
      }
    }
  }

  buildSil() {
    const raw = this.raw;
    let n = 0;

    /* پوزهٔ تیزتر و هیدرودینامیک — کمی کشیده‌تر هنگام باز شدن دهان */
    const a0 = this.ja[0], r0 = this.jr[0];
    const cA = Math.cos(a0), sA = Math.sin(a0);
    const HEAD_STEPS = 6;
    for (let k = 0; k <= HEAD_STEPS; k++) {
      const phi = -Math.PI / 2 + (k / HEAD_STEPS) * Math.PI;
      const fwd = Math.cos(phi) * (1.06 + this.mouthOpen * 0.10);
      const lat = Math.sin(phi) * (1 + this.mouthOpen * 0.05);
      raw[n++] = this.jx[0] + cA * r0 * fwd - sA * r0 * lat;
      raw[n++] = this.jy[0] + sA * r0 * fwd + cA * r0 * lat;
    }

    for (let i = 1; i < N; i++) {
      const a = this.ja[i], r = this.jr[i];
      raw[n++] = this.jx[i] - Math.sin(a) * r;
      raw[n++] = this.jy[i] + Math.cos(a) * r;
    }

    const aT = this.ja[N - 1], rT = this.jr[N - 1];
    const cT = Math.cos(aT), sT = Math.sin(aT);
    const TAIL_STEPS = 4;
    for (let k = 1; k < TAIL_STEPS; k++) {
      const beta = Math.PI / 2 - (k / TAIL_STEPS) * Math.PI;
      const cb = Math.cos(beta), sb = Math.sin(beta);
      raw[n++] = this.jx[N - 1] + (-cT * cb - sT * sb) * rT * 1.05;
      raw[n++] = this.jy[N - 1] + (-sT * cb + cT * sb) * rT * 1.05;
    }

    for (let i = N - 1; i >= 1; i--) {
      const a = this.ja[i], r = this.jr[i];
      raw[n++] = this.jx[i] + Math.sin(a) * r;
      raw[n++] = this.jy[i] - Math.cos(a) * r;
    }

    let sn = n >> 1;
    let src = raw, dst = this.bufA, tmp;
    for (let p = 0; p < 3; p++) {
      sn = chaikin(src, sn, dst);
      tmp = src; src = dst; dst = tmp;
    }
    this.sil = src;
    this.silN = sn;
  }

  drawPattern(g) {
    const P = this.patches;
    for (let pi = 0; pi < P.length; pi++) {
      const patch = P[pi];
      g.fillStyle =
        patch.color === "red" ? C.koiRed :
        patch.color === "black" ? C.koiBlack : C.koiBase;
      for (let bi = 0; bi < patch.blobs.length; bi++) {
        const b = patch.blobs[bi];
        const u = clamp(patch.u + b.du, -0.05, 1.05);
        const v = patch.v + b.dv;

        const iF = u * (N - 1);
        const i0 = Math.max(0, Math.min(N - 2, Math.floor(iF)));
        const i1 = Math.min(N - 1, i0 + 1);
        const tt = clamp(iF - i0, 0, 1);

        const jx = this.jx[i0] * (1 - tt) + this.jx[i1] * tt;
        const jy = this.jy[i0] * (1 - tt) + this.jy[i1] * tt;
        const a = Math.atan2(this.jy[i1] - this.jy[i0],
                             this.jx[i1] - this.jx[i0]);
        const r = this.jr[i0] * (1 - tt) + this.jr[i1] * tt;

        const px = jx - Math.sin(a) * v * r;
        const py = jy + Math.cos(a) * v * r;
        const rad = b.dr * this.maxR;

        g.beginPath();
        g.ellipse(px, py, rad * 1.5, rad, a, 0, TAU);
        g.fill();
      }
    }
  }

  finPal() {
    if (this.finStyle === "crimson") {
      return {
        fill: C.finRed, mem: C.memRed, edge: C.finEdgeRed, ray: C.finRayRed,
      };
    }
    if (this.finStyle === "ink") {
      return {
        fill: C.finInk, mem: C.memInk, edge: C.finEdgeInk, ray: C.finRayInk,
      };
    }
    return {
      fill: C.fin, mem: C.membrane, edge: C.finEdge, ray: C.finRay,
    };
  }

  /* ═══════════ دم دوشاخهٔ هنری و ظریف (الهام‌گرفته از نقاشی ژاپنی) ═══════════ */
  drawTail(g) {
    const R = this.maxR;
    const i = N - 1;
    const bx = this.jx[i], by = this.jy[i];
    const baseA = this.ja[i] + Math.PI;
    const fp = this.finPal();

    const gait = clamp(this.spd / this.spd0, 0.15, 1.5);
    const tailWavePhase = this.phase - (N - 1) * 0.55 - 0.35;
    const wave = Math.sin(tailWavePhase) * (0.18 + 0.18 * gait);
    const midA = baseA + wave;
    const L = R * 2.35;
    const spread = 0.44 + 0.07 * Math.sin(tailWavePhase * 0.5);

    const mx = bx + Math.cos(midA) * L * 0.54;
    const my = by + Math.sin(midA) * L * 0.54;

    const topA = midA - spread;
    const botA = midA + spread;
    const tx = bx + Math.cos(topA) * L;
    const ty = by + Math.sin(topA) * L;
    const btx = bx + Math.cos(botA) * L;
    const bty = by + Math.sin(botA) * L;

    const nbx = -Math.sin(baseA), nby = Math.cos(baseA);
    const sw = R * 0.18;

    const c1x = bx + Math.cos(midA - spread * 0.72) * L * 0.52;
    const c1y = by + Math.sin(midA - spread * 0.72) * L * 0.52;
    const c2x = bx + Math.cos(midA + spread * 0.72) * L * 0.52;
    const c2y = by + Math.sin(midA + spread * 0.72) * L * 0.52;

    const notchX = mx + Math.cos(midA) * L * 0.08;
    const notchY = my + Math.sin(midA) * L * 0.08;

    g.beginPath();
    g.moveTo(bx - nbx * sw, by - nby * sw);
    g.quadraticCurveTo(c1x, c1y, tx, ty);
    g.quadraticCurveTo(
      (tx + notchX) * 0.5 + Math.cos(topA) * R * 0.14,
      (ty + notchY) * 0.5 + Math.sin(topA) * R * 0.14,
      notchX, notchY
    );
    g.quadraticCurveTo(
      (btx + notchX) * 0.5 + Math.cos(botA) * R * 0.14,
      (bty + notchY) * 0.5 + Math.sin(botA) * R * 0.14,
      btx, bty
    );
    g.quadraticCurveTo(c2x, c2y, bx + nbx * sw, by + nby * sw);
    g.closePath();

    g.fillStyle = fp.fill;
    g.fill();
    g.strokeStyle = fp.edge;
    g.lineWidth = Math.max(0.8, R * 0.04);
    g.stroke();

    /* رگه‌های ظریف دم در هر دو شاخه */
    g.save();
    g.clip();
    g.strokeStyle = fp.ray;
    g.lineWidth = Math.max(0.45, R * 0.018);
    const RAYS = 7;
    for (let k = 0; k < RAYS; k++) {
      const u = k / (RAYS - 1) * 2 - 1;
      const ra = midA + u * spread * 0.9;
      const rl = L * (0.68 + 0.32 * Math.abs(u));
      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo(
        bx + Math.cos(midA + u * spread * 0.45) * rl * 0.5,
        by + Math.sin(midA + u * spread * 0.45) * rl * 0.5,
        bx + Math.cos(ra) * rl,
        by + Math.sin(ra) * rl
      );
      g.stroke();
    }
    g.restore();
  }

  /* ═══════════ باله‌های کناری — خم‌شده به سمت بدن با پاروزنی پویا ═══════════
     زاویهٔ پایه رو به عقب (هم‌راستا با بدن) است، نه ۹۰ درجه ثابت؛
     با هر موج شنا باله باز و جمع می‌شود و در سرعت بالا جمع‌تر می‌ماند. */
  drawSideFins(g) {
    const R = this.maxR;
    const fp = this.finPal();
    const specs = [
      { idx: 2, size: 1.00, spread: 0.78, sweep: 2.38, isPelvic: false },   /* سینه‌ای */
      { idx: 9, size: 0.62, spread: 0.38, sweep: 2.52, isPelvic: true },    /* لگنی (عقبی) */
    ];
    const gait = clamp(this.spd / this.spd0, 0.20, 1.65);
    const turnN = clamp(this.lastTurn / 2.2, -1, 1);

    for (let si = 0; si < specs.length; si++) {
      const sp = specs[si];
      const idx = sp.idx;
      const a = this.ja[idx];
      const nxA = -Math.sin(a), nyA = Math.cos(a);
      /* هم‌فاز با موج ستون فقرات و بالهٔ پشتی در همین مهره */
      const spineWave = this.phase - idx * 0.55;

      for (let side = -1; side <= 1; side += 2) {
        let centerA, extend, waveBase, flapAmp, swayBias = 0;
        const speedTuck = clamp((gait - 0.85) * 0.20, 0, 0.20);
        const turnK = clamp(side * turnN, -1, 1);

        if (sp.isPelvic) {
          /* باله‌های عقبی: هم‌گام با موج بالهٔ پشتی و ضربهٔ دم (مخالف هم در چپ و راست) */
          waveBase = spineWave - 0.45;
          const lateralSway = Math.sin(waveBase);
          const sideSync = side * lateralSway;
          const swing = (0.20 + 0.14 * clamp(gait, 0.25, 1.45)) * sideSync;
          centerA = a + side * (sp.sweep + speedTuck - turnK * 0.14) + side * swing;
          extend = 1 + turnK * 0.12 - sideSync * 0.10 - clamp((gait - 1.05) * 0.08, 0, 0.10);
          flapAmp = 0.14 * (0.45 + Math.min(gait, 1.4) * 0.55);
          swayBias = Math.sin(waveBase - 0.65) * (0.14 + 0.10 * clamp(gait, 0.25, 1.4));
        } else {
          /* باله‌های سینه‌ای: پاروزنی نرم و متعادل رو به عقب */
          waveBase = spineWave + (side > 0 ? 0 : 0.65);
          const scull = Math.sin(waveBase) + 0.22 * Math.sin(2 * waveBase);
          const swing = (0.18 + 0.10 * clamp(gait, 0.25, 1.4)) * scull;
          centerA = a + side * (sp.sweep + speedTuck + swing - turnK * 0.16);
          extend = 1 + turnK * 0.14 - clamp((gait - 1.05) * 0.08, 0, 0.10);
          flapAmp = 0.10 * (0.4 + Math.min(gait, 1.4) * 0.5);
        }

        const L = R * 2.48 * sp.size * extend;
        const RAYS = 8;
        const basePts = [];
        const tips = [];
        const quads = [];

        for (let k = 0; k < RAYS; k++) {
          const u = k / (RAYS - 1);

          /* اتصال خطی در امتداد پهلوی بدن برای هر دو بالهٔ جلو و عقب */
          const sIdx = sp.isPelvic
            ? idx - 0.50 + u * 1.25
            : idx - 0.35 + u * 1.05;
          const i0 = Math.floor(sIdx);
          const f = sIdx - i0;
          const i1 = Math.min(N - 1, i0 + 1);
          const jxS = this.jx[i0] + (this.jx[i1] - this.jx[i0]) * f;
          const jyS = this.jy[i0] + (this.jy[i1] - this.jy[i0]) * f;
          const jaS = this.ja[i0] + wrapAng(this.ja[i1] - this.ja[i0]) * f;
          const jrS = this.jr[i0] + (this.jr[i1] - this.jr[i0]) * f;
          const nxS = -Math.sin(jaS), nyS = Math.cos(jaS);
          const bx = jxS + nxS * side * jrS * 0.78;
          const by = jyS + nyS * side * jrS * 0.78;

          let rayA, rayL;

          if (sp.isPelvic) {
            const flap = Math.sin(waveBase - u * 1.15) * flapAmp;
            rayA = centerA + side * (u - 0.36) * sp.spread + flap;
            /* پروفایل نوک‌تیز با قلهٔ مشخص در یک‌سوم جلویی */
            const peakU = 0.286;
            const dist = u <= peakU ? (peakU - u) / peakU : (u - peakU) / (1 - peakU);
            const profile = 0.18 + 0.76 * Math.pow(1 - dist, 1.35);
            rayL = L * profile;
          } else {
            const flap = Math.sin(waveBase - u * 1.15) * flapAmp;
            rayA = centerA + side * (-0.36 + u * sp.spread) + flap * side;
            /* مثلث منفرجه با رأس تیز در لبهٔ جلویی (u=0) و باریک‌شدن به سمت اتصال عقبی */
            const profile = 0.96 * Math.pow(1 - u, 0.85) + 0.14 * u;
            rayL = L * profile;
          }

          /* انحنای رو به عقب در نوک باله + هم‌سویی با جریان آب در باله‌های عقبی */
          const tipBend = rayA + side * (0.14 + u * 0.08) + swayBias * (0.55 + u * 0.65);
          const ex = bx + Math.cos(rayA) * rayL * 0.55 + Math.cos(tipBend) * rayL * 0.45;
          const ey = by + Math.sin(rayA) * rayL * 0.55 + Math.sin(tipBend) * rayL * 0.45;
          basePts.push([bx, by]);
          tips.push([ex, ey]);
          quads.push([
            bx + Math.cos(rayA) * rayL * 0.52,
            by + Math.sin(rayA) * rayL * 0.52,
            ex, ey
          ]);
        }

        const leadCtrlX = (basePts[0][0] + tips[0][0]) / 2 + Math.cos(centerA - side * 0.42) * L * (sp.isPelvic ? 0.08 : 0.13);
        const leadCtrlY = (basePts[0][1] + tips[0][1]) / 2 + Math.sin(centerA - side * 0.42) * L * (sp.isPelvic ? 0.08 : 0.13);
        const trailCtrlX = (basePts[RAYS - 1][0] + tips[RAYS - 1][0]) / 2 - Math.cos(a) * L * 0.08;
        const trailCtrlY = (basePts[RAYS - 1][1] + tips[RAYS - 1][1]) / 2 - Math.sin(a) * L * 0.08;

        /* پردهٔ نازک بین رشته‌ها */
        g.beginPath();
        g.moveTo(basePts[0][0], basePts[0][1]);
        g.quadraticCurveTo(leadCtrlX, leadCtrlY, tips[0][0], tips[0][1]);
        for (let k = 1; k < RAYS; k++) {
          const midx = (tips[k - 1][0] + tips[k][0]) / 2;
          const midy = (tips[k - 1][1] + tips[k][1]) / 2;
          g.quadraticCurveTo(midx, midy, tips[k][0], tips[k][1]);
        }
        g.quadraticCurveTo(trailCtrlX, trailCtrlY, basePts[RAYS - 1][0], basePts[RAYS - 1][1]);
        g.closePath();
        g.fillStyle = fp.mem;
        g.fill();

        /* رشته‌های مویی */
        g.strokeStyle = fp.ray;
        g.lineWidth = Math.max(0.5, R * 0.020);
        g.lineCap = "round";
        for (let k = 0; k < RAYS; k++) {
          g.beginPath();
          g.moveTo(basePts[k][0], basePts[k][1]);
          g.quadraticCurveTo(quads[k][0], quads[k][1], quads[k][2], quads[k][3]);
          g.stroke();
        }

        /* لبهٔ نرم پرده با اتصال کامل به بدن */
        g.strokeStyle = fp.edge;
        g.lineWidth = Math.max(0.7, R * 0.03);
        g.beginPath();
        g.moveTo(basePts[0][0], basePts[0][1]);
        g.quadraticCurveTo(leadCtrlX, leadCtrlY, tips[0][0], tips[0][1]);
        for (let k = 1; k < RAYS; k++) {
          const midx = (tips[k - 1][0] + tips[k][0]) / 2;
          const midy = (tips[k - 1][1] + tips[k][1]) / 2;
          g.quadraticCurveTo(midx, midy, tips[k][0], tips[k][1]);
        }
        g.quadraticCurveTo(trailCtrlX, trailCtrlY, basePts[RAYS - 1][0], basePts[RAYS - 1][1]);
        g.stroke();
      }
    }
  }

  /* ── بالهٔ پشتی: نوار ابریشمی ظریف با کنتراست و موج ملایم غوطه‌وری در آب ── */
  drawDorsalFin(g) {
    const R = this.maxR;
    const i0 = 3, i1 = 9;
    const len = i1 - i0;
    const halfW = 0.125;

    const top = [];
    const bot = [];
    const crest = [];
    for (let i = i0; i <= i1; i++) {
      const u = (i - i0) / len;
      const a = this.ja[i];
      const nx = -Math.sin(a), ny = Math.cos(a);
      const jx = this.jx[i], jy = this.jy[i];
      const bump = Math.pow(Math.sin(u * Math.PI), 0.85);
      const h = R * halfW * bump;
      /* موج لطیف غوطه‌وری باله در جریان آب — هم‌فاز با موج ستون فقرات و باله‌های عقبی */
      const drift = Math.sin(this.phase - i * 0.55 - 0.45) * R * 0.14 * Math.sin(u * Math.PI);
      crest.push([jx + nx * drift, jy + ny * drift]);
      top.push([jx + nx * (drift + h), jy + ny * (drift + h)]);
      bot.push([jx + nx * (drift - h), jy + ny * (drift - h)]);
    }

    const traceSmooth = () => {
      g.beginPath();
      g.moveTo(top[0][0], top[0][1]);
      for (let k = 1; k < top.length; k++) {
        const p0 = top[k - 1], p1 = top[k];
        g.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5);
      }
      const last = top[top.length - 1];
      g.lineTo(last[0], last[1]);
      for (let k = bot.length - 1; k >= 1; k--) {
        const p0 = bot[k], p1 = bot[k - 1];
        g.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5);
      }
      g.lineTo(bot[0][0], bot[0][1]);
      g.closePath();
    };

    const memCol = this.finStyle === "crimson"
      ? "rgba(255,232,222,0.42)"
      : this.finStyle === "ink"
        ? "rgba(195,210,228,0.34)"
        : "rgba(155,164,178,0.32)";
    const rayCol = this.finStyle === "crimson"
      ? "rgba(110,18,16,0.32)"
      : this.finStyle === "ink"
        ? "rgba(220,232,246,0.30)"
        : "rgba(70,76,88,0.34)";
    const crestCol = this.finStyle === "crimson"
      ? "rgba(255,248,238,0.82)"
      : this.finStyle === "ink"
        ? "rgba(232,240,250,0.78)"
        : "rgba(255,255,255,0.78)";

    /* سایهٔ نرم زیر باله برای عمق‌دهی روی بدنه */
    g.save();
    g.translate(R * 0.06, R * 0.08);
    traceSmooth();
    g.fillStyle = "rgba(0,0,0,0.14)";
    g.fill();
    g.restore();

    traceSmooth();
    g.fillStyle = memCol;
    g.fill();
    g.strokeStyle = rayCol;
    g.lineWidth = Math.max(0.55, R * 0.022);
    g.stroke();

    /* رگه‌های خیلی ظریف مایل به عقب */
    g.save();
    traceSmooth();
    g.clip();
    g.strokeStyle = rayCol;
    g.lineWidth = Math.max(0.45, R * 0.016);
    g.lineCap = "round";
    for (let i = i0 + 1; i < i1; i++) {
      const idx = i - i0;
      const a = this.ja[i];
      const bx = this.jx[i], by = this.jy[i];
      const cx = crest[idx][0] - Math.cos(a) * R * 0.16;
      const cy = crest[idx][1] - Math.sin(a) * R * 0.16;
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(cx, cy);
      g.stroke();
    }
    g.restore();

    /* خط تاج ظریف و درخشان باله */
    g.beginPath();
    g.moveTo(crest[0][0], crest[0][1]);
    for (let k = 1; k < crest.length; k++) {
      const p0 = crest[k - 1], p1 = crest[k];
      g.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5);
    }
    g.strokeStyle = crestCol;
    g.lineWidth = Math.max(0.85, R * 0.042);
    g.lineCap = "round";
    g.stroke();
  }

  /* ═══════════ دهان — نه لب؛ یک منفذ کوچک زیرین ═══════════
     بسته: خط نازک محو در لبهٔ جلو. باز: بیضی تیرهٔ واقعی. */
  drawMouth(g) {
    const R = this.maxR;
    const a0 = this.ja[0];
    const cA = Math.cos(a0), sA = Math.sin(a0);
    const hx = this.jx[0], hy = this.jy[0];
    const r0 = this.jr[0];
    const open = clamp(this.mouthOpen, 0, 1);

    const fwd = r0 * (0.99 + open * 0.10);
    const cx = hx + cA * fwd;
    const cy = hy + sA * fwd;

    g.save();
    g.translate(cx, cy);
    g.rotate(a0);

    if (open < 0.22) {
      /* بسته: فقط یک سایهٔ نازک درون لبهٔ سر */
      g.beginPath();
      g.ellipse(0, 0, r0 * 0.085, r0 * 0.16, 0, 0, TAU);
      g.fillStyle = C.mouthLine;
      g.fill();
    } else {
      /* باز: حفرهٔ واقعی — لبه هم‌خانوادهٔ بدن */
      const w = r0 * (0.12 + open * 0.26);
      const h = r0 * (0.09 + open * 0.22);
      g.beginPath();
      g.ellipse(0, 0, w, h, 0, 0, TAU);
      g.fillStyle = C.mouthRim;
      g.fill();
      if (open > 0.3) {
        g.beginPath();
        g.ellipse(0, 0, w * 0.58, h * 0.58, 0, 0, TAU);
        g.fillStyle = C.mouthCavity;
        g.fill();
      }
    }
    g.restore();
  }

  /* ── سر: سبیل‌های ظریف، چشم‌های هماهنگ و آبشش ── */
  drawHead(g) {
    const R = this.maxR;

    /* ۱) سبیل‌های ظریف کوی (دو جفت کوتاه و لطیف در طرفین پوزه) */
    const a0 = this.ja[0], r0 = this.jr[0];
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const nx0 = -s0, ny0 = c0;
    const barbelCol = this.finStyle === "crimson"
      ? "rgba(245,195,180,0.78)"
      : this.finStyle === "ink"
        ? "rgba(218,226,236,0.78)"
        : "rgba(244,234,214,0.82)";
    g.strokeStyle = barbelCol;
    g.lineWidth = Math.max(0.65, R * 0.034);
    g.lineCap = "round";
    for (let side = -1; side <= 1; side += 2) {
      const sway = Math.sin(this.phase * 0.9 + side * 0.6) * 0.09;
      const bx = this.jx[0] + c0 * r0 * 0.86 + nx0 * side * r0 * 0.44;
      const by = this.jy[0] + s0 * r0 * 0.86 + ny0 * side * r0 * 0.44;
      const ba = a0 + side * (1.15 + sway);
      const bLen = R * 0.46;
      const cx = bx + Math.cos(ba - side * 0.25) * bLen * 0.52;
      const cy = by + Math.sin(ba - side * 0.25) * bLen * 0.52;
      const ex = bx + Math.cos(ba + side * 0.28) * bLen;
      const ey = by + Math.sin(ba + side * 0.28) * bLen;
      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke();
    }

    /* ۲) چشم‌های بیضیِ کناری هماهنگ با پالت ماهی */
    const t = 0.28;
    const px = this.jx[0] * (1 - t) + this.jx[1] * t;
    const py = this.jy[0] * (1 - t) + this.jy[1] * t;
    const pa = Math.atan2(this.jy[1] - this.jy[0], this.jx[1] - this.jx[0]);
    const nx = -Math.sin(pa), ny = Math.cos(pa);
    const rr = this.jr[0] * (1 - t) + this.jr[1] * t;
    const erX = R * 0.145;
    const erY = R * 0.095;
    const ringCol = this.finStyle === "crimson"
      ? "rgba(245,205,190,0.85)"
      : this.finStyle === "ink"
        ? "rgba(215,224,235,0.88)"
        : "rgba(214,178,108,0.88)";

    for (let side = -1; side <= 1; side += 2) {
      const ex = px + nx * side * rr * 0.82;
      const ey = py + ny * side * rr * 0.82;
      const ea = pa + side * 0.12;

      g.save();
      g.translate(ex, ey);
      g.rotate(ea);

      g.beginPath();
      g.ellipse(0, 0, erX, erY, 0, 0, TAU);
      g.fillStyle = ringCol;
      g.fill();

      g.beginPath();
      g.ellipse(0, side * erY * 0.08, erX * 0.70, erY * 0.68, 0, 0, TAU);
      g.fillStyle = C.eye;
      g.fill();

      g.beginPath();
      g.arc(erX * 0.24, -side * erY * 0.18, erY * 0.24, 0, TAU);
      g.fillStyle = "rgba(255,255,255,0.82)";
      g.fill();

      g.restore();
    }

    /* آبشش — هنگام هضم پررنگ‌تر و جلو‌عقب */
    const ga = this.ja[2];
    const gfx = Math.cos(ga), gfy = Math.sin(ga);
    const gnx = -Math.sin(ga), gny = Math.cos(ga);
    const gr = this.jr[2];
    const beat = this.gillBeat;
    const push = Math.sin(beat * Math.PI * 2) * 0.10 * beat;
    g.strokeStyle = beat > 0.05
      ? rgbaMix(C.gillStrong, beat * 0.8)
      : C.gill;
    g.lineWidth = Math.max(0.8, R * (0.05 + beat * 0.03));
    g.lineCap = "round";
    for (let side = -1; side <= 1; side += 2) {
      g.beginPath();
      g.moveTo(this.jx[2] + gfx * gr * (0.55 + push) + gnx * side * gr * 0.92,
               this.jy[2] + gfy * gr * (0.55 + push) + gny * side * gr * 0.92);
      g.quadraticCurveTo(
        this.jx[2] + gnx * side * gr * 0.95,
        this.jy[2] + gny * side * gr * 0.95,
        this.jx[2] - gfx * gr * (0.48 - push) + gnx * side * gr * 0.62,
        this.jy[2] - gfy * gr * (0.48 - push) + gny * side * gr * 0.62);
      g.stroke();
    }
  }

  draw(g) {
    this.buildSil();
    const s = this.sil, n = this.silN;
    g.lineJoin = "round";

    /* سایه روی بستر */
    g.save();
    g.translate(5, 9);
    pathFrom(g, s, n);
    g.fillStyle = C.shadow;
    g.fill();
    g.restore();

    /* ۱) دم — پشت بدنه */
    this.drawTail(g);

    /* ۲) باله‌های کناری — زیر بدنه */
    this.drawSideFins(g);

    /* ۳) بدنه */
    g.save();
    pathFrom(g, s, n);
    g.clip();

    g.fillStyle = C[this.baseKey];
    g.fill();

    this.drawPattern(g);

    /* پولک‌های ظریف و کم‌رنگ پشت بدن */
    g.strokeStyle = this.finStyle === "pearl" ? C.scaleLight : C.scaleDark;
    g.lineWidth = Math.max(0.6, this.maxR * 0.032);
    for (let i = 2; i <= 9; i++) {
      const a = this.ja[i];
      const r = this.jr[i] * 0.62;
      const nx = -Math.sin(a), ny = Math.cos(a);
      for (let row = -1; row <= 1; row++) {
        const ox = this.jx[i] + nx * row * r * 0.46;
        const oy = this.jy[i] + ny * row * r * 0.46;
        g.beginPath();
        g.arc(ox, oy, this.maxR * 0.19, a - 0.95, a + 0.95);
        g.stroke();
      }
    }

    pathFrom(g, s, n);
    g.strokeStyle = C.rimShade;
    g.lineWidth = this.maxR * 0.34;
    g.stroke();

    g.beginPath();
    g.moveTo(this.jx[1], this.jy[1]);
    for (let i = 2; i < N - 1; i++) g.lineTo(this.jx[i], this.jy[i]);
    g.lineCap = "round";
    g.strokeStyle = C.spineHi;
    g.lineWidth = this.maxR * 0.11;
    g.stroke();

    g.restore();

    /* ۳.۵) بالهٔ پشتی */
    this.drawDorsalFin(g);

    /* خط دور — ملایم‌تر از قبل تا کارتونی نشود */
    pathFrom(g, s, n);
    g.strokeStyle = C.outline;
    g.lineWidth = Math.max(1.2, this.maxR * 0.075);
    g.stroke();

    /* ۴) دهان */
    this.drawMouth(g);

    /* ۵) چشم و آبشش */
    this.drawHead(g);
  }
}

/* کمکی: رنگ با آلفای اضافه */
function rgbaMix(color, k) {
  /* رنگ rgba(…) یا rgb(…) را با آلفای k ترکیب می‌کند */
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (!m) return color;
  const parts = m[1].split(",").map((x) => x.trim());
  const base = parts.slice(0, 3).join(",");
  return `rgba(${base},${Math.min(1, (+parts[3] || 1) * k + k)})`;
}

/* ═══════════════ والپیپر ═══════════════ */

export default {
  meta: {
    title: "حوض کوی",
    category: "nature",
    tags: ["canvas", "koi", "fish", "pond"],
    engine: "Canvas 2D",
    cost: "medium",
  },

  mount(container, ctx) {
    const cv = makeCanvas(container);
    const g = cv.getContext("2d");

    let W = 0, H = 0, DPR = 1;
    let running = false, raf = 0, last = 0, t = 0;
    let PAL = ctx.pal;

    let pondCv = null, blobCv = null;

    let fishes = [];
    let pads = [];
    let lotuses = [];
    let foods = [];
    let ripples = [];
    let blobs = [];

    let prevDown = false;
    let lastRX = -1e9, lastRY = -1e9;
    let autoRipple = 0.8;
    let ptr = { x: 0, y: 0, active: false, down: false };

    /* ---------- رنگ‌ها ---------- */
    function buildColors(pal) {
      const dark = !pal.light;
      C = {
        pondZero: rgba(pal.deep, 0),
        pondMid: rgba(pal.deep, dark ? 0.30 : 0.15),
        pondDeep: rgba(pal.deep, dark ? 0.62 : 0.36),
        dust: dark ? "#cfe8ff" : "#3a5a8a",
        vig0: rgba(pal.deep, 0),
        vig1: rgba(pal.deep, dark ? 0.46 : 0.24),
        blob: pal.cyn,
        pad: mix(pal.cyn, dark ? "#08251c" : "#1d5c3a", dark ? 0.62 : 0.35),
        padEdge: mix(pal.cyn, dark ? "#02110c" : "#0f3d26", dark ? 0.85 : 0.60),
        padVein: rgba(pal.deep, dark ? 0.45 : 0.28),
        petal: pal.ros,
        petalDeep: mix(pal.ros, pal.vio, 0.40),
        pollen: pal.amb,

        /* پرده‌ها و رشته‌ها (سه پالت اختصاصی برای سفید، قرمز و مشکی) */
        fin: dark ? "rgba(244,238,224,0.84)" : "rgba(255,252,244,0.90)",
        membrane: dark ? "rgba(244,238,224,0.52)" : "rgba(255,252,244,0.62)",
        finRed: dark ? "rgba(182,42,36,0.88)" : "rgba(194,46,38,0.86)",
        memRed: dark ? "rgba(182,42,36,0.72)" : "rgba(194,46,38,0.72)",
        finEdgeRed: dark ? "rgba(110,18,16,0.65)" : "rgba(130,22,18,0.55)",
        finRayRed: dark ? "rgba(255,220,210,0.28)" : "rgba(255,230,220,0.34)",
        finInk: dark ? "rgba(38,48,62,0.86)" : "rgba(42,52,68,0.86)",
        memInk: dark ? "rgba(38,48,62,0.74)" : "rgba(42,52,68,0.74)",
        finEdgeInk: dark ? "rgba(205,218,232,0.40)" : "rgba(20,26,34,0.48)",
        finRayInk: dark ? "rgba(210,224,240,0.22)" : "rgba(220,232,245,0.28)",
        membraneDorsal: dark ? "rgba(235,228,212,0.22)" : "rgba(246,240,226,0.26)",
        finRayDorsal: dark ? "rgba(20,22,30,0.14)" : "rgba(30,34,46,0.12)",
        finStrand: dark ? "rgba(24,26,34,0.42)" : "rgba(36,40,52,0.36)",
        finEdge: dark ? "rgba(10,12,18,0.52)" : "rgba(20,22,32,0.45)",
        finEdgeSoft: dark ? "rgba(10,12,18,0.34)" : "rgba(20,22,32,0.30)",
        finRay: dark ? "rgba(15,17,24,0.28)" : "rgba(30,32,44,0.24)",
        outline: dark ? "rgba(8,10,16,0.72)" : "rgba(18,20,30,0.62)",
        rimShade: rgba(pal.deep, dark ? 0.08 : 0.06),
        spineHi: "rgba(255,255,255,0.14)",
        spineLuminous: "rgba(255,248,232,0.34)",
        scaleLight: "rgba(120,108,92,0.13)",
        scaleDark: "rgba(255,250,240,0.14)",
        eye: "#14161f",
        eyeRing: dark ? "#c99b44" : "#d4a84f",
        gill: rgba(pal.deep, dark ? 0.26 : 0.20),
        gillStrong: "rgba(30,40,55,0.50)",
        /* دهان: منفذ — نه لب */
        mouthLine: dark ? "rgba(120,95,70,0.30)" : "rgba(130,105,78,0.26)",
        mouthRim: dark ? "#cdbfa4" : "#d8caa9",
        mouthCavity: dark ? "#4a3d30" : "#584a3a",
        koiBase: dark ? "#f0e8d6" : "#f7f1e3",
        koiCrimson: dark ? "#b92a24" : "#c63028",
        koiInk: dark ? "#222c38" : "#283442",
        koiRed: dark ? "#bd2e26" : "#c8342a",
        koiBlack: dark ? "#1c222c" : "#222935",
        shadow: dark ? "rgba(2,6,16,0.34)" : "rgba(40,60,110,0.18)",
        food: pal.amb,
        foodGlow: rgba(pal.amb, 0.55),
        ripple: dark ? pal.cyn : pal.blu,
      };
    }

    function buildBlob() {
      const S = 192;
      if (!blobCv) {
        blobCv = document.createElement("canvas");
        blobCv.width = S; blobCv.height = S;
      }
      const b = blobCv.getContext("2d");
      b.clearRect(0, 0, S, S);
      const gr = b.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      gr.addColorStop(0, rgba(C.blob, 0.85));
      gr.addColorStop(0.50, rgba(C.blob, 0.30));
      gr.addColorStop(1, rgba(C.blob, 0));
      b.fillStyle = gr;
      b.fillRect(0, 0, S, S);
    }

    /* ---------- حوض ---------- */
    function bakePond() {
      if (!W || !H) return;
      if (!pondCv) pondCv = document.createElement("canvas");
      const pw = Math.max(1, Math.round(W * DPR));
      const ph = Math.max(1, Math.round(H * DPR));
      if (pondCv.width !== pw) pondCv.width = pw;
      if (pondCv.height !== ph) pondCv.height = ph;

      const p = pondCv.getContext("2d");
      p.setTransform(DPR, 0, 0, DPR, 0, 0);
      p.clearRect(0, 0, W, H);

      p.fillStyle = PAL.bg;
      p.fillRect(0, 0, W, H);
      const grd = p.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, C.pondZero);
      grd.addColorStop(0.55, C.pondMid);
      grd.addColorStop(1, C.pondDeep);
      p.fillStyle = grd;
      p.fillRect(0, 0, W, H);

      const count = clamp(Math.round((W * H) / 8000), 40, 260);
      p.fillStyle = C.dust;
      for (let i = 0; i < count; i++) {
        p.globalAlpha = 0.10 + Math.random() * 0.30;
        p.beginPath();
        p.arc(Math.random() * W, Math.random() * H,
          0.35 + Math.random() * 1.6, 0, TAU);
        p.fill();
      }
      p.globalAlpha = 1;

      const vg = p.createRadialGradient(
        W / 2, H / 2, Math.min(W, H) * 0.22,
        W / 2, H / 2, Math.max(W, H) * 0.70
      );
      vg.addColorStop(0, C.vig0);
      vg.addColorStop(1, C.vig1);
      p.fillStyle = vg;
      p.fillRect(0, 0, W, H);
    }

    /* ---------- چیدمان ---------- */
    function buildDecor() {
      const area = W * H;

      const padCount = clamp(Math.round(area / 260000), 3, 7);
      pads = [];
      for (let i = 0; i < padCount; i++) {
        pads.push({
          x: 50 + Math.random() * Math.max(1, W - 100),
          y: 50 + Math.random() * Math.max(1, H - 100),
          r: clamp(Math.min(W, H) * (0.045 + Math.random() * 0.045), 22, 92),
          a: Math.random() * TAU,
          spin: (Math.random() - 0.5) * 0.07,
          ph: Math.random() * TAU,
          gap: 0.30 + Math.random() * 0.26,
          veins: 6 + ((Math.random() * 6) | 0),
        });
      }

      const loCount = clamp(Math.round(area / 700000), 1, 3);
      lotuses = [];
      for (let i = 0; i < loCount; i++) {
        lotuses.push({
          x: 70 + Math.random() * Math.max(1, W - 140),
          y: 70 + Math.random() * Math.max(1, H - 140),
          r: clamp(Math.min(W, H) * (0.035 + Math.random() * 0.025), 16, 54),
          a: Math.random() * TAU,
          ph: Math.random() * TAU,
          spin: (Math.random() - 0.5) * 0.05,
        });
      }

      blobs = [];
      for (let i = 0; i < 9; i++) {
        blobs.push({
          x: Math.random(), y: Math.random(),
          s: 0.18 + Math.random() * 0.30,
          ph: Math.random() * TAU,
          sp: 0.05 + Math.random() * 0.09,
        });
      }
    }

    function buildFish() {
      const area = W * H;
      const count = clamp(Math.round(area / 340000) + 3, 4, 8);
      const base = clamp(Math.min(W, H) * 0.025, 10, 24);
      fishes = [];
      for (let i = 0; i < count; i++) {
        fishes.push(new Fish(
          70 + Math.random() * Math.max(1, W - 140),
          70 + Math.random() * Math.max(1, H - 140),
          base * (0.76 + Math.random() * 0.48)
        ));
      }
    }

    function layout() {
      const f = fit2d(cv, g);
      W = f.w; H = f.h; DPR = f.dpr;
      bakePond();
      buildDecor();
      if (!fishes.length) buildFish();
    }

    /* ---------- رندر تزئین ---------- */
    function drawPad(g2, p2, tt) {
      const bob = Math.sin(tt * 0.5 + p2.ph) * 2.2;
      g2.save();
      g2.translate(p2.x + bob * 0.6, p2.y + bob);
      g2.rotate(p2.a + tt * p2.spin);

      g2.beginPath();
      g2.moveTo(0, 0);
      g2.arc(0, 0, p2.r, p2.gap, TAU - p2.gap);
      g2.closePath();
      g2.fillStyle = C.pad;
      g2.fill();

      g2.strokeStyle = C.padVein;
      g2.lineWidth = Math.max(0.8, p2.r * 0.045);
      const vn = Math.max(4, p2.veins);
      for (let i = 0; i < vn; i++) {
        const a = p2.gap + (TAU - 2 * p2.gap) * (i / (vn - 1));
        g2.beginPath();
        g2.moveTo(0, 0);
        g2.lineTo(Math.cos(a) * p2.r * 0.92, Math.sin(a) * p2.r * 0.92);
        g2.stroke();
      }

      g2.beginPath();
      g2.arc(0, 0, p2.r, p2.gap, TAU - p2.gap);
      g2.strokeStyle = C.padEdge;
      g2.lineWidth = Math.max(1.2, p2.r * 0.07);
      g2.stroke();

      g2.restore();
    }

    function petalPath(g2, a, len, w) {
      const dx = Math.cos(a), dy = Math.sin(a);
      const nx = -dy, ny = dx;
      const c1x = dx * len * 0.45 + nx * w;
      const c1y = dy * len * 0.45 + ny * w;
      const c2x = dx * len * 0.45 - nx * w;
      const c2y = dy * len * 0.45 - ny * w;
      g2.beginPath();
      g2.moveTo(0, 0);
      g2.quadraticCurveTo(c1x, c1y, dx * len, dy * len);
      g2.quadraticCurveTo(c2x, c2y, 0, 0);
      g2.closePath();
    }

    function drawLotus(g2, L, tt) {
      const bob = Math.sin(tt * 0.42 + L.ph) * 2.0;
      g2.save();
      g2.translate(L.x, L.y + bob);
      g2.rotate(L.a + tt * L.spin);

      for (let ring = 0; ring < 3; ring++) {
        const rr = L.r * (1 - ring * 0.26);
        const cnt = 8 - ring * 2;
        const off = ring * 0.36;
        g2.fillStyle = ring === 0 ? C.petal : C.petalDeep;
        for (let i = 0; i < cnt; i++) {
          petalPath(g2, off + TAU * i / cnt, rr, rr * 0.44);
          g2.fill();
        }
      }

      g2.beginPath();
      g2.arc(0, 0, L.r * 0.24, 0, TAU);
      g2.fillStyle = C.pollen;
      g2.fill();

      g2.restore();
    }

    /* ---------- گام ---------- */
    function step(dt) {
      ptr = localPointer(container, ctx.pointer);
      const pActive = ptr.active || ptr.down;

      if (ptr.down && !prevDown && foods.length < 8) {
        foods.push({ x: ptr.x, y: ptr.y, t: 0, life: 7 });
        ripples.push({ x: ptr.x, y: ptr.y, t: 0, life: 1.9 });
      }
      prevDown = ptr.down;

      if (pActive) {
        const dx = ptr.x - lastRX, dy = ptr.y - lastRY;
        if (dx * dx + dy * dy > 1600) {
          lastRX = ptr.x; lastRY = ptr.y;
          if (ripples.length < 26) {
            ripples.push({ x: ptr.x, y: ptr.y, t: 0, life: 1.9 });
          }
        }
      }

      autoRipple -= dt;
      if (autoRipple <= 0) {
        autoRipple = 1 + Math.random();
        if (ripples.length < 26) {
          ripples.push({
            x: 40 + Math.random() * Math.max(1, W - 80),
            y: 40 + Math.random() * Math.max(1, H - 80),
            t: 0, life: 1.9,
          });
        }
      }

      for (let i = 0; i < fishes.length; i++) {
        fishes[i].update(dt, W, H, ptr.x, ptr.y, pActive, foods, fishes, t);
      }

      /* عمر غذا — فقط غذاهای ادعا‌نشده */
      for (let i = foods.length - 1; i >= 0; i--) {
        const f = foods[i];
        f.t += dt;
        if (f.t > f.life) { foods.splice(i, 1); continue; }
        /* خوردن بر عهدهٔ ماشین بلع ماهی است */
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].t += dt;
        if (ripples[i].t > ripples[i].life) ripples.splice(i, 1);
      }
    }

    /* ---------- رندر فریم ---------- */
    function render(rm) {
      if (pondCv) g.drawImage(pondCv, 0, 0, W, H);
      else { g.clearRect(0, 0, W, H); }

      const mn = Math.min(W, H);
      g.globalAlpha = 0.055;
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        let bx = b.x * W, by = b.y * H;
        if (!rm) {
          bx += Math.cos(t * b.sp + b.ph) * W * 0.03;
          by += Math.sin(t * b.sp * 0.8 + b.ph) * H * 0.03;
        }
        const s = b.s * mn * 2.2;
        g.drawImage(blobCv, bx - s / 2, by - s / 2, s, s);
      }
      g.globalAlpha = 1;

      g.lineCap = "round";
      for (let i = 0; i < ripples.length; i++) {
        const r = ripples[i];
        const p = r.t / r.life;
        const rad = 8 + p * 88;
        const a = (1 - p) * (1 - p) * 0.42;
        g.globalAlpha = a;
        g.strokeStyle = C.ripple;
        g.lineWidth = 1.6;
        g.beginPath(); g.arc(r.x, r.y, rad, 0, TAU); g.stroke();
        g.globalAlpha = a * 0.55;
        g.lineWidth = 1.1;
        g.beginPath(); g.arc(r.x, r.y, rad * 0.62, 0, TAU); g.stroke();
      }
      g.globalAlpha = 1;

      for (let i = 0; i < foods.length; i++) {
        const f = foods[i];
        const pulse = 0.5 + 0.5 * Math.sin(f.t * 7);
        const fade = clamp((f.life - f.t) / 1.2, 0, 1);
        const rr = 3.0 + pulse * 1.6;
        g.globalAlpha = fade;
        g.fillStyle = C.food;
        g.beginPath(); g.arc(f.x, f.y, rr, 0, TAU); g.fill();
        g.globalAlpha = fade * 0.45;
        g.strokeStyle = C.foodGlow;
        g.lineWidth = 1.4;
        g.beginPath(); g.arc(f.x, f.y, rr * 2.6, 0, TAU); g.stroke();
      }
      g.globalAlpha = 1;

      for (let i = 0; i < fishes.length; i++) fishes[i].draw(g);

      for (let i = 0; i < pads.length; i++) drawPad(g, pads[i], t);
      for (let i = 0; i < lotuses.length; i++) drawLotus(g, lotuses[i], t);
    }

    /* ---------- حلقه ---------- */
    function frame(now) {
      if (!running) return;
      raf = requestAnimationFrame(frame);

      let dt = (now - last) / 1000;
      last = now;
      if (!(dt > 0)) dt = 0.016;
      if (dt > 0.05) dt = 0.05;

      const rm = !!ctx.RM;
      dt *= rm ? 0.6 : 1;
      t += dt;

      step(dt);
      render(rm);
    }

    /* ---------- API ---------- */
    function start() {
      if (running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function pal(newPal) {
      PAL = newPal;
      buildColors(newPal);
      buildBlob();
      bakePond();
    }

    function unmount() {
      stop();
      if (cleanupSize) cleanupSize();
      cv.remove();
    }

    /* ---------- راه‌اندازی ---------- */
    buildColors(PAL);
    buildBlob();
    const cleanupSize = watchSize(container, layout);
    layout();

    return { start, stop, resize: layout, pal, unmount };
  },
};
