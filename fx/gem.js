// Mẫu "Kim cương": viên kim cương nhìn từ trên xuống, ảnh khúc xạ qua từng mặt cắt, tia cầu vồng toả ra khi trống nện.

import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, mix3, scale3, shape2, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, punch, shared, writeCaption } from "./mv.js";

const REEL = ["thanhpho", "troi", "bien", "phuong"];
const [R, MID] = [3.25, 2.0];

const BACK = `${HEAD}uniform vec2 u_lean; uniform float u_roll, u_open;
const float S = PI / 4.0;
float line(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return (p.x - a.x) * d.y - (p.y - a.y) * d.x; }
vec3 rainbow(float x) { return clamp(abs(mod(x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
/** Mặt cắt chứa điểm p: xy là hướng nghiêng, z là số hiệu, w là khoảng cách tới cạnh gần nhất. */
vec4 cut(vec2 p) {
  float a = atan(p.y, p.x), k = floor(a / S + 0.5), la = a - k * S, r = length(p);
  vec2 l = r * vec2(cos(la), sin(la)), m = vec2(l.x, abs(l.y));
  float way = l.y < 0.0 ? -1.0 : 1.0;
  vec2 V = 0.595 * vec2(cos(S / 2.0), sin(S / 2.0)), T = vec2(0.76, 0.0), G = vec2(cos(S / 2.0), sin(S / 2.0));
  float table = m.x - V.x, star = -line(m, V, T) / length(T - V), kite = line(m, T, G) / length(G - T);
  if (table < 0.0) return vec4(0.0, 0.0, 0.0, -table);
  if (star < 0.0) { float at = k * S; return vec4(0.30 * cos(at), 0.30 * sin(at), 1.0 + k, min(table, -star)); }
  if (kite < 0.0) { float at = (k + 0.5 * way) * S; return vec4(0.52 * cos(at), 0.52 * sin(at), 20.0 + mod(k + (way > 0.0 ? 1.0 : 0.0), 8.0), min(star, -kite)); }
  float at = (k + 0.27 * way) * S;
  return vec4(0.74 * cos(at), 0.74 * sin(at), 40.0 + k * 2.0 + way, min(min(kite, m.y), 1.0 - r));
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0) - vec2(0.0, ${MID.toFixed(2)});
  float size = ${R.toFixed(2)} * u_open * (1.0 + 0.045 * u_kick), r = length(p) / size, a = atan(p.y, p.x);
  // Nền nhung tối, tia cầu vồng quét quanh viên đá
  vec3 c = mix(u_deep * 0.42, u_deep * 0.08, smoothstep(1.0, 8.5, length(p))) + u_hot * 0.03;
  float ray = pow(vnoise(vec2(a * 5.0 + u_roll * 5.0, 1.0)) * vnoise(vec2(a * 13.0 - u_roll * 9.0, 7.0)), 1.6) * 5.0;
  float reach = 0.25 + 0.75 * bar(abs(a) / PI) + 0.9 * u_kick;
  c += rainbow(fract(length(p) * 0.16 + a * 0.8 - u_time * 0.05)) * ray * reach * exp(-(length(p) - size) * 0.5) * smoothstep(0.98, 1.06, r) * 0.5;
  c += mix(u_hot, u_cool, 0.5 + 0.5 * sin(a * 2.0 + u_time * 0.3)) * 0.22 * exp(-(length(p) - size) * 0.9) * smoothstep(0.95, 1.05, r) * (0.5 + u_kick);
  if (r < 1.0) {
    vec2 q = spin(-u_roll) * p / size;
    vec4 f = cut(q);
    vec3 n = normalize(vec3(spin(u_roll) * f.xy + u_lean * 0.5, 1.0));
    // Đáy viên đá hắt lên: hoa văn mười sáu cánh, đảo hướng ảnh theo từng cánh
    float inner = atan(q.y, q.x) / (PI / 8.0), leaf = floor(inner), beam = abs(fract(inner) - 0.5) * 2.0;
    vec2 uv = p / (2.0 * size) + 0.5;
    vec2 bend = n.xy * (f.z < 0.5 ? 0.05 : 0.62) + (hash(vec2(f.z, 3.0)) - 0.5) * (f.z < 0.5 ? 0.0 : 0.35);
    float spread = f.z < 0.5 ? 0.006 : 0.035;
    vec3 g = vec3(photo(fold(uv - bend * (1.0 - spread)), 0.6).r, photo(fold(uv - bend), 0.6).g, photo(fold(uv - bend * (1.0 + spread)), 0.6).b);
    float twinkle = pow(0.5 + 0.5 * sin(dot(n.xy + f.xy, vec2(9.0, 7.0)) + hash(vec2(f.z, 1.0)) * 6.3 + u_time * 1.1 + u_lean.x * 9.0), 5.0);
    float shade = f.z < 0.5 ? 0.9 + 0.22 * step(0.5, hash(vec2(leaf, 9.0))) * smoothstep(0.1, 0.55, length(q)) * (1.0 - beam * 0.6) : 0.35 + 0.9 * hash(vec2(f.z, 5.0 + floor(u_time * 1.5 + f.z)));
    g = g * shade + (f.z < 0.5 ? 0.02 : 0.05) * mix(u_cool, vec3(1.0), 0.6);
    if (f.z > 0.5) g += (mix(rainbow(hash(vec2(f.z, 2.0)) + u_time * 0.07), vec3(1.0), 0.45) * twinkle * (0.5 + 1.6 * u_kick) + mix(u_hot, u_cool, hash(vec2(f.z, 8.0))) * 0.14);
    // Vệt đèn quét qua mặt bàn
    float sweep = dot(p / size, normalize(vec2(0.8, 0.6))) - mod(u_time * 0.55, 4.5) + 1.6;
    g += vec3(1.0) * 0.28 * smoothstep(0.16, 0.0, abs(sweep)) * (f.z < 0.5 ? 1.0 : 0.4);
    g = mix(g, vec3(1.0, 0.98, 0.95) * (0.85 + 0.8 * u_kick), smoothstep(0.013, 0.002, f.w) * 0.75);
    g += vec3(0.8, 0.9, 1.0) * smoothstep(0.96, 1.0, r) * 0.7;
    c = g;
  }
  c *= 1.0 - 0.5 * smoothstep(0.30, 0.06, v_uv.y);
  o = vec4(c, 1.0);
}`;

