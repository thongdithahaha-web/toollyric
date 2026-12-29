// Mẫu "Photobooth": vào buồng chụp bốn kiểu, mỗi phách đèn nháy một tấm, đủ bốn thì tờ ảnh trượt đi và sang tờ mới.

import { lastBefore } from "./beats.js";
import { crop } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, heart, join2, leaving, light, mix, mix3, planCuts, scale3, shape2, shotAt, short, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { createStickers } from "./stickers.js";

const REEL = ["troi", "phuong", "bien", "thanhpho", "pho"];
const [PW, PH, GAP] = [3.62, 4.55, 0.26]; // cỡ một tấm và khe hở
const [CARD_W, CARD_H] = [PW * 2 + GAP * 3, PH * 2 + GAP * 3 + 1.15];
const MID = 1.75;
const SLIDE = 0.42;
const CUTE = ["bow", "cherry", "kitty", "puff", "star", "daisy", "bear", "smile"];
const SPOTS = [[-3.3, 4.9, 0.28], [3.3, 0.55, -0.22], [-3.35, -0.6, -0.2], [3.2, -4.0, 0.2]];

const BACK = `uniform vec3 u_hot, u_cool; uniform float u_time, u_kick, u_gain;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  // Rèm nhung buồng chụp: nếp vải xếp dọc, phía dưới đung đưa theo trống
  float low = smoothstep(8.0, -8.0, p.y);
  float x = p.x + (0.16 * sin(u_time * 1.1 + p.y * 0.35) + 0.10 * u_kick * sin(p.x * 1.7)) * low + 0.12 * sin(p.y * 0.55 + p.x * 0.6);
  float w = x * 2.5 + 0.9 * sin(x * 0.9 + 1.0);
  float fold = 0.5 + 0.5 * sin(w), side = cos(w);
  vec3 cloth = mix(u_hot * u_hot * 0.30, u_hot, pow(fold, 1.35));
  cloth += (u_hot * 0.5 + 0.18) * pow(max(0.0, sin(w - 0.7)), 9.0) * 0.55;
  cloth *= 0.92 + 0.12 * vnoise(gl_FragCoord.xy * vec2(0.9, 0.25));
  // Dải đèn hai bên và quầng sáng giữa buồng
  float glow = exp(-dot(p * vec2(0.17, 0.11), p * vec2(0.17, 0.11)));
  cloth *= 0.42 + 0.78 * glow + 0.18 * u_kick;
  for (float s = -1.0; s < 2.0; s += 2.0) {
    vec2 q = p - vec2(s * 4.28, 0.0); float cell = floor(q.y / 1.6); q.y = mod(q.y, 1.6) - 0.8;
    float r = length(q), on = 0.65 + 0.35 * step(0.5, fract((cell + s) * 0.5 + floor(u_time * 3.0) * 0.5));
    cloth += vec3(1.0, 0.86, 0.62) * on * (smoothstep(0.25, 0.20, r) * 1.6 + 0.16 / (r * r * 3.0 + 0.25) * (0.7 + 0.6 * u_kick));
  }
  o = vec4(cloth * u_gain, 1.0);
}`;

