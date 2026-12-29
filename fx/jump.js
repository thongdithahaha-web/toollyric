// Mẫu "Giật 2 ảnh": hai tấm ảnh thay nhau theo phách, giật ba nhịp một cú, kéo theo cả chuỗi bóng và ánh sáng xanh hồng.

import { lastBefore } from "./beats.js";
import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, ease, flat, light, mix, planCuts, shotAt, spin, stamp, turn2, vivid, wrap } from "./kit.js";

const REEL = ["troi", "thanhpho", "phuong", "duong", "pho"];
const ECHO = 6; // số bóng kéo theo

const BACK = `uniform sampler2D u_a, u_b; uniform vec2 u_size, u_fitA, u_fitB; uniform vec4 u_cam[${ECHO}]; uniform vec3 u_hot, u_cool;
uniform float u_full, u_kick, u_flash, u_gain, u_split, u_time, u_swap;
vec2 fold(vec2 p) { return abs(mod(p + 1.0, 2.0) - 1.0); }
vec3 pic(vec2 q, float lod) { return textureLod(u_a, (fold(q + 0.5) - 0.5) * u_fitA + 0.5, lod).rgb; }
vec3 other(vec2 q, float lod) { return textureLod(u_b, (fold(q + 0.5) - 0.5) * u_fitB + 0.5, lod).rgb; }
vec2 into(vec2 p, vec4 cam) { return mat2(cos(cam.y), -sin(cam.y), sin(cam.y), cos(cam.y)) * (p - cam.zw) / cam.x; }
float card(vec2 q, vec2 half_) { vec2 d = abs(q) - half_ + 0.35; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.35; }
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0), box = mix(vec2(3.55, 5.55), vec2(5.6, 9.6), u_full);
  // Nền: tấm ảnh kia phóng to, nhoè
  vec3 c = vec3(0.0); float a = hash(gl_FragCoord.xy) * 6.2832;
  for (float i = 0.0; i < 8.0; i++) c += other(p / vec2(9.0, 16.0) * (0.78 - 0.05 * u_kick) + vec2(cos(a + i * 2.4), sin(a + i * 2.4)) * sqrt((i + 0.5) / 8.0) * 0.022, 3.6);
  float l = dot(c / 8.0, vec3(0.3, 0.59, 0.11));
  c = mix(c / 8.0, mix(u_cool, u_hot, v_uv.y) * (0.25 + l), 0.42) * 0.60;
  // Chuỗi bóng: vị trí của tấm ảnh vài khung hình trước, càng cũ càng ngả màu
  for (int i = ${ECHO - 1}; i > 0; i--) {
    float k = float(i) / ${ECHO.toFixed(1)}; vec2 q = into(p, u_cam[i]); float d = card(q, box);
    vec3 tone = mix(u_hot, u_cool, mod(float(i), 2.0));
    float on = smoothstep(0.03, -0.03, d);
    vec3 g = pic(q / vec2(9.0, 16.0) * vec2(9.0, 16.0) / (box * 2.0), 1.0);
    float lum = dot(g, vec3(0.3, 0.59, 0.11));
    c = mix(c, tone * (0.12 + 1.5 * lum), on * (0.62 - 0.42 * k) * (0.35 + 0.65 * min(1.0, length(u_cam[i] - u_cam[0]) * 6.0)));
    c += tone * smoothstep(0.10, 0.0, abs(d)) * (0.75 - 0.6 * k);
  }
  vec2 q = into(p, u_cam[0]); float d = card(q, box);
  c += mix(u_cool, u_hot, 0.5 + 0.5 * sin(u_time * 2.0 + p.y)) * exp(-max(0.0, d) * 2.2) * (0.35 + 1.1 * u_kick) * (1.0 - u_full);
  if (d < 0.03) {
    vec2 uv = q / (box * 2.0); vec2 e = vec2(u_split * 0.022, u_split * 0.008);
    // Lúc giật thì xanh đỏ tách nhau ra
    vec3 v = vec3(pic(uv + e, 0.0).r, pic(uv, 0.0).g, pic(uv - e, 0.0).b);
    v = mix(v, other(uv, 0.0), u_swap * step(0.5, hash(vec2(floor(uv.y * 14.0), floor(u_time * 24.0)))));
    v += u_cool * u_flash * (0.35 + 0.9 * dot(v, vec3(0.3, 0.59, 0.11)));
    v *= u_gain;
    v = mix(v, vec3(1.6), smoothstep(0.075, 0.045, abs(d + 0.03)) * (1.0 - u_full));
    c = mix(c, v, smoothstep(0.03, -0.01, d));
  }
  o = vec4(c, 1.0);
}`;

