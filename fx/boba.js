// Mẫu "Trà sữa": ly trà sữa đường đen, trân châu nảy tưng tưng theo bass, ảnh dán trên thành ly.

import { barAt } from "./bars.js";
import { photoAt } from "./deck.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, join2, mix, mix3, shape2, spin, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, photoLayers, punch, shared, shove, writeCaption } from "./mv.js";
import { createStickers } from "./stickers.js";

const REEL = ["phuong", "troi", "bien", "thanhpho"];
const [FOOT, TOP] = [-3.55, 3.75];
const PEARLS = 46;

const BACK = `${HEAD}uniform vec4 u_cup; uniform float u_slosh;
const float FOOT = ${FOOT.toFixed(2)}, TOP = ${TOP.toFixed(2)};
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  // Nền kẹo: chấm bi chéo, mặt bàn phía dưới
  vec3 soft = mix(u_hot, vec3(1.0), 0.62), pale = mix(u_cool, vec3(1.0), 0.70);
  vec3 c = mix(soft, pale, smoothstep(-6.0, 7.5, p.y + p.x * 0.35));
  vec2 g = spin(0.7854) * p * 0.95 + vec2(0.0, u_time * 0.10), f = fract(g) - 0.5; float n = hash(floor(g));
  c = mix(c, vec3(1.0), smoothstep(0.03, 0.0, length(f) - (0.10 + 0.11 * bar(n) + 0.03 * u_kick)) * 0.55);
  c = mix(c, vec3(1.0), 0.45 * exp(-dot(p - vec2(0.0, 0.8), p - vec2(0.0, 0.8)) * 0.035));
  float desk = smoothstep(-3.55, -3.75, p.y); c = mix(c, mix(u_hot, vec3(1.0), 0.42) * 0.92, desk);
  c *= 1.0 - 0.34 * exp(-pow(p.x * 0.42, 2.0) - pow((p.y + 3.85) * 2.1, 2.0));
  // Cả ly co giãn theo trống, chân đứng yên
  vec2 q = vec2((p.x - (p.y - FOOT) * u_cup.z) / u_cup.x, FOOT + (p.y - FOOT) / u_cup.y);
  float up = (q.y - FOOT) / (TOP - FOOT), half_ = mix(1.62, 2.28, up), side = half_ - abs(q.x);
  float x = q.x / half_;
  // Ống hút cắm chéo, sọc xoắn
  vec2 s = spin(0.13) * (q - vec2(0.72, 5.2)); float tube = 0.30 - abs(s.x);
  if (tube > 0.0 && s.y > -2.4 && s.y < 2.55) { vec3 t = mix(u_hot, vec3(1.0), step(0.5, fract(s.y * 0.75 + s.x * 0.9)) * 0.92); c = t * (0.72 + 0.38 * smoothstep(-0.3, 0.05, s.x) - 0.35 * smoothstep(0.05, 0.3, s.x)) + vec3(0.25) * smoothstep(0.05, 0.0, abs(s.x + 0.10)); }
  // Nắp vòm nhựa trong
  float dome = length(vec2(q.x / 2.12, (q.y - TOP) / 1.62));
  if (q.y > TOP && dome < 1.0) { c = mix(c, vec3(1.0), 0.16 + 0.55 * smoothstep(0.90, 1.0, dome)); c += vec3(0.5) * smoothstep(0.10, 0.0, abs(length(vec2((q.x + 0.1) / 1.75, (q.y - TOP) / 1.3)) - 0.92)) * smoothstep(-0.4, -1.3, q.x) * 0.8; }
  if (up > 0.0 && up < 1.0 && side > 0.0) {
    float level = 2.75 + 0.10 * sin(q.x * 2.6 + u_time * 6.0) * u_slosh + 0.22 * q.x * sin(u_time * 5.0) * u_slosh;
    vec3 cup = mix(c, vec3(1.0), 0.28);
    if (q.y < level) {
      // Trà sữa: đường đen chảy vằn vện bên thành ly
      float flow = fbm(vec2(q.x * 1.25 + 0.35 * sin(q.y * 0.9), q.y * 0.42 + u_time * 0.10) + 0.55 * fbm(vec2(q.x * 0.9, q.y * 0.5 - u_time * 0.05)));
      vec3 milk = mix(vec3(0.80, 0.56, 0.36), vec3(0.93, 0.79, 0.62), smoothstep(-3.0, 2.8, q.y));
      vec3 syrup = vec3(0.20, 0.065, 0.02);
      float stripe = smoothstep(0.46, 0.60, flow) * smoothstep(3.4, -1.6, q.y + 0.8 * flow);
      cup = mix(milk, syrup, stripe * 0.85);
      cup = mix(cup, vec3(0.30, 0.12, 0.045), smoothstep(-1.4, -3.4, q.y) * 0.55);
      cup += vec3(0.16) * smoothstep(0.14, 0.0, level - q.y);
      // Đá viên lơ lửng gần mặt
      for (float k = 0.0; k < 5.0; k++) { vec2 e = spin(0.5 * sin(u_time * 0.8 + k * 2.0) + k) * (q - vec2(-1.35 + 0.68 * k, 2.25 + 0.16 * sin(u_time * 2.2 + k * 1.7) + 0.2 * u_kick * mod(k, 2.0))); float d = slab(e, vec2(0.36), 0.10); cup = mix(cup, mix(cup, vec3(1.0), 0.45 + 0.4 * smoothstep(-0.12, -0.02, d)), smoothstep(0.01, -0.02, d)); }
    }
    // Thành ly cong: mép tối dần, vệt sáng dọc
    cup *= mix(0.72, 1.0, smoothstep(1.0, 0.72, abs(x)));
    cup += vec3(0.42) * smoothstep(0.055, 0.0, abs(x + 0.80)) * smoothstep(0.02, 0.12, up) * smoothstep(0.98, 0.9, up);
    cup += vec3(0.20) * smoothstep(0.03, 0.0, abs(x + 0.69)) * smoothstep(0.3, 0.4, up) + vec3(0.18) * smoothstep(0.05, 0.0, abs(x - 0.86));
    vec2 w = vec2(x * 7.0, q.y * 2.6), wi = floor(w); float h = hash(wi); // giọt nước đọng
    if (h > 0.62) { float d = length((fract(w) - 0.5 - 0.25 * (vec2(hash(wi + 3.0), hash(wi + 5.0)) - 0.5)) * vec2(0.75, 1.0)) - 0.16 * h; cup += (vec3(0.35) * smoothstep(0.0, -0.10, d + 0.05 * (fract(w).y - 0.5)) - vec3(0.10) * smoothstep(0.03, 0.0, abs(d))) * 0.7; }
    c = mix(c, cup, smoothstep(0.0, 0.03, side));
  }
  float lip = slab(q - vec2(0.0, TOP), vec2(2.42, 0.15), 0.14); c = mix(c, mix(vec3(1.0), u_hot, 0.10) * (0.90 + 0.14 * smoothstep(-0.15, 0.15, q.y - TOP)), smoothstep(0.02, -0.01, lip));
  o = vec4(c, 1.0);
}`;

