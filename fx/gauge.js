// Mẫu "Vít ga": mặt đồng hồ xe máy, kim vọt theo tiếng bass, đường đêm vút qua hai bên, ảnh nằm giữa mặt đồng hồ.

import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, mix, mix3, scale3, shape2, stamp, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, photoLayers, punch, shared, writeCaption } from "./mv.js";

const REEL = ["duong", "thanhpho", "cotden", "phuong"];
const [R, MID, CORE] = [3.75, 1.9, 1.5];
const [START, SWEEP] = [3.93, 4.71]; // kim quay từ góc dưới trái, theo chiều đồng hồ

const BACK = `${HEAD}uniform float u_needle, u_road, u_rush, u_on;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0), m = p - vec2(0.0, ${MID.toFixed(2)});
  float r = length(m), a = atan(m.y, m.x);
  // Đường đêm: vệt đèn vút ra từ điểm tụ sau mặt đồng hồ
  vec3 c = u_deep * 0.10;
  for (float k = 0.0; k < 3.0; k++) {
    float n = floor(a * (17.0 + 13.0 * k) / PI), h = hash(vec2(n, k)), z = fract(h * 7.0 + u_road * (0.35 + 0.5 * h));
    float at = pow(z, 2.6) * 13.0, trail = (0.3 + 3.2 * u_rush) * z, f = fract(a * (17.0 + 13.0 * k) / PI) - 0.5;
    float streak = smoothstep(at - trail, at, r) * smoothstep(at + 0.06, at, r) * smoothstep(0.24, 0.05, abs(f)) * step(0.42, h);
    c += mix(mix(u_hot, vec3(1.0, 0.12, 0.05), 0.4), mix(u_gold, vec3(1.0), 0.35), step(0.0, m.x * (h - 0.62))) * streak * z * (0.5 + 0.9 * u_rush);
  }
  c += mix(u_hot, u_cool, 0.5 + 0.5 * m.x / 5.0) * 0.12 * exp(-abs(r - ${R.toFixed(2)}) * 0.6) * (0.4 + 1.2 * u_kick);
  if (r < ${(R + 0.42).toFixed(2)}) {
    float k = (r - ${(R + 0.21).toFixed(2)}) / 0.21; vec2 d = m / max(r, 0.01);
    vec3 ring = vec3(0.035) + vec3(0.55) * pow(max(0.0, dot(normalize(vec3(d * k, 0.8)), normalize(vec3(-0.4, 0.8, 0.5)))), 7.0) + u_hot * 0.05;
    vec2 w = floor(m * 7.0); vec3 face = vec3(0.007) + 0.012 * step(0.5, fract((w.x + w.y) * 0.25)) * (0.6 + 0.4 * fract(m.y * 7.0)); // vân sợi carbon
    face *= 0.6 + 0.8 * smoothstep(-4.0, 4.0, m.y);
    // Góc tính từ vạch số 0, theo chiều kim đồng hồ
    float s = mod(${START.toFixed(3)} - a, 2.0 * PI) / ${SWEEP.toFixed(3)};
    if (s <= 1.003 && r > 2.2) {
      vec3 zone = mix(u_cool, u_hot, smoothstep(0.35, 0.80, s)); if (s > 0.80) zone = mix(u_hot, vec3(1.0, 0.03, 0.02), 0.8);
      float lit = step(s, u_needle) * u_on, band = smoothstep(0.02, 0.0, abs(r - 3.48) - 0.13);
      float seg = step(0.14, fract(s * 60.0));
      face += zone * band * seg * (0.05 + 1.7 * lit);
      face += zone * 0.22 * lit * exp(-abs(r - 3.35) * 2.4);
      float big = abs(fract(s * 12.0 + 0.5) - 0.5) / 12.0 * ${SWEEP.toFixed(3)} * r, small = abs(fract(s * 60.0 + 0.5) - 0.5) / 60.0 * ${SWEEP.toFixed(3)} * r;
      vec3 tick = s > 0.795 ? vec3(1.0, 0.10, 0.07) : vec3(0.92);
      face = mix(face, tick * (0.35 + 0.65 * max(lit, 0.35)), smoothstep(0.035, 0.02, big) * smoothstep(0.02, 0.0, abs(r - 3.07) - 0.20));
      face = mix(face, tick * 0.42, smoothstep(0.018, 0.008, small) * smoothstep(0.02, 0.0, abs(r - 3.17) - 0.09));
    }
    face += u_hot * 0.10 * exp(-abs(r - ${(CORE + 0.1).toFixed(2)}) * 2.2) * (0.5 + 1.5 * u_kick);
    c = r > ${R.toFixed(2)} ? ring : face;
    if (r < ${R.toFixed(2)}) c += vec3(0.55, 0.65, 0.8) * 0.035 * smoothstep(0.0, 1.6, m.y - 0.55 * abs(m.x) * 0.4 - 0.9) * step(r, 3.6); // mặt kính bóng
  }
  c *= 1.0 - 0.6 * smoothstep(0.30, 0.10, v_uv.y);
  o = vec4(c, 1.0);
}`;

