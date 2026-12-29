// Mẫu "Vòng sóng": ảnh tròn đập theo bass, sóng nhạc toả thành vòng tia quanh ảnh, trống nện là bắn hạt. Không cần lời.

import { barAt } from "./bars.js";
import { lastBefore } from "./beats.js";
import { heading, label, photoAt, planPhotos, progress, stampWords } from "./deck.js";
import { crop } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, light, mix, mix3, scale3, shape2, short, spin, sway, turn2, vivid } from "./kit.js";
import { createScreen } from "./screen.js";

const REEL = ["troi", "thanhpho", "bien", "pho", "trang"];
const RAYS = 132;
const R = 2.3;
const MID = 1.35;
const SPARKS = 16;
const DUST = 70;

export const halo = {
  id: "halo",
  name: "Vòng sóng",
  tags: ["bare", "quiet", "remix", "photo"],
  pace: [8, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [bold, plain], shots, theme, title, sub, seconds, pulse }) {
    return {
      scenes: shots, film, bold, plain, seconds, screen: createScreen(gpu), cuts: planPhotos(pulse.music),
      hits: pulse.music.kicks.filter((k) => k.power > 0.45), hot: vivid(light(theme.id), 1.8), cool: vivid(light(theme.fn), 1.6), deep: light(theme.bgMid),
      name: heading(bold, title, { long: 36, upper: true, width: 7.9, size: 1.05, gap: 0.26, lead: 1.16, most: 2, tall: 2.5 }),
      by: plain.shape(short(sub, 30)), rays: new Batch(1024), sparks: new Batch(1024), pics: new Batch(4), olds: new Batch(4), text: new Batch(256), small: new Batch(128),
    };
  },

  size(s, t, pulse) {
    const open = mix(0.6, 1, ease.back((t - s.from) / 0.7));
    return R * (open + pulse.kick(t, 7) * mix(0.07, 0.17, pulse.heat(t)));
  },

  slide: () => 0.02,

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 8);
    const heat = pulse.heat(t);
    const white = [1, 1, 1];
    const r = this.size(s, t, pulse);
    const [cx, cy] = [0.12 * sway(t, 1), MID + 0.1 * sway(t, 2)];
    const [rays, sparks, pics, olds, text, small] = [s.rays, s.sparks, s.pics, s.olds, s.text, s.small].map((b) => b.clear());

    // Bụi sáng trôi ra ngoài, nhạc càng bốc càng nhanh
    for (let i = 0; i < DUST; i++) {
      const life = (dice(i, 1) + t * (0.05 + 0.07 * dice(i, 2)) * 1.6) % 1;
      const a = dice(i, 3) * 6.283 + t * 0.04;
      const far = r + mix(0.4, 8.5, life ** 1.3);
      const size = (0.05 + 0.13 * dice(i, 4) ** 3) * (1 + kick * 1.4);
      shape2(sparks, turn2(1, 1, 0, cx + Math.cos(a) * far, cy + Math.sin(a) * far), size * 2.6, size * 2.6, { color: scale3(mix3(white, i % 2 ? s.hot : s.cool, 0.6), 1.5), alpha: Math.sin(life * 3.14), kind: KIND.dot });
    }
    // Mỗi cú trống bắn một chùm tia và một vòng loang
    for (let i = lastBefore(s.hits, t), n = 0; i >= 0 && n < 5; i--, n++) {
      const age = t - s.hits[i].t;
      if (age > 1.3) break;
      const go = ease.out(age / 1.3 * 0.55);
      const wave = r + 0.3 + 5.4 * ease.out(age * 0.42);
      sparks.push([cx, cy, 0], [1, 0, 0], [0, 1, 0], { box: [-wave, -wave, wave, wave], color: s.cool, alpha: 0.38 * s.hits[i].power * clamp(1 - age / 0.75) ** 2, line: 0.05 + 0.1 * clamp(1 - age), kind: KIND.ring });
      for (let k = 0; k < SPARKS; k++) {
        const a = ((k + dice(i, k)) / SPARKS) * 6.283;
        const far = r + 0.2 + go * mix(2.5, 6.8, dice(i, k, 2));
        const long = mix(0.7, 0.1, clamp(age / 0.7));
        shape2(sparks, turn2(1, 1, a, cx + Math.cos(a) * far, cy + Math.sin(a) * far), long, 0.055, { color: k % 3 ? white : s.hot, alpha: s.hits[i].power * clamp(1 - age / 1.1) ** 1.5, line: 0.027 });
      }
    }

    // Vòng tia: trầm ở dưới đáy, thanh dần lên đỉnh, hai bên đối xứng. Lớp mờ phía sau là dáng sóng một nhịp trước.
    const open = ease.out((t - s.from) / 1.2);
    const turn = 0.12 * sway(t * 0.6, 3);
    for (const [bars, far, wide, alpha] of [[pulse.bars(t - 0.11), 1.5, 0.13, 0.28], [pulse.bars(t), 1, 0.075, 1]]) {
      for (let k = 0; k < RAYS; k++) {
        const side = Math.abs((k / RAYS) * 2 - 1); // 1 là đáy, 0 là đỉnh
        const v = barAt(bars, (1 - side) * 0.92);
        const a = (k / RAYS) * 6.283 - 1.571 + turn;
        const long = (0.07 + 2.0 * v ** 1.25 * far * mix(0.75, 1.1, heat)) * open;
        const from = r + 0.2 + long / 2;
        shape2(rays, turn2(1, 1, a, cx + Math.cos(a) * from, cy + Math.sin(a) * from), long, wide, { color: scale3(mix3(s.hot, s.cool, clamp(1.25 - side * 1.35)), 1 + v * 0.9), alpha, line: wide / 2, core: alpha === 1 ? v * 0.5 : 0 });
      }
    }

    const { now, old, go } = s.now;
    const full = r * 2;
    shape2(rays, turn2(1, 1, 0, cx, cy), full + 0.5, full + 0.5, { color: scale3(s.hot, 0.8 + kick * 2), alpha: 0.35 + 0.4 * kick, line: r + 0.25, soft: 0.24 });
    shape2(rays, turn2(1, 1, 0, cx, cy), full + 0.16, full + 0.16, { color: white, line: r + 0.08 });
    const [tilt, zoom] = [0.05 * sway(t, 6), 1.06 + kick * 0.08];
    if (old) olds.photo(turn2(1, 1, tilt, cx, cy), full, full, crop(old, 1, { zoom }), { line: r });
    pics.photo(turn2(1, 1, tilt, cx, cy), full, full, crop(now, 1, { zoom }), { line: r, alpha: old ? go : 1, core: old ? Math.exp(-go * 6) * 0.5 : 0 });

    const show = clamp((t - s.from - 0.25) / 0.5);
    const beat = 1 + kick * 0.03;
    if (s.name) {
      const m = turn2(beat, beat, 0, 0, -4.35 - (1 - ease.out(show)) * 0.5);
      stampWords(text, s.name, [m[0], m[1], m[2], m[3], m[4], m[5] - 0.05], { color: [0, 0, 0], alpha: 0.6 * show, soft: 0.12, grow: 0.03 });
      stampWords(text, s.name, m, { color: white, alpha: show });
    }
    const under = -4.35 - (s.name ? s.name.height / 2 : 0) - 0.32;
    label(small, s.by, turn2(1, 1), { x: 0, y: under, size: 0.42, side: 0.5, wide: 7.5, color: mix3(white, s.cool, 0.5), alpha: 0.9 * show });
    progress(rays, turn2(1, 1), { x: -2.6, y: under - 0.62, wide: 5.2, high: 0.07, run: t / s.seconds, knob: 0.2 + kick * 0.08, alpha: show });
    const [B, P] = [s.bold.texture, s.plain.texture];
    return {
      view: { vp: flat(1 + kick * 0.012 * heat, 0.012 * kick * spin(pulse.beat(t).i, 4)), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: sparks, atlas: P }, { batch: rays, atlas: B }, { batch: olds, atlas: B, fill: old?.tex }, { batch: pics, atlas: B, fill: now.tex }, { batch: text, atlas: B }, { batch: small, atlas: P }],
    };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 6);
    s.now = photoAt(s.cuts, s.film, t, { reel: REEL, kick, slot: "halo" });
    const cam = [1.35 + kick * 0.09 + 0.05 * sway(t * 0.5, 4), 0.05 * sway(t * 0.4, 9), 0.03 * sway(t, 5), 0];
    return s.screen({ plate: s.now.now, cam }, s.now.old && { plate: s.now.old, cam }, {
      go: s.now.go, way: 8, soft: 4.4, sat: 1.25, gain: mix3([1, 1, 1], s.hot, 0.3).map((v) => v * (0.62 - dim * 0.52) * (1 + kick * 0.55)), tint: scale3(s.deep, 0.35), aspect,
    });
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 11);
    const bung = Math.exp(-pulse.bung(t) * 4);
    return { tone: 0.3, cut: 0.95, glow: 0.55, sat: 1.1, vig: 0.55, grain: 0.035, split: kick * kick * 0.12 * heat + bung * 0.4, blur: bung * 0.3, zoom: 1 + bung * 0.1, light: 1 + bung * 0.9 };
  },
};