export const jump = {
  id: "jump",
  name: "Giật 2 ảnh",
  tags: ["teen", "remix", "photo"],
  pace: [2, 1],
  fonts: ['italic 900 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big], shots, theme, pulse }) {
    const scenes = biteShots(shots, 3, 11).map((s, i) => {
      const body = wrap(big, s.words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") })), { width: 7.7, size: 2.35, gap: 0.22, lead: 1.12, most: 3 });
      const long = Math.max(...body.words.map((w) => w.shape.glyphs.length));
      return { ...s, i, words: body.words, hero: body.words.findLastIndex((w) => w.shape.glyphs.length === long), tilt: spin(i, 3) * 0.05 };
    });
    return { scenes, film, big, live: new Batch(512), prog: gpu.backdrop(BACK), cuts: planCuts(pulse.music, (heat) => (heat > 0.55 ? 1 : 2)), hot: vivid(light(theme.id, 1.2), 1.8), cool: vivid(light(theme.fn, 1.1), 1.8) };
  },

  slide(s, t) { return s.scenes[shotAt(s.scenes, t)].words.some((w) => t > w.t - 0.09 && t < w.t + 0.14) ? 0.14 : 0.03; },

  /** Tấm ảnh đứng đâu ở giây t: đúng phách giật mạnh, rồi giật thêm hai cái nhỏ dần trong cùng phách ấy. */
  cam(s, t, pulse) {
    const at = Math.max(0, lastBefore(s.cuts, t + 0.03));
    const cut = s.cuts[at];
    const next = s.cuts[at + 1]?.t ?? cut.t + 0.5;
    const heat = pulse.heat(t);
    const long = Math.min(0.5, next - cut.t) / 3;
    const age = t + 0.03 - cut.t;
    const n = Math.min(2, Math.floor(age / long));
    const push = Math.exp(-(age - n * long) * 13) * [1, 0.62, 0.42][n] * (0.45 + 0.75 * heat);
    const d = (cut.k + n) % 2 ? 1 : -1;
    return [1 + 0.02 * Math.sin(t * 0.9) + push * 0.26, d * push * 0.17, d * push * 0.75, spin(cut.k, n, 5) * push * 0.8];
  },

  slice(s, t, pulse) {
    const out = s.live.clear();
    const low = s.film.count ? -4.6 : -0.2; // có ảnh của khách thì chữ nằm thấp, đừng che mặt
    const i = shotAt(s.scenes, t);
    const scene = s.scenes[i];
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 9);
    const old = s.scenes[i - 1];
    if (old && t - scene.at < 0.11 && scene.at - old.until < 0.05) {
      const go = ease.out((t - scene.at) / 0.11);
      for (const w of old.words) stamp(out, w.shape, turn2(w.size * (1 + go), w.size * (1 + go), old.tilt, w.cx * (1 + go), low + w.cy * (1 + go)), { color: [1, 1, 1], alpha: 0.8 * (1 - go), soft: go * 0.06 });
    }
    for (const [k, w] of scene.words.entries()) {
      const hit = t - w.t;
      if (hit < -0.07) continue;
      const e = ease.out((hit + 0.07) / 0.15);
      const bounce = hit > 0 ? 0.08 * Math.exp(-hit * 10) * Math.cos(hit * 32) : 0;
      const size = w.size * (mix(2.7, 1, e) + bounce + kick * 0.05 * heat);
      const [c, r] = [Math.cos(scene.tilt), Math.sin(scene.tilt)];
      const [x, y] = [w.cx * c - w.cy * r, low + w.cx * r + w.cy * c];
      const spot = (grow, dx = 0, dy = 0) => turn2(size * grow, size * grow, scene.tilt + (1 - e) * spin(scene.i, k) * 0.3, x + dx, y + dy);
      const main = k === scene.hero && scene.words.length > 1;
      stamp(out, w.shape, spot(1, 0.06, -0.1), { color: [0, 0, 0], alpha: 0.75 * e, soft: 0.12, grow: 0.03 });
      stamp(out, w.shape, spot(1), { color: k % 2 ? s.cool : s.hot, alpha: e * 0.7, soft: 0.13, grow: 0.03, add: 0.8 });
      const far = 0.03 + kick * 0.24 * (0.4 + heat);
      stamp(out, w.shape, spot(1 + far * 0.5, -far, far * 0.4), { color: s.cool, line: 0.018, alpha: e * 0.9 });
      stamp(out, w.shape, spot(1 + far, far, -far * 0.4), { color: s.hot, line: 0.018, alpha: e * 0.9 });
      if (main) stamp(out, w.shape, spot(1), { color: [1, 1, 1], alpha: clamp(e * 2), grow: 0.035 });
      stamp(out, w.shape, spot(1), { color: main ? s.hot.map((v) => v * 0.8) : [1, 1, 1], alpha: clamp(e * 2), soft: (1 - e) * 0.05 });
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const at = Math.max(0, lastBefore(s.cuts, t + 0.03));
    const cut = s.cuts[at];
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const beat = pulse.beat(t);
    // Cứ một ô nhịp thẻ ảnh giữa hình, một ô nhịp tràn cả khung.
    const bar = Math.floor(Math.max(0, beat.i - beat.bar) / 4);
    const full = bar % 2;
    // Hai tấm thay nhau; hết hai ô nhịp thì sang cặp mới.
    const pair = Math.floor(bar / 2) * 2;
    const plate = (k) => s.film.plate(k, t, { slot: `ju${((k % 2) + 2) % 2}`, reel: REEL, kick, small: 1.25 });
    const [now, was] = [plate(pair + (cut.k % 2)), plate(pair + ((cut.k + 1) % 2))];
    const age = t + 0.03 - cut.t;
    const box = full ? 5.6 / 9.6 : 3.55 / 5.55;
    return {
      prog: s.prog,
      values: {
        u_a: now.tex, u_b: was.tex, u_fitA: fitOf(now, box), u_fitB: fitOf(was, aspect), u_cam: Array.from({ length: ECHO }, (_, g) => jump.cam(s, t - g * 0.026, pulse)).flat(),
        u_hot: s.hot, u_cool: s.cool, u_full: full, u_kick: kick, u_time: t, u_gain: 1.18 - dim * 0.6, u_split: Math.exp(-age * 9) * (0.4 + heat), u_flash: Math.exp(-age * 11) * (0.25 + 0.6 * heat),
        u_swap: heat > 0.7 && beat.bar === 3 && age < 0.09 ? 1 : 0,
      },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 12);
    const beat = pulse.beat(t);
    const bung = pulse.bung(t);
    const strobe = bung < 0.5 && Math.floor(t * 15) % 2 === 0;
    return {
      tone: 0.2, cut: 1.35, glow: 0.26, sat: 1.12, vig: 0.42, grain: 0.045, light: strobe ? 1.6 : 1,
      split: 0.02 + kick * kick * 0.18 * (0.3 + heat), blur: kick * kick * 0.05 * heat + Math.exp(-bung * 4) * 0.3,
      rot: kick * 0.02 * heat * (beat.i % 2 ? 1 : -1), zoom: 1 + kick * 0.03 + Math.exp(-bung * 4) * 0.2,
      glitch: heat > 0.75 && beat.bar === 2 && beat.age < 0.07 ? 0.5 : 0, seed: Math.floor(t * 30) % 211,
    };
  },
};
