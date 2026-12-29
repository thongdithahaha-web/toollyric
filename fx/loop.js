// Mẫu "Ảnh vòng lặp": trong ảnh có ảnh, cứ sang nhịp là lao thẳng vào tấm bên trong, lao mãi không hết.

import { lastBefore } from "./beats.js";
import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, ease, flat, leaving, light, mix, planCuts, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";

const REEL = ["phuong", "pho", "cotden", "thanhpho"];
const DEEP = 3.1; // tấm sau nhỏ hơn tấm trước chừng này lần
const GO = 0.42;

const BACK = `uniform sampler2D u_p0, u_p1, u_p2; uniform vec2 u_f0, u_f1, u_f2, u_eye; uniform vec3 u_hot, u_cool;
uniform float u_deep, u_speed, u_kick, u_twist, u_gain, u_time;
vec3 film(float k, vec2 q, float lod) {
  k = mod(k, 3.0);
  if (k < 0.5) return textureLod(u_p0, q * u_f0 + 0.5, lod).rgb;
  if (k < 1.5) return textureLod(u_p1, q * u_f1 + 0.5, lod).rgb;
  return textureLod(u_p2, q * u_f2 + 0.5, lod).rgb;
}
float card(vec2 q) { vec2 d = abs(q) - vec2(4.5, 8.0) + 0.45; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.45; }
vec2 into(vec2 p, float far, out float s) {
  s = pow(${DEEP.toFixed(2)}, -far);
  float r = far * u_twist; vec2 q = p - u_eye * (1.0 - s);
  return mat2(cos(r), -sin(r), sin(r), cos(r)) * q / s;
}
vec3 look(vec2 p, float deep) {
  float f = fract(deep), base = floor(deep);
  for (float i = 5.0; i > -1.5; i--) {
    float s; vec2 q = into(p, i - f, s);
    float d = card(q);
    if (d > 0.0 && i > -0.5) continue;
    vec3 c = film(base + i, clamp(q / vec2(9.0, 16.0), -0.5, 0.5), log2(1.0 / max(s, 0.05)) * 0.8);
    // Tấm bên trong đổ bóng lên tấm này, viền sáng như đèn led quanh khung
    float s2; float d2 = card(into(p, i + 1.0 - f, s2)) * s2;
    float near = smoothstep(0.0, 1.0, s2 * 2.5);
    c *= 1.0 - 0.72 * exp(-max(0.0, d2) * 2.0 / max(s2, 0.15)) * near;
    vec3 tone = mix(u_hot, u_cool, 0.5 + 0.5 * sin((base + i) * 2.4 + u_time * 0.8));
    c += tone * exp(-max(0.0, d2) * 5.0 / max(s2, 0.12)) * (0.55 + 1.1 * u_kick) * near;
    c += (tone * 1.4 + 0.5) * smoothstep(0.10, 0.03, abs(d * s) / max(s, 0.25)) * step(0.02, i - f + 0.02) * (0.9 + 0.8 * u_kick);
    return c * exp(-max(0.0, i - f) * 0.16) * u_gain;
  }
  return vec3(0.0);
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  if (u_speed < 0.004) { o = vec4(look(p, u_deep), 1.0); return; }
  vec3 c = vec3(0.0); float j = hash(gl_FragCoord.xy);
  for (float i = 0.0; i < 9.0; i++) c += look(p, u_deep + ((i + j) / 9.0 - 0.5) * u_speed);
  o = vec4(c / 9.0, 1.0);
}`;

