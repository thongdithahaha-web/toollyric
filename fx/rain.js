// Mẫu "Đêm mưa": ảnh nhoè sau ô kính, giọt nước chảy, chữ nghiêng phát sáng hiện chậm như hơi thở.

import { lastBefore } from "./beats.js";
import { Batch } from "./gpu.js";
import { ease, flat, FLAT_LENS, leaving, light, mix3, planCuts, shotAt, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { WAY, createScreen } from "./screen.js";

const REEL = ["pho", "duong", "thanhpho", "trang"];
const MELT = 1.1;

export const rain = {
  id: "rain",
  name: "Đêm mưa",
  tags: ["chill", "photo"],
  wash: 1,
  pace: [8, 4],
  fonts: ['italic 700 {}px "Cormorant Garamond", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big], shots, theme, pulse }) {
    const scenes = shots.map((s, i) => ({ ...s, i, ...wrap(big, s.words, { width: 7.4, size: 1.75, gap: 0.24, lead: 1.06, most: 4 }) }));
    return { scenes, film, big, live: new Batch(512), screen: createScreen(gpu), cuts: planCuts(pulse.music, () => 16), hot: vivid(light(theme.id, 1.2), 1.3) };
  },

  slide: () => 0.01,

  slice(s, t, pulse) {
    const out = s.live.clear();
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = leaving(scene, t);
      if (gone >= 1) continue;
      for (const w of scene.words) {
        const e = ease.inOut((t - w.t + 0.16) / 0.55);
        if (e <= 0) continue;
        const alpha = e * (1 - gone);
        const soft = (1 - e) * 0.1 + gone * 0.09;
        const m = turn2(w.size, w.size, 0, w.cx, w.cy + (s.film.count ? -2.4 : 0.3) + (1 - e) * -0.18 + gone * 0.3);
        const now = Math.exp(-Math.max(0, t - w.t) * 1.6);
        stamp(out, w.shape, m, { color: [0, 0, 0], alpha: alpha * 0.45, soft: 0.13 });
        stamp(out, w.shape, m, { color: s.hot, alpha: alpha * (0.16 + 0.4 * now), soft: 0.13, add: 1 });
        stamp(out, w.shape, m, { color: mix3([1.15, 1.1, 1.04], s.hot, now * 0.35), alpha, soft });
      }
    }
    return { view: { vp: flat(1 + 0.012 * sway(t, 3)), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 3);
    const at = Math.max(0, lastBefore(s.cuts, t));
    const cut = s.cuts[at];
    const go = (t - cut.t) / MELT;
    const plate = (k, slot) => s.film.plate(k, t, { slot, reel: REEL, kick: kick * 0.6 });
    const cam = (from) => [1.08 + 0.02 * Math.min(8, t - from), 0, 0.01 * sway(t, 2), 0];
    const mine = s.film.count > 0;
    return s.screen(
      { plate: plate(cut.k, at % 2), cam: cam(cut.t) }, at && go < 1 ? { plate: plate(cut.k - 1, (at + 1) % 2), cam: cam(s.cuts[at - 1].t) } : null,
      { go, way: WAY.melt, long: MELT, soft: mine ? 1.8 : 1.6, sat: 0.9, gain: [0.72, 0.8, 1].map((v) => v * (1 - dim * 0.75) * (1 + kick * 0.18)), tame: 0.6, aspect },
    );
  },

  post(s, t, pulse) {
    const { height } = s.scenes[shotAt(s.scenes, t)];
    const dry = [0.5 + (s.film.count ? -2.4 : 0.3) / 16, height / 32 + 0.02];
    return { tone: 0.7, cut: 0.75, glow: 0.6, sat: 1.05, vig: 0.75, grain: 0.055, rain: 1, dry, time: t, light: 1.05 + pulse.kick(t, 3) * 0.08, zoom: 1.02 };
  },
};
