// Mẫu "Đu quay": vòng đu quay đêm hội chợ, mỗi cabin một ảnh, dây đèn trên nan hoa sáng dần theo tiếng bass.

import { Batch, KIND } from "./gpu.js";
import { barAt } from "./bars.js";
import { crop } from "./footage.js";
import { FLAT_LENS, clamp, ease, flat, mix, mix3, scale3, shape2, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, punch, shared, shove, writeCaption } from "./mv.js";

const REEL = ["troi", "phuong", "thanhpho", "bien"];
const [CABINS, KINDS, R, MID] = [8, 4, 3.05, 1.75];

const BACK = `${HEAD}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  // Trời vừa tắt nắng
  vec3 c = mix(mix(u_hot, u_gold, 0.35) * 0.42, u_hot * 0.12 + u_deep * 0.35, smoothstep(-3.6, 1.5, p.y));
  c = mix(c, u_deep * 0.30 + u_cool * 0.012, smoothstep(0.0, 7.0, p.y));
  float cloud = fbm(vec2(p.x * 0.35 + u_time * 0.02, p.y * 1.1)); c += mix(u_hot, u_gold, 0.3) * 0.22 * smoothstep(0.45, 0.8, cloud) * smoothstep(6.0, -3.0, p.y);
  vec2 g = p * 4.5; float h = hash(floor(g)); c += step(0.975, h) * smoothstep(0.22, 0.0, length(fract(g) - 0.5)) * (0.55 + 0.45 * sin(u_time * 4.0 * h + h * 70.0)) * smoothstep(0.0, 5.0, p.y);
  c += mix(u_hot, u_gold, 0.5) * 0.22 * exp(-abs(length(p - vec2(0.0, ${MID.toFixed(2)})) - ${R.toFixed(2)}) * 1.1) * (0.35 + 0.9 * u_kick);
  // Hội chợ phía dưới: mái lều sọc, dây đèn, đốm sáng nhoè
  float y = p.y + 3.55;
  for (float k = 0.0; k < 3.0; k++) {
    float w = 2.3 - 0.45 * k, x = p.x / w + 0.37 * k + 0.5, n = floor(x), f = fract(x) - 0.5;
    float roof = 0.35 + 0.5 * hash(vec2(n, k)) - 0.42 * k * 0.8, top = roof + 0.75 * (0.5 - abs(f)) * 1.3;
    if (y < top && y > roof - 0.12 - 0.05 * abs(sin(f * 31.4))) c = mix(mix(u_hot, u_cool, step(0.5, hash(vec2(n, 4.0 + k)))) * 0.55, vec3(0.75), step(0.5, fract(f * 5.0))) * (0.28 + 0.30 * u_kick + 0.12 * k);
    else if (y <= roof - 0.1) c = u_deep * 0.10 + mix(u_gold, vec3(1.0, 0.7, 0.4), 0.5) * 0.35 * exp(-abs(y - roof + 0.35) * 3.0) * (0.6 + 0.4 * hash(vec2(n, 9.0)));
  }
  float d = max(0.0, -y + 0.15);
  if (d > 0.0) c = mix(c, u_deep * 0.12 + u_hot * 0.04, smoothstep(0.0, 0.8, d));
  for (float k = 0.0; k < 14.0; k++) { vec2 q = vec2((hash(vec2(k, 1.0)) - 0.5) * 10.0, -4.0 - 3.6 * hash(vec2(k, 2.0))); float r = 0.25 + 0.5 * hash(vec2(k, 3.0)); float l = length(p - q); c += mix(u_hot, mix(u_gold, u_cool, hash(vec2(k, 6.0))), hash(vec2(k, 5.0))) * smoothstep(r, r * 0.86, l) * (0.05 + 0.10 * bar(hash(vec2(k, 4.0)))); }
  o = vec4(c, 1.0);
}`;