export const loop = {
  id: "loop",
  name: "Ảnh vòng lặp",
  tags: ["teen", "remix", "photo"],
  pace: [4, 2],
  fonts: ['400 {}px "Praise", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [brush], shots, theme, pulse }) {
    const scenes = shots.map((s, i) => ({ ...s, i, ...wrap(brush, s.words, { width: 7.8, size: 2.3, gap: 0.2, lead: 1.02, most: 3, tall: 5.2 }) }));
    const cuts = planCuts(pulse.music, (heat) => (heat > 0.6 ? 2 : 4));
    return { scenes, film, brush, cuts, live: new Batch(512), prog: gpu.backdrop(BACK), hot: vivid(light(theme.id, 1.2), 2.2), cool: vivid(light(theme.fn, 1.1), 2.2) };
  },

  /** Đã lao vào tới tấm thứ mấy: giữa hai cú thì trôi chậm, đúng nhịp thì vọt. */
  depth(s, t) {
    const at = Math.max(0, lastBefore(s.cuts, t + GO / 2));
    const from = s.cuts[at].t - GO / 2;
    const creep = (since) => 0.09 * (1 - Math.exp(-Math.max(0, since) * 0.8));
    const before = at ? creep(from - s.cuts[at - 1].t - GO / 2) : 0;
    const go = at ? ease.inOut((t - from) / GO) : 1;
    return at - 1 + mix(before, 1, go) + creep(t - from - GO) * go;
  },

  slide: () => 0.03,

  slice(s, t, pulse) {
    const out = s.live.clear();
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 8);
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = leaving(scene, t);
      if (gone >= 1) continue;
      for (const [k, w] of scene.words.entries()) {
        const hit = t - w.t;
        const e = ease.back((hit + 0.06) / 0.24);
        if (hit < -0.06) continue;
        // Chữ từ tâm vòng lặp bay ra, hết câu thì lao qua mắt.
        const far = clamp((hit + 0.06) / 0.24);
        const grow = mix(0.25, 1, e) * (1 + gone * gone * 2.2) * (1 + kick * 0.05 * heat);
        const [x, y] = [mix(s.eye[0], w.cx * (1 + gone * 1.4), ease.out(far)), mix(s.eye[1], -3.1 + w.cy * (1 + gone), ease.out(far))];
        const alpha = clamp(far * 2.5) * (1 - gone);
        const m = (dx = 0, dy = 0) => turn2(w.size * grow, w.size * grow, 0.045 + (1 - far) * spin(scene.i, k) * 0.7, x + dx, y + dy);
        stamp(out, w.shape, m(0.05, -0.09), { color: [0, 0, 0], alpha: alpha * 0.8, soft: 0.10, grow: 0.03 });
        stamp(out, w.shape, m(), { color: (k + scene.i) % 2 ? s.cool : s.hot, alpha: alpha * (0.85 + kick * 0.15), soft: 0.13, grow: 0.045, add: 0.55 });
        stamp(out, w.shape, m(), { color: (k + scene.i) % 2 ? s.cool : s.hot, alpha, grow: 0.022 });
        stamp(out, w.shape, m(), { color: [1.3, 1.3, 1.3], alpha });
      }
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.brush.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 7);
    const deep = loop.depth(s, t);
    s.speed = Math.abs(loop.depth(s, t + 0.016) - loop.depth(s, t - 0.016));
    s.eye = [0.5 * sway(t * 0.5, 2), 1.6 + 0.4 * sway(t * 0.4, 5)];
    const at = Math.floor(deep);
    // Ba ngăn quay vòng: tấm nào đang nằm ngăn nào thì giữ nguyên ngăn đó tới khi trôi khỏi khung.
    const pics = [0, 1, 2].map((slot) => {
      const k = at + ((slot - at) % 3 + 3) % 3;
      return s.film.plate(k, t, { slot: `lap${slot}`, reel: REEL, kick: kick * 0.5, small: 1.3 });
    });
    return {
      prog: s.prog,
      values: {
        ...Object.fromEntries(pics.flatMap((p, k) => [[`u_p${k}`, p.tex], [`u_f${k}`, fitOf(p, aspect)]])),
        u_eye: s.eye, u_hot: s.hot, u_cool: s.cool, u_deep: deep + 3, u_speed: s.speed, u_kick: kick, u_time: t, u_twist: 0.10 + 0.05 * sway(t * 0.6, 3), u_gain: 1.12 - dim * 0.7,
      },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 11);
    const rush = clamp(s.speed * 5);
    return {
      tone: 0.35, cut: 1.2, glow: 0.42, sat: 1.12, vig: 0.5, grain: 0.04, split: 0.02 + rush * 0.35 + kick * kick * 0.12 * heat,
      zoom: 1 + kick * 0.025 * heat, blur: rush * 0.25, barrel: rush * 0.12, light: 1 + rush * 0.25,
    };
  },
};