export const booth = {
  id: "booth",
  name: "Photobooth",
  tags: ["teen", "chill", "remix", "photo"],
  pace: [4, 4],
  fonts: ['400 {}px "Cherry Bomb One", "JetBrainsMono"', '700 {}px "Mali", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [puff, hand], shots, theme, title, pulse }) {
    const scenes = shots.map((s, i) => ({ ...s, i, ...wrap(puff, s.words.map((w) => ({ ...w, text: w.text.toLocaleLowerCase("vi") })), { width: 7.7, size: 1.62, gap: 0.24, lead: 1.16, most: 2, tall: 3.6 }) }));
    const hot = vivid(light(theme.id), 1.25);
    const cool = vivid(light(theme.fn), 1.25);
    const pale = (c, k) => mix3([1, 1, 1], c, k);
    return {
      scenes, film, puff, hand, prog: gpu.backdrop(BACK), stickers: createStickers(gpu, [...CUTE, "spark"]),
      cuts: planCuts(pulse.music, (heat) => (heat > 0.75 ? 1 : 2)),
      card: new Batch(256), prints: Array.from({ length: 8 }, () => new Batch(4)), over: new Batch(128), cute: new Batch(64), words: new Batch(1024), notes: new Batch(256),
      hot, cool, papers: [pale(hot, 0.42), [1, 1, 1], pale(cool, 0.42), scale3(hot, 0.05)], ink: scale3(hot, 0.16),
      name: hand.shape(short(title, 24) || "bọn mình"), nums: ["3", "2", "1"].map((x) => puff.shape(x)), date: hand.shape("bọn mình ở photobooth"),
    };
  },

  slide: (s, t) => (t - s.cuts[lastBefore(s.cuts, t)]?.t < SLIDE && lastBefore(s.cuts, t) % 5 === 0 ? 0.12 : 0.03),

  /** Một tờ bốn kiểu; `sheet` là tờ thứ mấy, `done` đã chụp mấy tấm. */
  strip(s, t, sheet, done, m, slot0, since) {
    const layers = [];
    const paper = s.papers[sheet % s.papers.length];
    const night = sheet % s.papers.length === 3;
    shape2(s.card, join2(m, turn2(1, 1, 0, 0.16, -0.26)), CARD_W + 0.1, CARD_H + 0.1, { color: [0, 0, 0], alpha: 0.42, soft: 0.4, line: 0.3 });
    shape2(s.card, join2(m, turn2(1, 1)), CARD_W, CARD_H, { color: paper, line: 0.26 });
    // Hoạ tiết viền tờ: chấm bi hoặc ca rô
    const dot = night ? [1, 1, 1] : mix3(paper, sheet % 2 ? s.hot : [1, 1, 1], 0.75);
    for (let k = 0; k < 26; k++) {
      const x = ((k % 13) / 12 - 0.5) * (CARD_W - 0.3);
      shape2(s.card, join2(m, turn2(1, 1, 0, x, k < 13 ? CARD_H / 2 - 0.13 : -CARD_H / 2 + 0.13)), 0.11, 0.11, { color: dot, line: 0.055, alpha: 0.9 });
    }
    for (let k = 0; k < 4; k++) {
      const [x, y] = [(k % 2 ? 0.5 : -0.5) * (PW + GAP), CARD_H / 2 - GAP - PH / 2 - (k > 1 ? PH + GAP : 0)];
      const at = join2(m, turn2(1, 1, 0, x, y));
      const plate = s.now[slot0 + k];
      const out = s.prints[slot0 + k].clear();
      shape2(s.card, at, PW, PH, { color: night ? scale3(s.hot, 0.2) : mix3(paper, s.hot, 0.3), line: 0.12 });
      if (k > done) heart(s.card, join2(at, turn2(0.9, 0.9)), { color: paper, alpha: 0.9 });
      if (plate && k <= done) {
        const taken = k < done;
        const pop = taken && k === done - 1 ? Math.exp(-Math.max(0, since) * 7) : 0;
        out.photo(at, PW, PH, crop(plate, PW / PH, { zoom: 1.04 + 0.16 * dice(sheet, k, 1) + pop * 0.12, x: spin(sheet, k, 2) * 0.6, y: spin(sheet, k, 3) * 0.3 }), { line: 0.12, color: taken ? [1.12, 1.1, 1.08] : [0.42, 0.40, 0.46], core: pop * 1.6 });
        if (!taken) s.wait = { at, k };
      }
      layers.push({ batch: out, atlas: s.puff.texture, fill: plate?.tex });
    }
    const size = Math.min(0.62, 5.6 / s.name.width);
    stamp(s.notes, s.name, join2(m, turn2(size, size, -0.02, 0, -CARD_H / 2 + 0.72)), { color: night ? [1, 1, 1] : s.ink });
    return layers;
  },

  slice(s, t, pulse) {
    const [card, over, cute, words, notes] = [s.card, s.over, s.cute, s.words, s.notes].map((b) => b.clear());
    s.wait = null;
    const kick = pulse.kick(t, 8);
    const at = lastBefore(s.cuts, t);
    const cut = s.cuts[Math.max(0, at)];
    const [sheet, step] = [Math.floor(Math.max(0, at) / 5), Math.max(0, at) % 5];
    const since = t - cut.t;
    const enter = step === 0 && sheet > 0 ? ease.back(since / SLIDE) : 1;
    const rock = 0.035 * sway(t * 0.8, 3) + (sheet % 2 ? 0.035 : -0.035);
    const grow = 1 + kick * 0.018 + (step === 4 ? 0.05 * Math.exp(-since * 5) : 0);
    const layers = [];
    // Tờ cũ bay lên khỏi khung
    if (step === 0 && sheet > 0 && since < SLIDE) {
      const out = ease.out(since / SLIDE);
      const m = turn2(1, 1, rock + out * 0.5, out * 3, MID + out * 17);
      layers.push(...booth.strip(s, t, sheet - 1, 4, m, 4, 9));
    }
    const m = turn2(grow, grow, rock + (1 - enter) * -0.4, (1 - enter) * -2, MID - (1 - enter) * 17);
    layers.push(...booth.strip(s, t, sheet, step, m, 0, since));
    // Tấm sắp chụp: đếm ngược, khung ngắm
    if (s.wait && step < 4) {
      const next = s.cuts[at + 1]?.t ?? t + 1;
      const left = clamp((next - t) / Math.max(0.3, next - cut.t));
      const n = Math.min(2, Math.floor((1 - left) * 3));
      const beat = (1 - left) * 3 - n;
      stamp(over, s.nums[n], join2(s.wait.at, turn2(2.2 * mix(1.35, 1, ease.out(beat * 2)), 2.2 * mix(1.35, 1, ease.out(beat * 2)))), { color: [1, 1, 1], alpha: 0.95 });
      for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
        shape2(over, join2(s.wait.at, turn2(1, 1, 0, a * (PW / 2 - 0.5), b * (PH / 2 - 0.3))), 0.55, 0.07, { color: [1, 1, 1], alpha: 0.8 });
        shape2(over, join2(s.wait.at, turn2(1, 1, 0, a * (PW / 2 - 0.3), b * (PH / 2 - 0.5))), 0.07, 0.55, { color: [1, 1, 1], alpha: 0.8 });
      }
    }
    // Hình dán: cứ chụp xong một tấm thì có người dán thêm một miếng
    for (let k = 0; k < step; k++) {
      const born = s.cuts[at - step + k + 1]?.t ?? 0;
      const e = ease.back((t - born - 0.08) / 0.22);
      if (t < born + 0.08) continue;
      const [x, y, tilt] = SPOTS[k];
      const size = (1.9 + dice(sheet, k, 6) * 0.5) * e * (1 + kick * 0.05);
      const name = CUTE[(sheet * 3 + k * 5) % CUTE.length];
      cute.sticker(join2(m, turn2(1, 1, tilt + 0.08 * Math.sin(t * 3 + k * 2), x, y)), size, size, s.stickers.cells[name]);
    }
    // Lấp lánh quanh tờ ảnh theo trống
    for (let k = 0; k < 9; k++) {
      const twinkle = Math.max(0, Math.sin(t * (2.2 + dice(k, 1)) + k * 1.9)) ** 3;
      const size = (0.35 + dice(k, 2) * 0.55) * (0.3 + twinkle + kick * 0.5);
      cute.sticker(turn2(1, 1, 0.2 * k, (k % 2 ? 1 : -1) * (3.7 + dice(k, 3) * 0.6), 7.2 - k * 1.55), size, size, s.stickers.cells.spark, { alpha: 0.35 + 0.65 * twinkle });
    }

    // Câu hát: chữ phồng viền trắng như miếng dán
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = leaving(scene, t, 0.18);
      if (gone >= 1) continue;
      for (const [k, w] of scene.words.entries()) {
        const hit = t - w.t;
        if (hit < -0.05) continue;
        const e = ease.back((hit + 0.05) / 0.2);
        const size = w.size * e * (1 - gone * 0.5) * (1 + kick * 0.03);
        const m2 = (dx, dy) => turn2(size, size, spin(scene.i, k, 1) * 0.07 + (1 - clamp(e)) * 0.4, w.cx + dx, -5.55 + w.cy + dy);
        const alpha = clamp(e * 2) * (1 - gone);
        const fill = (k + scene.i) % 3 === 2 ? s.cool : s.hot;
        stamp(words, w.shape, m2(0.05, -0.12), { color: scale3(s.ink, 0.6), alpha: alpha * 0.6, grow: 0.10, soft: 0.05 });
        stamp(words, w.shape, m2(0, 0), { color: [1, 1, 1], alpha, grow: 0.098 });
        stamp(over, w.shape, m2(0, 0), { color: scale3(fill.map((v) => v ** 1.25), 0.72), alpha });
      }
    }
    const [P, H] = [s.puff.texture, s.hand.texture];
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: card, atlas: P }, ...layers, { batch: notes, atlas: H }, { batch: cute, atlas: P, fill: s.stickers.tex }, { batch: words, atlas: P }, { batch: over, atlas: P }],
    };
  },

  backdrop(s, t, pulse, { dim }) {
    const at = Math.max(0, lastBefore(s.cuts, t));
    const [sheet, step] = [Math.floor(at / 5), at % 5];
    const kick = pulse.kick(t, 7);
    // Tấm đã chụp thì đứng hình ở đúng giây bấm máy; tấm đang ngắm thì vẫn chạy.
    const shoot = (sh, k) => {
      const cut = s.cuts[sh * 5 + k + 1];
      const taken = cut && cut.t <= t;
      return s.film.plate(sh * 4 + k, taken ? cut.t : t, { slot: `bo${sh % 2}${k}`, reel: REEL, small: 2.1 });
    };
    s.now = Array(8).fill(null);
    for (let k = 0; k <= Math.min(3, step); k++) s.now[k] = shoot(sheet, k);
    if (step === 0 && sheet > 0 && t - s.cuts[at].t < SLIDE + 0.05) for (let k = 0; k < 4; k++) s.now[4 + k] = shoot(sheet - 1, k);
    return { prog: s.prog, values: { u_hot: s.hot, u_cool: s.cool, u_time: t, u_kick: kick, u_gain: 1.05 - dim * 0.4 } };
  },

  post(s, t, pulse) {
    const at = lastBefore(s.cuts, t);
    const snap = at > 0 && at % 5 ? Math.exp(-(t - s.cuts[at].t) * 11) : 0;
    const bung = pulse.bung(t);
    return { tone: 0, cut: 1.35, glow: 0.20, sat: 1.06, vig: 0.30, grain: 0.03, flash: snap * snap * 0.30, flashColor: [1, 0.96, 0.92], zoom: 1 + Math.exp(-bung * 5) * 0.08 + snap * 0.015, blur: Math.exp(-bung * 5) * 0.12 };
  },
};
