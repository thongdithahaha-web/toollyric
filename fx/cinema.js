// Mẫu "Điện ảnh": thước phim đậm bóng tối, chữ hoa mảnh dàn hết bề ngang, hạt bụi và ánh sáng lọt vào cuộn phim.

import { Batch } from "./gpu.js";
import { clamp, dice, ease, flat, FLAT_LENS, leaving, light, mix, scale3, shape2, short, shotAt, spin, stamp, turn2, vivid, wrap } from "./kit.js";
import { WAY, createScreen } from "./screen.js";

const REEL = ["bien", "duong", "trang", "thanhpho", "pho"];
const MELT = 0.7;

export const cinema = {
  id: "cinema",
  name: "Điện ảnh",
  tags: ["chill", "photo"],
  wash: 0.6,
  pace: [8, 4],
  fonts: ['600 {}px "Archivo Narrow", "JetBrainsMono"', 'italic 600 {}px "Cormorant Garamond", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big, small], shots, theme, title, sub }) {
    const scenes = shots.map((s, i) => {
      const words = s.words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") }));
      return { ...s, i, ...wrap(big, words, { width: 7.2, size: s.kind === "line" ? 0.86 : 1.5, gap: 0.5, lead: 1.75, most: 4, spread: words.length > 2 }) };
    });
    const warm = vivid(light(theme.id), 1.5);
    const name = small.shape([short(title, 26), short(sub, 20)].filter(Boolean).join(", "));
    return { scenes, film, big, small, live: new Batch(512), notes: new Batch(128), screen: createScreen(gpu), warm, name, size: Math.min(0.52, 7.4 / Math.max(1, name.width)) };
  },

  slide: () => 0.01,

  slice(s, t) {
    const out = s.live.clear();
    const notes = s.notes.clear();
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = leaving(scene, t);
      if (gone >= 1) continue;
      for (const w of scene.words) {
        const e = ease.inOut((t - w.t + 0.12) / 0.42);
        if (e <= 0) continue;
        const alpha = e * (1 - gone);
        const slow = clamp((t - w.t) / 4);
        // Chữ giãn ra rất chậm như tựa đề phim.
        const open = 1 + 0.05 * slow + (1 - e) * -0.12;
        const each = (j) => ({ x: (j - (w.shape.glyphs.length - 1) / 2) * 0.05 * open });
        const m = turn2(w.size, w.size, 0, w.cx * (1 + 0.012 * slow), w.cy - (s.film.count ? 2 : 0));
        stamp(out, w.shape, m, { color: [0, 0, 0], alpha: alpha * 0.75, soft: 0.13 }, each);
        stamp(out, w.shape, m, { color: [1, 0.97, 0.92], alpha, soft: (1 - e) * 0.12 + gone * 0.1 }, each);
      }
    }
    const seen = clamp((t - 0.6) / 1);
    stamp(notes, s.name, turn2(s.size, s.size, 0, 0, -5.35), { color: [1, 0.95, 0.88], alpha: seen * 0.75 });
    shape2(notes, turn2(1, 1, 0, 0, -4.75), 0.9 * seen, 0.025, { color: s.warm, alpha: 0.9 });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.big.texture }, { batch: notes, atlas: s.small.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const i = shotAt(s.scenes, t);
    const kick = pulse.kick(t, 3);
    // Mỗi câu một cảnh; máy quay đẩy vào, lùi ra hoặc lia thật chậm.
    const cam = (scene) => {
      const run = t - scene.at;
      const way = Math.floor(dice(scene.i, 3) * 3);
      const k = Math.min(9, run);
      return [way === 0 ? 1.06 + 0.018 * k : way === 1 ? mix(1.24, 1.08, clamp(k / 7)) : 1.16, spin(scene.i, 5) * 0.012, way === 2 ? spin(scene.i, 4) * 0.012 * (k - 3) : 0, 0];
    };
    const pic = (scene) => scene.line?.row ?? scene.i;
    const [scene, old] = [s.scenes[i], s.scenes[i - 1]];
    const go = (t - scene.at) / MELT;
    const plate = (sc) => s.film.plate(pic(sc), t, { slot: sc.i % 2, reel: REEL, kick: kick * 0.4 });
    return s.screen(
      { plate: plate(scene), cam: cam(scene) }, old && go < 1 ? { plate: plate(old), cam: cam(old) } : null,
      { go, way: WAY.melt, long: MELT, sat: 0.72, gain: [1.05, 0.98, 0.92].map((v) => v * (0.95 - dim * 0.8)), tame: 0.9, aspect },
    );
  },

  post(s, t, pulse) {
    const scene = s.scenes[shotAt(s.scenes, t)];
    const bung = pulse.bung(t);
    return {
      tone: 0.75, cut: 0.9, glow: 0.5, sat: 0.92, contrast: 1.14, vig: 0.7, grain: 0.1, bars: 0.115, time: t, dust: 1, leakColor: scale3(s.warm, 1.4),
      leak: 0.03 + 0.4 * Math.exp(-Math.max(0, t - scene.at) * 2.2) * (scene.i % 3 === 1 ? 1 : 0.2) + 0.6 * Math.exp(-bung * 2),
      duo: 0.2, shade: [0.01, 0.05, 0.09], lite: [1, 0.93, 0.82], shift: [0.0006 * spin(Math.floor(t * 24), 1), 0.0009 * spin(Math.floor(t * 24), 2)],
    };
  },
};
