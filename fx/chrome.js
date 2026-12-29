// Mẫu "Kim loại lỏng": chữ dày như đúc bằng kim loại, xoay trong không gian, ánh đèn trượt trên mép chữ theo trống.

import { Batch, KIND } from "./gpu.js";
import { axes, biteShots, camera, clamp, dice, ease, light, mix, mix3, place, scale3, shotAt, spin, sway, vivid, wrap } from "./kit.js";
import { createScreen } from "./screen.js";

const REEL = ["lua", "lua", "pho"];

export const chrome = {
  id: "chrome",
  name: "Kim loại lỏng",
  tags: ["remix"],
  pace: [2, 1],
  fonts: [{ css: '900 {}px "Unbounded", "JetBrainsMono"', fine: true }],

  setup({ gpu, film, fonts: [big], shots, theme }) {
    const scenes = biteShots(shots, 3, 9).map((s, i) => ({
      ...s, i, words: wrap(big, s.words, { width: 8.2, size: 2.5, gap: 0.2, lead: 1.16, most: 3 }).words, yaw: spin(i, 1) * 0.42, pitch: spin(i, 2) * 0.22, roll: spin(i, 3) * 0.1,
    }));
    return { scenes, film, big, live: new Batch(512), screen: createScreen(gpu), hot: vivid(light(theme.id), 2), cool: vivid(light(theme.fn), 2) };
  },

  slide(s, t) { return s.scenes[shotAt(s.scenes, t)].words.some((w) => t > w.t - 0.09 && t < w.t + 0.16) ? 0.12 : 0.03; },

  slice(s, t, pulse, aspect) {
    const out = s.live.clear();
    const scene = s.scenes[shotAt(s.scenes, t)];
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 8);
    const bung = pulse.bung(t);
    const eye = [sway(t, 1) * 1.2, sway(t, 2) * 0.8, 15 - kick * 0.8 * (0.3 + heat) - Math.exp(-bung * 3) * 4];
    const vp = camera(eye, [0, 0, 0], [Math.sin(sway(t, 4) * 0.05), 1, 0], 0.98, aspect);
    const run = clamp((t - scene.at) / Math.max(0.3, scene.until - scene.at));
    for (const [k, w] of scene.words.entries()) {
      const hit = t - w.t;
      if (hit < -0.08) continue;
      const e = ease.out((hit + 0.08) / 0.2);
      const a = axes(mix(scene.yaw, -scene.yaw * 0.6, run) + (1 - e) * spin(scene.i, k, 4) * 2.6, scene.pitch * (1 - run * 1.4) + (1 - e) * spin(scene.i, k, 5) * 1.4, scene.roll);
      const size = w.size * (1 + kick * 0.05 * heat + (hit > 0 ? 0.1 * Math.exp(-hit * 9) * Math.cos(hit * 26) : 0));
      const mid = place([0, 0, 0], a, w.cx, w.cy, (1 - e) * 9 + k * 0.05);
      const each = (dx, dy, dz, q, big = 1) => {
        const [right, up] = [scale3(a.right, size * big), scale3(a.up, size * big)];
        for (const g of w.shape.glyphs) out.glyph(g.cell, place(mid, a, (g.x - w.shape.width / 2) * size * big + dx, -0.35 * size * big + dy, dz), right, up, q);
      };
      each(0, -0.1, -0.7, { color: [0, 0, 0], alpha: 0.6 * e, soft: 0.13 });
      each(0, 0, -0.5, { color: mix3(s.hot, s.cool, k % 2), alpha: (0.35 + 0.5 * kick) * e, soft: 0.13, grow: 0.04, add: 1 });
      // Vài lớp lùi dần phía sau làm thành bề dày của chữ.
      for (let n = 5; n > 0; n--) each(0, 0, -n * 0.05 * size, { color: scale3(mix3(s.cool, s.hot, n / 5), 0.12 + 0.05 * (5 - n)), alpha: e });
      each(0, 0, 0, { color: [1, 1, 1], kind: KIND.metal, alpha: clamp(e * 2) });
      // Tia sáng bốn cánh ở góc chữ.
      const spark = Math.max(Math.exp(-Math.max(0, hit) * 5), kick * 0.8) * e;
      const g = w.shape.glyphs[Math.floor(dice(scene.i, k, pulse.beat(t).i) * w.shape.glyphs.length)];
      if (g && spark > 0.05) {
        const at = place(mid, a, (g.x - w.shape.width / 2 + g.cell.adv * 0.8) * size, 0.34 * size, 0.2);
        for (const turn of [0, Math.PI / 2]) {
          const x = axes(0, 0, turn + 0.2);
          out.push(at, x.right, x.up, { box: [-1.7 * spark, -0.035, 1.7 * spark, 0.035], color: [2.6, 2.6, 2.9], alpha: spark, soft: 0.02, kind: KIND.shard, add: 1 });
        }
        out.push(at, [1, 0, 0], [0, 1, 0], { box: [-0.7, -0.7, 0.7, 0.7], color: [1.5, 1.5, 1.8], alpha: spark * 0.8, kind: KIND.dot, add: 1 });
      }
    }
    return { view: { vp, lens: [15, 0.0008, 0, 0], wave: 0, eye, metal: [t * 1.3 + kick * 0.8, t * 0.06, 0.55, kick] }, layers: [{ batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 6);
    const scene = s.scenes[shotAt(s.scenes, t)];
    const mine = s.film.count > 0;
    const plate = s.film.plate(mine ? scene.i : 1, t, { reel: REEL, kick });
    return s.screen({ plate, cam: [1.1 + kick * 0.08, sway(t, 6) * 0.05, 0, 0] }, null, { soft: mine ? 1.5 : 0, sat: mine ? 0.35 : 0.8, gain: mix3(s.cool, s.hot, 0.5 + 0.5 * Math.sin(t * 0.4)).map((v) => (0.25 + v * 0.6) * (1 - dim * 0.8) * (0.7 + kick * 0.5)), aspect });
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 11);
    const beat = pulse.beat(t);
    const bung = pulse.bung(t);
    return {
      tone: 0.7, cut: 1, glow: 0.42, sat: 1.1, vig: 0.6, grain: 0.05, light: 1 + Math.exp(-bung * 7) * 1.3,
      split: 0.05 + kick * kick * 0.22 * (0.3 + heat) + Math.exp(-bung * 3) * 0.5, blur: kick * kick * 0.05 + Math.exp(-bung * 4) * 0.35, zoom: 1 + kick * 0.02,
      mirror: heat > 0.8 && beat.bar === 3 && Math.floor(beat.i / 4) % 4 === 3 && beat.phase > 0.5 ? 2 : 1,
    };
  },
};
