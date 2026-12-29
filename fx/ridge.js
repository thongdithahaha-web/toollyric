// Mẫu "Núi sóng": từng lớp sóng nhạc xếp thành dãy núi chạy về phía chân trời, ảnh là mặt trăng mọc sau núi.

import { barAt } from "./bars.js";
import { photoAt } from "./deck.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, ease, flat, mix, mix3, turn2 } from "./kit.js";
import { HEAD, SOFT, basics, createCaption, punch, shared, writeCaption } from "./mv.js";

const REEL = ["troi", "trang", "bien", "cotden"];
const [ROWS, COLS] = [22, 20];
const LAG = 0.062; // mỗi lớp núi là dáng sóng cũ hơn lớp trước chừng này giây

const BACK = `${HEAD}uniform vec4 u_hills[${(ROWS * COLS) / 4}]; uniform float u_open;
float cellAt(int k, int j) { j = clamp(j, 0, ${COLS - 1}); int n = k * ${COLS} + j; return u_hills[n >> 2][n & 3]; }
float hill(int k, float x) {
  float f = (x / 9.4 + 0.5) * ${(COLS - 1).toFixed(1)};
  int j = int(floor(f)); f = fract(f); f = f * f * (3.0 - 2.0 * f);
  float side = 1.0 - smoothstep(1.4, 4.4, abs(x));
  return mix(cellAt(k, j), cellAt(k, j + 1), f) * mix(0.16, 1.0, side) + 0.05 * vnoise(vec2(x * 5.0, float(k) * 9.0));
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  vec2 m = p - vec2(0.0, mix(-1.0, 2.75, u_open));
  float R = 2.75 * (1.0 + 0.03 * u_kick), r = length(m);
  vec3 c = mix(u_hot * 0.17, u_deep * 0.35, smoothstep(-1.0, 7.5, p.y));
  vec2 g = v_uv * vec2(90.0, 160.0); float h = hash(floor(g));
  c += step(0.985, h) * smoothstep(0.4, 0.0, length(fract(g) - 0.5)) * (0.55 + 0.45 * sin(u_time * 3.0 * h + h * 90.0)) * smoothstep(0.0, 4.0, p.y);
  c += mix(u_hot, u_gold, 0.4) * 0.5 * exp(-max(0.0, r - R) * 0.85) * (0.6 + 0.8 * u_kick);
  vec3 moon = photo(m / (2.0 * R) + 0.5, 0.0) * 1.1 + 0.03;
  c = mix(moon, c, smoothstep(-0.02, 0.02, r - R));
  c += mix(u_gold, vec3(1.0), 0.5) * smoothstep(0.07, 0.0, abs(r - R)) * 0.9;
  // Từ lớp gần nhất ra xa: gặp sườn núi nào trước thì dừng ở đó
  float px = 16.0 / u_size.y;
  for (int k = 0; k < ${ROWS}; k++) {
    float far = float(k) / ${(ROWS - 1).toFixed(1)}, near = 1.0 - far;
    float base = mix(1.05, -8.6, pow(near, 1.45));
    float tall = mix(0.9, 2.7, near) * u_open;
    float y = base + hill(k, p.x) * tall, slope = (hill(k, p.x + 0.03) * tall + base - y) / 0.03;
    float d = (p.y - y) / sqrt(1.0 + slope * slope), wide = mix(0.018, 0.050, near);
    float line = smoothstep(wide + px, wide - px * 0.5, abs(d));
    float high = clamp((y - base) / (tall * 0.75 + 0.01), 0.0, 1.0);
    vec3 ink = mix(mix(u_cool, u_hot, far), vec3(1.0), 0.25 + 0.55 * high) * mix(0.65, 1.25, high) * mix(1.0, 0.75, far) * (1.0 + 0.7 * u_kick * high);
    ink *= 1.0 - 0.78 * exp(-pow((p.y + 3.1) * 0.55, 4.0)) * smoothstep(5.0, 3.2, abs(p.x)); // chỗ lời hát thì nét núi chìm xuống
    if (d < wide) {
      vec3 body = mix(u_deep * 0.12, u_hot * 0.05, far) + ink * 0.07 * exp(d * 2.6) + u_hot * 0.05 * exp(-abs(p.x) * 0.5) * far;
      c = mix(body, ink, line);
      break;
    }
    c = mix(c, ink, line);
  }
  o = vec4(c, 1.0);
}`;

export const ridge = {
  id: "ridge",
  name: "Núi sóng",
  tags: ["quiet", "chill", "3d", "photo"],
  pace: [8, 4],
  fonts: ['900 italic {}px "Montserrat", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return { ...basics(song), bold, back: gpu.backdrop(BACK), hills: new Float32Array(ROWS * COLS), say: createCaption(bold, song, { width: 7.7, size: 0.86, gap: 0.27, lead: 1.32, most: 3, tall: 3.2 }), text: new Batch(512) };
  },

  slide: () => 0,

  slice(s, t) {
    const text = s.text.clear();
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -3.1), {
      color: [1, 1, 1], hot: mix3([1, 1, 1], s.gold, 0.8),
      shades: [{ color: s.deep.map((v) => v * 0.3), alpha: 0.9, soft: 0.13, grow: 0.13 }, ...SOFT],
    });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: text, atlas: s.bold.texture }] };
  },

  backdrop(s, t, pulse) {
    const photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "ridge" });
    for (let k = 0; k < ROWS; k++) {
      const bars = pulse.bars(Math.max(0, t - k * LAG));
      for (let j = 0; j < COLS; j++) s.hills[k * COLS + j] = clamp(barAt(bars, ((j * 7) % COLS) / COLS)) ** 1.35;
    }
    return { prog: s.back, values: { ...shared(s, t, pulse, { photo }), u_hills: s.hills, u_open: mix(0.1, 1, ease.out((t - s.from) / 1.3)) } };
  },

  post: (s, t, pulse) => punch(pulse, t, { glow: 0.45, vig: 0.35 }),
};
