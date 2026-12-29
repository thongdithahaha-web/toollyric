// Phim nền cho các mẫu: ảnh của khách, hoặc cảnh vẽ sẵn bằng shader khi khách chưa thêm ảnh.
// Mẫu nào cũng gọi như nhau, không cần biết hình tới từ đâu.

import { coverRect } from "../backgrounds.js";
import { dice } from "./kit.js";

const LIB = `uniform vec2 u_size; uniform float u_time, u_kick, u_seed;
float sq(float x) { return x * x; }
float limb(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 q = p - a, v = b - a; float k = clamp(dot(q, v) / dot(v, v), 0.0, 1.0); return length(q - v * k) - mix(r0, r1, k); }
float join(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
/** Bóng một người đứng quay lưng, tay đút túi áo khoác; chân ở gốc toạ độ, cao h. */
float person(vec2 p, float h) {
  p /= h;
  float s = join(length((p - vec2(0.008, 0.925)) * vec2(1.16, 1.0)) - 0.062, limb(p, vec2(0.005, 0.88), vec2(0.0, 0.80), 0.030, 0.046), 0.03);
  float coat = limb(p, vec2(0.0, 0.75), vec2(0.004, 0.45), 0.078, 0.088);
  coat = join(coat, limb(p, vec2(-0.072, 0.775), vec2(0.072, 0.775), 0.040, 0.040), 0.05);
  coat = join(coat, min(limb(p, vec2(-0.092, 0.76), vec2(-0.122, 0.59), 0.036, 0.033), limb(p, vec2(-0.122, 0.59), vec2(-0.088, 0.475), 0.033, 0.028)), 0.018);
  coat = join(coat, min(limb(p, vec2(0.092, 0.76), vec2(0.124, 0.59), 0.036, 0.033), limb(p, vec2(0.124, 0.59), vec2(0.088, 0.475), 0.033, 0.028)), 0.018);
  s = join(s, coat, 0.035);
  float legs = min(limb(p, vec2(-0.036, 0.43), vec2(-0.052, 0.03), 0.046, 0.026), limb(p, vec2(0.040, 0.43), vec2(0.070, 0.03), 0.046, 0.026));
  legs = min(legs, min(limb(p, vec2(-0.060, 0.012), vec2(-0.078, 0.008), 0.020, 0.015), limb(p, vec2(0.078, 0.012), vec2(0.100, 0.008), 0.020, 0.015)));
  return join(s, legs, 0.02) * h;
}
float ink(float d) { return smoothstep(1.4 / u_size.y, -1.4 / u_size.y, d); }
/** Trời xanh mây trắng cuồn cuộn kiểu phim hoạt hình. */
float puffs(vec2 q) { return fbm(q * 1.5) * 0.72 + 0.30 * fbm(q * 4.2 + 3.0); }
vec3 summer(vec2 p, float k) {
  vec3 c = mix(vec3(0.42, 0.74, 0.96), vec3(0.030, 0.20, 0.66), smoothstep(-0.55, 1.0, p.y));
  for (float i = 0.0; i < 3.0; i++) {
    float far = 1.0 - i * 0.30;
    vec2 q = vec2(p.x * (1.5 - i * 0.35) + u_time * (0.012 + 0.012 * i) + k * 3.7 + i * 11.0, p.y * (1.9 - i * 0.4) - i * 4.0);
    float base = 0.36 - 0.36 * i, top = base + 0.34 * vnoise(vec2(q.x * 1.5, i + k)) + 0.06;
    float d = puffs(q) + (base - p.y) * 0.95 * step(base, p.y) - max(0.0, p.y - top) * 2.2 - max(0.0, base - 0.52 - p.y) * 1.4;
    float body = smoothstep(0.50, 0.565, d);
    float lit = clamp((puffs(q) - puffs(q + vec2(-0.05, 0.09))) * 4.5 + 0.55, 0.0, 1.0);
    vec3 white = mix(vec3(0.36, 0.50, 0.80), vec3(1.10, 1.06, 1.02), lit);
    c = mix(c, mix(white, c, far * 0.28), body * (0.96 - 0.1 * i));
  }
  return c;
}
vec2 screen() { return (v_uv - 0.5) * vec2(u_size.x / u_size.y, 1.0) * 2.0; }
`;

