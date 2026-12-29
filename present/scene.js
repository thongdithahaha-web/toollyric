// Vẽ món quà bằng canvas thường: máy nào cũng chạy, và cùng một hàm vẽ cho lúc xem thử, lúc mở quà lẫn lúc xuất video.
// Toạ độ tính trên khung 1080x1920 đặt giữa màn; phần dư hai bên hay trên dưới chỉ có nền.

import { lastBefore } from "../fx/beats.js";
import { OPENS, TYPING, planGift } from "./plan.js";
import { SECRET, WORDS, paintCode } from "./words.js";

const DISPLAY = '"Cherry Bomb One", "M PLUS Rounded 1c", sans-serif';
const BODY = '"M PLUS Rounded 1c", sans-serif';
const HAND = '"Mali", "M PLUS Rounded 1c", sans-serif';
const MONO = '"JetBrainsMono", monospace';
const SAMPLE = "Aạăằâấđêệôộơởưữỳ";
export const loadFonts = () => Promise.all([`90px ${DISPLAY}`, `800 60px ${BODY}`, `700 60px ${HAND}`, `400 44px ${MONO}`, `700 44px ${MONO}`].map((css) => document.fonts.load(css, SAMPLE)));

const INK = "#4b2142";
const SCREEN = "#14081d";
const CODE = { note: "#a98bb5", text: "#ffd970", key: "#ff8db0", call: "#a9dcff", number: "#a4ebca", name: "#ffe3ec", mark: "#cbb4cc", space: "#fff" };

const PINK_BOX = { face: "#ff8db0", side: "#d9527f", panel: "#ffc2d5", blush: "#ff7fa8", bow: "#ffd970", knot: "#dfa62f" };
/**
 * `deep` và `bright` là hai màu nền thay phiên nhau, `night` là nền tối cho cảnh cuối để chữ sáng lên.
 * `box` là hộp quà, `guest` là hộp đứng trên nền `bright`, `keys` là phím trơn, `bar` là phím dài, `run` là phím Chạy, `pops` là giấy vụn.
 */
const SKINS = {
  love: {
    deep: { ground: "#3a1238", mark: "#4b1c48", ink: "#ffe3ec" }, bright: { ground: "#ffc2d5", mark: "#ffd0de" }, ray: "#ff8db0",
    box: PINK_BOX, run: ["#a4ebca", "#58b98c"], keys: ["#ffb3ca", "#ef93b0"], bar: ["#ff8db0", "#d9527f"],
    paper: ["#fff7fa", "#d9527f"], pops: ["#ffd970", "#ffffff", "#ff8db0", "#d9527f"], pattern: "heart", shape: "heart",
  },
  birthday: {
    deep: { ground: "#8fd0ff", mark: "#a3d9ff", ink: INK }, bright: { ground: "#ffd970", mark: "#ffe08a" }, night: { ground: "#3b1c57", mark: "#46246a", ink: "#fff0c2" }, ray: "#ffffff",
    box: PINK_BOX, run: ["#a4ebca", "#58b98c"], keys: ["#ffe28f", "#eabb45"], bar: ["#ff8db0", "#d9527f"],
    paper: ["#ffffff", "#dfa62f"], pops: ["#ff8db0", "#ffd970", "#ffffff", "#a4ebca"], pattern: "gingham", shape: "cake",
  },
  tet: {
    deep: { ground: "#c5213a", mark: "#d0344b", ink: "#fff0c2" }, bright: { ground: "#ffcf4d", mark: "#ffd867" }, ray: "#ffcf4d",
    box: { face: "#ffcf4d", side: "#d18f1c", panel: "#ffe69b", blush: "#ffab5c", bow: "#ff6d7a", knot: "#a5122b" }, run: ["#a4ebca", "#58b98c"], keys: ["#ffdc7d", "#e3aa26"], bar: ["#ff6d7a", "#a5122b"],
    guest: { face: "#f0485d", side: "#a5122b", panel: "#ffb9bf", blush: "#ff7f8c", bow: "#fff0c2", knot: "#e0b64a" },
    paper: ["#fff8e4", "#c5213a"], pops: ["#ffcf4d", "#ffe69b", "#ff9fb0", "#ffffff"], pattern: "wave", shape: "blossom",
  },
  friend: {
    deep: { ground: "#8fe3c0", mark: "#a2ebcc", ink: INK }, bright: { ground: "#cdb0fb", mark: "#d7bffd" }, night: { ground: "#38206a", mark: "#44297c", ink: "#e6fff4" }, ray: "#ffffff",
    box: { face: "#b996f2", side: "#8259c4", panel: "#dccafc", blush: "#ff9fc4", bow: "#ffd970", knot: "#dfa62f" }, run: ["#ff8db0", "#d9527f"], keys: ["#dac5fe", "#b08be8"], bar: ["#a4ebca", "#58b98c"],
    guest: PINK_BOX,
    paper: ["#ffffff", "#8259c4"], pops: ["#ffd970", "#b996f2", "#ffffff", "#ff8db0"], pattern: "plus", shape: "star",
  },
};
export const skinOf = (look) => SKINS[look];

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const out = (x) => 1 - (1 - clamp(x)) ** 3;
const inOut = (x) => { const c = clamp(x); return c * c * (3 - 2 * c); };
const spring = (x) => { const c = clamp(x); return 1 + 2.7 * (c - 1) ** 3 + 1.7 * (c - 1) ** 2; };
const mix = (a, b, k) => a + (b - a) * k;

