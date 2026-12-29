// Mẫu "Ảnh đập bass": tấm ảnh phủ kín màn, bass nện là ảnh nảy và nhân bóng, sóng nhạc chạy ngang phía dưới tên bài. Không cần lời.

import { barAt } from "./bars.js";
import { clock, heading, label, photoAt, planPhotos, progress, stampWords } from "./deck.js";
import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, ease, flat, light, mix, mix3, scale3, shape2, short, spin, sway, turn2, vivid } from "./kit.js";

const REEL = ["troi", "cotden", "bien", "thanhpho", "pho"];
const COLS = 41;
const LINE = -4.25; // trục của dải sóng

const BACK = `uniform sampler2D u_a, u_b; uniform vec2 u_size, u_fitA, u_fitB; uniform vec4 u_cam; uniform vec3 u_hot, u_cool;
uniform float u_mix, u_time, u_kick, u_dark, u_heat;
vec3 film(vec2 q, float lod) {
  vec3 a = textureLod(u_a, clamp(q, -0.5, 0.5) * u_fitA + 0.5, lod).rgb;
  return u_mix >= 1.0 ? a : mix(textureLod(u_b, clamp(q, -0.5, 0.5) * u_fitB + 0.5, lod).rgb, a, smoothstep(0.0, 1.0, u_mix));
}
void main() {
  float asp = u_size.x / u_size.y;
  vec2 p = (v_uv - 0.5) * vec2(asp, 1.0); float r = u_cam.y;
  vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * p / u_cam.x; q = q / vec2(asp, 1.0) + u_cam.zw;
  vec3 c = film(q, 0.0);
  // Bass nện: bóng phóng ra từ giữa, mỗi lớp nhuộm một màu của bảng màu
  float k = u_kick;
  vec3 g1 = film(q / (1.0 + 0.10 * k), 1.0), g2 = film(q / (1.0 + 0.22 * k), 2.0);
  c = mix(c, max(c, g1 * mix(vec3(1.0), u_hot * 2.0, 0.6)), 0.75 * k);
  c = mix(c, max(c, g2 * mix(vec3(1.0), u_cool * 2.0, 0.7)), 0.55 * k);
  // Hai dải sáng màu ở hai mép chớp theo nhịp
  float edge = pow(abs(v_uv.x - 0.5) * 2.0, 3.0);
  c += mix(u_hot, u_cool, step(0.5, v_uv.x)) * edge * (0.05 + 0.55 * k * u_heat);
  c *= mix(1.0, 0.10, smoothstep(0.58, 0.16, v_uv.y) * u_dark);
  c *= 1.0 - 0.35 * smoothstep(0.80, 1.0, v_uv.y);
  o = vec4(c, 1.0);
}`;