const SCENES = {
  /** Trăng rằm, mây trôi ngang, một người đứng trên đồi. */
  trang: `void main() {
  vec2 p = screen(); vec2 m = vec2(0.10, 0.30);
  float r = length(p - m);
  vec3 c = mix(vec3(0.010, 0.018, 0.05), vec3(0.035, 0.065, 0.16), smoothstep(1.0, -0.7, p.y)) * 0.6;
  vec2 g = p * 46.0; vec2 id = floor(g); float h = hash(id + u_seed * 3.0);
  c += smoothstep(0.975, 1.0, h) * smoothstep(0.22, 0.0, length(fract(g) - 0.5 - (vec2(hash(id + 4.0), hash(id + 8.0)) - 0.5) * 0.5)) * (0.7 + 0.5 * sin(u_time * 2.0 + h * 900.0)) * vec3(0.8, 0.9, 1.2);
  vec2 q = (p - m) / 0.275; float z = sqrt(max(0.0, 1.0 - dot(q, q)));
  float sea = smoothstep(0.38, 0.62, fbm(q * 1.35 + 11.0)) * 0.52 + 0.34 * fbm(q * 7.0);
  vec3 moon = vec3(1.0, 0.94, 0.80) * max(0.0, 1.12 - sea) * (0.50 + 0.50 * z) * 1.15;
  c = mix(c, moon, smoothstep(0.277, 0.273, r));
  c += vec3(0.42, 0.52, 0.85) * (0.17 + 0.12 * u_kick) * exp(-max(0.0, r - 0.26) * 3.6) * smoothstep(0.26, 0.29, r);
  for (float i = 0.0; i < 2.0; i++) {
    vec2 w = p * vec2(0.9, 2.6) + vec2(u_time * (0.03 + 0.03 * i) + i * 5.0 + u_seed, i * 3.1);
    float d = fbm(w + vec2(fbm(w * 1.6 + 3.0), 0.0) * 0.9);
    d = smoothstep(0.50, 0.82, d) * smoothstep(-0.75, -0.1, p.y + 0.35 * i);
    float lit = exp(-r * 2.1);
    c = mix(c, mix(vec3(0.012, 0.02, 0.05), vec3(0.50, 0.52, 0.62), lit * (1.0 - 0.5 * d)), d * (0.72 - 0.2 * i));
  }
  for (float i = 0.0; i < 3.0; i++) {
    float y = -0.42 - 0.17 * i + (0.24 - 0.05 * i) * (fbm(vec2(p.x * (1.1 + i * 0.5) + u_seed + i * 13.0, i)) - 0.5) + 0.012 * vnoise(vec2(p.x * 60.0, i)) * step(1.0, i);
    vec3 hill = mix(vec3(0.020, 0.036, 0.080), vec3(0.004, 0.007, 0.016), i / 2.0);
    c = mix(c, hill, ink(p.y - y));
    c += vec3(0.026, 0.045, 0.09) * (1.0 - i / 2.0) * exp(-abs(p.y - y + 0.05) * 14.0) * 0.5;
  }
  c = mix(c, vec3(0.003, 0.005, 0.012), ink(min(person(p - vec2(-0.20, -0.805), 0.235), p.y + 0.785 + 0.05 * sin(p.x * 3.0 + 0.6))));
  o = vec4(c, 1.0);
}`,

  /** Hoàng hôn trên biển, mặt nước lấp lánh. */
  bien: `vec3 sky(vec2 p) {
  float y = clamp(p.y, 0.0, 1.2);
  vec3 c = mix(vec3(1.05, 0.40, 0.10), vec3(0.62, 0.13, 0.16), smoothstep(0.0, 0.30, y));
  c = mix(c, vec3(0.16, 0.055, 0.19), smoothstep(0.22, 0.62, y));
  return mix(c, vec3(0.025, 0.025, 0.10), smoothstep(0.55, 1.1, y));
}
void main() {
  vec2 p = screen(); float hz = -0.10; vec2 m = vec2(-0.06, 0.09);
  vec2 q = vec2(p.x, p.y - hz);
  vec3 c = sky(q);
  float r = length(q - m);
  c += vec3(1.0, 0.45, 0.12) * exp(-r * 3.4) * (0.9 + 0.35 * u_kick);
  c = mix(c, vec3(2.6, 1.75, 0.85), smoothstep(0.128, 0.122, r));
  vec2 w = vec2(p.x * 0.8 + u_time * 0.018 + u_seed, q.y * 5.0);
  float d = fbm(w + vec2(fbm(w * 1.8) * 1.2, 0.0));
  float cloud = smoothstep(0.50, 0.80, d) * smoothstep(0.03, 0.22, q.y);
  vec3 under = mix(vec3(0.20, 0.06, 0.14), vec3(1.5, 0.52, 0.16), exp(-r * 1.8));
  c = mix(c, mix(under, vec3(0.10, 0.045, 0.13), smoothstep(0.55, 0.95, d)), cloud * 0.85);
  if (q.y < 0.0) {
    float far = -q.y; float k = 1.0 / (far + 0.045);
    float wave = vnoise(vec2(p.x * k * 2.2 + u_time * 0.22, k * 5.3 + u_time * 0.8)) + 0.5 * vnoise(vec2(p.x * k * 5.4 - u_time * 0.3, k * 12.1 + u_time * 1.3));
    wave = mix(wave, vnoise(vec2(p.x * 26.0 + u_time * 0.4, far * 95.0 + u_time * 1.6)) * 1.5, smoothstep(0.15, 0.6, far));
    c = sky(vec2(p.x, far * 0.9 + 0.12 * (wave - 0.75))) * vec3(0.42, 0.40, 0.55) + vec3(0.01, 0.012, 0.03);
    float path = exp(-sq((p.x - m.x) / (0.075 + far * 0.42)));
    c += vec3(2.3, 1.05, 0.34) * path * smoothstep(0.92 - 0.12 * u_kick, 1.22, wave) * (0.5 + 1.1 * exp(-far * 2.2));
    c += vec3(1.0, 0.42, 0.13) * path * 0.13;
  }
  float sand = -0.80 + 0.03 * sin(p.x * 3.0 + 1.0) + 0.012 * vnoise(vec2(p.x * 9.0, 2.0));
  float foam = smoothstep(0.018, 0.0, abs(p.y - sand - 0.022 - 0.022 * sin(u_time * 0.7 + p.x * 4.0) - 0.010 * vnoise(vec2(p.x * 22.0, u_time * 0.5))));
  c += vec3(0.65, 0.30, 0.20) * foam * 0.7;
  c = mix(c, vec3(0.020, 0.008, 0.016), ink(p.y - sand));
  c = mix(c, vec3(0.012, 0.005, 0.012), ink(person(p - vec2(0.21, -0.812), 0.31)));
  o = vec4(c, 1.0);
}`,

  /** Đèn phố nhoè thành những vòng tròn. */
  pho: `void main() {
  vec2 p = screen();
  vec3 c = mix(vec3(0.05, 0.018, 0.035), vec3(0.008, 0.012, 0.035), smoothstep(-0.8, 0.7, p.y));
  c += vec3(0.30, 0.10, 0.05) * exp(-sq((p.y + 0.25) * 2.2)) * 0.32;
  for (float i = 0.0; i < 4.0; i++) {
    float scale = 2.0 + i * 1.25;
    vec2 drift = vec2(u_time * 0.012 * (i - 1.5), 0.0);
    vec2 g = (p + drift) * scale + i * 7.3 + u_seed;
    vec2 id = floor(g);
    for (float y = -1.0; y < 2.0; y++) for (float x = -1.0; x < 2.0; x++) {
      vec2 n = id + vec2(x, y);
      float h = hash(n + i * 17.0);
      vec2 at = (n + 0.5 + (vec2(hash(n + 3.0), hash(n + 6.0)) - 0.5) * 0.9 - i * 7.3 - u_seed) / scale - drift;
      float band = exp(-sq((at.y + 0.18) * 1.35));
      float seen = step(h, 0.12 + 0.34 * band) * band;
      float rad = (0.22 + 0.30 * hash(n + 9.0)) / scale;
      float d = length(p - at) / rad;
      float disc = smoothstep(1.0, 0.90, d) * (0.42 + 0.58 * smoothstep(0.45, 0.98, d));
      float k = hash(n + 12.0);
      vec3 tone = k < 0.42 ? vec3(1.3, 0.52, 0.13) : k < 0.60 ? vec3(1.3, 0.12, 0.10) : k < 0.76 ? vec3(0.13, 0.62, 1.1) : k < 0.88 ? vec3(1.15, 0.20, 0.72) : vec3(1.2, 0.95, 0.65);
      c += tone * disc * seen * (0.34 + 0.16 * sin(u_time * (0.6 + k * 2.0) + k * 40.0) + 0.42 * u_kick * step(0.5, hash(n + 21.0)));
    }
  }
  o = vec4(c, 1.0);
}`,

  /** Xe chạy trên cao tốc ban đêm, đèn đường lao qua hai bên. */
  duong: `void main() {
  vec2 p = screen(); vec2 v = vec2(0.05 * sin(u_time * 0.23), 0.02);
  vec2 q = p - v;
  vec3 c = mix(vec3(0.05, 0.035, 0.07), vec3(0.006, 0.008, 0.022), smoothstep(0.0, 0.7, q.y));
  c += vec3(0.85, 0.32, 0.12) * exp(-abs(q.y) * 7.0) * 0.38 * exp(-q.x * q.x * 1.5);
  float col = floor(q.x * 26.0 + 40.0);
  float tall = 0.03 + 0.17 * pow(hash(vec2(col, 2.0 + u_seed)), 2.0) * exp(-q.x * q.x * 2.0);
  if (q.y > 0.0) {
    float b = ink(q.y - tall);
    c = mix(c, vec3(0.010, 0.010, 0.022), b);
    vec2 g = vec2(q.x * 156.0, q.y * 95.0);
    c += b * step(0.70, hash(floor(g))) * step(0.25, fract(g.x)) * step(0.3, fract(g.y)) * vec3(1.0, 0.68, 0.32) * 0.5;
  }
  if (q.y < 0.0) {
    float z = 0.36 / max(0.004, -q.y);
    float x = q.x * z * 0.8;
    float run = z * 0.8 + u_time * 5.0;
    c = vec3(0.012, 0.012, 0.020) + vec3(0.03, 0.022, 0.025) * vnoise(vec2(x * 9.0, run * 2.0));
    float fade = exp(-z * 0.07);
    for (float i = -1.0; i < 3.0; i++) c += vec3(0.85, 0.80, 0.70) * smoothstep(0.016, 0.006, abs(x - i * 0.55 + 0.27)) * smoothstep(0.38, 0.50, fract(run * 0.55)) * smoothstep(1.0, 0.88, fract(run * 0.55)) * fade * 0.38;
    c += vec3(1.0, 0.72, 0.20) * smoothstep(0.016, 0.006, abs(abs(x) - 1.12)) * fade * 0.4;
  }
  for (float i = 0.0; i < 11.0; i++) {
    float d = fract((i + 0.5) / 11.0 - u_time * 0.34);
    float z = mix(0.20, 7.0, d * d);
    float k = smoothstep(1.0, 0.72, d) * smoothstep(0.0, 0.05, d);
    for (float s = -1.0; s < 2.0; s += 2.0) {
      vec2 at = vec2(s * 0.95, 0.72) / z;
      vec2 w = q - at;
      float size = 0.020 / z;
      c += vec3(1.5, 0.78, 0.30) * k * size * size / (dot(w, w) + size * size * 0.12) * 0.55;
      vec2 f = q - vec2(at.x, -0.36 / z);
      c += vec3(1.0, 0.45, 0.16) * k * exp(-sq(f.x / (0.05 / z)) - sq(f.y / (0.20 / z))) * 0.30 * step(q.y, 0.0);
    }
    float e = fract((i + 0.2) / 11.0 - u_time * 0.21 + 0.3 * hash(vec2(i, 1.0)));
    float y = mix(0.5, 9.0, e);
    vec2 car = q - vec2(-0.62 + 0.1 * hash(vec2(i, 3.0)), -0.20) / y;
    float glow = 0.022 / y;
    c += (vec3(1.5, 1.45, 1.3) * (glow * glow / (dot(car - vec2(0.05 / y, 0.0), car - vec2(0.05 / y, 0.0)) + glow * glow * 0.2) + glow * glow / (dot(car + vec2(0.05 / y, 0.0), car + vec2(0.05 / y, 0.0)) + glow * glow * 0.2))) * 0.30 * step(i, 4.0) * smoothstep(0.0, 0.1, e) * smoothstep(1.0, 0.8, e);
    float b = 1.4 + 4.0 * hash(vec2(i, 6.0)) + 0.5 * sin(u_time * 0.5 + i);
    vec2 tail = q - vec2(0.28 + 0.5 * hash(vec2(i, 9.0)), -0.22) / b;
    float red = 0.018 / b;
    c += vec3(1.7, 0.08, 0.05) * (red * red / (dot(tail - vec2(0.06 / b, 0.0), tail - vec2(0.06 / b, 0.0)) + red * red * 0.2) + red * red / (dot(tail + vec2(0.06 / b, 0.0), tail + vec2(0.06 / b, 0.0)) + red * red * 0.2)) * 0.34 * step(i, 4.0);
  }
  o = vec4(min(c, vec3(3.0)) * (1.0 + 0.25 * u_kick), 1.0);
}`,

  /** Thành phố lên đèn lúc chạng vạng. */
  thanhpho: `void main() {
  vec2 p = screen();
  vec3 c = mix(vec3(0.95, 0.30, 0.16), vec3(0.34, 0.085, 0.27), smoothstep(-0.50, -0.02, p.y));
  c = mix(c, vec3(0.040, 0.038, 0.15), smoothstep(-0.15, 0.55, p.y));
  c = mix(c, vec3(0.008, 0.012, 0.045), smoothstep(0.4, 1.0, p.y));
  vec2 w = vec2(p.x * 0.8 + u_time * 0.02 + u_seed, p.y * 3.4);
  float d = smoothstep(0.48, 0.85, fbm(w + fbm(w * 1.7)));
  c = mix(c, mix(vec3(1.0, 0.36, 0.24), vec3(0.09, 0.055, 0.17), smoothstep(-0.35, 0.35, p.y)), d * 0.6);
  for (float i = 0.0; i < 4.0; i++) {
    float n = 5.0 + i * 1.6 - i * i * 0.6;
    float x = p.x * n + i * 11.3 + u_seed * 2.0 + u_time * 0.012 * (i + 1.0);
    float id = floor(x); float f = fract(x);
    float h = hash(vec2(id, i * 5.0 + 1.0));
    float top = -0.62 + 0.17 * (3.0 - i) * 0.55 + (0.62 - 0.08 * i) * h * h + (h > 0.8 ? 0.05 * step(abs(f - 0.5), 0.12) : 0.0);
    float side = 0.05 + 0.12 * hash(vec2(id, i + 9.0));
    float b = ink(p.y - top) * step(side, f);
    vec3 far = mix(vec3(0.150, 0.045, 0.105), vec3(0.008, 0.008, 0.020), (i + 0.6) / 3.6);
    vec2 g = vec2((f - side) / (1.0 - side) * (5.0 + floor(4.0 * h)), p.y * (34.0 - i * 4.0));
    vec2 cell = floor(g); vec2 q = fract(g);
    float on = step(0.52 + 0.1 * i, hash(cell + vec2(id * 3.0, i * 7.0))) * step(0.25, q.x) * step(q.x, 0.82) * step(0.3, q.y) * step(q.y, 0.8);
    float k = hash(cell + id);
    float blink = 1.0 - 0.8 * step(0.96, hash(cell + floor(u_time * 0.7) + id));
    vec3 lamp = (k < 0.7 ? vec3(1.35, 0.78, 0.34) : k < 0.88 ? vec3(0.75, 0.95, 1.25) : vec3(1.3, 0.35, 0.6)) * (0.35 + 0.22 * i) * blink * (1.0 + 0.6 * u_kick * step(0.6, k));
    c = mix(c, far + lamp * on, b);
    c += vec3(0.60, 0.20, 0.17) * 0.09 * (1.0 - i / 4.0) * exp(-max(0.0, p.y + 0.55) * 3.0);
  }
  o = vec4(c, 1.0);
}`,

  /** Lụa đỏ gợn sóng. */
  lua: `float fold(vec2 p) {
  vec2 q = vec2(vnoise(p * 1.1 + vec2(0.0, u_time * 0.07)), vnoise(p * 1.1 + vec2(5.2, u_time * 0.06)));
  q += 0.35 * vec2(vnoise(p * 2.3 + 9.0), vnoise(p * 2.3 + 14.0));
  vec2 r = p + 1.5 * q;
  return sin(r.x * 3.1 + r.y * 1.7 + 3.0 * q.x + u_time * 0.25) * 0.5 + 0.35 * sin(r.y * 4.3 - r.x * 2.1 + u_time * 0.18) + 0.05 * sin(r.x * 9.0 + r.y * 5.0);
}
void main() {
  vec2 p = screen() * 1.15 + u_seed; float e = 0.012;
  float h = fold(p);
  vec3 n = normalize(vec3(h - fold(p + vec2(e, 0.0)), h - fold(p + vec2(0.0, e)), e * 2.1));
  vec3 l = normalize(vec3(-0.5, 0.65, 0.6));
  float dif = max(0.0, dot(n, l));
  float spec = pow(max(0.0, dot(reflect(-l, n), vec3(0.0, 0.0, 1.0))), 14.0);
  float rim = pow(1.0 - n.z, 2.5);
  float side = 0.5 + 0.5 * sin(u_seed * 5.0);
  vec3 base = mix(vec3(0.42, 0.012, 0.035), vec3(0.07, 0.05, 0.36), side);
  vec3 c = base * (0.10 + 1.05 * dif) + mix(vec3(1.2, 0.35, 0.25), vec3(0.5, 0.6, 1.4), side) * (spec * (0.55 + 0.5 * u_kick) + rim * 0.12);
  o = vec4(c * (0.75 + 0.35 * h), 1.0);
}`,

  /** Cột đèn đường đêm mưa, một người đứng dưới quầng sáng. */
  cotden: `void main() {
  vec2 p = screen(); vec2 lamp = vec2(0.20, 0.47); float ground = -0.62;
  vec3 warm = vec3(1.25, 0.80, 0.42);
  vec3 c = mix(vec3(0.020, 0.022, 0.034), vec3(0.004, 0.005, 0.011), smoothstep(-0.6, 0.9, p.y));
  // Dãy nhà xa, vài ô cửa còn sáng
  for (float i = 0.0; i < 2.0; i++) {
    float x = p.x * (4.2 - i * 1.4) + i * 7.0 + u_seed; float id = floor(x); float h = hash(vec2(id, i + 2.0));
    float b = ink(p.y - (-0.26 + 0.42 * h * h - 0.10 * i));
    vec2 g = vec2(fract(x) * 5.0, p.y * 24.0);
    float on = step(0.945, hash(floor(g) + id * 3.0)) * step(0.35, fract(g.x)) * step(fract(g.x), 0.8) * step(0.45, fract(g.y));
    c = mix(c, vec3(0.020, 0.021, 0.031) * (1.0 - 0.5 * i) + on * vec3(0.42, 0.27, 0.12) * 0.24, b);
  }
  if (p.y < ground) {
    float far = ground - p.y;
    float n = vnoise(vec2(p.x * 26.0, far * 90.0 + u_time * 0.4)) * 0.6 + vnoise(vec2(p.x * 60.0, far * 190.0 - u_time)) * 0.4;
    c = vec3(0.008, 0.009, 0.014) + warm * 0.55 * exp(-sq((p.x - lamp.x + 0.08) / (0.10 + far * 0.9))) * smoothstep(0.38, 0.85, n) * exp(-far * 2.4);
  }
  // Chụp đèn toả xuống thành hình nón, mưa chỉ thấy được trong quầng sáng
  vec2 q = p - lamp; float down = max(0.0, -q.y);
  float cone = smoothstep(0.62, 0.0, abs(q.x + 0.06 * down) / (0.05 + down * 0.62)) * step(q.y, 0.0) * exp(-down * 1.05);
  float r = length(q);
  c += warm * (cone * 0.30 + 0.020 / (r * r * 14.0 + 0.02) * (0.9 + 0.35 * u_kick));
  for (float i = 0.0; i < 3.0; i++) {
    float n = 26.0 + i * 16.0; vec2 w = vec2((p.x + p.y * 0.07) * n, p.y * 3.4 + u_time * (4.2 + i)); w.y += hash(vec2(floor(w.x), i)) * 7.0;
    float h = hash(floor(w) + i * 5.0); vec2 k = fract(w) - 0.5;
    c += warm * smoothstep(0.10, 0.0, abs(k.x + (h - 0.5) * 0.5)) * smoothstep(0.5, 0.1, abs(k.y)) * step(0.45, h) * (cone * 1.5 + 0.12 * exp(-r * 2.2) + 0.012);
  }
  // Thân cột, cần đèn và dây điện
  float post = min(abs(p.x - 0.33) - 0.009, 9.0); post = max(post, max(p.y - 0.53, ground - p.y));
  float arm = limb(p, vec2(0.33, 0.52), vec2(0.21, 0.505), 0.008, 0.006);
  float hood = max(length((p - lamp - vec2(0.0, 0.012)) * vec2(0.72, 1.5)) - 0.040, lamp.y - 0.002 - p.y);
  for (float i = 0.0; i < 4.0; i++) { float y = 0.52 - i * 0.035 - 0.10 * (1.0 - sq((p.x + 0.35 + i * 0.05) / 0.9)); c = mix(c, vec3(0.002), smoothstep(0.004, 0.001, abs(p.y - y))); }
  c = mix(c, vec3(0.003, 0.003, 0.005) + warm * 0.10 * smoothstep(0.34, 0.32, p.x) * exp(-abs(p.y - 0.4) * 3.0), ink(min(post, min(arm, hood))));
  float who = person(p - vec2(0.02, ground - 0.035), 0.50);
  float lit = smoothstep(-0.022, 0.002, who) * smoothstep(-0.02, 0.06, p.x - 0.0) * 0.55;
  c = mix(c, vec3(0.003, 0.003, 0.005) + warm * lit * smoothstep(ground, 0.0, p.y), ink(who));
  o = vec4(c, 1.0);
}`,

  /** Trưa hè: mây trắng cao ngất, dây điện, hai đứa bạn đứng trên sân thượng. */
  troi: `void main() {
  vec2 p = screen();
  vec3 c = summer(p, u_seed);
  vec2 sun = vec2(0.36, 0.74);
  c += vec3(1.0, 0.92, 0.70) * (0.35 * exp(-length(p - sun) * 3.0) + 0.9 * exp(-length(p - sun) * 14.0)) * (0.85 + 0.3 * u_kick);
  for (float i = 0.0; i < 4.0; i++) { float y = 0.10 - i * 0.052 + p.x * (0.20 + 0.03 * i) - 0.05 * (1.0 - sq(p.x / 0.7)); c = mix(c, vec3(0.012, 0.022, 0.06), smoothstep(0.0036, 0.0012, abs(p.y - y)) * 0.85); }
  float roof = p.y + 0.70;
  float rail = min(abs(p.y + 0.44) - 0.0075, abs(p.y + 0.665) - 0.005);
  rail = min(rail, max(abs(fract(p.x * 13.0) - 0.5) / 13.0 - 0.0028, max(p.y + 0.44, -0.70 - p.y)));
  float duo = min(person(p - vec2(-0.13, -0.705), 0.50), person(p - vec2(0.12, -0.705), 0.455));
  vec3 shade = mix(vec3(0.018, 0.030, 0.085), vec3(0.05, 0.10, 0.24), smoothstep(-0.7, 0.1, p.y));
  c = mix(c, shade * 1.6, ink(rail));
  c = mix(c, shade, ink(duo));
  c = mix(c, mix(vec3(0.010, 0.016, 0.045), vec3(0.06, 0.10, 0.22), smoothstep(-0.09, 0.0, roof)), ink(roof));
  o = vec4(c, 1.0);
}`,

  /** Sân trường mùa thi: dãy lớp tường vàng cửa xanh, phượng đỏ rủ xuống, cánh hoa rơi. */
  phuong: `float crown(vec2 p, float i) {
  float edge = 0.62 - 0.13 * i - 0.62 * smoothstep(0.10, -0.75, p.x) + 0.34 * (fbm(vec2(p.x * 2.8 + i * 5.0, i)) - 0.5) + 0.16 * i;
  return p.y - edge;
}
void main() {
  vec2 p = screen(); vec3 c = summer(p + vec2(0.0, -0.18), u_seed + 2.0);
  float lean = p.x * 0.10, top = 0.10 + lean, y = (p.y - lean * (p.y + 0.62) / 0.72);
  if (p.y < top && p.y > -0.62) {
    float floorY = (y + 0.62) / 0.36; float id = floor(floorY), f = fract(floorY);
    float bay = p.x * 3.1 + 0.25, b = fract(bay);
    vec3 wall = vec3(0.92, 0.56, 0.12) * (0.80 + 0.22 * fbm(p * 7.0));
    vec3 inside = vec3(0.055, 0.050, 0.050) + vec3(0.10, 0.08, 0.05) * vnoise(vec2(bay * 3.0, id * 5.0));
    float hall = step(0.10, b) * step(b, 0.90) * step(0.24, f) * step(f, 0.86);
    vec3 v = mix(wall, inside, hall);
    float door = hall * step(0.30, b) * step(b, 0.70) * step(f, 0.74);
    v = mix(v, vec3(0.035, 0.20, 0.16) * (0.75 + 0.35 * step(0.5, fract(b * 5.0)) * step(0.5, fract(f * 14.0))), door);
    v = mix(v, wall * 1.12, step(abs(f - 0.20), 0.045)); v = mix(v, wall * 0.45, step(abs(f - 0.145), 0.010));
    v = mix(v, vec3(0.55, 0.12, 0.05), step(top - 0.030, p.y));
    c = mix(c, v, ink(p.y - top));
  }
  if (p.y < -0.62) {
    float z = 1.0 / (-p.y - 0.62 + 0.09); vec2 g = vec2(p.x * z, z * 1.4);
    vec3 yard = vec3(0.70, 0.52, 0.36) * (0.82 + 0.25 * fbm(g * 1.6));
    yard *= 1.0 - 0.14 * smoothstep(0.46, 0.5, abs(fract(g.x * 0.5) - 0.5)) - 0.14 * smoothstep(0.46, 0.5, abs(fract(g.y * 0.5) - 0.5));
    yard = mix(yard, vec3(0.10, 0.12, 0.20), smoothstep(0.45, 0.62, fbm(vec2(p.x * 3.0 + 4.0, p.y * 6.0))) * 0.62);
    vec2 k = vec2(p.x * z * 4.0, z * 7.0), id = floor(k), at = fract(k) - 0.5 - (vec2(hash(id), hash(id + 3.0)) - 0.5) * 0.6;
    yard = mix(yard, vec3(0.90, 0.07, 0.03), step(0.55, hash(id + 6.0)) * smoothstep(0.17, 0.12, length(at)) * 0.9);
    c = yard;
  }
  float duo = min(person(p - vec2(0.03, -0.80), 0.40), person(p - vec2(0.20, -0.80), 0.365));
  c = mix(c, vec3(0.045, 0.055, 0.12) + vec3(0.85, 0.87, 0.92) * step(-0.665, p.y) * (1.0 - step(p.x < 0.115 ? -0.468 : -0.502, p.y)), ink(duo));
  // Tán phượng: lá xanh lót dưới, từng bông đỏ năm cánh dày đặc bên trên
  for (float i = 0.0; i < 3.0; i++) {
    float size = 15.0 - 3.5 * i;
    vec2 q = p * size + vec2(i * 7.3 + 0.10 * sin(u_time * 0.9 + i + p.x * 3.0), i * 3.1);
    float leafy = crown(p, i) + 0.10 * (fbm(p * 24.0 + i) - 0.5);
    vec3 green = mix(vec3(0.015, 0.075, 0.012), vec3(0.17, 0.38, 0.05), vnoise(q * 1.7) * vnoise(p * 30.0 + 2.0) * 1.6);
    c = mix(c, green, smoothstep(-0.012, 0.012, leafy + 0.035));
    vec4 top4 = vec4(0.0);
    for (float y = -1.0; y < 2.0; y++) for (float x = -1.0; x < 2.0; x++) {
      vec2 id = floor(q) + vec2(x, y); float h = hash(id + i * 31.0);
      vec2 at = id + 0.5 + (vec2(hash(id + 5.0), hash(id + 8.0)) - 0.5) * 0.7, w = q - at;
      if (crown((at - vec2(i * 7.3, i * 3.1)) / size, i) < 0.02 || h < 0.14 || h < top4.w) continue;
      float r = length(w), a = atan(w.y, w.x) + h * 6.0, petal = 0.60 * (0.62 + 0.38 * cos(a * 5.0));
      float on = smoothstep(petal, petal - 0.06, r);
      vec3 red = mix(vec3(0.62, 0.012, 0.010), vec3(1.20, 0.17, 0.05), clamp(h * 0.9 + w.y * 0.7 - r * 0.3, 0.0, 1.0));
      red = mix(red, vec3(1.1, 0.62, 0.10), smoothstep(0.13, 0.05, r));
      if (on > 0.5) top4 = vec4(red, h);
    }
    c = mix(c, top4.rgb, step(0.001, top4.w));
  }
  for (float i = 0.0; i < 9.0; i++) {
    float h = hash(vec2(i, 3.0 + u_seed)), t = fract(u_time * (0.055 + 0.05 * h) + h * 7.0);
    vec2 q = p - vec2(mix(-0.6, 0.6, hash(vec2(i, 9.0))) + 0.09 * sin(u_time * 1.3 + i * 2.0), mix(1.05, -1.05, t));
    float a = u_time * 2.0 + i; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
    c = mix(c, vec3(1.0, 0.09, 0.04), ink(length(q * vec2(1.0, 1.9)) - 0.013));
  }
  o = vec4(c, 1.0);
}`,

};
export const REELS = ["trang", "bien", "pho", "duong", "thanhpho", "lua"];

