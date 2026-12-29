// Mẫu "Vòng ảnh 3D": các tấm ảnh đứng thành vòng tròn, mỗi phách vòng quay một nấc, sàn bóng soi ngược.

import { lastBefore } from "./beats.js";
import { crop } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { axes, biteShots, camera, clamp, ease, light, mix, mix3, planCuts, scale3, shotAt, spin, sway, vivid, wrap } from "./kit.js";
import { createScreen } from "./screen.js";

const CARDS = 8;
const [R, W, H] = [4.9, 3.1, 4.6];
const FLOOR = -3.1;
const REEL = ["bien", "trang", "thanhpho", "pho", "duong", "lua"];

export const ring = {
  id: "ring",
  name: "Vòng ảnh 3D",
  tags: ["remix", "photo"],
  wash: 1,
  pace: [2, 1],
  fonts: ['800 {}px "Saira Condensed", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big], shots, theme, pulse }) {
    const scenes = biteShots(shots, 4, 16).map((s, i) => ({ ...s, i, words: wrap(big, s.words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") })), { width: 3.5, size: 0.95, gap: 0.24, lead: 1.12, most: 2 }).words }));
    return {
      scenes, film, big, live: new Batch(256), screen: createScreen(gpu), cards: Array.from({ length: CARDS }, () => new Batch(8)), frames: new Batch(64),
      turns: planCuts(pulse.music, (heat) => (heat > 0.55 ? 1 : 2)), hot: vivid(light(theme.id, 1.3), 1.6), deep: light(theme.bgMid, 0.5), dark: scale3(vivid(light(theme.id), 1.6), 0.035),
    };
  },

  /** Vòng quay từng nấc: bật nhanh rồi khựng lại đúng phách. */
  angle(s, t) {
    const i = Math.max(0, lastBefore(s.turns, t + 0.08));
    const go = ease.back((t + 0.08 - s.turns[i].t) / 0.3);
    return ((i - 1 + go + 0.02 * sway(t, 1)) / CARDS) * Math.PI * 2;
  },

  slide(s, t, open) { return Math.abs(this.angle(s, t + open / 2) - this.angle(s, t - open / 2)) * 0.55 + 0.03; },

  slice(s, t, pulse, aspect) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 8);
    const bung = pulse.bung(t);
    const eye = [sway(t, 2) * 0.8, 0.5 + sway(t, 5) * 0.4, 13.6 - kick * 0.7 * (0.4 + heat) + Math.exp(-bung * 2.5) * -4];
    const vp = camera(eye, [0, 0.15, 0], [Math.sin(sway(t, 3) * 0.04 + kick * 0.02), 1, 0], 0.98, aspect);
    const turn = this.angle(s, t);
    const list = s.now.plates.map((plate, k) => {
      const yaw = turn - (k / CARDS) * Math.PI * 2;
      return { plate, k, yaw, z: Math.cos(yaw) * R };
    }).sort((a, b) => a.z - b.z);
    const layers = list.map(({ plate, k, yaw, z }) => {
      const out = s.cards[k].clear();
      const near = clamp((z + R) / (2 * R));
      const a = axes(yaw, 0, 0);
      const lift = 0.35 + kick * 0.18 * near;
      const pos = [Math.sin(yaw) * R, lift, z];
      const lit = mix(0.14, 1.05, near ** 1.6);
      const uv = crop(plate, W / H, { zoom: 1.05 });
      const half = [-W / 2, -H / 2, W / 2, H / 2];
      // Bóng soi dưới sàn là chính tấm ảnh lật ngược.
      out.push([pos[0], 2 * FLOOR - lift, z], a.right, scale3(a.up, -1), { box: half, uv, color: [lit, lit, lit], alpha: 0.2, soft: 0.06, line: 0.2, kind: KIND.photo });
      out.push(pos, a.right, a.up, { box: [half[0] - 0.09, half[1] - 0.09, half[2] + 0.09, half[3] + 0.09], color: mix3(scale3(s.hot, 0.25), [1, 1, 1], near), line: 0.26, alpha: 1 });
      out.push(pos, a.right, a.up, { box: half, uv, color: [lit, lit, lit], line: 0.2, core: near > 0.98 ? Math.exp(-Math.max(0, pulse.beat(t).age) * 10) * 0.25 : 0, kind: KIND.photo });
      return { batch: out, atlas: s.big.texture, fill: plate.tex };
    });

    const words = s.live.clear();
    const scene = s.scenes[shotAt(s.scenes, t)];
    for (const [k, w] of scene.words.entries()) {
      const hit = t - w.t;
      if (hit < -0.06) continue;
      const e = ease.back((hit + 0.06) / 0.24);
      const a = axes((1 - e) * spin(scene.i, k) * 1.4 + sway(t, 9) * 0.08, (1 - e) * -1.2, 0);
      const size = w.size * (1 + kick * 0.04 * heat);
      const at = [w.cx, -1.75 + w.cy + (1 - e) * -1.2, R + 1.6];
      // Lót hết viền sậm rồi mới tô chữ, vì tấm ảnh ngay sau lưng có thể trắng bằng chữ
      for (const fill of [false, true]) for (const g of w.shape.glyphs) {
        const dx = (g.x - w.shape.width / 2) * size;
        const pos = [at[0] + a.right[0] * dx - a.up[0] * 0.35 * size, at[1] + a.right[1] * dx - a.up[1] * 0.35 * size, at[2] + a.right[2] * dx - a.up[2] * 0.35 * size];
        const [right, up] = [scale3(a.right, size), scale3(a.up, size)];
        if (!fill) {
          words.glyph(g.cell, [pos[0], pos[1] - 0.06, pos[2] - 0.05], right, up, { color: [0, 0, 0], alpha: 0.85 * clamp(e), soft: 0.13, grow: 0.09 });
          words.glyph(g.cell, [pos[0], pos[1] - 0.02, pos[2] - 0.02], right, up, { color: s.dark, alpha: clamp(e), grow: 0.05 });
        } else words.glyph(g.cell, pos, right, up, { color: mix3(s.hot, [1, 1, 1], clamp(hit * 3)), alpha: clamp(e * 2) });
      }
    }
    return { view: { vp, lens: [9, 0.0012, 0, 0], wave: 0, eye }, layers: [...layers, { batch: words, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 6);
    // Chưa có ảnh thì mỗi tấm là một cảnh đứng yên, vẽ một lần dùng mãi.
    s.now = { plates: Array.from({ length: CARDS }, (_, k) => s.film.plate(k, 4 + k, { slot: `card${k}`, reel: REEL, small: 2 })) };
    const front = Math.max(0, lastBefore(s.turns, t + 0.08)) % CARDS;
    return s.screen({ plate: s.now.plates[front], cam: [1.3 + kick * 0.1, 0.1, 0, 0] }, null, { soft: 5, sat: 1.2, gain: (0.5 - dim * 0.35) * (0.7 + kick * 0.5), tint: scale3(s.deep, 0.5), floor: 0.55, aspect });
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 11);
    const bung = pulse.bung(t);
    return { tone: 0.4, cut: 1.25, glow: 0.3, sat: 1.1, vig: 0.55, grain: 0.05, split: 0.02 + kick * kick * 0.16 * heat + Math.exp(-bung * 3) * 0.5, blur: Math.exp(-bung * 4) * 0.35, light: 1 + Math.exp(-bung * 7) * 1.2 };
  },
};