export const gauge = {
  id: "gauge",
  name: "Vít ga",
  tags: ["quiet", "remix", "teen", "photo"],
  pace: [8, 4],
  fonts: ['900 italic {}px "Montserrat", "Be Vietnam Pro"', '800 {}px "Saira Condensed", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold, dial], pulse, seconds } = song;
    // Quãng đường đã chạy: cộng dồn tốc độ để vệt đèn không bao giờ chạy lùi
    const step = 0.05;
    const road = new Float32Array(Math.ceil((seconds + 2) / step) + 1);
    for (let i = 1; i < road.length; i++) road[i] = road[i - 1] + step * (0.5 + 1.9 * pulse.heat(i * step));
    return { ...basics(song), bold, dial, road, step, back: gpu.backdrop(BACK), marks: Array.from({ length: 13 }, (_, k) => dial.shape(String(k))), say: createCaption(bold, song, { upper: true, width: 7.9, size: 1.02, gap: 0.27, lead: 1.26, most: 3, tall: 3.6 }), face: new Batch(256), hand: new Batch(32), text: new Batch(512) };
  },

  /** Kim: ga theo độ bốc của nhạc, trống nện thì vọt lên rồi tụt dần; mở đầu quét hết vòng như lúc bật khoá. */
  needle(s, t, pulse) {
    const age = t - s.from;
    const hello = age < 1.1 ? Math.sin(clamp(age / 1.1) * Math.PI) : 0;
    return Math.max(hello, clamp(0.1 + 0.4 * pulse.heat(t) + 0.5 * pulse.kick(t, 4.2) * mix(0.55, 1, pulse.heat(t)) + 0.008 * Math.sin(t * 60), 0, 1.02) * clamp((age - 0.6) * 2));
  },
  slide(s, t, open, pulse) { return 0.004 + Math.abs(this.needle(s, t + open, pulse) - this.needle(s, t, pulse)) * 0.9; },

  slice(s, t, pulse) {
    const white = [1, 1, 1];
    const [face, hand, text] = [s.face, s.hand, s.text].map((b) => b.clear());
    const { speed, gear, kick } = s.now;
    s.marks.forEach((shape, k) => {
      const a = START - (k / 12) * SWEEP;
      stamp(face, shape, turn2(0.62, 0.62, 0, Math.cos(a) * 2.52, MID + Math.sin(a) * 2.52), { color: k > 9 ? [1, 0.1, 0.07] : white });
    });
    // Số km/h và số đang gài ở khe dưới mặt đồng hồ
    const num = s.bold.shape(String(speed));
    const big = (s.big ??= new Batch(16)).clear(); // số to dùng phông khác nên nằm lớp riêng
    stamp(big, num, turn2(1.18, 1.18, 0, 0, MID - 2.45), { color: scale3(mix3(white, s.cool, 0.25), 1.15) });
    stamp(face, s.dial.shape("km/h"), turn2(0.42, 0.42, 0, 0, MID - 3.2), { color: white, alpha: 0.7 });
    // Dãy đèn sang số phía trên
    for (let k = 0; k < 11; k++) {
      const lit = clamp((s.now.needle * 12 - k) * 2);
      const ink = k > 7 ? [1, 0.04, 0.03] : k > 4 ? scale3(s.gold, 1) : mix3(s.cool, [0.1, 1, 0.3], 0.4);
      const [x, y] = [(k - 5) * 0.68, 7.05 - 0.018 * (k - 5) ** 2];
      shape2(face, turn2(1, 1, 0, x, y), 0.46, 0.46, { color: scale3(ink, 0.12 + 1.9 * lit), line: 0.23 });
      if (lit) shape2(face, turn2(1, 1, 0, x, y), 1.6, 1.6, { color: ink, alpha: 0.5 * lit, kind: KIND.dot, add: 1 });
    }
    stamp(face, s.dial.shape(`SỐ ${gear}`), turn2(0.62, 0.62, 0, 3.35, -2.35), { color: scale3(s.gold, 1.1) });
    stamp(face, s.dial.shape("x1000 r/min"), turn2(0.36, 0.36, 0, -3.3, -2.35), { color: white, alpha: 0.65 });
    // Kim
    const a = START - this.needle(s, t, pulse) * SWEEP;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const red = mix3(s.hot, [1, 0.05, 0.03], 0.55);
    const [from, to] = [CORE + 0.02, 3.42];
    const mid = (from + to) / 2;
    shape2(hand, turn2(1, 1, a, c * mid, MID + d * mid), to - from, 0.5, { color: red, alpha: 0.4 + 0.3 * kick, line: 0.25, soft: 0.25 });
    shape2(hand, turn2(1, 1, a, c * mid, MID + d * mid), to - from, 0.115, { color: scale3(red, 2.2), line: 0.055 });
    shape2(hand, turn2(1, 1, a, c * mid, MID + d * mid), to - from, 0.035, { color: [2, 1.8, 1.7], line: 0.017 });
    hand.push([0, MID, 0], [1, 0, 0], [0, 1, 0], { box: [-CORE - 0.09, -CORE - 0.09, CORE + 0.09, CORE + 0.09], color: scale3(mix3(s.hot, white, 0.45), 0.9 + 1.2 * kick), line: 0.1, kind: KIND.ring });
    const jolt = 0.05 * kick * Math.sin(t * 110);
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, jolt, -4.75), { color: white, hot: scale3(mix3(s.gold, white, 0.15), 1.2), shades: [{ color: scale3(red, 0.9), x: -0.07, y: -0.05 }, { color: [0, 0, 0], alpha: 0.7, soft: 0.13, grow: 0.06 }], pop: 0.28 });
    const [B, D] = [s.bold.texture, s.dial.texture];
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: face, atlas: D }, { batch: big, atlas: B }, ...photoLayers(s, s.photo, B, turn2(1, 1, 0, 0, MID), CORE * 2, CORE * 2, { line: CORE, zoom: 1.04 + 0.05 * kick }), { batch: hand, atlas: B }, { batch: text, atlas: B }] };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "gauge" });
    const needle = this.needle(s, t, pulse);
    const heat = pulse.heat(t);
    s.now = { needle, kick: pulse.kick(t, 8), speed: Math.round(38 + 62 * heat + 26 * pulse.kick(t, 3) + 2 * dice(Math.floor(t * 8))), gear: 1 + Math.min(5, Math.floor(heat * 6)) };
    const at = clamp(t, 0, (s.road.length - 2) * s.step) / s.step;
    const i = Math.floor(at);
    const road = mix(s.road[i], s.road[i + 1], at - i);
    return { prog: s.back, values: { ...shared(s, t, pulse), u_needle: needle, u_road: road, u_rush: clamp(heat * 0.8 + 0.3 * pulse.kick(t, 5)), u_on: ease.out((t - s.from) / 0.4) } };
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 14) * pulse.heat(t);
    return punch(pulse, t, { shift: [0.0035 * Math.sin(t * 91) * kick, 0.0035 * Math.cos(t * 77) * kick], glow: 0.6, blur: 0.08 * pulse.heat(t) * pulse.kick(t, 9) });
  },
};
