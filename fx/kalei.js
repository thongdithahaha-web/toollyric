// Mẫu "Kính vạn hoa": ảnh soi qua ba tấm gương thành hoa văn kín màn hình, mỗi phách gương xoay một nấc, giữa để ảnh thật trong ô lục giác.

import { photoAt } from "./deck.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, ease, flat, mix3, turn2 } from "./kit.js";
import { HEAD, SOFT, basics, createCaption, punch, shared, writeCaption } from "./mv.js";

const REEL = ["phuong", "troi", "thanhpho", "cotden"];

const BACK = `${HEAD}uniform float u_turn, u_open;
float hex(vec2 p, float r) { p = abs(p); return max(p.x * 0.8660254 + p.y * 0.5, p.y) - r; }
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0) - vec2(0.0, 1.6);
  // Ba tấm gương dựng thành tam giác đều, soi qua soi lại lấp kín mặt phẳng
  float size = 1.75 * (1.0 + 0.10 * u_kick);
  vec2 q = spin(u_turn) * p;
  float flips = 0.0, near = 9.0;
  for (int n = 0; n < 12; n++) for (int k = 0; k < 3; k++) {
    float a = 2.0943951 * float(k) + 0.5235988;
    vec2 m = vec2(cos(a), sin(a));
    float d = dot(q, m) - size;
    if (d > 0.0) { q -= 2.0 * d * m; flips += 1.0; }
  }
  for (int k = 0; k < 3; k++) { float a = 2.0943951 * float(k) + 0.5235988; near = min(near, size - dot(q, vec2(cos(a), sin(a)))); }
  vec2 s = spin(u_time * 0.16) * q * (0.115 - 0.018 * u_kick) + 0.5 + 0.16 * vec2(sin(u_time * 0.21), cos(u_time * 0.17));
  float rim = 0.006 + 0.02 * u_kick + 0.0025 * length(p);
  vec3 c = vec3(photo(fold(s + rim * vec2(1.0, 0.0)), 0.5).r, photo(fold(s), 0.5).g, photo(fold(s - rim * vec2(1.0, 0.0)), 0.5).b);
  float odd = mod(flips, 2.0);
  c = pow(c, vec3(0.92)) * mix(0.72, 1.12, odd);
  c = mix(c, c * mix(u_hot, u_cool, 0.5 + 0.5 * sin(flips * 1.7 + u_time * 0.4)) * 2.1, 0.42);
  // Mép gương bắt sáng, sóng nhạc chạy dọc mép
  float beam = bar(fract(length(p) * 0.11 - u_time * 0.05));
  c += mix(u_gold, vec3(1.0), 0.4) * (smoothstep(0.035, 0.0, near) * (0.35 + 1.4 * beam) + 0.10 * exp(-near * 5.0) * (1.0 + 2.0 * u_kick));
  c *= mix(1.0, 0.42, smoothstep(2.5, 8.5, length(p)));
  // Ô lục giác giữa màn hình: ảnh thật
  float R = 2.35 * u_open * (1.0 + 0.05 * u_kick), d = hex(spin(-0.5 * u_turn) * p, R);
  c *= 1.0 - 0.7 * exp(-max(d, 0.0) * 1.8);
  if (d < 0.0) { float edge = smoothstep(-0.55, 0.0, d); c = photo(p * (1.0 - 0.18 * edge * edge) / (2.31 * R) + 0.5, 0.0) * (1.0 + 0.25 * edge); }
  c = mix(c, mix(u_gold, vec3(1.0), 0.45) * (1.15 + u_kick), smoothstep(0.075, 0.045, abs(d)));
  c += u_hot * 0.5 * exp(-abs(d) * 5.0) * (0.3 + u_kick);
  c *= 1.0 - 0.62 * smoothstep(0.42, 0.16, v_uv.y);
  o = vec4(c, 1.0);
}`;

export const kalei = {
  id: "kalei",
  name: "Kính vạn hoa",
  tags: ["quiet", "remix", "teen", "photo"],
  pace: [8, 4],
  fonts: ['900 {}px "Phudu", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return { ...basics(song), bold, back: gpu.backdrop(BACK), say: createCaption(bold, song, { upper: true, width: 7.9, size: 1.2, gap: 0.26, lead: 1.2, most: 3, tall: 3.8 }), text: new Batch(512) };
  },

  slide: () => 0,

  slice(s, t, pulse) {
    const text = s.text.clear();
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -3.5 + 0.08 * pulse.kick(t, 9)), { color: [1, 1, 1], hot: mix3([1, 1, 1], s.gold, 0.85), shades: [{ color: s.hot, x: 0.055, y: -0.075, grow: 0.01 }, ...SOFT], pop: 0.3 });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: text, atlas: s.bold.texture }] };
  },

  backdrop(s, t, pulse) {
    const photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "kalei" });
    const { i, age } = pulse.beat(t);
    // Mỗi phách xoay một phần sáu vòng, xoay xong thì đứng lại
    const turn = ((i + ease.inOut(age / 0.32)) * Math.PI) / 12 + t * 0.05;
    return { prog: s.back, small: 1.25, values: { ...shared(s, t, pulse, { photo }), u_turn: turn, u_open: ease.back((t - s.from) / 0.8) } };
  },

  post: (s, t, pulse) => punch(pulse, t, { vig: 0.35, glow: 0.4 }),
};
