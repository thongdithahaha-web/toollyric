// Mẫu "Pháo hoa": trống nện là một chùm pháo nổ, soi bóng xuống mặt sông, ảnh treo giữa trời trong khung đèn drone.

import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, mix, mix3, scale3, shape2, sway, turn2 } from "./kit.js";
import { lastBefore } from "./beats.js";
import { HEAD, basics, createCaption, photoLayers, punch, shared, shove, writeCaption } from "./mv.js";

const REEL = ["thanhpho", "troi", "trang", "phuong"];
const SHORE = -2.75; // mép nước
const [LIFE, RISE] = [1.9, 0.55];
const LIVE = 5;

const BACK = `${HEAD}uniform vec3 u_lit[${LIVE}], u_tone[${LIVE}];
vec3 glow(vec2 p) { vec3 c = vec3(0.0); for (int i = 0; i < ${LIVE}; i++) c += u_tone[i] * u_lit[i].z / (1.0 + 0.42 * dot(p - u_lit[i].xy, p - u_lit[i].xy)); return c; }
vec3 sky(vec2 p) {
  vec3 c = mix(u_hot * 0.09 + u_deep * 0.5, u_deep * 0.10, smoothstep(-2.0, 7.0, p.y));
  vec2 g = p * 6.0; float h = hash(floor(g)); c += step(0.985, h) * smoothstep(0.3, 0.0, length(fract(g) - 0.5)) * 0.5;
  // Khói pháo còn vương, ánh pháo hắt vào
  float smoke = fbm(p * 0.42 + vec2(u_time * 0.07, 0.0)); smoke *= smoke;
  c += glow(p) * (0.03 + 0.5 * smoke);
  // Hai dãy nhà bên sông, cửa sổ sáng theo sóng nhạc
  for (float k = 0.0; k < 2.0; k++) {
    float w = mix(0.55, 0.82, k), n = floor(p.x / w + k * 7.0), f = fract(p.x / w + k * 7.0);
    float tall = ${SHORE.toFixed(2)} + mix(1.5, 0.75, k) + mix(1.7, 1.0, k) * hash(vec2(n, 3.0 + k)) * (0.75 + 0.25 * smoothstep(0.5, 4.5, abs(p.x)));
    if (p.y < tall && f > 0.03 && f < 0.97) {
      vec2 q = vec2(f * 4.0, (p.y - ${SHORE.toFixed(2)}) * 6.5), id = floor(q); q = fract(q);
      float level = bar(fract(n * 0.137)) * 1.4, up = (p.y - ${SHORE.toFixed(2)}) / (tall - ${SHORE.toFixed(2)});
      float on = step(0.68, hash(id + n * 13.0)) * 0.45 + step(up, level) * step(0.25, hash(id * 1.7 + n)) * 0.7;
      vec3 tint = mix(vec3(1.0, 0.72, 0.38), mix(u_cool, u_hot, up), step(0.6, hash(vec2(n, 8.0))));
      c = u_deep * 0.10 + 0.006 + glow(p) * 0.05 * smoothstep(0.35, 0.0, tall - p.y);
      c += tint * on * step(0.22, q.x) * step(q.x, 0.80) * step(0.25, q.y) * step(q.y, 0.78) * mix(0.16, 0.34, k);
    }
  }
  return c;
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  float d = ${SHORE.toFixed(2)} - p.y;
  vec3 c;
  if (d < 0.0) c = sky(p);
  else {
    float far = 1.0 / (0.35 + d);
    float wave = (vnoise(vec2(p.x * 1.3 * far + u_time * 0.4, d * 9.0 * far + u_time * 1.4)) - 0.5);
    vec2 q = vec2(p.x + wave * (0.10 + 0.32 * d), ${SHORE.toFixed(2)} + d * 1.05 + abs(wave) * 0.35 * d);
    c = sky(q) * mix(0.5, 0.16, smoothstep(0.0, 3.0, d)) + u_deep * 0.05;
    c += glow(q) * 0.11 * smoothstep(0.62, 0.9, vnoise(vec2(p.x * 2.6 * far, d * 26.0 * far - u_time * 2.2)));
    c += vec3(1.0, 0.8, 0.5) * 0.20 * exp(-d * 26.0);
  }
  o = vec4(c, 1.0);
}`;