const KEEP = 8; // giữ sẵn trên card chừng này ảnh; điện thoại ít bộ nhớ

/** @returns kho hình của một sân khấu */
export function createFilm(gpu) {
  const kept = new Map(); // ảnh của khách đã đưa lên card, cái mới dùng nằm cuối
  let pictures = [];
  let size = [540, 960];

  function upload(source) {
    const hit = kept.get(source);
    if (hit) {
      kept.delete(source);
      kept.set(source, hit);
      return hit;
    }
    const made = { ...gpu.image(source), w: source.width, h: source.height, up: -1 };
    kept.set(source, made);
    if (kept.size > KEEP) {
      const [old, tex] = kept.entries().next().value;
      tex.free();
      kept.delete(old);
    }
    return made;
  }

  return {
    get count() { return pictures.length; },
    /** Đầu mỗi khung hình: danh sách ảnh đang chọn và cỡ khung. */
    open(list, w, h) {
      if (list.length !== pictures.length || list.some((x, i) => x !== pictures[i])) {
        pictures = [...list];
        for (const [source, tex] of kept) if (!pictures.includes(source)) { tex.free(); kept.delete(source); }
      }
      const tall = Math.min(1280, h);
      size = [Math.round((tall * w) / h / 2) * 2, tall];
    },
    /** Ảnh thứ k của khách, hết thì quay vòng; chưa có ảnh nào thì null. */
    picture: (k) => (pictures.length ? upload(pictures[((k % pictures.length) + pictures.length) % pictures.length]) : null),
    /**
     * Hình thứ k ở giây t: ảnh của khách, không có thì cảnh vẽ sẵn lấy lần lượt trong `reel`.
     * @param {{ slot?: number | string, reel?: string[], kick?: number, small?: number }} [o] `slot`: cùng một khung hình mà cần hai cảnh thì để hai ngăn khác nhau;
     *   `small`: vẽ nhỏ lại chừng này lần cho nhẹ, khi hình chỉ hiện trong một ô bé
     */
    plate(k, t, { slot = 0, reel = REELS, kick = 0, small = 1 } = {}) {
      const mine = this.picture(k);
      if (mine) return mine;
      const name = reel[((k % reel.length) + reel.length) % reel.length];
      const seed = Math.floor(dice(k, 77) * 9);
      return { ...gpu.plate(slot, gpu.backdrop(LIB + SCENES[name]), { u_time: t + seed * 31, u_kick: kick, u_seed: seed }, ...size.map((v) => Math.round(v / small / 2) * 2)), up: 1 };
    },
  };
}

/** Phần của hình cần lấy để phủ kín ô có tỉ lệ `aspect` (ngang chia dọc): [phóng ngang, phóng dọc], dọc âm là hình lộn đầu. */
export function fitOf(plate, aspect) {
  const c = coverRect(plate.w, plate.h, aspect, 1);
  return [c.w / plate.w, (plate.up * c.h) / plate.h];
}
/** Bốn mép của phần hình ấy, cho ô ảnh; `zoom` lớn hơn 1 là phóng gần lại, x và y dời đi theo phần còn dư. */
export function crop(plate, aspect, { zoom = 1, x = 0, y = 0 } = {}) {
  const [fx, fy] = fitOf(plate, aspect).map((v) => v / zoom);
  const [cx, cy] = [0.5 + (x * (1 - Math.abs(fx))) / 2, 0.5 + (y * plate.up * (1 - Math.abs(fy))) / 2];
  return [cx - fx / 2, cy - fy / 2, cx + fx / 2, cy + fy / 2];
}
