// Mẫu "Sứa đêm": đáy biển tối, sứa phát sáng co bóp theo bass, ảnh nằm trong bong bóng nước lững lờ.

import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, dice, ease, flat, mix, mix3, scale3, shape2, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, embers, photoLayers, punch, shared, shove, writeCaption } from "./mv.js";

const REEL = ["bien", "troi", "trang", "phuong"];
const [R, MID] = [2.15, 1.7];
const MANY = 6;

const BACK = `${HEAD}uniform vec4 u_jel[${MANY}]; uniform vec2 u_look[${MANY}], u_bub; uniform float u_r;
/** Một con sứa: mũ ở gốc toạ độ, tua thả xuống dưới. sq từ 0 (xoè) tới 1 (co). */
vec3 jelly(vec2 p, float sq, float seed, vec3 a, vec3 b) {
  vec3 c = vec3(0.0);
  float w = mix(1.08, 0.80, sq), h = mix(0.74, 1.0, sq);
  vec2 q = p / vec2(w, h);
  float r = length(q);
  // Mũ: vỏ mỏng trong suốt, gân toả ra, mép gợn
  float hem = -0.10 - 0.07 * sin(q.x * 14.0 + seed + u_time * 2.0) - 0.14 * (1.0 - q.x * q.x);
  float in_ = smoothstep(1.0, 0.97, r) * smoothstep(hem - 0.03, hem + 0.03, q.y);
  float shell = pow(clamp(r, 0.0, 1.0), 5.0), rib = pow(0.5 + 0.5 * cos(atan(q.x, q.y + 0.35) * 17.0), 6.0);
  c += in_ * (mix(a, b, clamp(q.y, 0.0, 1.0)) * (0.10 + 0.75 * shell) + b * rib * 0.20 * smoothstep(0.1, 0.9, r) + a * 0.55 * exp(-dot(q - vec2(0.0, 0.22), q - vec2(0.0, 0.22)) * 9.0));
  c += in_ * vec3(1.0) * 0.30 * smoothstep(0.12, 0.0, length((q - vec2(-0.38, 0.55)) * vec2(1.0, 1.7)));
  c += b * smoothstep(0.05, 0.0, abs(q.y - hem)) * step(abs(q.x), 0.98) * 0.85;
  // Tua mảnh bên ngoài, diềm dày ở giữa
  float y = -p.y + hem * h;
  if (y > 0.0 && y < 5.2 && abs(p.x) < 1.9) {
    float fade = exp(-y * 0.62);
    for (float k = 0.0; k < 9.0; k++) {
      float x0 = (k - 4.0) / 4.4 * w, len = 3.0 + 2.0 * hash(vec2(k, seed));
      float x = x0 * (1.0 - 0.10 * y) + (0.05 + 0.10 * y) * sin(y * 1.7 - u_time * 2.1 + k * 1.3 + seed) + 0.05 * sq * y;
      c += mix(b, a, y / 5.0) * smoothstep(0.022, 0.0, abs(p.x - x)) * fade * smoothstep(len, len * 0.5, y) * 0.75;
    }
    for (float k = 0.0; k < 3.0; k++) {
      float x = (k - 1.0) * 0.24 + (0.05 + 0.09 * y) * sin(y * 2.3 - u_time * 2.4 + k * 2.1 + seed), wide = 0.13 * smoothstep(3.2, 0.0, y) * (0.75 + 0.35 * sin(y * 13.0 - u_time * 3.0 + k));
      float d = abs(p.x - x);
      c += mix(a, vec3(1.0), 0.25) * (smoothstep(wide, wide * 0.4, d) * 0.16 + smoothstep(0.03, 0.0, abs(d - wide)) * 0.30) * smoothstep(3.2, 0.4, y);
    }
  }
  return c + mix(a, b, 0.5) * 0.16 * exp(-dot(p, p) * 0.7);
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  vec3 c = mix(u_deep * 0.08, u_deep * 0.55 + u_cool * 0.045, smoothstep(-8.0, 9.0, p.y));
  // Nắng xuyên xuống nước, gợn sóng trên trần
  float a = (p.x - 1.0) / (13.0 - p.y);
  float ray = vnoise(vec2(a * 13.0 + u_time * 0.12, u_time * 0.10)) * vnoise(vec2(a * 31.0 - u_time * 0.09, 3.0));
  c += mix(u_cool, vec3(1.0), 0.25) * ray * 0.30 * smoothstep(-6.0, 8.5, p.y) * (0.7 + 0.7 * u_kick);
  for (int i = 0; i < ${MANY}; i++) {
    vec4 j = u_jel[i]; vec2 q = spin(u_look[i].x) * (p - j.xy) / j.z;
    if (abs(q.x) > 2.4 || q.y > 1.8 || q.y < -5.6) continue;
    float odd = mod(float(i), 2.0);
    c += jelly(q, j.w, float(i) * 3.7, mix(u_hot, u_cool, odd), mix(mix(u_cool, u_hot, odd), vec3(1.0), 0.25)) * u_look[i].y;
  }
  // Bong bóng bọc ảnh: viền ngũ sắc, vệt sáng cong
  vec2 b = p - u_bub; float r = length(b), an = atan(b.y, b.x);
  c *= mix(0.35, 1.0, smoothstep(u_r * 0.95, u_r * 1.45, r));
  c += mix(u_cool, u_hot, 0.5 + 0.5 * sin(an * 2.0 + u_time)) * 0.30 * exp(-max(r - u_r, 0.0) * 2.6) * (0.4 + u_kick);
  o = vec4(c, 1.0);
}`;