export const boom = {
  id: "boom",
  name: "Pháo hoa",
  tags: ["quiet", "remix", "teen", "photo"],
  pace: [8, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup(song) {
    const { gpu, fonts: [bold], pulse } = song;
    const base = basics(song);
    // Trống dồn dập thì chỉ bắn những cú cách nhau đủ xa
    const shots = [];
    for (const hit of base.hits) if (hit.t - (shots.at(-1)?.t ?? -9) > 0.42) shots.push(hit);

    return {
      ...base, bold, shots, back: gpu.backdrop(BACK), inks: [base.hot, base.cool, scale3(base.gold, 1.1), mix3(base.hot, base.gold, 0.5), mix3(base.cool, [1, 1, 1], 0.35)],
      lit: new Float32Array(LIVE * 3), tone: new Float32Array(LIVE * 3),
      say: createCaption(bold, song, { width: 7.9, size: 0.92, gap: 0.27, lead: 1.3, most: 3, tall: 3.2 }), sparks: new Batch(4096), rim: new Batch(256), text: new Batch(512),
    };
  },

  slide: (s, t, open, pulse) => shove(t, open, pulse),

  /** Các chùm pháo đang cháy ở giây t. */
  live(s, t, each) {
    for (let i = lastBefore(s.shots, t + RISE), n = 0; i >= 0 && n < LIVE; i--) {
      const age = t - s.shots[i].t;
      if (age > LIFE) break;
      const wide = i % 2 ? 1 : -1;
      each({ i, n: n++, age, x: wide * mix(0.5, 3.0, dice(i, 1)), y: mix(4.4, 6.6, dice(i, 2)), big: mix(2.3, 3.7, dice(i, 3)) * (0.75 + 0.35 * s.shots[i].power), ink: s.inks[Math.floor(dice(i, 4) * s.inks.length)], kind: Math.floor(dice(i, 5) * 3) });
    }
  },

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 8);
    const white = [1, 1, 1];
    const [sparks, rim, text] = [s.sparks, s.rim, s.text].map((b) => b.clear());
    const dot = (x, y, size, color, alpha) => {
      shape2(sparks, turn2(1, 1, 0, x, y), size, size, { color, alpha, kind: KIND.dot, add: 1 });
      if (y > SHORE) shape2(sparks, turn2(1, 1, 0, x + 0.12 * Math.sin(y * 5 + t * 4), 2 * SHORE - y), size * 1.1, size * 2.6, { color, alpha: alpha * 0.2, kind: KIND.dot, add: 1 });
    };
    this.live(s, t, ({ i, age, x, y, big, ink, kind }) => {
      if (age < 0) {
        const go = 1 + age / RISE;
        for (let k = 0; k < 7; k++) { const g = go - k * 0.035; if (g > 0) dot(x + 0.06 * Math.sin(g * 40), mix(SHORE + 0.5, y, ease.out(g)), 0.24 * (1 - k * 0.1), scale3(mix3(s.gold, white, 0.4), 1.6), (1 - k / 7) * 0.9); }
        return;
      }
      const fade = clamp(1 - age / LIFE) ** 1.3;
      if (age < 0.2) dot(x, y, 4.6 * (1 - age * 3), scale3(mix3(ink, white, 0.6), 2), (1 - age / 0.2) * 0.8);
      const count = kind === 2 ? 60 : 84;
      const trail = kind === 1 ? 0.34 : 0.17;
      const at = (k, g) => {
        const a = (k / count) * 6.283 * (kind === 2 ? 2 : 1) + dice(i, k) * 0.1;
        // Cầu tròn nhìn ngang thì tia nào chĩa về phía mình sẽ ngắn; pháo trái tim: bán kính theo hình tim
        const reach = kind === 2 ? (0.62 - 0.26 * (k >= count / 2)) * (1.35 - 0.75 * Math.sin(a) + (Math.sin(a) * Math.sqrt(Math.abs(Math.cos(a)))) / (Math.sin(a) + 1.5)) : Math.sqrt(1 - dice(i, k, 2) ** 2 * 0.96);
        const far = big * reach * (1 - Math.exp(-Math.max(0, g) * 3.2));
        return [x + Math.cos(a) * far, y + Math.sin(a) * far - (kind === 1 ? 1.1 : 0.7) * g * g];
      };
      for (let k = 0; k < count; k++) {
        const [hx, hy] = at(k, age);
        const [bx, by] = at(k, age - trail * Math.min(1, age * 4));
        const long = Math.hypot(hx - bx, hy - by) + 0.02;
        const twinkle = age > 0.9 ? 0.25 + 0.75 * (dice(k, Math.floor(t * 20)) > 0.5) : 1;
        const hue = mix3(mix3(ink, white, clamp(0.85 - age * 2.4)), s.gold, kind === 1 ? clamp(age * 1.2) : clamp(age - 1));
        const alpha = fade * twinkle;
        shape2(sparks, turn2(1, 1, Math.atan2(hy - by, hx - bx), (hx + bx) / 2, (hy + by) / 2), long, 0.05, { color: scale3(hue, 2.6), alpha: alpha * 0.8, line: 0.025, soft: 0.02, add: 1 });
        dot(hx, hy, k % 3 ? 0.17 : 0.27, scale3(mix3(hue, white, 0.35), 3), alpha);
      }
    });
    // Ảnh giữa trời, viền là đàn drone nối đuôi nhau
    const open = ease.back((t - s.from) / 0.9);
    const [w, h] = [3.5 * open * (1 + kick * 0.03), 4 * open * (1 + kick * 0.03)];
    const [mx, my] = [0.08 * sway(t * 0.6, 1), 0.95 + 0.1 * sway(t * 0.7, 2)];
    const round = 0.75;
    const [a, b] = [w / 2 + 0.24, h / 2 + 0.24];
    const loop = 4 * (a + b);
    for (let k = 0; k < 56; k++) {
      let d = ((k / 56 + t * 0.018) % 1) * loop;
      let at;
      if (d < 2 * a) at = [-a + d, b];
      else if ((d -= 2 * a) < 2 * b) at = [a, b - d];
      else if ((d -= 2 * b) < 2 * a) at = [a - d, -b];
      else at = [-a, -b + d - 2 * a];
      // Góc bo tròn: kéo điểm vào cung tròn
      const [cx, cy] = [Math.max(Math.abs(at[0]) - a + round, 0), Math.max(Math.abs(at[1]) - b + round, 0)];
      if (cx > 0 && cy > 0) { const far = round / Math.hypot(cx, cy); at = [Math.sign(at[0]) * (a - round + cx * far), Math.sign(at[1]) * (b - round + cy * far)]; }
      const lit = 0.55 + 0.45 * Math.sin(t * 5 - k * 0.55) + kick * 0.5;
      shape2(rim, turn2(1, 1, 0, mx + at[0], my + at[1]), 0.36, 0.36, { color: scale3(k % 2 ? mix3(s.hot, white, 0.3) : mix3(s.cool, white, 0.3), 1.7), alpha: clamp(lit), kind: KIND.dot });
      shape2(rim, turn2(1, 1, 0, mx + at[0], my + at[1]), 0.085, 0.085, { color: [1.5, 1.5, 1.5], alpha: clamp(lit), line: 0.04 });
    }
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -5.05), { color: white, hot: scale3(mix3(s.gold, white, 0.25), 1.2), shades: [{ color: [0, 0, 0], alpha: 0.7, soft: 0.13, grow: 0.06 }], pop: 0.22 });
    const B = s.bold.texture;
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: sparks, atlas: B }, ...photoLayers(s, s.photo, B, turn2(1, 1, 0.012 * sway(t, 5), mx, my), w, h, { line: round * 0.8 }), { batch: rim, atlas: B }, { batch: text, atlas: B }] };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "boom" });
    s.lit.fill(0);
    this.live(s, t, ({ n, age, x, y, ink }) => {
      s.lit.set([x, y, age < 0 ? 0 : 3.4 * Math.exp(-age * 2.2)], n * 3);
      s.tone.set(ink, n * 3);
    });
    return { prog: s.back, values: { ...shared(s, t, pulse), u_lit: s.lit, u_tone: s.tone } };
  },

  post: (s, t, pulse) => punch(pulse, t, { glow: 0.65, split: 0, vig: 0.35 }),
};
