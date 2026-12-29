// Mẫu "Chữ kẹo dẻo": chữ phồng bóng như kẹo dẻo bay trên trời xanh, mỗi cú trống nó nảy bẹp một cái.

import { fitOf } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, dice, ease, flat, light, mix, mix3, scale3, shotAt, spin, sway, turn2, vivid, wrap } from "./kit.js";
import { createStickers } from "./stickers.js";

const REEL = ["troi", "phuong", "troi", "bien"];
const TOYS = ["puff", "star", "bow", "daisy", "puff", "cherry", "star", "kitty"];

const BACK = `uniform sampler2D u_pic; uniform vec2 u_fit; uniform vec4 u_cam; uniform vec3 u_hot, u_cool; uniform float u_time, u_kick, u_gain, u_own;
void main() {
  float r = u_cam.y; vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  vec2 q = (mat2(cos(r), -sin(r), sin(r), cos(r)) * p / u_cam.x) / vec2(9.0, 16.0) + u_cam.zw;
  vec2 at = clamp(q, -0.5, 0.5) * u_fit + 0.5;
  vec3 c = textureLod(u_pic, at, 0.0).rgb, soft = textureLod(u_pic, at, 4.5).rgb;
  // Da mịn, sáng trong: chồng bản nhoè sáng lên trên, nhuộm hồng nhẹ từ hai mép
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - min(soft, 1.0) * 0.38);
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 wash = mix(mix(u_hot, vec3(1.0), 0.45), mix(u_cool, vec3(1.0), 0.45), smoothstep(-7.0, 7.0, p.y + p.x));
  c = mix(vec3(l), c, 1.22); c = mix(c, wash * (0.55 + 0.75 * l), 0.05 + 0.30 * smoothstep(4.0, 9.0, abs(p.y)));
  // Bóng sáng tròn trôi lên
  for (float i = 0.0; i < 11.0; i++) {
    float h = hash(vec2(i, 2.0)), k = fract(u_time * (0.035 + 0.03 * h) + h * 5.0);
    vec2 w = p - vec2(mix(-4.6, 4.6, hash(vec2(i, 7.0))) + 0.4 * sin(u_time * 0.6 + i), mix(-9.0, 9.0, k));
    float size = 0.28 + 0.75 * h * h, d = length(w);
    float ring = smoothstep(size, size - 0.05, d) * (0.10 + 0.55 * smoothstep(size * 0.72, size, d));
    float shine = smoothstep(size * 0.20, size * 0.08, length(w - vec2(-0.36, 0.40) * size));
    c += (mix(vec3(1.0), 0.6 + 0.4 * cos(6.2832 * (w.y / size * 0.4 + vec3(0.0, 0.33, 0.67) + h)), 0.7) * ring * 0.55 + shine * 0.8) * (0.8 + 0.4 * u_kick);
  }
  o = vec4(c * u_gain, 1.0);
}`;