function dice(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Tách từng chữ như mắt nhìn: chữ có dấu và emoji ghép tính là một. */
const glyphs = (text) => (globalThis.Intl?.Segmenter ? [...new Intl.Segmenter("vi", { granularity: "grapheme" }).segment(text)].map((s) => s.segment) : Array.from(text));

function round(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}
const block = (ctx, x, y, w, h, r, color) => { round(ctx, x, y, w, h, r); ctx.fillStyle = color; ctx.fill(); };
/** Phím kẹo: mặt phím và thành phím. `down` từ 0 tới 1 là phím lún. */
function cap(ctx, x, y, w, h, r, face, side, depth, down = 0) {
  block(ctx, x, y + depth, w, h, r, side);
  block(ctx, x, y + depth * down * 0.85, w, h, r, face);
}

function heart(ctx, x, y, size) {
  const k = size / 100;
  ctx.beginPath();
  ctx.moveTo(x, y + 42 * k);
  ctx.bezierCurveTo(x - 68 * k, y - 2 * k, x - 46 * k, y - 52 * k, x, y - 20 * k);
  ctx.bezierCurveTo(x + 46 * k, y - 52 * k, x + 68 * k, y - 2 * k, x, y + 42 * k);
  ctx.closePath();
}
function star(ctx, x, y, size, points = 5, inner = 0.56) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const r = (size / 2) * (i % 2 ? inner : 1);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}
function blossom(ctx, x, y, size, petal, core) {
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * size * 0.29, y + Math.sin(a) * size * 0.29, size * 0.2, 0, 7);
    ctx.fillStyle = petal;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y, size * 0.12, 0, 7);
  ctx.fillStyle = core;
  ctx.fill();
}

const GRID = 34;
/** Hình cuối bài, vẽ nhỏ trên khung 100x100 rồi lấy màu từng ô để thay bằng chữ trong tên. */
const SHAPES = {
  heart(ctx) {
    heart(ctx, 50, 53, 98);
    ctx.fillStyle = "#ff8db0";
    ctx.fill();
    ctx.save();
    ctx.clip();
    heart(ctx, 43, 45, 60);
    ctx.fillStyle = "#ffc2d5";
    ctx.fill();
    ctx.restore();
  },
  cake(ctx) {
    const bar = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
    const cell = 100 / GRID; // canh đúng ô để nến nào cũng thẳng và đều nhau
    bar(3 * cell, 22 * cell, 28 * cell, 10 * cell, "#ff8db0");
    bar(3 * cell, 22 * cell, 28 * cell, 2 * cell, "#ffffff");
    bar(7 * cell, 14 * cell, 20 * cell, 8 * cell, "#ffffff");
    bar(7 * cell, 14 * cell, 20 * cell, 2 * cell, "#ff8db0");
    for (const x of [10, 16, 22]) {
      bar(x * cell, 7 * cell, 2 * cell, 7 * cell, "#ffd970");
      bar(x * cell, 3 * cell, 2 * cell, 3 * cell, "#ff9a4d");
    }
  },
  blossom(ctx) { blossom(ctx, 50, 53, 100, "#ffcf4d", "#fff8e4"); },
  star(ctx) {
    star(ctx, 50, 54, 104, 5, 0.6);
    ctx.fillStyle = "#ffd970";
    ctx.fill();
    ctx.fillStyle = INK;
    const cell = 100 / GRID;
    for (const x of [11, 20]) ctx.fillRect(x * cell, 15 * cell, 3 * cell, 3 * cell);
    ctx.fillRect(14 * cell, 21 * cell, 6 * cell, 2 * cell);
  },
};

const sheet = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });

