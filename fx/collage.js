// Mẫu "Cắt dán": ảnh in dán băng dính lên giấy, từng chữ cắt từ báo mỗi chữ một kiểu, nhúc nhích như phim dán hình.

import { crop } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, deepen, dice, flat, join2, light, mix3, scale3, shape2, shotAt, spin, stamp, turn2, vivid, wrap } from "./kit.js";

const FPS = 10; // phim dán hình chỉ chạy chừng này hình mỗi giây
const REEL = ["bien", "thanhpho", "trang", "pho", "lua"];

const BACK = `uniform vec3 u_paper, u_line; uniform float u_seed;
void main() {
  vec2 p = v_uv * vec2(9.0, 16.0) + u_seed * 0.013;
  float e = 0.03;
  float h = fbm(p * 0.7), hx = fbm((p + vec2(e, 0.0)) * 0.7), hy = fbm((p + vec2(0.0, e)) * 0.7);
  float crease = abs(vnoise(p * 0.45 + 7.0) - 0.5);
  float lit = 1.0 + ((h - hx) * 0.8 + (hy - h) * 1.1) / e * 0.22 - 0.10 * smoothstep(0.02, 0.0, crease);
  float grain = vnoise(gl_FragCoord.xy * 0.7) * 0.06 + vnoise(gl_FragCoord.xy * vec2(0.05, 0.5)) * 0.04;
  vec3 c = u_paper * (lit * 0.95 + grain);
  vec2 g = abs(fract(p * 1.25) - 0.5);
  c = mix(c, u_line, 0.16 * smoothstep(0.486, 0.5, max(g.x, g.y)));
  o = vec4(c, 1.0);
}`;