export const medusa = {
  id: "medusa",
  name: "Sứa đêm",
  tags: ["quiet", "chill", "3d", "photo"],
  pace: [8, 4],
  fonts: ['{}px "Praise", "Be Vietnam Pro"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return {
      ...basics(song), bold, back: gpu.backdrop(BACK), spots: new Float32Array(MANY * 4), looks: new Float32Array(MANY * 2),
      say: createCaption(bold, song, { width: 7.8, size: 1.5, gap: 0.24, lead: 1.0, most: 3, tall: 3.7 }), air: new Batch(256), glass: new Batch(64), text: new Batch(512),
    };
  },

  slide: (s, t, open, pulse) => shove(t, open, pulse),
  bubble: (s, t, pulse) => ({ r: R * mix(0.3, 1, ease.back((t - s.from) / 1)) * (1 + 0.05 * pulse.kick(t, 6)), x: 0.16 * sway(t * 0.5, 2), y: MID + 0.2 * sway(t * 0.6, 4) }),

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 6);
    const white = [1, 1, 1];
    const [air, glass, text] = [s.air, s.glass, s.text].map((b) => b.clear());
    const { r, x, y } = this.bubble(s, t, pulse);
    embers(air, t, { count: 40, color: s.cool, tint: s.hot, size: 0.7, speed: 0.35, glow: 1.4, seed: 4 });
    // Bọt nước nổi lên thành chùm
    for (let k = 0; k < 26; k++) {
      const life = (dice(k, 1) + t * mix(0.07, 0.14, dice(k, 2))) % 1;
      const size = mix(0.1, 0.42, dice(k, 3) ** 2);
      const [bx, by] = [(dice(k, 4) - 0.5) * 8.6 + 0.25 * Math.sin(t * 3 + k * 2) * life, -8.4 + life * 17];
      air.push([bx, by, 0], [1, 0, 0], [0, 1, 0], { box: [-size / 2, -size / 2, size / 2, size / 2], color: scale3(mix3(s.cool, white, 0.5), 0.9), alpha: 0.6, line: 0.02, kind: KIND.ring });
      shape2(air, turn2(1, 1, 0.7, bx - size * 0.2, by + size * 0.22), size * 0.26, size * 0.12, { color: white, alpha: 0.8, line: size * 0.06 });
    }
    glass.push([x, y, 0], [1, 0, 0], [0, 1, 0], { box: [-r - 0.03, -r - 0.03, r + 0.03, r + 0.03], color: scale3(mix3(s.cool, white, 0.55), 1 + kick), line: 0.055, soft: 0.02, kind: KIND.ring });
    glass.push([x, y, 0], [1, 0, 0], [0, 1, 0], { box: [-r, -r, r, r], color: mix3(s.hot, white, 0.3), alpha: 0.38, line: 0.32, soft: 0.3, kind: KIND.ring });
    for (let k = 0; k < 9; k++) { const a = 2.0 + k * 0.095; shape2(glass, turn2(1, 1, a + 1.571, x + Math.cos(a) * r * 0.84, y + Math.sin(a) * r * 0.84), 0.26, mix(0.05, 0.17, Math.sin((k / 8) * 3.14)), { color: white, alpha: 0.62, line: 0.05, soft: 0.03 }); }
    shape2(glass, turn2(1, 1, 0.8, x + r * 0.62, y - r * 0.56), 0.36, 0.13, { color: white, alpha: 0.4, line: 0.06, soft: 0.05 });
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -4.2), { color: white, hot: scale3(mix3(s.cool, white, 0.35), 1.3), shades: [{ color: [0, 0, 0], alpha: 0.6, soft: 0.13, grow: 0.06 }, { color: s.cool, alpha: 0.3 + 0.35 * kick, soft: 0.16, grow: 0.03 }], rise: 0.2, pop: 0.1 });
    const B = s.bold.texture;
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: air, atlas: B }, ...photoLayers(s, s.photo, B, turn2(1, 1, 0.05 * sway(t * 0.6, 7), x, y), r * 2, r * 2, { line: r }), { batch: glass, atlas: B }, { batch: text, atlas: B }] };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "medusa" });
    const places = [[-2.9, 5.6, 1.15], [3.1, 4.7, 0.95], [-3.2, -0.6, 0.85], [3.3, -1.0, 1.05], [0.9, 7.0, 0.55], [-0.6, -5.9, 0.6]];
    places.forEach(([x, y, size], k) => {
      const squeeze = pulse.kick(Math.max(0, t - 0.03 * k), 4.5);
      s.spots.set([x + 0.5 * sway(t * 0.4, k), y + 0.6 * sway(t * 0.35, k + 9) + 0.25 * squeeze, size, squeeze], k * 4);
      s.looks.set([0.28 * sway(t * 0.3, k + 20), (k > 3 ? 0.5 : 1) * (0.85 + 0.6 * squeeze)], k * 2);
    });
    const { r, x, y } = this.bubble(s, t, pulse);
    return { prog: s.back, values: { ...shared(s, t, pulse), u_jel: s.spots, u_look: s.looks, u_bub: [x, y], u_r: r } };
  },

  post: (s, t, pulse) => punch(pulse, t, { glow: 0.65, vig: 0.45 }),
};
