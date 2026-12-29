// Nền là phim: hình đang chiếu, hình vừa qua và cú chuyển cảnh giữa hai hình (phóng qua, quật ngang, xoay, loé, cắt sọc, hoà tan).

import { fitOf } from "./footage.js";
import { clamp } from "./kit.js";

export const WAY = { cut: 0, zoom: 1, left: 2, right: 3, up: 4, spin: 5, flash: 6, strips: 7, melt: 8 };

const FS = `uniform sampler2D u_a, u_b; uniform vec2 u_size;
uniform vec4 u_fit;          // phần lấy của hình mới, rồi của hình cũ
uniform vec4 u_camA, u_camB; // phóng, xoay, dời ngang, dời dọc
uniform float u_go, u_way, u_span, u_soft, u_sat, u_floor, u_tame;
uniform vec3 u_gain, u_tint;
vec2 fold(vec2 p) { return abs(mod(p + 1.0, 2.0) - 1.0); }
vec3 read(bool old, vec2 uv, float lod) { return old ? textureLod(u_b, uv, lod).rgb : textureLod(u_a, uv, lod).rgb; }
vec3 shot(bool old, vec2 uv, float grow, float turn) {
  vec4 cam = old ? u_camB : u_camA;
  vec2 fit = old ? u_fit.zw : u_fit.xy;
  vec2 size = vec2(old ? textureSize(u_b, 0) : textureSize(u_a, 0));
  float asp = u_size.x / u_size.y, zoom = cam.x * grow, r = cam.y + turn;
  vec2 p = (uv - 0.5) * vec2(asp, 1.0);
  p = mat2(cos(r), -sin(r), sin(r), cos(r)) * p / zoom;
  p = fold(p / vec2(asp, 1.0) + 0.5 + cam.zw);
  vec2 q = (p - 0.5) * fit + 0.5;
  float lod = max(0.0, log2(size.x * abs(fit.x) / u_size.x / zoom)) + u_soft;
  if (u_soft < 0.5) return read(old, q, lod);
  // Nền nhoè: lấy bản nhỏ rồi rải quanh cho khỏi thấy ô vuông.
  vec3 c = vec3(0.0);
  float a = hash(gl_FragCoord.xy) * 6.2832;
  for (float i = 0.0; i < 10.0; i++) {
    float d = sqrt((i + 0.5) / 10.0) * exp2(lod) * 1.5;
    c += read(old, clamp(q + vec2(cos(a + i * 2.4), sin(a + i * 2.4)) * d / size, 0.002, 0.998), lod);
  }
  return c / 10.0;
}
float snap(float x) { return x < 0.5 ? 16.0 * x * x * x * x * x : 1.0 - pow(2.0 - 2.0 * x, 5.0) / 2.0; }
vec3 at(float f, vec2 uv) {
  int way = int(u_way + 0.5);
  float g = 1.0 - f;
  if (way == 1) return f < 0.5 ? shot(true, uv, 1.0 + 22.0 * f * f * f, 0.0) : shot(false, uv, 1.0 - 4.8 * g * g * g, 0.0);
  if (way == 2) { float x = uv.x + snap(f); return x < 1.0 ? shot(true, vec2(x, uv.y), 1.0, 0.0) : shot(false, vec2(x - 1.0, uv.y), 1.0, 0.0); }
  if (way == 3) { float x = uv.x - snap(f); return x > 0.0 ? shot(true, vec2(x, uv.y), 1.0, 0.0) : shot(false, vec2(x + 1.0, uv.y), 1.0, 0.0); }
  if (way == 4) { float y = uv.y - snap(f); return y > 0.0 ? shot(true, vec2(uv.x, y), 1.0, 0.0) : shot(false, vec2(uv.x, y + 1.0), 1.0, 0.0); }
  if (way == 5) return f < 0.5 ? shot(true, uv, 1.0 + 6.0 * f * f, 10.0 * f * f * f) : shot(false, uv, 1.0 + 6.0 * g * g, -10.0 * g * g * g);
  if (way == 6) return shot(f < 0.4, uv, 1.0 + 0.12 * g, 0.0) + vec3(1.0, 0.94, 0.86) * 2.2 * exp(-abs(f - 0.42) * 9.0);
  if (way == 7) { float k = floor(uv.x * 5.0); float y = uv.y - snap(clamp(f * 1.5 - 0.125 * k, 0.0, 1.0)) * (mod(k, 2.0) < 0.5 ? 1.0 : -1.0); return shot(y >= 0.0 && y <= 1.0, vec2(uv.x, fract(y)), 1.0, 0.0); }
  if (way == 8) return mix(shot(true, uv, 1.0, 0.0), shot(false, uv, 1.0, 0.0), smoothstep(0.0, 1.0, f));
  return shot(false, uv, 1.0, 0.0);
}
void main() {
  vec3 c = vec3(0.0);
  if (u_go >= 1.0 || u_way < 0.5) c = shot(false, v_uv, 1.0, 0.0);
  else if (u_way > 7.5) c = at(u_go, v_uv);
  else {
    float j = hash(gl_FragCoord.xy + 3.0);
    for (float i = 0.0; i < 12.0; i++) c += at(clamp(u_go + ((i + j) / 12.0 - 0.5) * u_span, 0.0, 1.0), v_uv);
    c /= 12.0;
  }
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, u_sat) * u_gain + u_tint;
  c /= 1.0 + u_tame * max(0.0, dot(c, vec3(0.2126, 0.7152, 0.0722)) - 0.12) * 5.0;
  c *= 1.0 - u_floor * smoothstep(0.62, 0.0, v_uv.y);
  o = vec4(c, 1.0);
}`;

/** @returns hàm dựng nền từ hai hình; xem chú thích của từng số trong thân hàm */
export function createScreen(gpu) {
  const prog = gpu.backdrop(FS);
  /**
   * @param {{ plate: object, cam?: number[] }} a hình mới
   * @param {{ plate: object, cam?: number[] } | null} b hình cũ, chỉ cần trong lúc chuyển cảnh
   * @param {{ go?: number, way?: number, long?: number, soft?: number, sat?: number, gain?: number | number[], tint?: number[], floor?: number, tame?: number, aspect: number }} o
   *   `go` 0..1 chuyển được tới đâu, `long` cú chuyển dài mấy giây, `soft` độ nhoè, `floor` làm tối phần dưới, `tame` dìu chỗ chói xuống cho chữ trắng nổi lên
   */
  return (a, b, { go = 1, way = 0, long = 0.3, soft = 0, sat = 1, gain = 1, tint = [0, 0, 0], floor = 0, tame = 0, aspect }) => ({
    prog,
    values: {
      u_a: a.plate.tex, u_b: (b ?? a).plate.tex, u_fit: [...fitOf(a.plate, aspect), ...fitOf((b ?? a).plate, aspect)],
      u_camA: a.cam ?? [1, 0, 0, 0], u_camB: (b ?? a).cam ?? [1, 0, 0, 0],
      u_go: b ? clamp(go) : 1, u_way: way, u_span: 0.022 / long, u_soft: soft, u_sat: sat, u_floor: floor, u_tame: tame,
      u_gain: Array.isArray(gain) ? gain : [gain, gain, gain], u_tint: tint,
    },
  });
}