export const bump = {
  id: "bump",
  name: "Ảnh đập bass",
  tags: ["bare", "quiet", "teen", "remix", "photo"],
  pace: [8, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [bold, plain], shots, theme, title, sub, seconds, pulse }) {
    return {
      scenes: shots, film, bold, plain, seconds, back: gpu.backdrop(BACK), cuts: planPhotos(pulse.music), hot: vivid(light(theme.id), 1.7), cool: vivid(light(theme.fn), 1.5),
      name: heading(bold, title, { long: 40, upper: true, width: 7.9, size: 1.25, gap: 0.25, lead: 1.15, most: 3, tall: 3.4, align: -1 }),
      by: plain.shape(short(sub, 30)), end: plain.shape(clock(seconds)), waves: new Batch(256), text: new Batch(256), small: new Batch(128),
    };
  },

  slide: (s, t, open, pulse) => Math.abs(pulse.kick(t + open, 9) - pulse.kick(t, 9)) * 0.05 + 0.01,

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 9);
    const heat = pulse.heat(t);
    const bars = pulse.bars(t);
    const white = [1, 1, 1];
    const [waves, text, small] = [s.waves, s.text, s.small].map((b) => b.clear());
    const show = ease.out((t - s.from) / 0.9);
    for (let k = 0; k < COLS; k++) {
      const side = Math.abs((k / (COLS - 1)) * 2 - 1);
      const v = barAt(bars, side * 0.9);
      const high = (0.1 + 2.1 * v ** 1.2 * mix(0.8, 1.15, heat)) * show;
      const x = mix(-3.95, 3.95, k / (COLS - 1));
      shape2(waves, turn2(1, 1, 0, x, LINE), 0.115, high, { color: scale3(mix3(mix3(s.hot, white, 0.35), s.cool, side), 1 + v), line: 0.057, core: 0.25 + 0.5 * v });
    }
    if (s.name) {
      const base = LINE + 1.5 + s.name.height / 2 + kick * 0.05;
      const grow = 1 + kick * 0.03;
      const m = (dx, dy) => turn2(grow, grow, 0, dx + (grow - 1) * 3.95, base + dy - (1 - show) * 0.8);
      stampWords(text, s.name, m(0.05, -0.08), { color: [0, 0, 0], alpha: 0.55 * show, soft: 0.12, grow: 0.03 });
      // Lúc bass nện chữ tách thành hai bóng màu rồi khép lại
      if (kick > 0.05) {
        stampWords(text, s.name, m(-0.11 * kick, 0.03 * kick), { color: s.cool, alpha: 0.8 * show });
        stampWords(text, s.name, m(0.11 * kick, -0.03 * kick), { color: s.hot, alpha: 0.8 * show });
      }
      stampWords(text, s.name, m(0, 0), { color: white, alpha: show });
      const by = { x: -3.95, y: base + s.name.height / 2 + 0.28, size: 0.4, wide: 7.5 };
      label(small, s.by, turn2(1, 1, 0, 0.03, -0.04), { ...by, color: [0, 0, 0], alpha: 0.6 * show, soft: 0.1, grow: 0.04 });
      label(small, s.by, turn2(1, 1), { ...by, color: mix3(white, s.cool, 0.35), alpha: 0.95 * show });
    }
    const y = LINE - 1.55;
    progress(waves, turn2(1, 1), { x: -3.95, y, wide: 7.9, high: 0.07, run: t / s.seconds, alpha: show });
    label(small, s.plain.shape(clock(t)), turn2(1, 1), { x: -3.95, y: y - 0.36, size: 0.3, color: white, alpha: 0.75 * show });
    label(small, s.end, turn2(1, 1), { x: 3.95, y: y - 0.36, size: 0.3, side: 1, color: white, alpha: 0.75 * show });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: waves, atlas: s.bold.texture }, { batch: text, atlas: s.bold.texture }, { batch: small, atlas: s.plain.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const { now, old, go, k } = photoAt(s.cuts, s.film, t, { reel: REEL, kick, slot: "bump" });
    const i = pulse.beat(t).i;
    // Phách chẵn nghiêng trái, phách lẻ nghiêng phải; cứ bốn ô nhịp lại dí sát vào một góc khác của ảnh
    const near = 1.08 + (Math.floor(i / 16) % 2 ? 0.16 : 0);
    const open = Math.exp(-(t - s.from) * 2.6);
    return {
      prog: s.back,
      values: {
        u_a: now.tex, u_b: (old ?? now).tex, u_fitA: fitOf(now, aspect), u_fitB: fitOf(old ?? now, aspect), u_mix: old ? go : 1, u_hot: s.hot, u_cool: s.cool,
        u_time: t, u_kick: clamp(kick * mix(0.35, 1.1, heat)), u_heat: heat, u_dark: 0.72 + dim * 0.3,
        u_cam: [near + kick * mix(0.03, 0.13, heat) + open * 0.9, kick * 0.028 * heat * (i % 2 ? 1 : -1) + open * 0.25, 0.012 * sway(t * 0.6, k) + spin(k, 3) * 0.02, 0.014 * sway(t * 0.5, k + 4)],
      },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 10);
    const bung = Math.exp(-pulse.bung(t) * 4.5);
    const open = Math.exp(-(t - s.from) * 3.2);
    return { tone: 0.15, cut: 1.15, glow: 0.3, sat: 1.12, vig: 0.4, grain: 0.035, split: 0.01 + kick * kick * 0.3 * heat + bung * 0.5 + open * 0.4, blur: bung * 0.4 + open * 0.5, light: 1 + bung * 1.1 + open * 0.5, zoom: 1 + bung * 0.1 };
  },
};
