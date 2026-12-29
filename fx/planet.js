// Mẫu "Hành tinh": ảnh bọc quanh một hành tinh đang quay, vành đai chính là sóng nhạc nằm nghiêng, sao băng rơi theo trống.

import { photoAt } from "./deck.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, dice, ease, flat, mix, mix3, scale3, shape2, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, punch, recent, shared, writeCaption } from "./mv.js";

const REEL = ["bien", "troi", "trang", "thanhpho"];

const BACK = `${HEAD}uniform float u_open, u_tilt, u_roll;
float stars(vec2 p, float grid) { vec2 q = p * grid, i = floor(q), f = fract(q) - 0.5; float h = hash(i); vec2 at = (vec2(hash(i + 3.1), hash(i + 7.7)) - 0.5) * 0.7; return step(0.86, h) * smoothstep(0.13 * h * h, 0.0, length(f - at)) * (0.5 + 0.5 * sin(u_time * (1.0 + 4.0 * h) + h * 60.0)); }
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0) - vec2(0.0, 1.9);
  // Tinh vân hai màu
  vec2 w = p * 0.16; float n = fbm(w * 1.6 + 1.4 * fbm(w * 2.0 + u_time * 0.012) + 3.0);
  vec3 c = u_deep * 0.22 + mix(u_cool, u_hot, smoothstep(0.35, 0.7, fbm(w * 1.1 + 8.0))) * pow(n, 3.2) * (0.75 + 0.5 * u_kick);
  c += vec3(0.95, 0.97, 1.0) * (stars(p, 1.7) * 1.1 + stars(p + 4.0, 3.1) * 0.7 + stars(p + 9.0, 5.5) * 0.4);
  float R = 2.25 * u_open * (1.0 + 0.035 * u_kick);
  vec2 q = spin(-u_roll) * p;
  float r = length(q);
  // Vành đai: mặt phẳng nghiêng, nửa trên chui ra sau hành tinh
  vec2 ring = vec2(q.x, q.y / u_tilt);
  float far = length(ring), ang = atan(ring.y, ring.x) + u_time * 0.10;
  const float N = 120.0;
  float cell = (ang / (2.0 * PI) + 0.5) * N, side = abs(fract(floor(cell) / N * 2.0) * 2.0 - 1.0);
  float v = bar(side * 0.9), inner = 3.0 * u_open, top = inner + 0.35 + 3.0 * pow(v, 1.15);
  float slat = smoothstep(0.42, 0.30, abs(fract(cell) - 0.5)) * smoothstep(inner - 0.02, inner + 0.04, far) * smoothstep(top + 0.05, top - 0.03, far);
  float dust = smoothstep(inner, inner + 0.2, far) * smoothstep(7.4, 3.6, far) * (0.35 + 0.65 * vnoise(vec2(far * 11.0, 2.0))) * 0.16;
  vec3 tint = mix(u_hot, u_cool, clamp((far - inner) / 2.6, 0.0, 1.0));
  vec3 belt = tint * (slat * (1.0 + 2.0 * v) + dust);
  float cover = clamp(slat + dust, 0.0, 1.0);
  float shade = smoothstep(R * 0.9, R * 1.25, length(vec2(ring.x * 0.72 - ring.y * 0.35, ring.x * 0.35 + ring.y * 0.72 - 3.2) * vec2(1.0, 0.33)));
  belt *= mix(0.25, 1.0, shade);
  bool back = q.y > 0.0;
  if (back) c = c * (1.0 - cover) + belt;
  if (r < R + 0.05) {
    vec3 s = vec3(q / R, 0.0); s.z = sqrt(max(0.0, 1.0 - dot(s.xy, s.xy)));
    vec3 sun = normalize(vec3(-0.62, 0.55, 0.60));
    float day = clamp(dot(s, sun) * 1.25 + 0.12, 0.0, 1.0);
    vec2 map = vec2(atan(s.x, s.z) / PI * 0.95 + u_time * 0.022, asin(clamp(s.y, -1.0, 1.0)) / PI * 0.98 + 0.5);
    vec3 skin = photo(fold(map * vec2(1.0, 1.0)), 0.0);
    vec3 ball = skin * (0.05 + 1.35 * day) + skin * u_cool * 0.10 * (1.0 - day);
    ball += vec3(1.0, 0.95, 0.9) * pow(max(0.0, dot(reflect(-sun, s), vec3(0.0, 0.0, 1.0))), 22.0) * 0.20;
    float edge = pow(1.0 - s.z, 2.6);
    ball += mix(u_cool, vec3(1.0), 0.25) * edge * (0.25 + 1.1 * day) * (1.0 + 0.8 * u_kick);
    c = mix(ball, c, smoothstep(R - 0.02, R + 0.02, r));
  }
  c += mix(u_cool, vec3(1.0), 0.15) * 0.42 * exp(-max(0.0, r - R) * 3.2) * step(R, r) * (0.55 + 0.45 * dot(q / max(r, 0.01), vec2(-0.75, 0.66))) * (1.0 + u_kick);
  if (!back) c = c * (1.0 - cover) + belt;
  o = vec4(c, 1.0);
}`;

export const planet = {
  id: "planet",
  name: "Hành tinh",
  tags: ["quiet", "3d", "remix", "chill", "photo"],
  pace: [8, 4],
  fonts: ['900 {}px "Unbounded", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return { ...basics(song), bold, back: gpu.backdrop(BACK), say: createCaption(bold, song, { width: 7.9, size: 0.8, gap: 0.3, lead: 1.4, most: 3, tall: 3.4 }), sky: new Batch(64), text: new Batch(512) };
  },

  slide: () => 0,

  slice(s, t, pulse) {
    const white = [1, 1, 1];
    const [sky, text] = [s.sky, s.text].map((b) => b.clear());
    // Sao băng theo cú trống mạnh
    recent(s.hits, t, 0.9, (age, power, i) => {
      if (dice(i, 1) > 0.55) return;
      const a = -2.5 + 0.35 * dice(i, 2);
      const go = ease.out(age * 0.9) * 6;
      const [x, y] = [mix(-1, 6, dice(i, 3)) + Math.cos(a) * go, mix(4, 8.5, dice(i, 4)) + Math.sin(a) * go];
      const long = 2.4 * (1 - age / 0.9);
      for (const [wide, alpha] of [[0.16, 0.25], [0.045, 1]]) shape2(sky, turn2(1, 1, a, x - (Math.cos(a) * long) / 2, y - (Math.sin(a) * long) / 2), long, wide, { color: scale3(mix3(white, s.cool, 0.3), 1.8), alpha: alpha * power * (1 - age / 0.9), line: wide / 2, soft: wide * 0.4 });
    });
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -3.5), {
      color: white, hot: scale3(mix3(s.cool, white, 0.3), 1.35), ghost: 0.22, shades: [{ color: [0, 0, 0], alpha: 0.6, soft: 0.12, grow: 0.04 }],
    });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: sky, atlas: s.bold.texture }, { batch: text, atlas: s.bold.texture }] };
  },

  backdrop(s, t, pulse) {
    const photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "planet" });
    const open = mix(0.2, 1, ease.out((t - s.from) / 1.4));
    return { prog: s.back, values: { ...shared(s, t, pulse, { photo }), u_open: open, u_tilt: 0.30 + 0.05 * sway(t * 0.4, 2), u_roll: -0.32 + 0.09 * sway(t * 0.35, 5) } };
  },

  post: (s, t, pulse) => punch(pulse, t, { tone: 0.35, glow: 0.6 }),
};