export const wheel = {
  id: "wheel",
  name: "Đu quay",
  tags: ["quiet", "teen", "chill", "photo"],
  pace: [8, 4],
  fonts: ['800 {}px "Baloo 2", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return {
      ...basics(song), bold, back: gpu.backdrop(BACK), say: createCaption(bold, song, { width: 7.7, size: 1.12, gap: 0.24, lead: 1.12, most: 3, tall: 3.4 }),
      frame: new Batch(256), bulbs: new Batch(1024), shells: new Batch(64), rides: Array.from({ length: KINDS }, () => new Batch(8)), rims: new Batch(64), text: new Batch(512),
    };
  },

  slide: (s, t, open, pulse) => shove(t, open, pulse, 0.02),
  turn: (s, t) => t * 0.2 + 0.1 * Math.sin(t * 0.5),

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 7);
    const bars = pulse.bars(t);
    const white = [1, 1, 1];
    const [frame, bulbs, shells, rims, text] = [s.frame, s.bulbs, s.shells, s.rims, s.text].map((b) => b.clear());
    s.rides.forEach((b) => b.clear());
    const spin = this.turn(s, t);
    const r = R * mix(0.6, 1, ease.back((t - s.from) / 0.9));
    const steel = mix3(s.deep, white, 0.16);
    const beam = (x0, y0, x1, y1, wide, q) => shape2(frame, turn2(1, 1, Math.atan2(y1 - y0, x1 - x0), (x0 + x1) / 2, (y0 + y1) / 2), Math.hypot(x1 - x0, y1 - y0), wide, { color: steel, line: wide / 2, ...q });
    for (const side of [-1, 1]) { beam(0, MID, side * 1.75, -3.7, 0.2); beam(side * 0.86, -0.95, 0, -0.55, 0.09); beam(side * 1.32, -2.35, 0, -1.6, 0.09); beam(side * 1.32, -2.35, side * -0.43, -0.6 + 0.1, 0.05); }
    for (const [far, wide] of [[r, 0.07], [r - 0.42, 0.045], [r * 0.46, 0.04]]) frame.push([0, MID, 0], [1, 0, 0], [0, 1, 0], { box: [-far, -far, far, far], color: mix3(steel, s.hot, 0.35), line: wide, kind: KIND.ring });
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.283 + spin;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      beam(c * 0.3, MID + d * 0.3, c * r, MID + d * r, 0.035, { color: mix3(steel, s.cool, 0.25) });
      // Bóng đèn dọc nan hoa, bass tới đâu sáng tới đó
      const level = barAt(bars, Math.abs(((k / 8) % 2) - 1) * 0.7) * 1.25 + 0.12;
      for (let j = 0; j < 9; j++) {
        const run = (j + 0.6) / 9;
        const lit = clamp((level - run) * 6) * 0.95 + 0.07;
        const [x, y] = [c * run * r, MID + d * run * r];
        const color = scale3(mix3(mix3(s.gold, s.hot, run), k % 2 ? s.cool : s.hot, run), 1.9);
        shape2(bulbs, turn2(1, 1, 0, x, y), 0.34, 0.34, { color, alpha: lit * 0.8, kind: KIND.dot, add: 1 });
        shape2(bulbs, turn2(1, 1, 0, x, y), 0.075, 0.075, { color: scale3(mix3(color, white, 0.55), 0.4 + lit), line: 0.037 });
      }
    }
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * 6.283 + spin;
      const lit = (k + Math.floor(t * 9)) % 4 < 2 ? 1 : 0.25;
      shape2(bulbs, turn2(1, 1, 0, Math.cos(a) * r, MID + Math.sin(a) * r), 0.3 + 0.12 * kick, 0.3 + 0.12 * kick, { color: scale3(k % 2 ? s.gold : mix3(s.hot, white, 0.3), 1.8), alpha: lit, kind: KIND.dot, add: 1 });
    }
    // Ngôi sao ở trục
    for (let k = 0; k < 8; k++) shape2(bulbs, turn2(1, 1, (k * Math.PI) / 4 + spin * 1.5, 0, MID), 1.1 + kick * 1.2, 0.08, { color: scale3(s.gold, 1.2), line: 0.05, soft: 0.04, alpha: 0.75 });
    shape2(bulbs, turn2(1, 1, 0, 0, MID), 1.4 + kick * 1.4, 1.4 + kick * 1.4, { color: scale3(mix3(s.gold, white, 0.25), 1.2), kind: KIND.dot, add: 1 });
    for (let k = 0; k < CABINS; k++) {
      const a = (k / CABINS) * 6.283 + spin;
      const size = 1.62 * (1 + 0.05 * kick);
      const swing = 0.1 * sway(t * 1.3, k) + 0.07 * kick * (k % 2 ? 1 : -1);
      const [x, y] = [Math.cos(a) * r, MID + Math.sin(a) * r];
      const [dx, dy] = [Math.sin(swing) * 0.72, -Math.cos(swing) * 0.72];
      const m = turn2(1, 1, swing, x + dx, y + dy);
      const ink = k % 2 ? s.hot : s.cool;
      shape2(shells, turn2(1, 1, swing, x + dx / 2, y + dy / 2), 0.07, 0.75, { color: steel });
      shape2(shells, m, size + 0.2, size + 0.2, { color: scale3(mix3(ink, white, 0.12), 0.85), line: (size + 0.2) / 2 });
      s.rides[k % KINDS].photo(m, size, size, crop(s.pics[k % KINDS], 1, { zoom: 1.05 }), { line: size / 2 });
      rims.push([x + dx, y + dy, 0], [1, 0, 0], [0, 1, 0], { box: [-size / 2 - 0.04, -size / 2 - 0.04, size / 2 + 0.04, size / 2 + 0.04], color: scale3(white, 1.05), line: 0.06, kind: KIND.ring });
      shape2(rims, turn2(1, 1, swing, x + dx, y + dy - size / 2 - 0.02), size * 0.62, 0.2, { color: scale3(ink, 1.1), line: 0.1 });
      shape2(rims, turn2(1, 1, 0, x, y), 0.18, 0.18, { color: scale3(s.gold, 1.4), line: 0.09 });
    }
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -5.35), { color: white, hot: scale3(s.gold, 1.15), shades: [{ color: mix3(s.hot, s.deep, 0.55), grow: 0.09, soft: 0.02, y: -0.04 }, { color: [0, 0, 0], alpha: 0.45, soft: 0.14, grow: 0.08, y: -0.1 }], pop: 0.28 });
    const B = s.bold.texture;
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: frame, atlas: B }, { batch: bulbs, atlas: B }, { batch: shells, atlas: B }, ...s.rides.map((batch, k) => ({ batch, atlas: B, fill: s.pics[k].tex })), { batch: rims, atlas: B }, { batch: text, atlas: B }] };
  },

  backdrop(s, t, pulse) {
    s.pics = Array.from({ length: KINDS }, (_, k) => s.film.plate(k, t, { slot: `wheel${k}`, reel: REEL, small: 3 }));
    return { prog: s.back, values: shared(s, t, pulse) };
  },

  post: (s, t, pulse) => punch(pulse, t, { glow: 0.6, vig: 0.4 }),
};