export const collage = {
  id: "collage",
  name: "Cắt dán",
  tags: ["remix", "photo"],
  pace: [4, 2],
  fonts: ['400 {}px "Anton", "JetBrainsMono"', '400 {}px "Dela Gothic One", "JetBrainsMono"', 'italic 900 {}px "Playfair Display", "JetBrainsMono"', '900 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts, shots, theme }) {
    const hot = vivid(light(theme.id), 1.7);
    const cool = vivid(light(theme.fn), 1.7);
    const [white, black, news] = [light("#fbf8f2"), light("#141216"), light("#ded3b8")];
    const scraps = [[white, black], [black, white], [hot, black], [news, black], [cool, black], [white, deepen(scale3(hot, 0.4), 0.13)]];
    let last = 0;
    const scenes = shots.map((s, i) => {
      // Mỗi chữ một phông, hai chữ liền nhau không trùng.
      const mixed = {
        shape: (text) => {
          let f = Math.floor(dice(i, text.length, last, 3) * fonts.length);
          if (f === last) f = (f + 1) % fonts.length;
          last = f;
          return { ...fonts[f].shape(f === 2 || dice(i, f, text.length) < 0.35 ? text : text.toLocaleUpperCase("vi")), f };
        },
      };
      const body = wrap(mixed, s.words, { width: 7.5, size: 1.7, gap: 0.42, lead: 1.5, most: 4, tall: 6.6 });
      let c = Math.floor(dice(i, 9) * scraps.length);
      const words = body.words.map((w, k) => {
        c = (c + 1 + Math.floor(dice(i, k, 5) * 4)) % scraps.length;
        return { ...w, look: scraps[c], tilt: spin(i, k, 6) * 0.1, dy: spin(i, k, 7) * 0.12 };
      });
      return { ...s, i, ...body, words, tilt: spin(i, 1) * 0.09 + (i % 2 ? 0.03 : -0.03), x: spin(i, 2) * 0.4, pic: s.line?.row ?? i, land: dice(i, 8) < 0.3 };
    });
    return {
      scenes, film, fonts, boxes: new Batch(256), prints: [new Batch(16), new Batch(16)], text: fonts.map(() => new Batch(256)), backdrop: gpu.backdrop(BACK), white,
      paper: mix3([0.82, 0.8, 0.78], hot, 0.3), hot, line: scale3(cool, 0.5),
    };
  },

  slide: () => 0.01, // dán hình thì phải giật cục, không nhoè

  slice(s, _t, pulse) {
    const t = Math.floor(s.at * FPS + 1e-4) / FPS;
    const tick = Math.floor(t * FPS);
    const i = shotAt(s.scenes, s.at);
    const kick = pulse.kick(s.at, 9);
    const boxes = s.boxes.clear();
    for (const b of s.text) b.clear();
    const layers = [];
    // Ảnh mới dán đè lên ảnh cũ.
    for (const [slot, scene] of [s.scenes[i - 1], s.scenes[i]].entries()) {
      const out = s.prints[slot].clear();
      if (!scene) continue;
      const age = s.at - scene.at;
      const drop = slot ? [1.32, 1.12, 1][Math.min(2, Math.floor(age * 14))] : 1;
      const [w, h] = scene.land ? [7.2, 5.6] : [5.9, 7];
      const wobble = spin(Math.floor(tick / 3), scene.i, 3) * 0.008;
      const m = turn2(drop * (1 + kick * 0.02), drop * (1 + kick * 0.02), scene.tilt + wobble, scene.x, 2.1);
      const at = (n) => join2(m, n);
      shape2(out, at(turn2(1, 1, 0, 0.14, -0.2)), w + 0.7, h + 1.35, { color: [0, 0, 0], alpha: 0.38 / drop, soft: 0.22 * drop });
      shape2(out, at(turn2(1, 1, 0, 0, -0.25)), w + 0.55, h + 1.05, { color: s.white, line: 0.03 });
      out.photo(m, w, h, crop(s.now[slot], w / h, { zoom: 1.03 }), {});
      for (const side of [-1, 1]) shape2(out, at(turn2(1, 1, side * -0.62 + 0.05, side * (w / 2 + 0.1), h / 2 + 0.12)), 1.9, 0.62, { color: mix3([0.9, 0.82, 0.5], s.hot, 0.25), alpha: 0.72 });
      layers.push({ batch: out, atlas: s.fonts[0].texture, fill: s.now[slot].tex });
    }
    const scene = s.scenes[i];
    const low = scene.rows > 2 ? -3.9 : -3.5;
    for (const [k, w] of scene.words.entries()) {
      const hit = s.at - w.t;
      if (hit < -0.03) continue;
      const step = Math.min(2, Math.floor((hit + 0.03) * 16));
      const grow = [1.45, 0.94, 1][step] * (1 + kick * 0.035);
      const tilt = w.tilt + spin(Math.floor(tick / 2), scene.i, k) * 0.018 + (step === 0 ? 0.14 : 0);
      const m = turn2(grow, grow, tilt, w.cx + spin(Math.floor(tick / 2), k, 4) * 0.02, low + w.cy + w.dy);
      const [bw, bh] = [w.wide + 0.42 * w.size, w.size * 1.34];
      shape2(boxes, join2(m, turn2(1, 1, 0, 0.09, -0.13)), bw, bh, { color: [0, 0, 0], alpha: 0.42, soft: 0.14 });
      shape2(boxes, join2(m, turn2(1, 1)), bw, bh, { color: w.look[0], line: 0.02 });
      stamp(s.text[w.shape.f], w.shape, join2(m, turn2(w.size, w.size, 0, 0, -0.02)), { color: w.look[1] });
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [...layers, { batch: boxes, atlas: s.fonts[0].texture }, ...s.text.map((batch, f) => ({ batch, atlas: s.fonts[f].texture }))] };
  },

  backdrop(s, t) {
    s.at = clamp(t, 0, 1e6);
    const i = shotAt(s.scenes, t);
    const still = Math.floor(t * FPS) / FPS;
    s.now = [s.scenes[i - 1], s.scenes[i]].map((scene, slot) => scene && s.film.plate(scene.pic, still, { slot: `in${(i + slot) % 2}`, reel: REEL, small: 1.5 }));
    return { prog: s.backdrop, values: { u_paper: s.paper, u_line: s.line, u_seed: Math.floor(t * 4) % 3 } };
  },

  post(s, t, pulse) {
    const bung = pulse.bung(t);
    return { tone: 0, cut: 1.8, glow: 0.06, sat: 1.08, vig: 0.28, grain: 0.055, zoom: 1 + Math.exp(-bung * 5) * 0.12, blur: Math.exp(-bung * 5) * 0.2 };
  },
};
