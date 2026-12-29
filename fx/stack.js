// Mẫu "Dàn loa bass": bức tường loa, màng loa đập đúng tiếng trống, vành đèn đổi màu, ảnh nằm giữa củ loa to nhất.

import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { barAt } from "./bars.js";
import { FLAT_LENS, clamp, ease, flat, mix, mix3, scale3, shape2, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, photoLayers, punch, shared, shove, writeCaption } from "./mv.js";

const REEL = ["thanhpho", "cotden", "phuong", "trang"];
const [BIG, MID, CAP] = [3.35, 1.55, 1.42];

const BACK = `${HEAD}uniform float u_push, u_low, u_high; uniform vec4 u_ring[3];
/** Một củ loa: R là bán kính ngoài, push là màng đang nhô ra chừng nào. */
vec3 speaker(vec2 p, float R, float push, float cap, vec3 lamp, float lit, vec3 c) {
  float r = length(p), a = atan(p.y, p.x);
  if (r > R * 1.32) return c;
  c *= mix(0.2, 1.0, smoothstep(R * 0.98, R * 1.25, r));
  if (r > R) { c += lamp * lit * 0.34 * exp(-(r - R) * 5.0 / R) * smoothstep(1.32, 1.12, r / R); return c; }
  vec3 L = normalize(vec3(-0.45, 0.75, 0.7));
  float k = r / R;
  if (k > 0.90) { // vành thép có ốc
    float t = (k - 0.95) / 0.05; vec3 n = normalize(vec3(p / r * t * 0.9, 1.0));
    c = vec3(0.055) + vec3(0.42) * pow(max(dot(n, L), 0.0), 9.0) + vec3(0.02) * vnoise(vec2(a * 60.0, 1.0));
    float b = abs(fract(a / (2.0 * PI) * 8.0) - 0.5) / 8.0 * 2.0 * PI * r; float screw = length(vec2(b, r - R * 0.95));
    c = mix(vec3(0.16) * (0.6 + 0.6 * step(0.0, p.y)), c, smoothstep(R * 0.022, R * 0.030, screw));
  } else if (k > 0.855) { // vành đèn
    float run = 0.55 + 0.45 * sin(a * 3.0 - u_time * 3.0); float w = 1.0 - abs((k - 0.877) / 0.022);
    c = lamp * (0.10 + 1.9 * lit * run) * smoothstep(0.0, 0.5, w) + vec3(0.01);
  } else if (k > 0.66) { // viền cao su phồng theo màng
    float t = (k - 0.757) / 0.10; vec3 n = normalize(vec3(p / r * t * (1.1 + push), 0.75));
    c = vec3(0.016) + vec3(0.13) * pow(max(dot(n, L), 0.0), 6.0) + lamp * lit * 0.12 * smoothstep(0.70, 0.86, k);
  } else { // màng giấy lõm, nhô ra khi bass đập
    float deep = mix(1.05, 0.15, push); vec3 n = normalize(vec3(-p / r * deep, 1.0));
    float rib = 0.5 + 0.5 * sin(k * 95.0 - push * 7.0);
    c = vec3(0.022) * (0.35 + 1.3 * rib) + vec3(0.13) * (0.7 + 0.5 * rib) * pow(max(dot(n, L), 0.0), 3.5) * (0.75 + 0.25 * vnoise(vec2(a * 40.0, k * 9.0)));
    c += lamp * lit * 0.34 * smoothstep(0.30, 0.68, k) * (0.4 + push) * (0.6 + 0.5 * rib);
    c *= mix(0.35, 1.0, smoothstep(cap / R * 0.95, cap / R * 1.5, k)) ;
    if (r < cap) { vec3 d = normalize(vec3(p / cap * 0.85, 0.7)); c = vec3(0.022) + vec3(0.5) * pow(max(dot(d, L), 0.0), 16.0) + lamp * 0.06 * lit; }
  }
  return c;
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  // Thùng loa sơn sần, mép kim loại
  vec3 c = vec3(0.021) + 0.014 * vnoise(p * 60.0) + 0.010 * vnoise(p * 23.0);
  float seam = min(abs(p.y + 2.42), min(abs(p.y - 5.52), abs(p.y + 6.9)));
  c *= mix(0.15, 1.0, smoothstep(0.02, 0.07, seam)); c += vec3(0.05) * smoothstep(0.05, 0.0, abs(seam - 0.09));
  vec3 A = mix(u_hot, u_cool, 0.5 + 0.5 * sin(u_time * 0.7)), B = mix(u_cool, u_hot, 0.5 + 0.5 * sin(u_time * 0.7));
  c += A * 0.05 * exp(-length(p - vec2(0.0, ${MID.toFixed(2)})) * 0.35) * (0.4 + 2.0 * u_kick);
  for (float s = -1.0; s < 2.0; s += 2.0) {
    c = speaker(p - vec2(s * 2.35, 6.85), 1.02, u_high, 0.34, B, 0.25 + 0.9 * u_high, c);
    c = speaker(p - vec2(s * 2.85, -7.7), 1.35, u_low, 0.45, B, 0.25 + 0.9 * u_low, c);
  }
  { // Loa kèn ở giữa phía trên
    vec2 q = p - vec2(0.0, 6.85); float h = slab(q, vec2(1.05, 0.62), 0.12), in_ = slab(q, vec2(0.92, 0.5), 0.1);
    c = mix(vec3(0.06) + 0.10 * smoothstep(-0.2, 0.62, q.y), c, smoothstep(-0.01, 0.02, h));
    vec3 horn = vec3(0.10) * smoothstep(0.0, 0.9, length(q * vec2(0.9, 1.5))) + A * 0.5 * u_high * exp(-length(q) * 3.0); c = mix(horn, c, smoothstep(-0.02, 0.01, in_));
  }
  c = speaker(p - vec2(0.0, ${MID.toFixed(2)}), ${BIG.toFixed(2)}, u_push, u_ring[0].x, A, 0.30 + 1.0 * u_push, c);
  // Không khí bị nén thành vòng lan ra
  for (int i = 0; i < 3; i++) { float d = length(p - vec2(0.0, ${MID.toFixed(2)})) - u_ring[i].y; c += A * u_ring[i].z * 0.10 * exp(-d * d * 14.0); }
  // Bảng đèn cho lời hát nằm giữa hai thùng loa
  float panel = slab(p - vec2(0.0, -4.65), vec2(4.15, 1.95), 0.18);
  if (panel < 0.12) {
    vec2 g = fract(p * 13.0) - 0.5; float mesh = smoothstep(0.42, 0.30, length(g));
    c = panel < 0.0 ? vec3(0.004) + mesh * (vec3(0.014) + mix(A, B, v_uv.x) * 0.07 * (0.4 + 1.2 * u_kick)) : vec3(0.07) + vec3(0.25) * smoothstep(0.0, 0.10, panel) * step(-4.65, p.y);
  }
  o = vec4(c, 1.0);
}`;

