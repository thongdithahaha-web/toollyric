// Mẫu "Viết tay": lời như dòng chữ viết trên tấm ảnh cũ, nét bút chạy tới đâu chữ hiện tới đó.

import { Batch } from "./gpu.js";
import { clamp, dice, flat, FLAT_LENS, leaving, light, mix, mix3, scale3, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { WAY, createScreen } from "./screen.js";

const REEL = ["bien", "trang", "pho", "thanhpho"];

export const letter = {
  id: "letter",
  name: "Viết tay",
  tags: ["chill", "photo"],
  wash: 0.7,
  pace: [8, 4],
  fonts: ['400 {}px "Allura", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [pen], shots, theme }) {
    const scenes = shots.map((s, i) => {
      const body = wrap(pen, s.words, { width: 7.1, size: s.words.length < 3 ? 3.6 : 2.7, gap: 0.2, lead: 0.92, most: 4, tall: 9 });
      // Dòng lệch trái, dòng lệch phải như viết vội.
      const words = body.words.map((w) => ({ ...w, cx: w.cx + (body.rows > 1 ? (w.row % 2 ? 0.3 : -0.3) : 0) }));
      return { ...s, i, ...body, words, tilt: 0.05 + spin(i, 1) * 0.04, y: spin(i, 2) * 1.6 };
    });
    return { scenes, film, pen, live: new Batch(512), screen: createScreen(gpu), ink: mix3([1.05, 1, 0.94], vivid(light(theme.id), 1.2), 0.18), glow: vivid(light(theme.id), 1.6) };
  },

  slide: () => 0.01,

  slice(s, t) {
    const out = s.live.clear();
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = leaving(scene, t);
      if (gone >= 1) continue;
      const [c, r] = [Math.cos(scene.tilt), Math.sin(scene.tilt)];
      const grow = 1 + 0.012 * Math.min(6, t - scene.at);
      for (const w of scene.words) {
        const long = Math.min(0.5, Math.max(0.2, (w.end - w.t) * 0.8));
        const n = w.shape.glyphs.length;
        const at = (dx, dy) => turn2(w.size * grow, w.size * grow, scene.tilt, (w.cx * c - w.cy * r) * grow + dx, (w.cx * r + w.cy * c) * grow + (s.film.count ? -2.6 + scene.y * 0.3 : scene.y) + dy);
        const pen = (j) => clamp(((t - w.t + 0.08) / long) * (n + 1.5) - j) ** 1.5;
        const show = (q) => (j) => { const k = pen(j); return k <= 0 ? null : { y: (1 - k) * -0.05, q: { alpha: q.alpha * k, soft: q.soft + (1 - k) * 0.06 } }; };
        stamp(out, w.shape, at(0.04, -0.07), { color: [0, 0, 0] }, show({ alpha: 0.85 * (1 - gone), soft: 0.13 }));
        stamp(out, w.shape, at(0, 0), { color: s.glow, add: 1, grow: 0.02 }, show({ alpha: 0.28 * (1 - gone), soft: 0.12 }));
        stamp(out, w.shape, at(0, 0), { color: s.ink, grow: 0.004 }, show({ alpha: 1 - gone, soft: gone * 0.08 }));
      }
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.pen.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const i = shotAt(s.scenes, t);
    const [scene, old] = [s.scenes[i], s.scenes[i - 1]];
    const go = (t - scene.at) / 0.55;
    const cam = (sc) => [mix(1.1, 1.22, clamp((t - sc.at) / 8)), 0.012 * sway(t, 4), spin(sc.i, 6) * 0.03, 0];
    const plate = (sc) => s.film.plate(sc.line?.row ?? sc.i, t, { slot: sc.i % 2, reel: REEL });
    const way = [WAY.flash, WAY.melt, WAY.melt][Math.floor(dice(scene.i, 7) * 3)];
    return s.screen(
      { plate: plate(scene), cam: cam(scene) }, old && go < 1 ? { plate: plate(old), cam: cam(old) } : null,
      { go, way, long: 0.55, sat: 0.6, gain: [0.86, 0.75, 0.64].map((v) => v * (1 - dim * 0.7)), tint: [0.02, 0.012, 0.006], tame: 1, aspect },
    );
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 4);
    const bung = pulse.bung(t);
    return {
      tone: 0.5, cut: 0.95, glow: 0.45, sat: 1, contrast: 0.96, vig: 0.6, grain: 0.085, time: t, dust: 0.7, leak: 0.32 + kick * 0.15 + 0.6 * Math.exp(-bung * 2), leakColor: scale3(mix3(s.glow, [1.4, 0.5, 0.15], 0.6), 1),
      duo: 0.28, shade: [0.12, 0.05, 0.04], lite: [1, 0.92, 0.78],
    };
  },
};