export const boba = {
  id: "boba",
  name: "Trà sữa",
  tags: ["quiet", "teen", "remix", "photo"],
  guard: 0, // chữ đã có viền nâu dày trên nền kem, thêm quầng tối chỉ làm bẩn
  pace: [8, 4],
  fonts: ['800 {}px "Baloo 2", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    // Trân châu xếp lớp dưới đáy ly
    const pile = Array.from({ length: PEARLS }, (_, k) => {
      const row = Math.floor(k / 8);
      return { x: ((k % 8) - 3.5) * 0.385 + (row % 2) * 0.19 - 0.1 + spin(k, 1) * 0.05, y: FOOT + 0.32 + row * 0.33 + spin(k, 2) * 0.04, row, size: mix(0.38, 0.45, dice(k, 3)) };
    });
    return { ...basics(song), bold, pile, back: gpu.backdrop(BACK), stickers: createStickers(gpu, ["puff", "star", "bow", "spark"]), say: createCaption(bold, song, { width: 7.8, size: 1.2, gap: 0.24, lead: 1.06, most: 3, tall: 3.2 }), pearls: new Batch(256), card: new Batch(16), cute: new Batch(32), text: new Batch(512) };
  },

  slide: (s, t, open, pulse) => 0.004 + Math.abs(pulse.kick(t + open, 6) - pulse.kick(t, 6)) * 0.06,
  /** Ly đang giãn chừng nào: ngang, dọc, nghiêng. */
  cup(s, t, pulse) {
    const kick = pulse.kick(t, 9);
    const drop = ease.back((t - s.from) / 0.6);
    return [1 + 0.055 * kick, mix(0.6, 1, drop) * (1 - 0.05 * kick), 0.035 * Math.sin(t * 2.2) * (0.4 + pulse.heat(t))];
  },

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 9);
    const [pearls, card, cute, text] = [s.pearls, s.card, s.cute, s.text].map((b) => b.clear());
    const [wide, tall, lean] = this.cup(s, t, pulse);
    const bars = pulse.bars(t);
    const on = (x, y) => { const up = (y - FOOT) * tall; return [x * wide + up * lean, FOOT + up]; };
    const pearl = (x, y, size) => {
      const at = on(x, y);
      shape2(pearls, turn2(1, 1, 0, ...at), size, size, { color: [0.022, 0.009, 0.005], line: size / 2, soft: 0.01 });
      shape2(pearls, turn2(1, 1, 0, at[0], at[1] - size * 0.07), size * 0.72, size * 0.62, { color: [0.075, 0.03, 0.014], line: size * 0.31, soft: size * 0.2 });
      shape2(pearls, turn2(1, 1, 0.6, at[0] - size * 0.16, at[1] + size * 0.2), size * 0.26, size * 0.13, { color: [1, 0.95, 0.9], alpha: 0.85, line: size * 0.06, soft: 0.01 });
    };
    // Hạt càng ở trên càng nảy cao, mỗi hạt nghe một dải âm
    for (const [k, b] of s.pile.entries()) {
      const push = pulse.kick(Math.max(0, t - 0.012 * b.row - 0.03 * dice(k, 5)), 5.5);
      const hop = push * (0.25 + 0.42 * b.row) * mix(0.4, 1.25, dice(k, 6)) + barAt(bars, dice(k, 7) * 0.6) * 0.22 * b.row;
      const half = mix(1.62, 2.28, (b.y + hop - FOOT) / (TOP - FOOT)) - 0.3;
      pearl(clamp(b.x + 0.1 * sway(t * 2, k) * b.row * 0.4, -half, half), Math.min(b.y + hop, 2.35), b.size);
    }
    // Mỗi phách hút lên một hạt
    const { i, age } = pulse.beat(t);
    for (const back of [0, 1]) {
      const go = clamp((age + back * 0.45) / 0.9);
      if (go < 1 && i > back) { const y = mix(2.9, 7.6, go); pearl(0.72 + (y - 5.2) * 0.131, y, 0.4); }
    }
    // Nhãn dán có ảnh
    const m = join2(turn2(wide, tall, lean * -1, ...on(0, 0.55)), turn2(1, 1, 0.05 * Math.sin(t * 1.3)));
    shape2(card, join2(m, turn2(1, 1, 0, 0.05, -0.09)), 3.05, 3.05, { color: [0.2, 0.08, 0.05], alpha: 0.35, line: 0.75, soft: 0.16 });
    shape2(card, m, 3.05, 3.05, { color: [1, 1, 1], line: 0.75 });
    const cells = s.stickers.cells;
    cute.sticker(join2(m, turn2(1, 1, -0.25 + 0.1 * Math.sin(t * 3), -1.42, 1.35)), 1.25 + kick * 0.2, 1.25 + kick * 0.2, cells.bow);
    cute.sticker(join2(m, turn2(1, 1, 0.3 * Math.sin(t * 2.2), 1.45, -1.3)), 0.95 + kick * 0.3, 0.95 + kick * 0.3, cells.puff);
    for (const [k, [x, y]] of [[-3.6, 5.6], [3.5, 3.0], [-3.5, -0.6], [3.55, -1.9], [-2.7, 7.0]].entries()) { const size = 0.85 + 0.4 * pulse.kick(Math.max(0, t - 0.05 * k), 7); cute.sticker(turn2(1, 1, 0.3 * Math.sin(t * 1.7 + k * 2), x + 0.12 * sway(t, k), y + 0.2 * sway(t * 1.2, k + 9)), size, size, k % 2 ? cells.puff : cells.star); }
    const brown = [0.16, 0.05, 0.018];
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -5.85), { color: [1, 1, 1], hot: mix3([1, 1, 1], s.gold, 0.9), shades: [{ color: brown, grow: 0.12, soft: 0.012, y: -0.07 }, { color: brown, grow: 0.12, soft: 0.012 }], pop: 0.35, rise: 0.45 });
    const B = s.bold.texture;
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: pearls, atlas: B }, { batch: card, atlas: B }, ...photoLayers(s, s.photo, B, m, 2.75, 2.75, { line: 0.62 }), { batch: cute, atlas: B, fill: s.stickers.tex }, { batch: text, atlas: B }],
    };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "boba" });
    return { prog: s.back, values: { ...shared(s, t, pulse), u_cup: [...this.cup(s, t, pulse), 0], u_slosh: 0.35 + 0.65 * pulse.heat(t) + 0.6 * pulse.kick(t, 4) } };
  },

  post: (s, t, pulse) => punch(pulse, t, { tone: 0, glow: 0.08, cut: 1.6, vig: 0.14, split: 0, sat: 1.12, grain: 0.012, light: 1 + Math.exp(-pulse.bung(t) * 4) * 0.25 }),
};
