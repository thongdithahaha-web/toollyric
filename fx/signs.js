// Đám ký tự: hàng nghìn ký tự code bay trong không gian, luôn quay mặt về máy quay. Mỗi mẫu tự viết đường bay,
// ở đây lo phần chung: chọn ký tự, đưa lên card, vẽ cho nét.

import { SDF_EDGE } from "./glyphs.js";
import { dice } from "./kit.js";

const VS = (path) => `#version 300 es
precision highp float;
layout(location=0) in vec4 a_home;
layout(location=1) in vec4 a_seed;
layout(location=2) in vec4 a_uv;
layout(location=3) in vec4 a_box;
layout(location=4) in vec4 a_more;
uniform mat4 u_vp; uniform vec2 u_size, u_lens; uniform float u_time;
out vec2 v_uv; out vec4 v_c;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
vec3 swirl(vec3 p, float t) {
  return vec3(sin(p.y * 0.9 + t * 1.1) + sin(p.z * 1.3 - t * 0.7), sin(p.z * 0.8 + t * 0.9) + sin(p.x * 1.2 + t * 0.6), sin(p.x * 1.0 - t * 0.8) + sin(p.y * 1.4 + t)) * 0.5;
}
${path}
void main() {
  vec3 p; float size, turn; vec4 ink;
  fly(p, size, turn, ink);
  vec4 at = u_vp * vec4(p, 1.0);
  if (at.w < 0.2 || ink.a < 0.004 || size < 0.0005) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 q = (mix(a_box.xy, a_box.zw, c) - vec2(0.3, 0.35)) * size;
  q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q;
  gl_Position = at + vec4(q * u_lens, 0.0, 0.0);
  v_uv = mix(a_uv.xy, a_uv.zw, c); v_c = ink;
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D u_atlas; uniform float u_add, u_bold;
in vec2 v_uv; in vec4 v_c; out vec4 o;
void main() {
  float s = textureLod(u_atlas, v_uv, 0.0).r - ${SDF_EDGE.toFixed(3)} + u_bold;
  float aa = max(fwidth(s) * 0.7, 0.01), a = smoothstep(-aa, aa, s) * v_c.a;
  if (a < 0.004) discard;
  o = vec4(v_c.rgb * a, a * (1.0 - u_add));
}`;

/** @param {string} path thân hàm `void fly(out vec3 p, out float size, out float turn, out vec4 ink)` viết bằng GLSL */
export const signProg = (gpu, path) => gpu.program(VS(path), FS);

/** Ký tự hay gặp trong code, chen chữ cái lấy từ lời bài hát. */
export function signsOf(rows, extra = "01{}[]()<>/;=+*#$&!?") {
  const said = rows.map((r) => r.code).join("").replace(/\s/g, "");
  return [...extra, ...Array.from(said).filter((_, i) => i % 3 === 0).slice(0, 40)];
}

/**
 * @param {{ home: number[], seed?: number[], more?: number[], ch?: string }[]} grains `home` bốn số, `more` bốn số tuỳ mẫu
 * @returns đám ký tự đã nằm trên card; hết dùng thì gọi `free`
 */
export function signCloud(gpu, font, grains, signs, key = 1) {
  const data = new Float32Array(grains.length * 20);
  grains.forEach(({ home, seed, more, ch }, i) => {
    let cell = font.get(ch ?? signs[Math.floor(dice(i, key, 11) * signs.length)]);
    if (cell.blank) cell = font.get("1");
    data.set([...home, ...(seed ?? [1, 2, 3, 4].map((k) => dice(i, key, k))), cell.u0, cell.v0, cell.u1, cell.v1, cell.x0, cell.y0, cell.x1, cell.y1, ...(more ?? [0, 0, 0, 0])], i * 20);
  });
  return gpu.cloud(data, [4, 4, 4, 4, 4]);
}