/** Hộp quà mèo. (x, y) là giữa mép dưới. `lid` là nắp đã bay bao xa, `look` là hướng mắt nhìn. */
function catBox(ctx, c, x, y, size, { lid = 0, blink = 0, look = [0, 0], wide = 0, squash = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((size / 560) * (1 + squash * 0.09), (size / 560) * (1 - squash * 0.13));
  if (lid > 0) block(ctx, -238, -478, 476, 110, 40, c.side);
  cap(ctx, -270, -430, 540, 380, 96, c.face, c.side, 50);
  block(ctx, -212, -372, 424, 266, 78, c.panel);
  const [ex, ey] = [look[0] * 16, look[1] * 14];
  for (const side of [-1, 1]) {
    ctx.fillStyle = c.blush;
    ctx.beginPath();
    ctx.ellipse(side * 146, -202, 32, 21, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(side * 84 + ex, -262 + ey, 31 * (1 + wide * 0.22), Math.max(3.5, 33 * (1 + wide * 0.22) * (1 - blink)), 0, 0, 7);
    ctx.fill();
    if (blink < 0.6) {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(side * 84 + ex + 11, -274 + ey, 10, 0, 7);
      ctx.fill();
    }
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 17;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-50, -202);
  ctx.quadraticCurveTo(-25, -166, 0, -202);
  ctx.quadraticCurveTo(25, -166, 50, -202);
  ctx.stroke();
  // Nắp hộp có tai mèo và nơ.
  ctx.translate(lid * 150, -lid * 1500);
  ctx.rotate(lid * 1.5);
  for (const side of [-1, 1]) {
    ctx.fillStyle = c.face;
    ctx.strokeStyle = c.face;
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(side * 262, -500);
    ctx.lineTo(side * 236, -624);
    ctx.lineTo(side * 128, -540);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = c.panel;
    ctx.beginPath();
    ctx.moveTo(side * 240, -530);
    ctx.lineTo(side * 226, -598);
    ctx.lineTo(side * 170, -548);
    ctx.closePath();
    ctx.fill();
  }
  cap(ctx, -304, -536, 608, 118, 50, c.face, c.side, 34);
  block(ctx, -44, -536, 88, 118, 8, c.bow);
  for (const side of [-1, 1]) {
    ctx.fillStyle = c.bow;
    ctx.strokeStyle = c.bow;
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(side * 14, -552);
    ctx.quadraticCurveTo(side * 74, -668, side * 138, -634);
    ctx.quadraticCurveTo(side * 164, -574, side * 14, -546);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = c.knot;
    ctx.beginPath();
    ctx.ellipse(side * 92, -598, 24, 13, side * -0.5, 0, 7);
    ctx.fill();
  }
  block(ctx, -36, -594, 72, 66, 26, c.knot);
  ctx.restore();
}

/** Ô chọn dịp tặng: chỉ cái hộp trên nền của nó. */
export function drawBox(ctx, look, W, H, options) {
  const { deep, box } = SKINS[look];
  ctx.fillStyle = deep.ground;
  ctx.fillRect(0, 0, W, H);
  catBox(ctx, box, W / 2, H * 0.92, Math.min(W * 0.78, H * 0.72), options);
}

/**
 * @param {{ look: string, to: string, from?: string, message: string, photos: (ImageBitmap | HTMLCanvasElement)[], beats?: { t: number }[] }} gift
 */
export function createScene({ look, to, from = "", message, photos, beats = [] }) {
  const skin = SKINS[look];
  const words = WORDS[look];
  const plan = planGift({ message, photos: photos.length, beats });
  const letters = glyphs(to.toLocaleUpperCase("vi").replace(/\s+/g, ""));
  const giver = from || SECRET;
  const memo = new Map(); // những thứ đo hay vẽ một lần rồi dùng lại
  const once = (key, make) => {
    if (!memo.has(key)) memo.set(key, make());
    return memo.get(key);
  };
  const pulse = (t) => {
    const i = lastBefore(beats, t);
    return i < 0 ? 0 : Math.exp(-(t - beats[i].t) * 7);
  };

  /** Cỡ chữ lớn nhất mà chữ còn vừa bề ngang. */
  const fit = (ctx, text, weight, family, wide, most) => once(`fit ${text} ${weight} ${wide} ${most}`, () => {
    ctx.font = `${weight} 100px ${family}`;
    return Math.min(most, (wide / ctx.measureText(text).width) * 100);
  });
  function say(ctx, text, x, y, { weight = "", family = DISPLAY, wide = 920, most = 100, color, align = "center" }) {
    const size = fit(ctx, text, weight, family, wide, most);
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = align;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    return size;
  }

  // ── Nền ──
  function tileOf(tone, zoom) {
    return once(`tile ${tone} ${zoom.toFixed(3)}`, () => {
      const { ground, mark } = skin[tone] ?? skin.deep;
      const tile = sheet(216 * zoom, 216 * zoom);
      const c = tile.getContext("2d");
      c.scale(tile.width / 216, tile.height / 216);
      c.fillStyle = ground;
      c.fillRect(0, 0, 216, 216);
      c.fillStyle = c.strokeStyle = mark;
      if (skin.pattern === "gingham") {
        c.globalAlpha = 0.6;
        c.fillRect(0, 0, 108, 216);
        c.fillRect(0, 0, 216, 108);
      } else if (skin.pattern === "heart") {
        for (const [x, y, size, turn] of [[54, 60, 62, -0.2], [162, 166, 46, 0.25]]) {
          c.save();
          c.translate(x, y);
          c.rotate(turn);
          heart(c, 0, 0, size);
          c.fill();
          c.restore();
        }
      } else if (skin.pattern === "wave") {
        c.lineWidth = 7;
        for (let row = 0; row <= 4; row++) for (let col = -1; col <= 2; col++) {
          const [x, y] = [col * 108 + (row % 2) * 54, row * 54];
          c.fillStyle = ground;
          c.beginPath();
          c.arc(x + 54, y + 54, 54, Math.PI, 0);
          c.fill();
          for (const r of [50, 32, 14]) { c.beginPath(); c.arc(x + 54, y + 54, r, Math.PI, 0); c.stroke(); }
        }
      } else {
        for (const [x, y] of [[54, 54], [162, 162]]) {
          block(c, x - 26, y - 8, 52, 16, 8, mark);
          block(c, x - 8, y - 26, 16, 52, 8, mark);
        }
      }
      return { fill: c.createPattern(tile, "repeat"), size: tile.width };
    });
  }
  function ground(ctx, tone, view, t) {
    const { fill, size } = tileOf(tone, view.zoom);
    const slide = skin.pattern === "wave" ? 0 : (t * 14 * view.zoom) % size;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, slide);
    ctx.fillStyle = fill;
    ctx.fillRect(0, -slide, view.W, view.H);
    ctx.restore();
  }

  // ── Giấy vụn: chữ trong tên, tim, ô phím bắn ra từ một chỗ ──
  function burst(ctx, x, y, s, { count = 60, seed = 1, power = 1 }) {
    if (s <= 0 || s > 3.2) return;
    const roll = dice(seed);
    for (let i = 0; i < count; i++) {
      const [a, v, spin, size, kind, tint] = [roll() * Math.PI + Math.PI, (700 + roll() * 1500) * power, (roll() - 0.5) * 9, 34 + roll() * 40, roll(), roll()];
      const slow = (1 - Math.exp(-s * 1.7)) / 1.7;
      const px = x + Math.cos(a) * v * 0.8 * slow;
      const py = y + Math.sin(a) * v * slow + 620 * s * s;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(spin * s);
      ctx.globalAlpha = clamp((3.2 - s) * 1.6);
      ctx.fillStyle = skin.pops[Math.floor(tint * skin.pops.length)];
      if (kind < 0.45 && letters.length) {
        ctx.font = `${size * 1.5}px ${DISPLAY}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(letters[i % letters.length], 0, 0);
      } else if (kind < 0.75) { heart(ctx, 0, 0, size * 1.1); ctx.fill(); }
      else block(ctx, -size / 2, -size / 4, size, size / 2, size / 6, ctx.fillStyle);
      ctx.restore();
    }
  }

  // ── Cảnh 1: hộp quà ──
  /** `s` âm là chưa ai chạm: hộp chỉ nhún nhảy chờ. `now` là giờ thật để hộp luôn sống. */
  function box(ctx, view, s, length, now) {
    ground(ctx, "deep", view, now);
    const tone = skin.deep;
    const wait = Math.max(0, s);
    const tense = clamp(wait / 0.95);
    const gone = clamp((wait - 0.95) / 0.7);
    const hop = s < 0 ? Math.max(0, Math.sin(now * 3.1)) ** 2 : 0;
    const nod = s < 0 ? Math.sin(now * 3.1) : 0;
    const shake = tense < 1 ? Math.sin(wait * 58) * 16 * tense * tense : 0;
    const blink = tense ? 0 : clamp(1 - Math.abs(((now + 1) % 3.4) - 0.09) / 0.09);
    const up = out(gone * 1.6);
    ctx.save();
    ctx.globalAlpha = 1 - up;
    ctx.translate(0, -up * 160);
    say(ctx, `${to} ơi!`, 540, 500, { most: 190, wide: 940, color: tone.ink });
    say(ctx, "có quà nè!", 540, 600, { weight: 800, family: BODY, most: 64, color: tone.ink });
    ctx.restore();
    if (gone > 0) {
      ctx.save();
      ctx.translate(540, 1010);
      ctx.rotate(now * 0.35);
      ctx.globalAlpha = 0.45 * Math.min(1, gone * 2);
      ctx.fillStyle = skin.ray;
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-120, -1700 * out(gone));
        ctx.lineTo(120, -1700 * out(gone));
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.fillStyle = "rgb(75 33 66 / 0.16)";
    ctx.beginPath();
    ctx.ellipse(540, 1446, 330 * (1 - hop * 0.18), 34, 0, 0, 7);
    ctx.fill();
    ctx.save();
    ctx.translate(540 + shake, 1440 - hop * 62);
    ctx.rotate(s < 0 ? Math.sin(now * 1.55) * 0.035 : shake * 0.0022);
    catBox(ctx, skin.box, 0, 0, 620, { lid: gone * gone * (1.6 - 0.6 * gone), blink, wide: tense, squash: s < 0 ? clamp(-nod) * 0.7 : tense * (1 - gone) * 1.1 - Math.sin(gone * 9) * (1 - gone) * 0.6 });
    ctx.restore();
    burst(ctx, 540, 1000, wait - OPENS, { count: 70, seed: 5 });
  }

  // ── Cảnh 2: code tự gõ ──
  const rows = words.code(to, from).map((text) => ({ text, parts: paintCode(text), size: glyphs(text).length }));
  const chars = rows.reduce((sum, r) => sum + r.size + 3, 0); // xuống dòng nghỉ một nhịp
  function code(ctx, view, s, length, now, t) {
    ground(ctx, "deep", view, now);
    const font = once("code", () => {
      ctx.font = `400 100px ${MONO}`;
      return Math.min(46, (836 / Math.max(...rows.map((r) => ctx.measureText(r.text).width))) * 100);
    });
    const step = Math.max(70, font * 1.66);
    const [head, pad] = [104, 54];
    const high = head + pad * 2 + rows.length * step - 20;
    const top = Math.round((1920 - high - 220) / 2) + 130;
    const rise = (1 - spring(s / 0.6)) * 700;
    const run = length - 0.95; // lúc phím Chạy được bấm
    const typed = clamp((s - 0.5) / (run - 1)) * chars;
    ctx.save();
    ctx.translate(0, rise);
    let at = 0;
    const line = rows.findIndex((r) => (at += r.size + 3) >= typed);
    const nod = pulse(t) * 10;
    catBox(ctx, skin.box, 750, top + 128 + nod, 350, { look: [-0.8, clamp((line < 0 ? rows.length : line) / rows.length, 0.2, 1)], blink: clamp(1 - Math.abs((s % 2.6) - 1.6) / 0.09), wide: s > run ? 1 : 0 });
    block(ctx, 70, top + 26, 940, high, 60, skin.box.side);
    block(ctx, 70, top, 940, high, 60, skin.box.face);
    [skin.box.bow, "#a4ebca", "#ffffff"].forEach((color, i) => cap(ctx, 116 + i * 52, top + 34, 36, 32, 11, color, skin.box.side, 7));
    say(ctx, words.file(to), 540 + 70, top + 66, { weight: 700, family: MONO, most: 34, wide: 620, color: INK });
    block(ctx, 90, top + head, 900, high - head - 20, 44, SCREEN);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const wide = once("mono", () => { ctx.font = `400 ${font}px ${MONO}`; return ctx.measureText("0").width; });
    let left = typed;
    rows.forEach((row, i) => {
      const y = top + head + pad + i * step + step / 2 - 10;
      let x = 122;
      let room = Math.floor(left);
      if (left > 0) for (const { text, kind } of row.parts) {
        if (room <= 0) break;
        const piece = glyphs(text).slice(0, room);
        ctx.font = `${kind === "key" ? 700 : 400} ${font}px ${MONO}`;
        ctx.fillStyle = CODE[kind];
        ctx.fillText(piece.join(""), x, y);
        x += piece.length * wide;
        room -= piece.length;
      }
      const here = left > 0 && left <= row.size + 3;
      if (here && (typed < chars || (s * 2) % 1 < 0.6)) block(ctx, x + 4, y - font * 0.56, wide * 0.8, font * 1.1, 7, skin.box.bow);
      left -= row.size + 3;
    });
    const down = clamp((s - run) / 0.09) * (1 - clamp((s - run - 0.34) / 0.12));
    const ready = clamp((s - run + 0.8) / 0.4);
    ctx.save();
    ctx.translate(540, top + high + 132);
    ctx.scale(1 + 0.06 * Math.sin(ready * Math.PI), 1 + 0.06 * Math.sin(ready * Math.PI));
    const [face, side] = ready > 0.5 ? skin.run : ["#e9d9e2", "#c4a9b8"];
    cap(ctx, -190, -66, 380, 124, 44, face, side, 22, down);
    ctx.translate(0, 19 * down);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(-108, -34);
    ctx.lineTo(-56, -4);
    ctx.lineTo(-108, 26);
    ctx.closePath();
    ctx.fill();
    say(ctx, "Chạy", 36, 20, { most: 70, color: INK });
    ctx.restore();
    ctx.restore();
    view.touch = [540, top + high + 132];
  }

  // ── Cảnh 3: tên trên bàn phím ──
  const caps = (() => {
    // Tên nhiều chữ thì xuống dòng ở dấu cách, chọn cách chia cho phím to nhất.
    const parts = to.toLocaleUpperCase("vi").split(" ").map(glyphs);
    let best = null;
    for (let wide = Math.max(...parts.map((p) => p.length)); wide <= 26; wide++) {
      const lines = [[]];
      for (const p of parts) {
        const last = lines.at(-1);
        if (last.length && last.length + 1 + p.length > wide) lines.push([...p]);
        else last.push(...(last.length ? [""] : []), ...p);
      }
      const size = Math.min(250, 960 / Math.max(...lines.map((l) => l.length + l.filter((x) => !x).length * -0.5)), 900 / lines.length);
      if (!best || size > best.size + 1) best = { lines, size };
    }
    return best;
  })();
  function name(ctx, view, s, length, now, t) {
    ctx.fillStyle = skin.bright.ground;
    ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
    const { lines, size } = caps;
    const [face, gap] = [size * 0.88, size * 1.14];
    const top = 900 - (lines.length * gap) / 2;
    const beat = pulse(t);
    const total = letters.length;
    const wait = (n) => 0.12 + n * Math.min(0.1, 0.8 / total);
    const full = wait(total) + 0.3; // lúc phím cuối đã nằm yên
    const barWide = Math.max(3, Math.min(5, Math.ceil(860 / size))) * size;

    // Cả bàn phím trơn phía sau, dập dềnh theo từng phím rơi xuống.
    const blank = (x, y) => {
      const far = Math.hypot(x + size / 2 - 540, y - 900);
      const since = s - 0.35 - far / 1500;
      const wave = since > 0 ? Math.exp(-since * 1.6) * Math.max(0, Math.sin(since * 11)) : 0;
      const near = Math.max(0, 1 - Math.abs(far - (1 - beat) * 1300) / 260) * beat;
      cap(ctx, x + (size - face) / 2, y - face / 2, face, face, face * 0.27, skin.keys[0], skin.keys[1], size * 0.13, Math.max(wave, near));
    };
    for (let r = Math.floor((view.top - top) / gap); top + (r - 0.6) * gap < view.bottom; r++) {
      const row = lines[r];
      const y = top + r * gap;
      const wide = r === lines.length ? barWide : row ? row.reduce((sum, ch) => sum + (ch ? size : size * 0.5), 0) : 0;
      const shift = wide ? wide / 2 : Math.abs(r) % 2 ? 0 : size / 2;
      for (let x = 540 + shift; x < view.right; x += size) blank(x, y);
      for (let x = 540 - (wide ? shift : -shift) - size; x > view.left - size; x -= size) blank(x, y);
    }
    burst(ctx, 540, 1000, s - full + 0.2, { count: 60, seed: 11, power: 1.15 });

    let n = 0;
    lines.forEach((row, r) => {
      const width = row.reduce((sum, ch) => sum + (ch ? size : size * 0.5), 0);
      let x = 540 - width / 2;
      for (const ch of row) {
        if (!ch) { x += size * 0.5; continue; }
        const k = clamp((s - wait(n)) / 0.34);
        const y = top + r * gap - (1 - out(k)) * 620;
        const land = clamp((s - wait(n) - 0.24) / 0.09) * (1 - clamp((s - wait(n) - 0.36) / 0.16));
        if (k > 0) {
          ctx.globalAlpha = clamp(k * 3);
          const down = Math.max(land, s > full && n % 2 === Math.floor(t * 2) % 2 ? beat * 0.6 : 0);
          cap(ctx, x + (size - face) / 2, y - face / 2, face, face, face * 0.27, "#ffffff", skin.paper[1], size * 0.13, down);
          ctx.fillStyle = INK;
          ctx.textAlign = "center";
          ctx.textBaseline = "alphabetic";
          ctx.font = `${face * 0.7}px ${DISPLAY}`;
          ctx.fillText(ch, x + size / 2, y + face * 0.25 + size * 0.11 * down);
          ctx.globalAlpha = 1;
        }
        x += size;
        n++;
      }
    });
    const y = top + lines.length * gap + (1 - out((s - full) / 0.34)) * 500;
    const down = clamp((s - full - 0.24) / 0.09) * (1 - clamp((s - full - 0.36) / 0.16));
    ctx.save();
    ctx.globalAlpha = clamp((s - full) * 8);
    cap(ctx, 540 - barWide / 2 + (size - face) / 2, y - face / 2, barWide - size + face, face, face * 0.27, skin.bar[0], skin.bar[1], size * 0.13, down);
    say(ctx, from ? `quà của ${from}` : `quà từ ${SECRET}`, 540, y + face * 0.11 + size * 0.11 * down, { weight: 800, family: BODY, most: Math.min(76, face * 0.42), wide: barWide - size * 0.7, color: INK });
    ctx.restore();
  }

  // ── Cảnh 4: ảnh rơi thành chồng, hiện ra từ chữ trong tên ──
  const COLS = 22;
  const shots = photos.map((photo, i) => {
    const ratio = clamp(photo.width / photo.height, 0.62, 1.55);
    const w = Math.round(Math.min(860, 1180 * ratio));
    const h = Math.round(w / ratio);
    const scale = Math.max(w / photo.width, h / photo.height);
    const roll = dice(i * 77 + 9);
    return { photo, w, h, crop: [(photo.width - w / scale) / 2, (photo.height - h / scale) * 0.3, w / scale, h / scale], tilt: (i % 2 ? 1 : -1) * (0.022 + roll() * 0.035), x: 540 + (roll() - 0.5) * 50, y: 930 + (roll() - 0.5) * 60 };
  });
  /** Bản ghép chữ của một tấm ảnh, kèm lúc lật của từng ô. */
  const mosaicOf = (i) => once(`mosaic ${i}`, () => {
    const { photo, w, h, crop } = shots[i];
    const lines = Math.round((h / w) * COLS * 0.86);
    const small = sheet(COLS, lines);
    const sc = small.getContext("2d", { willReadFrequently: true });
    sc.drawImage(photo, ...crop, 0, 0, COLS, lines);
    const { data } = sc.getImageData(0, 0, COLS, lines);
    const art = sheet(w / 1.5, h / 1.5);
    const c = art.getContext("2d");
    const [cw, ch] = [art.width / COLS, art.height / lines];
    c.fillStyle = SCREEN;
    c.fillRect(0, 0, art.width, art.height);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `${Math.min(cw, ch) * 1.12}px ${DISPLAY}`;
    const roll = dice(i + 3);
    const flips = [];
    for (let y = 0; y < lines; y++) for (let x = 0; x < COLS; x++) {
      const [r, g, b] = data.subarray((y * COLS + x) * 4);
      const lift = Math.min(3, 1 + 40 / (Math.max(r, g, b) + 12)); // chỗ tối trong ảnh vẫn phải đọc được chữ
      c.fillStyle = `rgb(${[r, g, b].map((v) => Math.min(255, Math.round(v * lift + 14))).join()})`;
      c.fillText(letters[(y * 3 + x) % letters.length] ?? "♥", (x + 0.5) * cw, (y + 0.56) * ch);
      flips.push(Math.hypot((x + 0.5) / COLS - 0.5, ((y + 0.5) / lines - 0.45) * (h / w)) * 0.95 + roll() * 0.28);
    }
    return { art, lines, cw, ch, flips };
  });
  function card(ctx, i, s, t) {
    const shot = shots[i];
    const drop = out(s / 0.42);
    const settle = s > 0.42 ? Math.exp(-(s - 0.42) * 9) * Math.sin((s - 0.42) * 26) : 0;
    ctx.save();
    ctx.translate(shot.x, shot.y - (1 - drop) * 260);
    ctx.rotate(shot.tilt + (1 - drop) * (i % 2 ? 0.24 : -0.24));
    const zoom = 1 + (1 - drop) * 0.6 + settle * 0.012;
    ctx.scale(zoom, zoom);
    ctx.globalAlpha = clamp(s / 0.12);
    const { w, h } = shot;
    block(ctx, -w / 2 - 24, -h / 2 - 24 + 24, w + 48, h + 48, 58, skin.box.side);
    block(ctx, -w / 2 - 24, -h / 2 - 24, w + 48, h + 48, 58, "#ffffff");
    ctx.save();
    round(ctx, -w / 2, -h / 2, w, h, 38);
    ctx.clip();
    const near = 1 + 0.05 * clamp(s / 5);
    const wave = (s - 0.55) / 0.95; // sóng lật ô chạy từ giữa ra
    if (wave > 0) ctx.drawImage(shot.photo, ...shot.crop, (-w / 2) * near, (-h / 2) * near, w * near, h * near);
    if (wave < 1.15) {
      const { art, lines, cw, ch, flips } = mosaicOf(i);
      if (wave <= 0) ctx.drawImage(art, -w / 2, -h / 2, w, h);
      else {
        const [bw, bh] = [w / COLS, h / lines];
        flips.forEach((when, n) => {
          const k = clamp((when - wave) / 0.1); // sắp lật thì ô co lại
          if (!k) return;
          const [x, y] = [n % COLS, Math.floor(n / COLS)];
          ctx.drawImage(art, x * cw, y * ch, cw, ch, -w / 2 + (x + (1 - k) / 2) * bw, -h / 2 + (y + (1 - k) / 2) * bh, bw * k + 0.6, bh * k + 0.6);
        });
      }
    }
    ctx.restore();
    // Một món nhỏ dán ở góc ảnh, nảy theo nhạc.
    const pop = spring((s - 1.5) / 0.35);
    if (s > 1.5) {
      ctx.translate((i % 2 ? -1 : 1) * (w / 2 - 8), (i % 3 ? 1 : -1) * (h / 2 - 20));
      ctx.rotate(i % 2 ? -0.25 : 0.25);
      charm(ctx, 170 * pop * (1 + 0.14 * pulse(t)), i);
    }
    ctx.restore();
  }
  function charm(ctx, size, i) {
    const { box: c, shape } = skin;
    if (shape === "blossom") {
      blossom(ctx, 0, 10, size * 1.02, "#a5122b", "#a5122b");
      return blossom(ctx, 0, 0, size, i % 2 ? "#ff9fb0" : "#ffcf4d", i % 2 ? "#ffcf4d" : "#ff6d7a");
    }
    const draw = shape === "star" ? (y) => star(ctx, 0, y, size, 5, 0.6) : (y) => heart(ctx, 0, y, size);
    ctx.lineJoin = "round";
    ctx.lineWidth = 14;
    for (const [y, color] of [[12, c.knot], [0, shape === "heart" ? c.face : c.bow]]) {
      draw(y);
      ctx.fillStyle = ctx.strokeStyle = shape === "heart" && y ? c.side : color;
      ctx.stroke();
      ctx.fill();
    }
  }
  function pile(ctx, view, t, now) {
    ground(ctx, "deep", view, now);
    // Ba tấm trên cùng là đủ thấy chồng ảnh, tấm dưới nữa khuất rồi.
    const shown = plan.acts.filter((a) => a.kind === "photo" && a.from <= t).slice(-4);
    shown.forEach(({ index, from: born }, n) => {
      const next = shown[n + 1];
      const thud = next ? Math.exp(-Math.max(0, t - next.from - 0.36) * 8) * (t > next.from + 0.36 ? 1 : 0) : 0;
      ctx.save();
      ctx.translate(0, thud * 14);
      card(ctx, index, t - born, t);
      ctx.restore();
    });
  }

  // ── Cảnh 5: lá thư ──
  const letter = (ctx) => once("letter", () => {
    for (let size = 72; ; size -= 4) {
      ctx.font = `700 ${size}px ${HAND}`;
      const lines = message.split("\n").flatMap((para) => {
        const made = [""];
        for (const word of para.split(" ")) {
          const longer = made.at(-1) ? `${made.at(-1)} ${word}` : word;
          if (ctx.measureText(longer).width <= 760) made[made.length - 1] = longer;
          else if (ctx.measureText(word).width <= 760) made.push(word);
          else for (const ch of glyphs(made.at(-1) ? ` ${word}` : word)) { // một từ dài hơn cả dòng thì cắt đôi
            if (ctx.measureText(made.at(-1) + ch).width > 760) made.push("");
            made[made.length - 1] += ch;
          }
        }
        return made;
      });
      const step = size * 1.52;
      if (lines.length * step <= 880 || size <= 36) return { size, step, lines };
    }
  });
  function note(ctx, view, s, length, now, t) {
    ground(ctx, "bright", view, now);
    const { size, step, lines } = letter(ctx);
    const high = 250 + lines.length * step + 190;
    const top = Math.round((1920 - high) / 2) + 60;
    ctx.save();
    ctx.translate(0, (1 - spring(s / 0.55)) * 900);
    const [paper, side] = skin.paper;
    const done = 0.7 + Array.from(message).length / TYPING;
    catBox(ctx, skin.guest ?? skin.box, 270, top + 62 + pulse(t) * 8, 300, { look: [0.5, 0.7], blink: clamp(1 - Math.abs((s % 3) - 1.3) / 0.09), wide: s > done && s < done + 0.8 ? 0.6 : 0 });
    block(ctx, 70, top + 26, 940, high, 70, side);
    block(ctx, 70, top, 940, high, 70, paper);
    say(ctx, `Gửi ${to},`, 160, top + 150, { most: 92, wide: 760, align: "left", color: INK });
    ctx.font = `700 ${size}px ${HAND}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    let left = Math.floor((s - 0.7) * TYPING);
    lines.forEach((row, i) => {
      const y = top + 250 + i * step + size * 0.72;
      ctx.fillStyle = skin.bright.mark;
      ctx.fillRect(160, y + size * 0.34, 760, 4);
      const cut = Array.from(row);
      if (left > 0) {
        ctx.fillStyle = INK;
        const text = cut.slice(0, left).join("");
        ctx.fillText(text, 160, y);
        if (left <= cut.length) block(ctx, 166 + ctx.measureText(text).width, y - size * 0.74, 9, size * 0.96, 4, side);
      }
      left -= cut.length + 1;
    });
    if (s > done) {
      ctx.save();
      ctx.globalAlpha = clamp((s - done) * 4);
      say(ctx, from || "Bí mật", 920, top + high - 70, { most: 84, wide: 560, align: "right", color: side });
      ctx.restore();
    }
    ctx.restore();
  }

  // ── Cảnh 6: tên bay thành hình ──
  const swarm = once("swarm", () => {
    const N = GRID;
    const small = sheet(N, N);
    const c = small.getContext("2d", { willReadFrequently: true });
    c.scale(N / 100, N / 100);
    SHAPES[skin.shape](c);
    const { data } = c.getImageData(0, 0, N, N);
    const roll = dice(42);
    const list = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [r, g, b, a] = data.subarray((y * N + x) * 4);
      if (a < 120) continue;
      const angle = roll() * 7;
      list.push({
        x: (x + 0.5) / N - 0.5, y: (y + 0.5) / N - 0.5, color: `rgb(${r},${g},${b})`, ch: letters[(x + y * 2) % letters.length] ?? "♥",
        fx: Math.cos(angle) * (1.1 + roll()), fy: Math.sin(angle) * (1.4 + roll()), late: roll() * 0.5, spin: (roll() - 0.5) * 8, flame: skin.shape === "cake" && y < 6,
      });
    }
    return list;
  });
  function last(ctx, view, s, length, now, t) {
    const { ink } = skin.night ?? skin.deep;
    ground(ctx, "night", view, now);
    const size = 830 * (1 + 0.035 * pulse(t));
    ctx.save();
    ctx.translate(540, 800);
    ctx.rotate(Math.sin(now * 0.9) * 0.02);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${(830 / GRID) * 1.2}px ${DISPLAY}`;
    for (const p of swarm) {
      const k = inOut((s - 0.05 - p.late) / 0.95);
      if (k <= 0) continue;
      let x = mix(p.fx, p.x, k) * size;
      const y = mix(p.fy, p.y, k) * size;
      if (p.flame) x += Math.sin(now * 9 + p.y * 40) * 7;
      ctx.fillStyle = p.color;
      if (k < 1) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((1 - k) * p.spin);
        ctx.fillText(p.ch, 0, 0);
        ctx.restore();
      } else ctx.fillText(p.ch, x, y);
    }
    ctx.restore();
    burst(ctx, 540, 1000, s - 1.5, { count: 64, seed: 21, power: 1.25 });
    burst(ctx, 200, 1500, s - 2.5, { count: 30, seed: 22, power: 1.2 });
    burst(ctx, 880, 1500, s - 3.1, { count: 30, seed: 23, power: 1.2 });
    const born = 1.45;
    if (s > born) {
      const k = spring((s - born) / 0.45);
      ctx.save();
      ctx.translate(540, 1440);
      ctx.scale(k, k);
      say(ctx, words.last(to), 0, 0, { most: 150, wide: 960, color: ink });
      ctx.restore();
      ctx.globalAlpha = clamp((s - born - 0.35) * 3);
      say(ctx, from ? `${giver} tặng ${to}` : `${SECRET} tặng ${to}`, 540, 1550, { weight: 800, family: BODY, most: 60, color: ink });
      ctx.globalAlpha = 1;
    }
  }

  const ACTS = { box, code, name, letter: note, last };
  const WIPE = 0.42;

  function paint(ctx, view, i, t, now) {
    const act = plan.acts[i];
    if (act.kind === "photo") return pile(ctx, view, t, now);
    ACTS[act.kind](ctx, view, t - act.from, act.to - act.from, now, t);
  }

  /**
   * Vẽ khung hình ở giây `t`. `t` âm là hộp chưa mở. `now` là giờ thật, chỉ khác `t` lúc hộp đang chờ.
   */
  function draw(ctx, W, H, t, now = t) {
    const zoom = Math.min(W / 1080, H / 1920);
    const [ox, oy] = [(W - 1080 * zoom) / 2, (H - 1920 * zoom) / 2];
    const view = { zoom, left: -ox / zoom, top: -oy / zoom, right: (W - ox) / zoom, bottom: (H - oy) / zoom, W, H, touch: [540, 1000] };
    const at = Math.min(t, plan.total - 1e-3);
    const i = at < 0 ? 0 : plan.acts.findLastIndex((a) => a.from <= at);
    const act = plan.acts[i];
    ctx.save();
    ctx.setTransform(zoom, 0, 0, zoom, ox, oy);
    const fresh = i > 0 && !(act.kind === "photo" && act.index > 0) && at - act.from < WIPE;
    if (fresh) {
      ctx.save();
      paint(ctx, view, i - 1, at, now);
      ctx.restore();
      // Cảnh mới loang ra từ chỗ vừa bấm, như giọt màu.
      const [x, y] = act.kind === "name" ? view.touch : [540, act.kind === "code" ? 1000 : 960];
      const far = Math.hypot(Math.max(x - view.left, view.right - x), Math.max(y - view.top, view.bottom - y));
      ctx.beginPath();
      ctx.arc(x, y, far * inOut((at - act.from) / WIPE) + 1, 0, 7);
      ctx.clip();
    }
    paint(ctx, view, i, at, now);
    ctx.restore();
  }

  /** Giây đẹp nhất của từng phần, để lúc sửa chữ nào thì xem ngay chỗ đó. */
  const spot = (kind, index = 0) => {
    const act = plan.acts.find((a) => a.kind === kind && (kind !== "photo" || a.index === index));
    if (!act) return plan.total - 2;
    return { box: 0.01, name: act.from + 1.9, photo: act.from + 2.2, letter: act.to - 0.15, last: act.to - 1.6, code: act.to - 1.3 }[kind];
  };
  return { ...plan, draw, spot, duration: plan.total };
}
