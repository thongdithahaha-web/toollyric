// Mẫu "Chữ khoét ảnh": trang giấy một màu, chữ khổng lồ khoét thủng nhìn thấy ảnh phía sau; hết câu thì chui qua nét chữ sang cảnh mới.

import { Batch, KIND } from "./gpu.js";
import { crop, fitOf } from "./footage.js";
import { FLAT_LENS, biteShots, clamp, dice, ease, fillRows, flat, join2, light, luma, mix3, shape2, short, shotAt, spin, stamp, turn2, vivid } from "./kit.js";

const [IN, OUT] = [0.42, 0.2];
const REEL = ["bien", "thanhpho", "lua", "pho", "trang", "duong"];

const BACK = `uniform vec3 u_paper;
void main() {
  float n = vnoise(gl_FragCoord.xy * 0.35) * 0.5 + vnoise(gl_FragCoord.xy * vec2(0.03, 0.4)) * 0.5;
  o = vec4(u_paper * (0.95 + 0.09 * n), 1.0);
}`;

/** Ảnh trong nét chữ được sáng tới đâu (dương), hoặc phải sáng từ đâu trở lên (âm), để chữ luôn tách khỏi màu giấy. */
const hold = (paper) => (luma(paper) > 0.16 ? Math.max(0.055, (luma(paper) + 0.05) / 3.4 - 0.05) : -Math.min(0.42, (luma(paper) + 0.05) * 3.4 - 0.05));

export const cutout = {
  id: "cutout",
  name: "Chữ khoét ảnh",
  tags: ["remix", "photo"],
  guard: 0, // chữ là lỗ khoét nhìn ra ảnh, tương phản lo ngay trong ảnh
  wash: 1,
  pace: [4, 2],
  fonts: ['400 {}px "Anton", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big, small], shots, theme, title, sub }) {
    const own = Boolean(theme.own);
    const white = own ? light("#f4f1ec") : mix3(light("#f4f1ec"), vivid(light(theme.id), 1.4), 0.5);
    const dark = own ? light(theme.bgBot, 0.9) : light(theme.bgTop, 0.8);
    const papers = [white, dark, vivid(light(theme.id), 1.9), white, dark, vivid(light(theme.fn), 1.9)];
    const scenes = biteShots(shots, 4, 15).map((s, i) => ({
      ...s, i, words: fillRows(big, s.words, 8.35, 14, 2, 1.2), paper: papers[i % papers.length], ink: i % 3 === 1 ? white : dark, hold: hold(papers[i % papers.length]),
      tilt: spin(i, 2) * 0.03, pic: s.line ? s.line.row : i,
    }));
    return { scenes, film, big, small, live: new Batch(512), notes: new Batch(256), backdrop: gpu.backdrop(BACK), name: small.shape(short(title, 30)), sub: small.shape(short(sub, 26)) };
  },

  slide(s, t) {
    const scene = s.scenes[shotAt(s.scenes, t)];
    return t - scene.at < IN || scene.until - t < OUT ? 0.3 : 0.04;
  },

  slice(s, t, pulse) {
    const out = s.live.clear();
    const notes = s.notes.clear();
    const scene = s.scenes[shotAt(s.scenes, t)];
    const kick = pulse.kick(t, 9);
    const heat = pulse.heat(t);
    const enter = 1 - ease.out((t - scene.at) / IN);
    const leave = clamp(1 - (scene.until - t) / Math.min(OUT, (scene.until - scene.at) * 0.4)) ** 3;
    // Vào cảnh từ trong nét chữ lùi ra, hết cảnh lại chui vào một nét chữ khác.
    const door = scene.words[Math.floor(dice(scene.i, 6) * scene.words.length)];
    const grow = 1 + enter ** 3 * 7 * (scene.i ? 1 : 0) + leave * 5 + kick * 0.035 * (0.4 + heat);
    const m = join2(turn2(grow, grow, scene.tilt * (1 + enter * 3), -door.cx * (grow - 1), -door.cy * (grow - 1)), turn2(1, 1));
    for (const w of scene.words) {
      const hit = t - w.t;
      const e = ease.out((hit + 0.06) / 0.16);
      const place = join2(m, turn2(w.sx, w.sy, 0, w.cx, w.cy));
      // Chữ chưa hát tới thì mới là nét kẻ, hát tới đâu khoét thủng tới đó.
      if (e < 1 && grow < 1.6) stamp(out, w.shape, place, { color: scene.ink, line: 0.009, alpha: 0.35 * (1 - e) });
      if (e > 0) stamp(out, w.shape, place, { color: [1, 1, 1], kind: KIND.window, line: scene.hold, grow: (1 - e) * -0.12, core: Math.exp(-Math.max(0, hit) * 9) * 0.5 * e });
    }
    const open = clamp((grow - 2.4) / 2.4);
    if (open > 0) out.photo(turn2(1, 1), 9, 16, crop(s.now.plate, 9 / 16, { zoom: s.now.zoom }), { alpha: open });
    const quiet = (1 - open) * 0.85;
    stamp(notes, s.name, turn2(0.34, 0.34, 0, -4.1 + s.name.width * 0.17, 7.45), { color: scene.ink, alpha: quiet });
    stamp(notes, s.sub, turn2(0.34, 0.34, 0, 4.1 - s.sub.width * 0.17, -7.45), { color: scene.ink, alpha: quiet });
    shape2(notes, turn2(1, 1, 0, -4.1 + 1.6, -7.45), 3.2, 0.035, { color: scene.ink, alpha: quiet * 0.4 });
    const run = clamp((t - scene.at) / (scene.until - scene.at));
    shape2(notes, turn2(1, 1, 0, -4.1 + 1.6 * run, -7.45), 3.2 * run, 0.09, { color: scene.ink, alpha: quiet });
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: out, atlas: s.big.texture, fill: s.now.plate.tex, fit: [...s.now.fit, 0, 0] }, { batch: notes, atlas: s.small.texture }],
    };
  },

  backdrop(s, t, pulse, { aspect }) {
    const scene = s.scenes[shotAt(s.scenes, t)];
    const kick = pulse.kick(t, 6);
    const plate = s.film.plate(scene.pic, t, { reel: REEL, kick });
    const zoom = 1.04 + 0.05 * (t - scene.at) + kick * 0.07;
    s.now = { plate, zoom, fit: fitOf(plate, aspect).map((v) => v / zoom) };
    return { prog: s.backdrop, values: { u_paper: pulse.bung(t) < 0.07 ? mix3(scene.paper, [1, 1, 1], 0.7) : scene.paper } };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 12);
    const bung = pulse.bung(t);
    return { tone: 0, cut: 1.7, glow: 0.1, sat: 1.12, vig: 0.12, grain: 0.06, split: kick * kick * 0.12 * heat + Math.exp(-bung * 4) * 0.5, blur: Math.exp(-bung * 4) * 0.25, zoom: 1 + Math.exp(-bung * 5) * 0.12 };
  },
};