export const jelly = {
  id: "jelly",
  name: "Chữ kẹo dẻo",
  tags: ["teen", "chill", "photo"],
  guard: 0.35, // chữ có viền sậm riêng, nền chỉ cần dịu đi một chút
  pace: [4, 2],
  fonts: [{ css: '400 {}px "Cherry Bomb One", "JetBrainsMono"', fine: true }],

  setup({ gpu, film, fonts: [big], shots, theme }) {
    const own = film.count > 0;
    let n = 0;
    const scenes = biteShots(shots, 4, 14).map((s, i) => {
      const body = wrap(big, s.words.map((w) => ({ ...w, text: w.text.toLocaleLowerCase("vi") })), { width: 8.1, size: own ? 2.15 : 2.7, gap: 0.2, lead: 1.02, most: 3, tall: own ? 5 : 8.4 });
      return { ...s, i, ...body, words: body.words.map((w) => ({ ...w, tone: n++ })) };
    });
    const [hot, cool] = [vivid(light(theme.id), 1.5), vivid(light(theme.fn), 1.5)];
    const bright = (c, k) => c.map((v) => Math.min(1, v * 0.96 + k));
    return { scenes, film, big, prog: gpu.backdrop(BACK), stickers: createStickers(gpu, [...new Set(TOYS), "spark"]), live: new Batch(512), rim: new Batch(512), toys: new Batch(64), hot, cool, dark: mix3(scale3(hot, 0.06), [0.035, 0.008, 0.075], 0.55), dyes: [bright(hot, 0.02), bright(cool, 0.02), [1, 0.90, 0.80], bright(mix3(hot, cool, 0.5), 0.05), [1, 0.62, 0.10]] };
  },

  slide(s, t) { return s.scenes[shotAt(s.scenes, t)].words.some((w) => t > w.t - 0.09 && t < w.t + 0.12) ? 0.09 : 0.02; },

  slice(s, t, pulse) {
    const [out, rim, toys] = [s.live.clear(), s.rim.clear(), s.toys.clear()];
    const kick = pulse.kick(t, 7);
    const beat = pulse.beat(t);
    const heat = pulse.heat(t);
    // Bẹp xuống đúng phách rồi rung rung trở lại.
    const wob = 0.17 * (0.35 + heat * 0.65) * Math.exp(-beat.age * 6) * Math.cos(beat.age * 21) * (0.4 + beat.power * 0.6);
    TOYS.forEach((name, k) => {
      const side = k % 2 ? 1 : -1;
      const y = [6.4, 5.2, 2.9, -6.2, -3.6, -6.7, 0.2, 7.0][k];
      const x = side * (3.55 + dice(k, 2) * 0.45) + 0.25 * sway(t * 0.6, k);
      const size = (1.2 + dice(k, 5) * 0.6) * (1 + wob * (k % 3 ? 0.8 : -0.8));
      const born = ease.back((t - 0.1 - k * 0.07) / 0.35);
      toys.sticker(turn2(1, 1, 0.25 * sway(t * 0.9, k + 4) + side * 0.12, x, y + 0.35 * sway(t * 0.7, k + 9)), size * born, size * born, s.stickers.cells[name]);
    });
    for (let k = 0; k < 10; k++) {
      const shine = Math.max(0, Math.sin(t * (2 + dice(k, 1) * 1.6) + k * 2.1)) ** 4;
      const size = (0.5 + dice(k, 4) * 0.8) * (shine + kick * 0.35);
      toys.sticker(turn2(1, 1, 0, spin(k, 2) * 4, 7 - k * 1.5), size, size, s.stickers.cells.spark, { alpha: 0.9 });
    }
    const low = s.film.count ? -3.4 : 0.1;
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = scene === s.scenes[i] ? 0 : clamp((t - s.scenes[i].at) / 0.16);
      if (gone >= 1) continue;
      for (const [k, w] of scene.words.entries()) {
        const hit = t - w.t;
        if (hit < -0.06) continue;
        const dye = s.dyes[w.tone % s.dyes.length];
        const all = w.shape.glyphs.length;
        const age = Math.exp(-Math.max(0, hit) * 5) * Math.cos(hit * 24) * 0.22; // chữ mới rơi xuống còn núng nính
        for (const [j, g] of w.shape.glyphs.entries()) {
          const e = ease.back((hit + 0.06 - j * 0.018) / 0.2);
          if (e <= 0) continue;
          const mid = g.x + g.cell.adv / 2 - w.shape.width / 2;
          const squash = wob * (j % 2 ? 1 : 0.7) - age;
          const [sx, sy] = [w.size * e * (1 + squash) * (1 - gone * 0.7), w.size * e * (1 - squash) * (1 - gone * 0.7)];
          const rot = spin(scene.i, k, j) * 0.09 + 0.04 * Math.sin(t * 2.4 + j + k);
          const x = w.cx + mid * w.size;
          const y = low + w.cy + 0.10 * Math.sin(t * 2.1 + j * 0.9 + k) + (1 - clamp(e)) * 1.2 + gone * 1.6;
          const [c, r] = [Math.cos(rot), Math.sin(rot)];
          const [right, up] = [[c * sx, r * sx, 0], [-r * sy, c * sy, 0]];
          const spot = (dx, dy) => [x + dx - right[0] * (g.cell.adv / 2) - up[0] * 0.35, y + dy - right[1] * (g.cell.adv / 2) - up[1] * 0.35, 0];
          const alpha = clamp(e * 2) * (1 - gone);
          // Kẹo màu tươi đặt lên ảnh màu tươi thì chìm mất, nên mỗi chữ đeo một viền sậm cùng tông
          rim.glyph(g.cell, spot(0.04, -0.20), right, up, { color: [0.03, 0.01, 0.08], alpha: alpha * 0.5, soft: 0.10, grow: 0.06 });
          rim.glyph(g.cell, spot(0.02, -0.05), right, up, { color: s.dark, alpha, grow: 0.082 });
          out.glyph(g.cell, spot(0, 0), right, up, { color: dye, alpha, grow: 0.020, kind: KIND.jelly });
        }
        if (all && hit > 0 && hit < 0.4) toys.sticker(turn2(1, 1, hit * 3, w.cx + w.wide / 2, low + w.cy + w.size * 0.5), 1.8 * (1 - hit / 0.4), 1.8 * (1 - hit / 0.4), s.stickers.cells.spark);
      }
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: toys, atlas: s.big.texture, fill: s.stickers.tex }, { batch: rim, atlas: s.big.texture }, { batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const i = shotAt(s.scenes, t);
    const kick = pulse.kick(t, 6);
    const pic = s.film.count ? Math.floor(i / 2) : Math.floor(i / 6);
    const plate = s.film.plate(pic, t, { slot: "jelly", reel: REEL, kick });
    return { prog: s.prog, values: { u_pic: plate.tex, u_fit: fitOf(plate, aspect), u_cam: [1.08 + 0.02 * Math.sin(t * 0.3) + kick * 0.03, 0.012 * sway(t, 2), 0.008 * sway(t * 0.6, 5), 0.008 * sway(t * 0.6, 6)], u_hot: s.hot, u_cool: s.cool, u_time: t, u_kick: kick, u_own: s.film.count ? 1 : 0, u_gain: 1.10 - dim * 0.36 } };
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 10);
    const bung = pulse.bung(t);
    return { tone: 0, cut: 1.05, glow: 0.34, sat: 1.08, vig: 0.16, grain: 0.02, zoom: 1 + kick * 0.012 + Math.exp(-bung * 5) * 0.12, blur: Math.exp(-bung * 5) * 0.16, light: 1 + Math.exp(-bung * 7) * 0.35 };
  },
};
