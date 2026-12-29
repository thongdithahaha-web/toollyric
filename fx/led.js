// Mẫu "Đại nhạc hội": đứng giữa đám đông nhìn lên sân khấu, màn LED khổng lồ chiếu lời, đèn quét, laser, lửa và pháo giấy theo trống.

import { lastBefore } from "./beats.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, axes, biteShots, clamp, dice, ease, fillRows, flat, light, mix, mix3, scale3, shape2, shotAt, spin, stamp, sway, turn2, vivid } from "./kit.js";

const [WALL_W, WALL_H, WALL_Y] = [8.3, 8.6, 2.75]; // màn LED: rộng, cao, tâm ở độ cao nào
const LAMPS = 116; // bóng đèn một hàng ngang của màn
const HEADS = 8; // đèn quét trên giàn
const FLAT = new Float32Array([2 / WALL_W, 0, 0, 0, 0, 2 / WALL_H, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);

const BACK = `uniform sampler2D u_wall, u_film; uniform vec2 u_size, u_fit; uniform vec4 u_a0, u_a1; uniform vec3 u_cam, u_hot, u_cool;
uniform float u_time, u_kick, u_heat, u_beat, u_fire, u_laser, u_up, u_flash;
const vec2 WALL = vec2(${(WALL_W / 2).toFixed(3)}, ${(WALL_H / 2).toFixed(3)}); const float WY = ${WALL_Y.toFixed(3)};
float limb(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 q = p - a, v = b - a; float k = clamp(dot(q, v) / dot(v, v), 0.0, 1.0); return length(q - v * k) - mix(r0, r1, k); }
float join(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
vec3 wall(vec2 q, float lod) { return textureLod(u_wall, q / (2.0 * WALL) + 0.5, lod).rgb; }
/** Một người trong đám đông nhìn từ sau lưng, vai ở gốc toạ độ. Trả về khoảng cách, có phải màn hình điện thoại không, và chỗ trên màn ấy. */
vec4 fan(vec2 p, float h, float k) {
  float s = length((p - vec2(0.0, 0.34)) * vec2(1.14, 1.0)) - 0.158;
  if (h > 0.62) s = join(s, length((p - vec2(0.0, 0.42)) * vec2(1.0, 1.3)) - 0.13, 0.08);
  float torso = join(limb(p, vec2(-0.25, -0.13), vec2(0.25, -0.13), 0.135, 0.135), limb(p, vec2(0.0, -0.45), vec2(0.0, -2.4), 0.36, 0.40), 0.12);
  s = join(s, join(torso, limb(p, vec2(0.0, 0.2), vec2(0.0, 0.0), 0.068, 0.10), 0.07), 0.03);
  float screen = 0.0; vec2 spot = vec2(0.0);
  float w = sin(k + h * 40.0) * 0.10, up = u_up * (0.75 + 0.4 * fract(h * 7.0));
  if (fract(h * 5.3) > 0.42) {
    vec2 e = vec2(0.40 + 0.06 * w, 0.06 + 0.16 * up), a = vec2(0.33 + w, 0.38 + 0.42 * up);
    s = join(s, join(limb(p, vec2(0.27, -0.10), e, 0.105, 0.066), limb(p, e, a, 0.064, 0.044), 0.04), 0.06);
    if (fract(h * 11.7) > 0.72) {
      vec2 q = p - a - vec2(0.0, 0.11);
      vec2 b = abs(q) - vec2(0.060, 0.112);
      spot = q / vec2(0.060, 0.112);
      float phone = max(b.x, b.y);
      s = min(s, phone - 0.012);
      screen = smoothstep(0.008, -0.008, phone);
    } else s = min(s, length((p - a - vec2(0.0, 0.05)) * vec2(1.2, 0.8)) - 0.058);
  }
  if (fract(h * 9.1) > 0.60) {
    vec2 e = vec2(-0.41 + 0.05 * w, 0.04 + 0.16 * up), a = vec2(-0.30 + w, 0.36 + 0.44 * up);
    s = join(s, join(limb(p, vec2(-0.27, -0.10), e, 0.105, 0.066), limb(p, e, a, 0.064, 0.044), 0.04), 0.06);
    s = min(s, length((p - a - vec2(0.0, 0.05)) * vec2(1.2, 0.8)) - 0.058);
  }
  return vec4(s, screen, spot);
}
/** Tia đèn có khói: gốc ở a, ngả một góc r so với phương thẳng xuống. */
float beam(vec2 p, vec2 a, float r, float w, float open) {
  vec2 q = p - a, d = vec2(sin(r), -cos(r));
  float l = dot(q, d), x = q.x * d.y - q.y * d.x, wide = w + max(l, 0.0) * open;
  return smoothstep(-0.1, 0.3, l) * exp(-x * x / (wide * wide)) * (w * 3.2 / wide) * exp(-max(l, 0.0) * 0.055);
}
float box(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float fire(vec2 p, float k) {
  float h = 5.2 * u_fire;
  if (h < 0.1 || p.y < 0.0) return 0.0;
  float y = p.y / h;
  float n = fbm(vec2(p.x * 1.7 + k, p.y * 0.9 - u_time * 6.5)) - 0.5;
  float w = 0.16 + 0.55 * y * (1.0 - 0.6 * y);
  return smoothstep(1.0, 0.0, abs(p.x + n * 1.5 * y) / w) * smoothstep(1.05, 0.25, y + n * 0.8);
}
void main() {
  vec2 s = (v_uv - 0.5) * vec2(9.0, 16.0);
  vec2 p = (s - u_cam.xy * 0.45) / u_cam.z;             // sân khấu ở xa thì trôi ít
  float wx = clamp(p.x, -4.0, 4.0) * 0.6;
  vec3 spill = (wall(vec2(wx, 0.0), 7.0) + wall(vec2(wx, 2.4), 7.0) + wall(vec2(wx, -2.4), 7.0)) * 0.24;
  // Màn chiếu chữ trắng thì khói vẫn ngả theo màu đèn, đừng xám.
  float lum = dot(spill, vec3(0.3, 0.55, 0.15));
  spill = mix(spill, lum * normalize(mix(u_cool, u_hot, 0.5 + 0.35 * sin(p.x * 0.5 + u_time * 0.6)) + 0.04) * 1.7, 0.62) + mix(u_cool, u_hot, 0.5) * 0.012;
  float smoke = fbm(p * vec2(0.42, 0.55) + vec2(u_time * 0.12, -u_time * 0.10));
  vec3 c = spill * (0.05 + 0.10 * smoke) + vec3(0.0015, 0.0015, 0.004);

  // Giàn thép quanh màn
  vec2 tr = abs(p - vec2(0.0, WY));
  float rail = min(abs(max(tr.x - WALL.x, tr.y - WALL.y) - 0.16), abs(max(tr.x - WALL.x, tr.y - WALL.y) - 0.52));
  float cross = abs(fract((p.x + p.y) * 1.25) - 0.5) / 1.25;
  float band = step(0.16, max(tr.x - WALL.x, tr.y - WALL.y)) * step(max(tr.x - WALL.x, tr.y - WALL.y), 0.52);
  c += (spill * 0.35 + 0.004) * (smoothstep(0.045, 0.02, rail) + band * smoothstep(0.05, 0.02, abs(cross - 0.25)) * 0.6);

  // Màn LED: từng bóng đèn lấy màu ở đúng chỗ nó đứng
  vec2 q = p - vec2(0.0, WY);
  if (tr.x < WALL.x && tr.y < WALL.y) {
    float n = ${LAMPS.toFixed(1)} / (2.0 * WALL.x);
    vec2 id = floor(q * n) + 0.5;
    float d = length(q * n - id);
    float fine = clamp(u_size.x / 9.0 / n / 4.0, 0.0, 1.0);       // khung nhỏ quá thì thôi vẽ bóng đèn, khỏi loạn vân
    vec3 lamp = wall(id / n, 1.0);
    c = lamp * mix(0.60, smoothstep(0.62, 0.24, d) * 1.28, fine) + vec3(0.0035, 0.0035, 0.005);
    c *= 1.0 - 0.35 * smoothstep(0.985, 1.0, max(fract((q.x + WALL.x) / 1.6606), fract((q.y + WALL.y) / 1.72)));
  }
  // Quầng sáng màn hắt ra khói
  c += wall(clamp(q, -WALL, WALL) * 0.92, 5.5) * exp(-max(0.0, max(tr.x - WALL.x, tr.y - WALL.y)) * 1.1) * (0.03 + 0.10 * smoke);

  // Sàn sân khấu soi bóng màn
  float deck = -1.62;
  if (p.y < deck) {
    float far = deck - p.y;
    vec2 r = vec2(p.x + (vnoise(vec2(p.x * 3.0, far * 22.0)) - 0.5) * 0.35, -WALL.y + 0.05 + far * 3.2);
    vec3 shine = wall(r, 3.2 + far * 1.2) * 0.42 * exp(-far * 0.7);
    c = mix(c, shine + spill * 0.05, smoothstep(0.0, 0.03, far));
    c += spill * smoothstep(0.03, 0.0, abs(far - 0.02)) * 0.7;
    // Mép sàn: dải đèn chạy theo nhạc
    float lip = far - 0.92;
    if (lip > 0.0) {
      float col = floor(p.x * 5.0), bar = vnoise(vec2(col * 1.7, floor(u_time * 9.0))) * (0.35 + 0.9 * u_kick * u_heat);
      float on = step(0.12, fract(p.x * 5.0)) * step(lip, 0.95) * step(1.0 - lip / 0.95, bar) * step(0.25, fract(lip * 14.0));
      c = vec3(0.002) + mix(u_hot, u_cool, clamp(1.0 - lip / 0.7, 0.0, 1.0)) * on * 0.9;
    }
  }
  // Bàn DJ và người chơi nhạc
  vec2 b = p - vec2(0.0, deck - 0.12);
  float bob = 0.05 * u_kick;
  float dj = join(length((b - vec2(0.0, 1.62 - bob)) * vec2(1.12, 1.0)) - 0.165, limb(b, vec2(-0.20, 1.24), vec2(0.20, 1.24), 0.13, 0.13), 0.05);
  dj = min(dj, limb(b, vec2(0.0, 1.2), vec2(0.0, 0.7), 0.27, 0.27));
  dj = min(dj, abs(length((b - vec2(0.0, 1.66 - bob)) * vec2(1.0, 1.05)) - 0.215) - 0.022 + step(b.y, 1.66) * 1.0);   // tai nghe
  dj = min(dj, min(length((b - vec2(-0.20, 1.61 - bob)) * vec2(1.4, 1.0)) - 0.085, length((b - vec2(0.20, 1.61 - bob)) * vec2(1.4, 1.0)) - 0.085));
  vec2 el = vec2(0.50, 1.05 + 0.5 * u_up), ha = vec2(0.42 + 0.07 * sin(u_time * 9.0), 0.95 + 1.35 * u_up);
  dj = min(dj, min(limb(b, vec2(0.27, 1.24), el, 0.085, 0.065), limb(b, el, ha, 0.06, 0.05)));
  dj = min(dj, min(limb(b, vec2(-0.27, 1.24), vec2(-0.55, 0.95), 0.085, 0.065), limb(b, vec2(-0.55, 0.95), vec2(-0.40, 0.80), 0.06, 0.05)));
  float e = 1.6 * 16.0 / u_size.y;
  c = mix(c, vec3(0.002) + spill * 0.42 * pow(smoothstep(-0.10, 0.004, dj), 1.7) + mix(u_cool, u_hot, 0.5 + 0.5 * sin(u_time * 5.0)) * 0.10 * smoothstep(1.75, 0.75, b.y) * (0.5 + u_kick), smoothstep(e, -e, dj));
  float desk = box(b - vec2(0.0, 0.36), vec2(1.32 - 0.12 * b.y, 0.44)) - 0.03;
  vec2 g = vec2(abs(b.x), b.y - 0.36);
  vec3 face = vec3(0.004) + mix(u_cool, u_hot, 0.5 + 0.5 * sin(g.x * 5.0 - u_time * 5.0)) * smoothstep(0.55, 0.95, sin((g.x + abs(g.y)) * 16.0 - u_time * 8.0)) * (0.35 + 1.4 * u_kick);
  c = mix(c, face, smoothstep(e, -e, desk));
  c += mix(u_cool, u_hot, 0.5) * smoothstep(0.05, 0.0, abs(desk)) * 0.45;

  // Lửa hai bên
  float f = fire(p - vec2(-3.55, deck - 0.05), 3.0) + fire(p - vec2(3.55, deck - 0.05), 9.0);
  c += (vec3(3.4, 1.15, 0.22) * f + vec3(2.2, 1.9, 1.2) * f * f * f) * (0.8 + 0.4 * u_kick);
  c += vec3(1.2, 0.42, 0.10) * u_fire * exp(-length((abs(p) - vec2(3.55, 0.4)) * vec2(1.0, 0.6)) * 0.8) * 0.35;

  // Đèn quét từ giàn trên xuống, vài tia từ sàn hắt lên
  float air = 0.45 + 1.1 * smoke;
  for (int i = 0; i < ${HEADS}; i++) {
    float a = i < 4 ? u_a0[i] : u_a1[i - 4];
    vec2 at = vec2(-4.0 + float(i) * ${(8 / (HEADS - 1)).toFixed(4)}, WY + WALL.y + 0.30);
    vec3 tint = i % 2 == 0 ? u_hot : u_cool;
    float power = 0.05 + 0.24 * u_heat * u_heat * (0.35 + 0.9 * u_kick);
    c += mix(tint, vec3(1.0), 0.12) * beam(p, at, a, 0.075, 0.075) * power * air;
    vec2 w = p - at;
    c += mix(tint, vec3(1.0), 0.55) * (0.010 / (dot(w, w) + 0.008)) * (0.25 + 1.6 * power);
    vec2 lo = vec2(-4.4 + float(i) * 1.257, deck - 0.95);
    if (i != 3 && i != 4) c += tint.gbr * vec3(0.7, 0.8, 1.0) * beam(p, lo, 3.1416 + a * 0.8, 0.05, 0.05) * (0.01 + 0.13 * u_heat * u_kick) * air;
  }
  // Laser quạt ra từ bàn DJ
  if (u_laser > 0.01) {
    vec2 w = p - vec2(0.0, deck + 1.0);
    float a = atan(w.x, w.y), gap = 0.205;
    float turn = 0.18 * sin(u_time * 1.7);
    float k = abs(fract((a + turn) / gap) - 0.5) * gap * length(w);
    c += mix(u_cool, vec3(0.3, 1.0, 0.5), 0.35) * u_laser * step(abs(a), 1.25) * exp(-k * k * 2200.0) * (0.15 + 0.9 * vnoise(vec2(length(w) * 1.6 - u_time * 3.0, a * 9.0))) * 0.8 * smoothstep(0.2, 1.0, length(w));
  }

  // Đám đông: bốn hàng, càng gần càng to và tối
  for (float i = 0.0; i < 4.0; i++) {
    float size = 0.66 + 0.40 * i + 0.13 * i * i, gap = 0.64 * size;
    vec2 at = s - u_cam.xy * (0.7 + 0.5 * i);
    float base = -3.45 - 1.02 * i - 0.17 * i * i;
    float row = 9.0; vec3 lamp = vec3(0.0); vec3 who = vec3(0.0);
    if (at.y > base + 1.5 * size || s.y > -1.6) continue;
    float id = floor(at.x / gap + i * 0.37);
    for (float n = -1.0; n < 2.0; n++) {
      float h = hash(vec2(id + n, i * 17.0 + 3.0));
      float jump = (0.10 + 0.16 * u_heat) * abs(sin(3.1416 * (u_beat + 0.18 * h))) + 0.10 * (h - 0.5);
      vec2 z = (at - vec2((id + n + 0.5 - i * 0.37 + (fract(h * 3.7) - 0.5) * 0.3) * gap, base + jump * size)) / size;
      vec4 d = fan(z, h, u_time * 2.2 + 3.1416 * u_beat);
      if (d.x * size < row) { row = d.x * size; who = vec3(z, h); }
      lamp = max(lamp, d.y * wall(d.zw * vec2(3.6, 4.6) + vec2(0.0, -0.6), 3.0));
    }
    vec3 lit = spill * (2.4 - 0.35 * i) + vec3(1.6, 0.6, 0.15) * u_fire * 0.8 + mix(u_hot, u_cool, 0.5 + 0.5 * sin(at.x * 0.8 + u_time)) * u_kick * u_heat * 0.35;
    float in_ = smoothstep(e, -e, row);
    // Ánh sân khấu chỉ liếm vào mép trên của đầu, vai, tay: so với chính người ấy dịch lên một chút.
    float rim = 0.0;
    if (row < e && row > -0.16 * size) {
      vec2 toward = normalize(vec2(-at.x * 0.12, 1.0));
      float up1 = fan(who.xy + toward * 0.035, who.z, u_time * 2.2 + 3.1416 * u_beat).x, up2 = fan(who.xy + toward * 0.105, who.z, u_time * 2.2 + 3.1416 * u_beat).x;
      rim = (0.72 * smoothstep(0.006, 0.040, up1) + 0.13 * smoothstep(0.0, 0.10, up2)) * smoothstep(-0.42, 0.05, who.y);
    }
    c = mix(c, vec3(0.0008, 0.0008, 0.0018) + spill * 0.006 * (3.0 - i) + lit * rim * (0.78 - 0.14 * i), in_);
    c += lamp * (0.55 + 0.25 * i) * in_;
    c += spill * (0.26 - 0.075 * i) * smoke * smoke * 1.8 * smoothstep(base + 1.6 * size, base - 0.8 * size, at.y);          // khói len giữa các hàng
  }
  // Hai luồng đèn lớn rọi xuống khán giả
  for (float i = -1.0; i < 2.0; i += 2.0) {
    float a = u_a0.x * i * 0.9 - i * 0.25;
    c += mix(i < 0.0 ? u_hot : u_cool, vec3(1.0), 0.25) * beam(s, vec2(i * 3.9, 7.4), a, 0.10, 0.115) * (0.015 + 0.10 * u_heat * u_heat * (0.4 + u_kick)) * air;
  }
  o = vec4(c + mix(u_hot, vec3(1.0), 0.6) * u_flash * 0.25, 1.0);
}`;

/** Các thế đèn: xoè ra, chéo vào, cùng ngả, đứng thẳng, vỗ cánh. */
const AIM = [
  (k) => (k - 3.5) * 0.13, (k) => (3.5 - k) * 0.17, (k, t) => 0.38 * Math.sin(t * 1.3), (k) => (k % 2 ? 0.34 : -0.34), (k, t) => 0.45 * Math.sin(t * 2.1 + k * 0.8), () => 0,
];

export const led = {
  id: "led",
  name: "Đại nhạc hội",
  tags: ["remix", "3d"],
  pace: [2, 1],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big], shots, theme }) {
    const hot = vivid(light(theme.id), 2.4);
    const cool = vivid(light(theme.fn), 2.4);
    const scenes = biteShots(shots, 3, 11).map((s, i) => ({
      ...s, i, words: fillRows(big, s.words, WALL_W - 0.7, WALL_H - 1.0, 1.5, 1.24), look: s.kind === "title" ? 0 : i % 5, way: Math.floor(dice(i, 1) * 3),
    }));
    return { scenes, film, gpu, big, hot, cool, wall: new Batch(512), bits: new Batch(512), backdrop: gpu.backdrop(BACK) };
  },

  slide: () => 0.03,

  /** Hình chạy trên màn LED: mỗi miếng lời một kiểu, lúc chữ sáng nền tối, lúc nền rực chữ đen. */
  screen(s, t, pulse, dim) {
    const out = s.wall.clear();
    const scene = s.scenes[shotAt(s.scenes, t)];
    const { look } = scene;
    const beat = pulse.beat(t);
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 8);
    const [a, b] = scene.i % 2 ? [s.hot, s.cool] : [s.cool, s.hot];
    const mine = s.film.picture(scene.i);
    const full = turn2(1, 1);
    const bright = look === 1 && !mine;
    if (mine) out.photo(full, WALL_W, WALL_H, [0.02, mine.h > mine.w ? 0.2 : 0, 0.98, mine.h > mine.w ? 0.8 : 1], { color: scale3([1, 1, 1], 0.85 - dim * 0.65) });
    else if (bright) shape2(out, full, WALL_W, WALL_H, { color: scale3(a, 0.62 + kick * 0.25) });
    else if (look === 0 || look === 3) {
      // Khung vuông lao từ trong ra, như chạy trong đường hầm.
      for (let n = 0; n < 9; n++) {
        const k = ((n + beat.phase + beat.i) % 9) / 9;
        const size = 0.25 + k * k * 11;
        out.push([0, 0, 0], [1, 0, 0], [0, 1, 0], { box: [-size / 2, (-size / 2) * 1.05, size / 2, (size / 2) * 1.05], color: scale3(n % 2 ? a : b, 0.5 * k), kind: KIND.frame, line: 0.05 + k * 0.3, alpha: 1 });
      }
    } else if (look === 2) {
      for (let n = -6; n < 7; n++) shape2(out, turn2(1, 1, 0.5, n * 1.5 + ((t * 2.4) % 1.5), 0), 0.5, 16, { color: scale3(n % 2 ? a : b, 0.20 + 0.25 * kick) });
    } else {
      for (let n = 0; n < 16; n++) {
        const tall = 0.6 + 7 * dice(n, Math.floor(t * 10)) * (0.25 + 0.75 * kick) * heat;
        shape2(out, turn2(1, 1, 0, (n - 7.5) * 0.52, 0), 0.36, tall, { color: scale3(mix3(a, b, n / 15), 0.38) });
      }
    }
    if (mine) shape2(out, full, WALL_W, WALL_H, { color: [0, 0, 0], alpha: 0.25 });
    const blink = heat > 0.75 && beat.bar === 3 && beat.phase > 0.5 && Math.floor(beat.phase * 8) % 2 === 1;
    for (const w of scene.words) {
      const hit = t - w.t;
      if (hit < -0.05) continue;
      const e = ease.out((hit + 0.05) / 0.15);
      const from = [[9, 0], [0, 9], [0, -9]][scene.way];
      const flash = Math.exp(-Math.max(0, hit) * 7);
      const at = (dx, dy, k = 1) => turn2(w.sx * k, w.sy * k, 0, w.cx + from[0] * (1 - e) + dx, w.cy + from[1] * (1 - e) + dy);
      const pop = 1 + 0.10 * flash + kick * 0.03;
      if (bright) {
        stamp(out, w.shape, at(0, 0, pop), { color: scale3([1, 1, 1], flash * 1.5), alpha: clamp(e * 1.5) });
        continue;
      }
      stamp(out, w.shape, at(0, 0, pop), { color: [0, 0, 0], alpha: 0.75 * e, soft: 0.12, grow: 0.05 });
      if (look === 3) for (let n = 3; n > 0; n--) stamp(out, w.shape, at(0, -n * 0.13 * (1 + kick), pop), { color: scale3(n % 2 ? a : b, 0.7), alpha: e });
      stamp(out, w.shape, at(0, 0, pop), { color: scale3(mix3(look === 0 ? [1, 0.98, 0.94] : look === 4 ? a : [1, 1, 1], [1, 1, 1], flash * 0.7), blink ? 0.10 : 0.92 + flash * 1.1 + kick * 0.25), alpha: clamp(e * 1.5) });
    }
    return s.gpu.sheet("wall", 464, 480, { vp: FLAT, lens: FLAT_LENS, wave: 0 }, [{ batch: out, atlas: s.big.texture, fill: mine?.tex }]);
  },

  backdrop(s, t, pulse, { dim }) {
    const beat = pulse.beat(t);
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 7);
    const bung = pulse.bung(t);
    // Cứ hết một ô nhịp thì đèn đổi thế.
    const bar = Math.floor(beat.i / 4);
    const go = ease.inOut(clamp(((beat.i % 4) + beat.phase) / 0.9));
    const pose = (n) => AIM[Math.floor(dice(n, 71) * AIM.length)];
    const aim = Array.from({ length: HEADS }, (_, k) => mix(pose(bar - 1)(k, t), pose(bar)(k, t), go));
    const hard = clamp((heat - 0.5) * 3);
    const burst = Math.max(Math.exp(-bung * 1.1), hard > 0.6 && beat.bar === 0 && bar % 2 === 0 ? Math.exp(-beat.age * 5) * 0.8 : 0) * Math.min(1, Math.max(0, bung) * 14 + 0.02);
    s.cam = [sway(t, 1) * 0.42, sway(t, 2) * 0.22 - kick * 0.07 * heat, 1.0 + 0.012 * sway(t, 3) + kick * 0.018 * heat + Math.exp(-bung * 3) * 0.06];
    return {
      prog: s.backdrop,
      values: {
        u_wall: this.screen(s, t, pulse, dim), u_time: t, u_kick: kick, u_heat: heat, u_beat: beat.phase, u_hot: s.hot, u_cool: s.cool, u_cam: s.cam,
        u_a0: aim.slice(0, 4), u_a1: aim.slice(4), u_fire: burst, u_laser: hard * (Math.floor(beat.i / 8) % 2 ? 1 : 0.25) * (0.4 + 0.6 * kick), u_up: clamp(0.25 + heat * 0.8 + Math.exp(-bung * 0.6)),
        u_flash: Math.exp(-bung * 7) + kick * kick * 0.12 * hard,
      },
    };
  },

  /** Pháo giấy bắn lên lúc nhạc bung, rơi lả tả vài giây. */
  slice(s, t, pulse) {
    const out = s.bits.clear();
    const bung = pulse.bung(t);
    if (bung < 7) {
      for (let k = 0; k < 170; k++) {
        const side = k % 2 ? 1 : -1;
        const age = bung - dice(k, 3) * 0.25;
        if (age < 0) continue;
        const up = 13 + dice(k, 4) * 10;
        const drag = (1 - Math.exp(-age * 1.9)) / 1.9;
        const x = side * 4.2 - side * (2 + dice(k, 5) * 9) * drag + 0.5 * Math.sin(age * 2 + k);
        const y = -3.4 + up * drag * 1.15 - age * (0.9 + dice(k, 6) * 0.9);
        const near = 0.6 + dice(k, 7) * 1.1;
        const a = axes(age * 5 * spin(k, 8), age * 6 * spin(k, 9), k);
        out.push([x, y, 0], scale3([a.right[0], a.right[1], 0], near), scale3([a.up[0], a.up[1], 0], near), {
          box: [-0.075, -0.045, 0.075, 0.045], color: scale3([s.hot, s.cool, [1, 1, 1]][k % 3], 0.35 + 1.1 * Math.abs(a.out[2])), alpha: clamp((7 - bung) / 2) * 0.95, soft: near > 1.45 ? 0.03 : 0,
        });
      }
    }
    return { view: { vp: flat(s.cam[2], 0, s.cam[0], s.cam[1]), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.big.texture }] };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 10);
    const bung = pulse.bung(t);
    return {
      tone: 0.75, cut: 0.95, glow: 0.34 + kick * 0.16, sat: 1.12, vig: 0.5, grain: 0.045, light: 1.1 + Math.exp(-bung * 6) * 0.9,
      split: 0.03 + kick * kick * 0.10 * heat, rot: Math.sin(t * 0.5) * 0.012 + kick * 0.006 * heat, zoom: 1.03, blur: Math.exp(-bung * 5) * 0.22,
      streak: 0.22 + kick * 0.25 * heat, streakColor: mix3(s.cool, [1, 1, 1], 0.35),
    };
  },
};
