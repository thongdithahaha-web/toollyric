// Mẫu "Ảnh thành code": cả khung hình là ký tự code, ảnh hiện ra từ màu và độ dày của chữ; mỗi cú trống ô chữ to nhỏ nhảy một nấc,
// có một vệt quét đi qua thì ảnh thật ló ra.

import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, ease, flat, light, mix, mix3, planCuts, shotAt, spin, stamp, turn2, vivid, wrap } from "./kit.js";
import { lastBefore } from "./beats.js";

// Từ mảnh tới đặc: chỗ tối của ảnh dùng chữ mảnh, chỗ sáng dùng chữ dày.
const RAMP = Array.from("·:;+<=/?tim}yêu#nhớ8&%@");
const REEL = ["trang", "bien", "thanhpho", "duong", "pho"];

const BACK = `uniform sampler2D u_a, u_b, u_ramp; uniform vec2 u_size; uniform vec4 u_fitA, u_camA; uniform vec3 u_hot, u_cool, u_deep; uniform vec4 u_text;
uniform float u_time, u_kick, u_heat, u_go, u_cols, u_gain, u_scan, u_seed, u_real;
const float N = ${RAMP.length.toFixed(1)};
vec3 pic(bool old, vec2 uv, float lod) {
  vec2 q = (uv - 0.5) / u_camA.x + u_camA.zw; vec2 fit = old ? u_fitA.zw : u_fitA.xy;
  q = clamp(q, -0.5, 0.5) * fit + 0.5;
  return old ? textureLod(u_b, q, lod).rgb : textureLod(u_a, q, lod).rgb;
}
void main() {
  vec2 grid = vec2(u_cols, floor(u_cols * 16.0 / 9.0 * 0.60));
  vec2 g = v_uv * grid, id = floor(g), f = fract(g), mid = (id + 0.5) / grid;
  float h = hash(id + 3.0), h2 = hash(id + floor(u_time * 9.0) * 0.37 + u_seed);
  // Đổi ảnh: từng ô nhảy số loạn lên rồi mới ra ảnh mới, lan từ giữa ra
  float turn = clamp((u_go * 1.5 - 0.35 * h - 0.55 * length((mid - 0.5) * vec2(0.8, 1.0))) / 0.35, 0.0, 1.0);
  float lod = log2(float(textureSize(u_a, 0).x) / u_cols) - 0.6;
  vec3 c = pic(turn < 0.5, mid, lod);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float wide = dot(textureLod(u_a, vec2(0.5), 20.0).rgb, vec3(0.2126, 0.7152, 0.0722));
  float v = clamp(pow(l / (wide * 2.6 + 0.02), 0.62), 0.0, 1.0); // ảnh tối hay sáng cũng dùng hết dải ký tự
  float pick = floor(clamp(v + (h - 0.5) * 0.10, 0.0, 0.999) * N);
  float mess = step(turn, 0.98) * step(0.02, turn) + step(0.992, h2) + step(1.0 - 0.10 * u_kick * u_heat, h2);
  if (mess > 0.5) pick = floor(hash(id + floor(u_time * 24.0)) * N);
  float ink = textureLod(u_ramp, vec2((pick + f.x) / N, f.y), max(0.0, log2(64.0 / (u_size.x / u_cols)))).r;
  float top = max(max(c.r, c.g), c.b) + 1e-3;
  vec3 pure = pow(c / top, vec3(1.25));
  float rich = (top - min(min(c.r, c.g), c.b)) / top;
  pure = mix(mix(u_cool, u_hot, clamp(v * 1.2, 0.0, 1.0)), pure, smoothstep(0.05, 0.35, rich)); // chỗ ảnh xám thì nhuộm theo bảng màu
  float power = mix(0.05, 1.25, pow(v, 1.15));
  vec3 o1 = pure * ink * power + pure * power * 0.085;
  o1 += mix(u_hot, vec3(1.0), 0.5) * ink * mess * 0.8;
  // Vệt quét: ảnh thật ló ra, hai mép vệt loé sáng
  float d = (v_uv.y - u_scan) * 16.0;
  float band = smoothstep(1.35, 1.15, abs(d)) * u_real;
  o1 = mix(o1, pic(false, v_uv, 0.0) * 1.05, band);
  o1 += mix(u_cool, vec3(1.0), 0.45) * smoothstep(0.07, 0.0, abs(abs(d) - 1.25)) * 1.5 * u_real;
  // Sóng sáng lan ra theo cú trống
  float r = length((v_uv - 0.5) * vec2(9.0, 16.0));
  o1 *= 1.0 + 0.9 * u_kick * u_heat * exp(-abs(r - (1.0 - u_kick) * 10.0) * 0.5);
  // Chỗ chữ đứng thì ký tự chìm xuống
  vec2 k = abs((v_uv - 0.5) * vec2(9.0, 16.0) - u_text.xy) - u_text.zw;
  float room = smoothstep(1.1, -0.2, length(max(k, 0.0)) + min(max(k.x, k.y), 0.0));
  o1 *= 1.0 - 0.80 * room;
  o = vec4(o1 * u_gain + u_deep * 0.35, 1.0);
}`;