export const gem = {
  id: "gem",
  name: "Kim cương",
  tags: ["quiet", "3d", "remix", "chill", "photo"],
  pace: [8, 4],
  fonts: ['900 italic {}px "Playfair Display", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return { ...basics(song), bold, back: gpu.backdrop(BACK), say: createCaption(bold, song, { width: 7.7, size: 1.02, gap: 0.24, lead: 1.22, most: 3, tall: 3.4 }), stars: new Batch(128), text: new Batch(512) };
  },

  slide: () => 0,
  roll: (t) => 0.16 * sway(t * 0.5, 3) + t * 0.04,

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 7);
    const [stars, text] = [s.stars, s.text].map((b) => b.clear());
    // Ánh sao bốn cánh chớp trên các góc đá
    for (let i = 0; i < 9; i++) {
      const beat = t * 0.9 + dice(i, 1);
      const n = Math.floor(beat);
      const lit = Math.sin((beat - n) * Math.PI) ** 6;
      const a = (Math.floor(dice(i, n) * 16) * Math.PI) / 8 + this.roll(t);
      const far = R * [0.6, 0.76, 1][Math.floor(dice(i, n, 2) * 3)];
      const big = (0.8 + 1.5 * dice(i, n, 3)) * lit * (0.7 + 0.8 * kick);
      const at = [Math.cos(a) * far, MID + Math.sin(a) * far];
      for (const [w, h] of [[big, 0.045], [0.045, big]]) shape2(stars, turn2(1, 1, 0.2, ...at), w, h, { color: [1.6, 1.55, 1.5], alpha: lit, line: 0.022, soft: 0.02 });
      shape2(stars, turn2(1, 1, 0, ...at), big * 0.7, big * 0.7, { color: scale3(mix3(s.cool, [1, 1, 1], 0.5), 1.4), alpha: lit * 0.7, kind: KIND.dot });
    }
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -3.65), { color: [0.94, 0.95, 1], hot: scale3(mix3(s.gold, [1, 1, 1], 0.4), 1.2), shades: [{ color: [0, 0, 0], alpha: 0.6, soft: 0.13, grow: 0.05 }], rise: 0.2, pop: 0.1 });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: stars, atlas: s.bold.texture }, { batch: text, atlas: s.bold.texture }] };
  },

  backdrop(s, t, pulse) {
    const photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "gem" });
    return { prog: s.back, values: { ...shared(s, t, pulse, { photo }), u_lean: [0.5 * sway(t * 0.7, 1), 0.5 * sway(t * 0.6, 4)], u_roll: this.roll(t), u_open: clamp(ease.back((t - s.from) / 0.9), 0.02, 1.2) } };
  },

  post: (s, t, pulse) => punch(pulse, t, { glow: 0.55, sat: 1.15 }),
};
