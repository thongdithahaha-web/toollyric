// Mẫu "Thủy tinh": chữ là khối thủy tinh dày đặt trước ảnh, bẻ cong cảnh phía sau và ánh lên bảy sắc ở mép.

import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, early, ease, flat, light, mix, scale3, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";

// Chưa có ảnh thì nền là những dải lụa màu loang vào nhau.
const SILK = `uniform vec2 u_size; uniform float u_time, u_kick, u_seed; uniform vec3 u_a, u_b, u_c, u_deep;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(u_size.x / u_size.y, 1.0) * 2.0;
  float t = u_time * 0.16 + u_seed * 4.0;
  vec2 q = p;
  for (float i = 1.0; i < 5.0; i++) q += vec2(sin(q.y * (1.25 + 0.35 * i) + t * (1.0 + 0.2 * i) + i * 1.7), cos(q.x * (1.45 + 0.3 * i) - t * (0.9 + 0.15 * i) + i * 2.3)) * (0.62 / i);
  float a = 0.5 + 0.5 * sin(q.x * 1.7 + q.y * 0.9), b = 0.5 + 0.5 * sin(q.y * 1.9 - q.x * 0.6 + 2.0), c = 0.5 + 0.5 * sin(length(q) * 2.4 - t * 2.0);
  vec3 col = u_deep;
  col = mix(col, u_a, smoothstep(0.25, 0.95, a));
  col = mix(col, u_b, smoothstep(0.45, 1.0, b) * 0.85);
  col = mix(col, u_c, smoothstep(0.62, 1.0, c) * 0.75);
  // Nếp gấp bắt sáng
  float fold = sin(q.x * 3.4 - q.y * 2.6 + t);
  col *= 0.62 + 0.55 * smoothstep(-1.0, 1.0, fold);
  col += (0.35 * u_b + 0.12) * pow(max(0.0, fold), 9.0) * (0.55 + 0.5 * u_kick);
  col *= 1.0 - 0.45 * smoothstep(0.5, 1.25, length(p * vec2(1.0, 0.75)));
  o = vec4(col, 1.0);
}`;

const COPY = `uniform sampler2D u_tex; uniform vec4 u_fit; uniform float u_gain;
void main() { o = vec4(texture(u_tex, (v_uv - 0.5) * u_fit.xy + 0.5 + u_fit.zw).rgb * u_gain, 1.0); }`;

export const glass = {
  id: "glass",
  name: "Thủy tinh",
  tags: ["chill", "photo", "3d"],
  pace: [4, 4],
  fonts: [{ css: '900 {}px "Be Vietnam Pro", "JetBrainsMono"', fine: true }],

  setup({ gpu, film, fonts: [big], shots, theme }) {
    const scenes = biteShots(shots, 4, 13).map((s, i) => ({ ...s, i, words: wrap(big, s.words, { width: 8.0, size: 3.1, gap: 0.2, lead: 1.14, most: 4, tall: 10 }).words, tilt: spin(i, 2) * 0.035 }));
    const [a, b, c] = [theme.id, theme.fn, theme.str].map((x) => scale3(vivid(light(x), 1.9), 0.8));
    return { scenes, film, gpu, big, a, b, c, deep: scale3(vivid(light(theme.kw), 2.6), 0.16), live: new Batch(512), silk: gpu.backdrop(SILK), copy: gpu.backdrop(COPY) };
  },

  slide(s, t) { return s.scenes[shotAt(s.scenes, t)].words.some((w) => t > w.t - 0.1 && t < w.t + 0.2) ? 0.09 : 0.02; },

  slice(s, t, pulse) {
    const out = s.live.clear();
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 7);
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = clamp((t - scene.until + early(scene, 0.2)) / 0.22);
      if (gone >= 1) continue;
      for (const [k, w] of scene.words.entries()) {
        const hit = t - w.t;
        if (hit < -0.1) continue;
        const e = ease.out((hit + 0.1) / 0.42);
        const bob = 0.07 * sway(t * 0.8, k + scene.i * 3);
        const size = w.size * (mix(1.5, 1, e) + kick * 0.035 * heat - gone * 0.10);
        const m = (dx = 0, dy = 0) => turn2(size, size, scene.tilt + bob * 0.25 + (1 - e) * spin(scene.i, k) * 0.2, w.cx * (1 + gone * 0.06) + dx, w.cy + bob + (1 - e) * -0.9 + gone * 0.7 + dy);
        const seen = clamp(e * 1.6) * (1 - gone);
        const flash = hit > 0 ? Math.exp(-hit * 4.5) : 0;
        stamp(out, w.shape, m(0.05, -0.20), { color: [0, 0, 0], alpha: 0.42 * seen, soft: 0.13, grow: 0.05 });
        stamp(out, w.shape, m(), { color: [1.25, 1.25, 1.25], kind: KIND.glass, line: 0.17 + 0.10 * (1 - e) + kick * 0.02, core: 0.07 + flash * 0.30, alpha: seen });
      }
    }
    const sweep = ((t * 5.5) % 26) - 11;
    return { view: { vp: flat(1 + kick * 0.01, 0), lens: FLAT_LENS, wave: 0, metal: [t, sweep, 0, 0] }, layers: [{ batch: out, atlas: s.big.texture, fill: s.now.tex, fit: s.now.fit }] };
  },

  backdrop(s, t, pulse, { image, dim, aspect }) {
    const kick = pulse.kick(t, 5) * pulse.heat(t);
    const zoom = 1 / (1.06 + 0.03 * Math.sin(t * 0.23) + kick * 0.025);
    // Chữ nhìn xuyên xuống đúng tấm nền đang hiện, nên cả hai cùng lấy một hình.
    const tex = image ? image.tex : s.gpu.plate("silk", s.silk, { u_time: t, u_kick: kick, u_seed: 1, u_a: s.a, u_b: s.b, u_c: s.c, u_deep: s.deep }, 540, Math.round(540 / aspect)).tex;
    const [fx, fy] = image ? image.fit : [1, 1];
    s.now = { tex, fit: [fx * zoom, fy * zoom, 0, 0] };
    return { prog: s.copy, values: { u_tex: tex, u_fit: s.now.fit, u_gain: image ? 1.05 - dim * 0.75 : 0.50 } };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 9);
    const bung = pulse.bung(t);
    return { tone: 0.35, cut: 1.05, glow: 0.34 + kick * 0.12 * heat, sat: 1.08, vig: 0.35, grain: 0.03, light: 1 + Math.exp(-bung * 5) * 0.7, split: Math.exp(-bung * 3) * 0.3 };
  },
};