export const ascii = {
  id: "ascii",
  name: "Ảnh thành code",
  tags: ["code", "teen", "remix", "photo"],
  wash: 0.9,
  pace: [4, 2],
  fonts: ['800 {}px "JetBrains Mono", "JetBrainsMono"', '900 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [mono, big], shots, theme, pulse }) {
    const scenes = biteShots(shots, 4, 14).map((s, i) => {
      const body = wrap(big, s.words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") })), { width: 7.7, size: 2.0, gap: 0.24, lead: 1.2, most: 3, tall: 6 });
      return { ...s, i, ...body, half: Math.max(...body.words.map((w) => Math.abs(w.cx) + w.wide / 2)) };
    });
    // Dải ký tự xếp từ mảnh tới đặc, mỗi ký tự một ô.
    const strip = new Batch(64);
    RAMP.forEach((ch, k) => { const cell = mono.get(ch); if (!cell.blank) strip.glyph(cell, [k + 0.5 - cell.adv * 0.75, 0.28, 0], [1.5, 0, 0], [0, 0.72, 0], { color: [1, 1, 1], grow: 0.03 }); });
    const wide = RAMP.length;
    const ramp = gpu.sheet("ascii-ramp", wide * 64, 104, { vp: new Float32Array([2 / wide, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, -1, -1, 0, 1]), lens: FLAT_LENS, wave: 0 }, [{ batch: strip, atlas: mono.texture }]);
    return { scenes, film, big, mono, ramp, prog: gpu.backdrop(BACK), live: new Batch(512), cuts: planCuts(pulse.music, (heat) => (heat > 0.6 ? 4 : 8)), hot: vivid(light(theme.id), 1.9), cool: vivid(light(theme.fn), 1.9), deep: light(theme.bgMid) };
  },

  slide(s, t) { return s.scenes[shotAt(s.scenes, t)].words.some((w) => t > w.t - 0.08 && t < w.t + 0.12) ? 0.08 : 0.01; },
  low: (s) => (s.film.count ? -4.4 : -3.2),

  slice(s, t, pulse) {
    const out = s.live.clear();
    const scene = s.scenes[shotAt(s.scenes, t)];
    const kick = pulse.kick(t, 9);
    const heat = pulse.heat(t);
    const low = ascii.low(s);
    for (const [k, w] of scene.words.entries()) {
      const hit = t - w.t;
      if (hit < -0.05) continue;
      const e = ease.out((hit + 0.05) / 0.14);
      const size = w.size * (mix(1.7, 1, e) + kick * 0.04 * heat);
      const m = turn2(size, size, 0, w.cx + (1 - e) * spin(scene.i, k) * 0.6, low + w.cy);
      const flash = Math.exp(-Math.max(0, hit) * 7);
      stamp(out, w.shape, turn2(size, size, 0, w.cx + 0.07, low + w.cy - 0.08), { color: [0, 0, 0], alpha: 0.75 * e, soft: 0.10, grow: 0.05 });
      stamp(out, w.shape, m, { color: k % 2 ? s.cool : s.hot, alpha: e * (0.35 + 0.65 * flash), soft: 0.13, grow: 0.02, add: 1 });
      // Chữ mới hiện còn nhảy ký tự lung tung một thoáng rồi mới ra chữ thật
      const mess = hit < 0.05;
      stamp(out, w.shape, m, { color: mix3([1.05, 1.05, 1.05], k % 2 ? s.cool : s.hot, 0.5 * flash), alpha: clamp(e * 2) }, (j, g) => (mess ? { cell: s.big.get(RAMP[Math.floor(Math.abs(spin(scene.i, k, j, Math.floor(s.now * 24))) * RAMP.length)]), x: g.cell.adv * 0.1 } : undefined));
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const at = Math.max(0, lastBefore(s.cuts, t + 0.1));
    const cut = s.cuts[at];
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const beat = pulse.beat(t);
    const plate = (k) => s.film.plate(k, t, { slot: `ma${((k % 2) + 2) % 2}`, reel: REEL, kick, small: 1.5 });
    const [now, old] = [plate(cut.k), plate(Math.max(0, cut.k - 1))];
    const go = at ? clamp((t + 0.1 - cut.t) / 0.7) : 1;
    const scene = s.scenes[shotAt(s.scenes, t)];
    // Ô chữ to nhỏ đổi theo ô nhịp: bình thường nhỏ cho rõ ảnh, phách cuối ô nhịp thì phóng to một thoáng.
    const cols = heat > 0.5 && beat.bar === 3 && beat.phase < 0.5 ? 24 : heat > 0.35 && beat.bar === 1 && beat.phase < 0.25 ? 38 : 56;
    const scan = (t * 0.27) % 1.7;
    return {
      prog: s.prog,
      values: {
        u_a: now.tex, u_b: old.tex, u_ramp: s.ramp, u_fitA: [...fitOf(now, aspect), ...fitOf(old, aspect)], u_camA: [1.06 + 0.05 * Math.min(1, (t - cut.t) / 4) + kick * 0.05 * heat, 0, 0, 0], u_hot: s.hot, u_cool: s.cool, u_deep: s.deep,
        u_text: [0, ascii.low(s), scene.half, scene.height / 2 - 0.2], u_time: t, u_kick: kick, u_heat: heat, u_go: go, u_cols: cols, u_gain: 1.75 - dim * 1.0, u_scan: 1.2 - scan, u_seed: cut.k, u_real: 1,
      },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 11);
    const bung = pulse.bung(t);
    return { tone: 0.35, cut: 0.7, glow: 0.42, sat: 1.15, vig: 0.3, grain: 0.02, zoom: 1 + kick * 0.02 * heat, split: 0.015 + kick * kick * 0.12 * heat + Math.exp(-bung * 3) * 0.4, glitch: Math.exp(-bung * 7) * 0.8, seed: Math.floor(t * 30) % 211, light: 1 + Math.exp(-bung * 6) * 0.6 };
  },
};