export const stack = {
  id: "stack",
  name: "Dàn loa bass",
  tags: ["quiet", "remix", "3d", "photo"],
  pace: [8, 4],
  fonts: ['800 {}px "Saira Condensed", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return { ...basics(song), bold, back: gpu.backdrop(BACK), rings: new Float32Array(12), say: createCaption(bold, song, { upper: true, width: 7.6, size: 1.45, gap: 0.22, lead: 1.1, most: 2, tall: 3.2 }), over: new Batch(256), text: new Batch(512) };
  },

  slide: (s, t, open, pulse) => shove(t, open, pulse, 0.03),
  cap: (s, t, pulse) => CAP * mix(0.4, 1, ease.back((t - s.from) / 0.7)) * (1 + 0.17 * pulse.kick(t, 9)),

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 9);
    const white = [1, 1, 1];
    const [over, text] = [s.over, s.text].map((b) => b.clear());
    const r = this.cap(s, t, pulse);
    // Màng loa nhô về phía người xem: bóng đổ dưới ảnh lệch xuống theo
    const drop = 0.05 + 0.22 * kick;
    const under = (s.under ??= new Batch(8)).clear();
    shape2(under, turn2(1, 1, 0, 0.1 * kick, MID - drop), r * 2.5, r * 2.5, { color: [0, 0, 0], alpha: 0.75, line: r * 1.25, soft: 0.45 });
    over.push([0, MID, 0], [1, 0, 0], [0, 1, 0], { box: [-r - 0.06, -r - 0.06, r + 0.06, r + 0.06], color: scale3(mix3(s.hot, white, 0.5), 0.8 + kick * 1.6), line: 0.09, kind: KIND.ring });
    shape2(over, turn2(1, 1, 0.6, -r * 0.42, MID + r * 0.5), r * 0.75, r * 0.3, { color: white, alpha: 0.16, line: r * 0.15, soft: 0.12 });
    // Hàng đèn mức âm dọc hai bên bảng chữ
    const bars = pulse.bars(t);
    for (const side of [-1, 1]) for (let k = 0; k < 12; k++) {
      const lit = clamp((barAt(bars, side < 0 ? 0.04 : 0.3) * 12.5 - k) * 1.5) * 0.92 + 0.08;
      shape2(over, turn2(1, 1, 0, side * 3.93, -6.35 + k * 0.31), 0.2, 0.2, { color: scale3(k > 9 ? [1, 0.04, 0.03] : k > 6 ? [1, 0.55, 0.03] : mix3(s.cool, [0.1, 1, 0.3], 0.3), 0.15 + 1.5 * lit), line: 0.05 });
    }
    writeCaption(text, s.say.at(t, s.from), t, turn2(0.94, 0.94, 0, 0, -4.65), { color: white, hot: scale3(mix3(s.cool, white, 0.25), 1.35), shades: [{ color: mix3(s.hot, s.cool, 0.4), alpha: 0.45 + 0.45 * kick, soft: 0.14, grow: 0.05 }], pop: 0.2 });
    const B = s.bold.texture;
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: under, atlas: B }, ...photoLayers(s, s.photo, B, turn2(1, 1, 0, 0, MID), r * 2, r * 2, { line: r, zoom: 1.04 }), { batch: over, atlas: B }, { batch: text, atlas: B }] };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "stack" });
    const bars = pulse.bars(t);
    s.rings.fill(0);
    s.rings[0] = this.cap(s, t, pulse);
    let k = 0;
    for (let i = s.hits.length - 1; i >= 0 && k < 3; i--) {
      const age = t - s.hits[i].t;
      if (age < 0) continue;
      if (age > 0.7) break;
      s.rings.set([BIG + age * 11, s.hits[i].power * Math.exp(-age * 5)], k++ * 4 + 1);
    }
    return { prog: s.back, values: { ...shared(s, t, pulse, { fall: 9 }), u_push: clamp(pulse.kick(t, 9)), u_low: clamp(barAt(bars, 0.12)), u_high: clamp(barAt(bars, 0.7) * 1.3), u_ring: s.rings } };
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 14);
    return punch(pulse, t, { shift: [0.004 * Math.sin(t * 97) * kick, 0.004 * Math.cos(t * 83) * kick], glow: 0.55, tone: 0.35, cut: 0.95 });
  },
};
