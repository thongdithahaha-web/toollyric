// Phần chạy trên card đồ hoạ: vẽ chữ và hình trong không gian, gộp nhiều lát thời gian thành nhoè chuyển động,
// loé sáng, rồi một lượt cuối làm rung, tách màu, giật hình, hạt phim.

import { SDF_EDGE, SDF_REACH } from "./glyphs.js";

const STRIDE = 27;
// metal: chữ kim loại; photo: ô ảnh bo góc; led: chữ ghép bằng bóng đèn; window: chữ khoét nhìn thấy ảnh; tri: tam giác chỉ sang phải; glass: chữ thuỷ tinh bẻ cong hình phía sau; sticker: hình dán nền trong suốt; jelly: chữ phồng bóng như kẹo dẻo
export const KIND = { glyph: 0, box: 1, frame: 2, ring: 3, dot: 4, shard: 5, metal: 6, photo: 7, led: 8, window: 9, tri: 10, glass: 11, sticker: 12, jelly: 13 };

const QUAD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_right;
layout(location=2) in vec3 a_up;
layout(location=3) in vec4 a_box;
layout(location=4) in vec4 a_uv;
layout(location=5) in vec4 a_color;
layout(location=6) in vec4 a_look;  // nhoè, dày thêm, viền, loại hình
layout(location=7) in vec2 a_more;  // lõi trắng, cộng sáng
uniform mat4 u_vp;
uniform vec4 u_lens;  // chỗ lấy nét, độ mở, sương mù, sóng sáng
uniform float u_wave;
out vec2 v_uv; out vec2 v_p; out vec4 v_color; flat out vec4 v_look; flat out vec2 v_more; flat out vec2 v_half; out float v_soft;
flat out vec4 v_cell; flat out vec3 v_r; flat out vec3 v_u; flat out vec2 v_em; out vec3 v_w;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = mix(a_box.xy, a_box.zw, c);
  vec3 w = a_pos + a_right * p.x + a_up * p.y;
  gl_Position = u_vp * vec4(w, 1.0);
  float depth = gl_Position.w;
  float em = max(1e-4, length(a_up));
  v_uv = mix(a_uv.xy, a_uv.zw, c);
  v_half = abs(a_box.zw - a_box.xy) * 0.5;
  v_p = (c - 0.5) * v_half * 2.0;
  float blur = u_lens.y * abs(depth - u_lens.x) / em;
  v_soft = a_look.x + min(blur, 0.3);
  float fog = u_lens.z > 0.0 ? exp(-max(0.0, depth - u_lens.x) * u_lens.z) : 1.0;
  float near = u_lens.z > 0.0 ? smoothstep(0.6, 3.0, depth) : 1.0;
  float wave = u_lens.w * exp(-abs(depth - u_wave) * 0.16);
  v_color = vec4(a_color.rgb * (1.0 + wave), a_color.a * fog * near / (1.0 + blur * blur * 14.0));
  v_look = a_look;
  v_more = a_more;
  v_cell = a_uv; v_em = vec2(length(a_right), length(a_up)); v_r = a_right / v_em.x; v_u = a_up / v_em.y; v_w = w;
}`;

const QUAD_FS = `#version 300 es
precision highp float;
uniform sampler2D u_atlas, u_fill;
uniform vec4 u_metal;  // pha chạy của ánh phản chiếu, lệch màu, độ bảy sắc, nhịp
uniform vec3 u_eye;
uniform vec2 u_size;
uniform vec4 u_fit;    // ảnh trong chữ khoét: phóng ngang, dọc, dời ngang, dọc
uniform float u_scout; // 1: chỉ ghi lại chỗ nào có chữ và chữ sáng cỡ nào, xem GUARD bên dưới
in vec2 v_uv; in vec2 v_p; in vec4 v_color; flat in vec4 v_look; flat in vec2 v_more; flat in vec2 v_half; in float v_soft;
flat in vec4 v_cell; flat in vec3 v_r; flat in vec3 v_u; flat in vec2 v_em; in vec3 v_w;
out vec4 o;
float sdf(vec2 uv) { return (textureLod(u_atlas, uv, 0.0).r - ${SDF_EDGE.toFixed(3)}) * ${SDF_REACH.toFixed(5)}; }
vec2 cellAt(vec2 p) { return mix(v_cell.xy, v_cell.zw, p / (2.0 * v_half) + 0.5); }
/** Phòng chụp quanh chữ: sàn tối, dải đèn ngang chân trời, hai hộp đèn phía trên. */
vec3 studio(vec3 r) {
  float y = r.y + 0.10 * sin(r.x * 3.1 + u_metal.x) + 0.05 * sin(r.x * 7.3 - u_metal.x * 1.7);
  vec3 c = mix(vec3(0.015, 0.016, 0.03), vec3(0.16, 0.18, 0.26), smoothstep(-0.9, 0.02, y));
  c += vec3(1.25, 1.22, 1.18) * smoothstep(0.03, 0.09, y) * (1.0 - smoothstep(0.16, 0.5, y));
  c += vec3(0.10, 0.13, 0.24) * smoothstep(0.3, 0.6, y);
  c += vec3(1.5, 1.55, 1.7) * smoothstep(0.62, 0.74, y) * (0.55 + 0.45 * sin(r.x * 4.0 + u_metal.x * 0.8));
  c += vec3(2.2) * pow(max(0.0, dot(r, normalize(vec3(sin(u_metal.x * 0.6), 0.55, 0.62)))), 60.0);
  vec3 rainbow = 0.55 + 0.45 * cos(6.2832 * (y * 0.75 + r.x * 0.32 + u_metal.y + vec3(0.0, 0.33, 0.67)));
  return c * mix(vec3(1.0), rainbow * 1.45, u_metal.z);
}
void main() {
  int kind = int(v_look.w + 0.5);
  bool letter = kind == 0 || kind == 6 || kind == 8 || kind == 9 || kind == 11 || kind == 13;
  if (u_scout > 0.5 && (!letter || (v_more.y > 0.5 && v_look.x > 0.03))) discard; // quầng sáng quanh chữ thì không tính
  vec4 pic = texture(u_fill, kind == 9 ? (gl_FragCoord.xy / u_size - 0.5) * u_fit.xy + 0.5 + u_fit.zw : v_uv);
  float a; float s;
  if (letter) {
    s = sdf(v_uv) + v_look.y;
  } else if (kind == 1 || kind == 7) {
    float r = min(v_look.z, min(v_half.x, v_half.y));
    vec2 q = abs(v_p) - v_half + r;
    s = r - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
  } else if (kind == 2) {
    vec2 q = v_half - abs(v_p); s = min(q.x, q.y); s = min(s, v_look.z - s);
  } else if (kind == 3) {
    s = v_look.z * 0.5 - abs(length(v_p) - v_half.x + v_look.z);
  } else if (kind == 4 || kind == 12) {
    s = 0.0;
  } else if (kind == 10) {
    s = min(v_p.x + v_half.x, ((v_half.x - v_p.x) * v_half.y / (2.0 * v_half.x) - abs(v_p.y)) * 0.86);
  } else {
    s = min(v_half.y - abs(v_p.y) , (v_half.x - abs(v_p.x)) * 0.4 );
  }
  float aa = max(fwidth(s) * 0.75, 1e-5) + (letter ? min(v_soft, 0.13) : v_soft);
  if (kind == 4) { float r = length(v_p) / v_half.x; a = pow(max(0.0, 1.0 - r), 2.2); }
  else if (kind == 12) a = pic.a;
  else if (kind == 8) {
    // Bảng đèn: bóng đèn đứng yên trên màn, chữ chạy qua thì bóng nào nằm trong nét chữ bóng ấy sáng.
    vec2 away = (floor(v_w.xy / v_look.z) + 0.5) * v_look.z - v_w.xy;
    float on = smoothstep(-0.018, 0.022, sdf(cellAt(clamp(v_p + away / v_em, -v_half, v_half))));
    float d = length(away) / v_look.z;
    a = on * (smoothstep(0.46, 0.30, d) + 0.16 * smoothstep(0.75, 0.2, d));
  } else {
    a = smoothstep(-aa, aa, s);
    if (kind == 0 && v_look.z > 0.0) a *= 1.0 - smoothstep(-aa, aa, s - v_look.z);
    if (letter) { vec2 q = v_half - abs(v_p); a *= smoothstep(0.0, 0.09, min(q.x, q.y)); }
  }
  a *= v_color.a;
  if (a < 0.002) discard;
  float core = kind == 0 ? v_more.x * smoothstep(0.012, 0.06, s) : v_more.x;
  vec3 rgb = mix(v_color.rgb, vec3(max(max(v_color.r, v_color.g), v_color.b)), clamp(core, 0.0, 1.0));
  if (kind == 12) rgb = pic.rgb / max(pic.a, 0.004) * v_color.rgb;
  if (kind == 7 || kind == 9) rgb = pic.rgb * v_color.rgb + v_more.x;
  if (kind == 9 && v_look.z != 0.0) {
    // Chữ khoét: giấy sáng thì ép ảnh trong nét chữ tối lại, giấy tối thì nâng ảnh lên, không để chữ trùng màu giấy.
    float y = max(dot(rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0005);
    if (v_look.z > 0.0) rgb = max(vec3(0.0), mix(vec3(y), rgb, 1.35 - 0.6 * min(1.0, y))); // ép tối dễ xỉn nên đẩy màu tươi lên bù
    rgb = v_look.z > 0.0 ? rgb * (v_look.z * (1.0 - exp(-y / v_look.z)) / y + 0.09) : (1.0 + v_look.z) * rgb - v_look.z;
  }
  if (kind == 6) {
    // Mép chữ vát tròn: độ nghiêng lấy từ khoảng cách tới mép.
    float e = 0.016;
    vec2 g = vec2(sdf(cellAt(v_p + vec2(e, 0.0))) - sdf(cellAt(v_p - vec2(e, 0.0))), sdf(cellAt(v_p + vec2(0.0, e))) - sdf(cellAt(v_p - vec2(0.0, e)))) / (2.0 * e);
    float rise = clamp(s / 0.095, 0.0, 1.0);
    float steep = sqrt(max(0.0, 1.0 - rise * rise));
    vec3 n = normalize(-(v_r * g.x + v_u * g.y) * steep * 1.7 + cross(v_r, v_u));
    vec3 r = reflect(normalize(v_w - u_eye), n);
    rgb = studio(r) * v_color.rgb * (0.72 + 0.28 * smoothstep(0.0, 0.03, s));
  }
  if (kind == 11) {
    // Thuỷ tinh: mép vát bẻ cong hình phía sau, mỗi màu lệch một chút nên viền chữ ánh cầu vồng.
    float e = 0.020, deep = 0.17;
    vec2 g = vec2(sdf(cellAt(v_p + vec2(e, 0.0))) - sdf(cellAt(v_p - vec2(e, 0.0))), sdf(cellAt(v_p + vec2(0.0, e))) - sdf(cellAt(v_p - vec2(0.0, e)))) / (2.0 * e);
    float rise = clamp(s / deep, 0.0, 1.0);
    float slope = 1.0 - rise; slope *= slope;
    vec2 n = (v_r.xy * g.x + v_u.xy * g.y) * slope;
    vec2 at = (gl_FragCoord.xy / u_size - 0.5) * u_fit.xy + 0.5 + u_fit.zw, push = n * vec2(1.0, u_size.x / u_size.y) * v_look.z;
    vec3 bent = vec3(0.0);
    for (float i = 0.0; i < 6.0; i++) {
      float k = i / 5.0;
      vec3 w = vec3(1.0 - k, 1.0 - abs(k * 2.0 - 1.0), k) * vec3(0.333, 0.417, 0.333);
      bent += textureLod(u_fill, at - push * (0.86 + 0.34 * k), 1.6 + 2.0 * slope).rgb * w;
    }
    vec3 dir = normalize(vec3(-n * 1.5, 0.75));
    vec2 lamp = vec2(sin(u_metal.x * 0.5) * 0.6, 0.75);
    float shine = pow(max(0.0, dot(dir, normalize(vec3(lamp, 0.55)))), 26.0) + 0.45 * pow(max(0.0, dot(dir, normalize(vec3(-lamp, 0.6)))), 18.0);
    float rim = smoothstep(0.035, 0.0, s), sweep = exp(-pow((v_w.x * 0.8 + v_w.y * 0.35 - u_metal.y) * 0.9, 2.0));
    rgb = bent * v_color.rgb * 1.45 + vec3(0.03) + vec3(1.0, 0.98, 0.95) * (shine * 1.5 + rim * (0.35 + 0.5 * max(0.0, -g.y)) + sweep * (0.10 + 0.9 * slope) * 0.8) + v_more.x;
  }
  if (kind == 13) {
    // Kẹo dẻo: lòng chữ phồng tròn như gối, trong trong ở mép, trên lưng có vệt bóng của cửa sổ.
    float e = 0.020, deep = 0.125;
    vec2 g = vec2(sdf(cellAt(v_p + vec2(e, 0.0))) - sdf(cellAt(v_p - vec2(e, 0.0))), sdf(cellAt(v_p + vec2(0.0, e))) - sdf(cellAt(v_p - vec2(0.0, e)))) / (2.0 * e);
    float rise = clamp(s / deep, 0.0, 1.0), slope = sqrt(max(0.0, 1.0 - rise * rise * (2.0 - rise)));
    vec3 n = normalize(vec3(-(v_r.xy * g.x + v_u.xy * g.y) * slope, 0.28 + 0.9 * rise));
    vec3 key = normalize(vec3(-0.38, 0.80, 0.62));
    float lit = 0.5 + 0.5 * dot(n, key);
    vec3 base = v_color.rgb, deepTone = base * base * 0.55 + base * 0.12;
    rgb = mix(deepTone, base, smoothstep(0.18, 0.80, lit));
    rgb += base * 0.42 * pow(max(0.0, dot(n, normalize(vec3(0.30, -0.85, 0.42)))), 2.0);  // ánh sáng xuyên qua kẹo ở mép dưới
    float shine = dot(n, normalize(key + vec3(0.0, 0.0, 1.0)));
    rgb += vec3(1.0) * (smoothstep(0.945, 0.975, shine) * 0.80 + 0.22 * smoothstep(0.80, 0.98, shine)) * smoothstep(0.012, 0.045, s);
    rgb = rgb * (0.80 + 0.20 * smoothstep(0.0, 0.02, s)) + v_more.x;
  }
  o = u_scout > 0.5 ? vec4(dot(min(rgb, vec3(1.0)), vec3(0.2126, 0.7152, 0.0722)) * a, 0.0, 0.0, a) : vec4(rgb * a, a * (1.0 - v_more.y));
}`;

const FULL_VS = `#version 300 es
out vec2 v_uv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); v_uv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const head = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
float hash(vec2 p);
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;

const COPY_FS = `${head}uniform sampler2D u_tex; uniform float u_k; void main() { o = texture(u_tex, v_uv) * u_k; }`;

// Giữ cho chữ đọc được dù màu nào, ảnh nào: quanh chữ sáng mà nền phía sau cũng sáng thì dịu riêng chỗ nền ấy xuống.
// Nền vốn đã tối, hay chữ sậm trên giấy sáng, thì không đụng tới.
const GUARD = { shrink: 8, most: 0.2, film: 0.8 }; // tấm dò nhỏ đi mấy lần; nền sau chữ sáng nhất chừng này để chữ trắng nổi hơn nền ít nhất bốn lần; lượt cuối tráng kiểu phim thì sáng lên thêm chừng nào

const JOIN_FS = `${head}uniform sampler2D u_back, u_front, u_near; uniform float u_guard, u_most;
void main() {
  vec4 f = texture(u_front, v_uv); vec3 b = texture(u_back, v_uv).rgb;
  if (u_guard > 0.0) {
    vec4 n = texture(u_near, v_uv);
    float light = smoothstep(0.10, 0.30, n.r / max(n.a, 0.001)) * smoothstep(0.0, 0.22, n.a);
    float glare = mix(n.g, dot(b, vec3(0.2126, 0.7152, 0.0722)), 0.5);
    b *= mix(1.0, min(1.0, u_most / max(glare, 0.001)), light * u_guard);
  }
  o = vec4(b * (1.0 - min(1.0, f.a)) + f.rgb, 1.0);
}`;
/** Thu nền nhỏ lại, ghi độ sáng của nó cạnh chỗ có chữ. */
const NEAR_FS = `${head}uniform sampler2D u_text, u_back; uniform vec2 u_px;
void main() {
  float l = 0.0;
  for (float y = -1.5; y < 2.0; y++) for (float x = -1.5; x < 2.0; x++) l += min(dot(texture(u_back, v_uv + vec2(x, y) * 2.0 * u_px).rgb, vec3(0.2126, 0.7152, 0.0722)), 4.0);
  vec4 t = texture(u_text, v_uv); o = vec4(t.r, l / 16.0, 0.0, t.a);
}`;
const SOFTEN_FS = `${head}uniform sampler2D u_tex; uniform vec2 u_step;
void main() { vec4 c = vec4(0.0); float all = 0.0; for (float i = -7.0; i < 8.0; i++) { float w = exp(-i * i * 0.045); c += texture(u_tex, v_uv + u_step * i) * w; all += w; } o = c / all; }`;

const DOWN_FS = `${head}uniform sampler2D u_tex; uniform vec2 u_px; uniform float u_cut;
vec3 s(float x, float y) { return texture(u_tex, v_uv + vec2(x, y) * u_px).rgb; }
void main() {
  vec3 c = s(0.,0.) * 0.125 + (s(-2.,2.) + s(2.,2.) + s(-2.,-2.) + s(2.,-2.)) * 0.03125
    + (s(0.,2.) + s(-2.,0.) + s(2.,0.) + s(0.,-2.)) * 0.0625 + (s(-1.,1.) + s(1.,1.) + s(-1.,-1.) + s(1.,-1.)) * 0.125;
  if (u_cut > 0.0) { float l = max(max(c.r, c.g), c.b); c *= smoothstep(u_cut * 0.6, u_cut * 1.6, l); c = min(c, vec3(24.0)); }
  o = vec4(c, 1.0);
}`;

const UP_FS = `${head}uniform sampler2D u_tex; uniform vec2 u_px; uniform float u_k;
vec3 s(float x, float y) { return texture(u_tex, v_uv + vec2(x, y) * u_px).rgb; }
void main() {
  vec3 c = s(0.,0.) * 4.0 + (s(-1.,0.) + s(1.,0.) + s(0.,1.) + s(0.,-1.)) * 2.0 + s(-1.,1.) + s(1.,1.) + s(-1.,-1.) + s(1.,-1.);
  o = vec4(c / 16.0 * u_k, 1.0);
}`;

const LAST_FS = `${head}
uniform sampler2D u_hdr, u_bloom;
uniform vec2 u_size, u_shift;
uniform float u_frame, u_zoom, u_rot, u_blur, u_split, u_glitch, u_seed, u_flash, u_invert, u_mirror, u_barrel, u_scan, u_grain, u_vig, u_glow, u_light, u_tone, u_sat, u_tear, u_bars, u_time, u_rain, u_leak, u_dust, u_duo, u_contrast, u_streak, u_wash;
uniform vec2 u_dry;
uniform vec3 u_flashColor, u_leakColor, u_shade, u_lite, u_streakColor, u_dyeLow, u_dyeHigh;
/** Giọt nước trên kính như thấu kính nhỏ: trả về chỗ nhìn lệch đi, có giọt hay không, sáng tối ở mép giọt. */
vec4 bead(vec2 p, float grid, float t) {
  p *= grid;
  vec2 id = floor(p), f = fract(p) - 0.5;
  float n = hash(id + grid);
  vec2 c = (vec2(hash(id + 1.7), hash(id + 9.2)) - 0.5) * 0.5;
  float life = fract(t * 0.05 * (0.4 + n) + n * 7.3);
  float r = 0.27 * n * n * smoothstep(0.0, 0.05, life) * (1.0 - smoothstep(0.75, 1.0, life)) + 1e-4;
  vec2 d = (f - c) * vec2(1.0, 0.86);
  float m = smoothstep(r, r * 0.8, length(d));
  return vec4(-d / grid * 7.0 * m, m, m * dot(d / r, vec2(-0.35, 0.8)));
}
vec4 runner(vec2 p, float cols, float t) {
  float col = floor(p.x * cols);
  float n = hash(vec2(col, cols));
  float y = p.y * 1.35 + t * 0.05 * (0.5 + n) + n * 9.0;
  float m = hash(vec2(col, floor(y)) + cols);
  float slip = fract(t * (0.10 + 0.16 * m) + m * 3.0);
  float at = 0.9 - 0.8 * (slip + 0.06 * sin(slip * 25.0) * (1.0 - slip));
  float fy = fract(y);
  float wave = 0.10 * sin(fy * 11.0 + m * 20.0) * (1.0 - fy);
  vec2 d = vec2((fract(p.x * cols) - 0.5 - (m - 0.5) * 0.55 - wave) / cols, (fy - at) / 1.35);
  float r = 0.0125 + 0.013 * m;
  float show = step(0.35, m) * smoothstep(0.0, 0.05, slip) * (1.0 - smoothstep(0.93, 1.0, slip));
  float drop = smoothstep(r, r * 0.8, length(d * vec2(1.0, 0.8))) * show;
  float wet = clamp(1.0 - d.y * 3.2, 0.0, 1.0);
  float tail = step(0.0, d.y) * smoothstep(r * 0.62 * wet, r * 0.4 * wet, abs(d.x)) * show * wet * smoothstep(0.35, 0.75, vnoise(vec2(col * 7.0, fy * 34.0)));
  float k = max(drop, tail * 0.8);
  return vec4(-d * vec2(1.0, drop) * 6.0 * k, k, k * dot(d / r, vec2(-0.35, 0.8)) * drop);
}
vec4 rain(vec2 uv) {
  vec2 p = vec2(uv.x * u_size.x / u_size.y, uv.y);
  // u_dry: khối chữ nằm giữa ở đâu, cao tới đâu. Giọt nào tới đó cũng tan, khỏi khoét mất nét chữ.
  float far = abs(uv.y - u_dry.x) / u_dry.y;
  float free = smoothstep(0.9, 1.35, far);
  vec4 a = (bead(p, 26.0, u_time) + bead(p + 3.7, 15.0, u_time) * 0.9) * free;
  vec4 b = runner(p, 7.0, u_time);
  vec4 c = runner(p * 1.45 + 5.0, 6.0, u_time * 1.15);
  vec4 big = c.z > b.z ? c : b;
  big *= free;
  return big.z > 0.05 ? big : a;
}
vec2 warp(vec2 uv) {
  float aspect = u_size.x / u_size.y;
  vec2 p = uv - 0.5;
  p *= 1.0 + u_barrel * dot(p, p) * 1.6;
  if (u_glitch > 0.001) {
    float row = floor((p.y + 0.5) * mix(9.0, 34.0, hash(vec2(u_seed, 3.0))));
    float hit = step(1.0 - u_glitch * 0.62, hash(vec2(row, u_seed)));
    p.x += hit * (hash(vec2(row, u_seed + 7.0)) - 0.5) * 0.34 * u_glitch;
  }
  if (u_tear > 0.001) {
    float y = p.y + 0.5;
    float band = (y - fract(u_seed * 0.13)) * 16.0; band = exp(-band * band);
    p.x += band * u_tear * 0.22 * (hash(vec2(floor(y * u_size.y / 3.0), u_frame)) - 0.25);
    p.x += u_tear * 0.004 * sin(y * 90.0 + u_frame * 1.7);
  }
  p.x *= aspect;
  float c = cos(u_rot), s = sin(u_rot);
  p = mat2(c, -s, s, c) * p / u_zoom + u_shift;
  p.x /= aspect;
  if (u_mirror > 1.001) p *= u_mirror;
  p += 0.5;
  return u_mirror > 1.001 ? abs(mod(p + 1.0, 2.0) - 1.0) : p;
}
vec3 look(vec2 uv) {
  vec2 e = smoothstep(vec2(-0.002), vec2(0.002), uv) * smoothstep(vec2(-0.002), vec2(0.002), 1.0 - uv);
  return (texture(u_hdr, uv).rgb + texture(u_bloom, uv).rgb * u_glow) * mix(1.0, e.x * e.y, step(0.001, u_barrel));
}
void main() {
  vec2 uv = warp(v_uv);
  vec4 wet = vec4(0.0);
  if (u_rain > 0.0) { wet = rain(v_uv) * u_rain; uv = clamp(uv + wet.xy, 0.001, 0.999); }
  vec2 dir = v_uv - 0.5;
  vec3 c = vec3(0.0);
  float reach = u_blur * 0.32;
  float spread = u_split * 0.03;
  if (reach + spread < 0.0006) c = look(uv);
  else {
    // Nhoè theo tia từ giữa hình, mỗi lát lệch một chút màu như ánh sáng qua lăng kính.
    vec3 all = vec3(0.0);
    float jitter = hash(gl_FragCoord.xy + u_frame) / 14.0;
    vec2 side = dir * (reach + spread * 1.6) + vec2(spread * 0.55, 0.0);
    for (int i = 0; i < 14; i++) {
      float k = (float(i) / 13.0 + jitter) - 0.5;
      vec3 w = clamp(vec3(1.0 - abs(k * 2.0 - 0.7) * 1.25, 1.0 - abs(k * 2.0) * 1.25, 1.0 - abs(k * 2.0 + 0.7) * 1.25), 0.0, 1.0) + 0.02;
      w = mix(vec3(1.0), w * 2.0, clamp(u_split * 3.0, 0.0, 1.0));
      c += look(uv - side * k) * w;
      all += w;
    }
    c /= all;
  }
  if (u_streak > 0.001) {
    // Ống kính phim: chỗ chói kéo thành vệt sáng nằm ngang.
    vec3 s = vec3(0.0);
    for (float i = -7.0; i < 8.0; i++) s += texture(u_bloom, uv + vec2((i + hash(gl_FragCoord.xy) - 0.5) * 0.045, 0.0)).rgb * exp(-abs(i) * 0.33);
    c += max(s / 6.0 - 0.25, 0.0) * u_streakColor * u_streak;
  }
  c *= u_light * (1.0 + wet.w * 0.55 - wet.z * 0.12);
  if (u_leak > 0.001) {
    // Ánh sáng lọt vào cuộn phim: hai vệt ấm trôi chậm ở mép khung.
    vec2 q = v_uv - vec2(0.5 + 0.66 * cos(u_time * 0.31 + 1.0), 0.5 + 0.5 * sin(u_time * 0.23));
    vec2 k = v_uv - vec2(0.5 - 0.7 * cos(u_time * 0.19), 0.5 + 0.62 * sin(u_time * 0.41 + 2.0));
    c += u_leakColor * u_leak * (exp(-dot(q, q) * 5.0) + 0.6 * exp(-dot(k, k) * 9.0)) * (0.8 + 0.4 * vnoise(v_uv * 3.0 + u_time));
  }
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, u_sat);
  c += u_flashColor * u_flash;
  vec3 film = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  c = mix(clamp(c, 0.0, 1.0), film, u_tone);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c = mix(c, mix(u_shade, u_lite, smoothstep(0.0, 1.0, dot(c, vec3(0.3, 0.58, 0.12)))), u_duo);
  c = clamp((c - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  if (u_wash > 0.001) {
    // Nhuộm theo bảng màu: chỗ tối một màu, chỗ sáng một màu, còn trắng với đen giữ nguyên nên chữ vẫn rõ.
    float y = dot(c, vec3(0.3, 0.58, 0.12));
    vec3 dye = mix(u_dyeLow, u_dyeHigh, smoothstep(0.05, 0.75, y));
    float dull = 1.0 - (max(max(dye.r, dye.g), dye.b) - min(min(dye.r, dye.g), dye.b));
    vec3 flat_ = mix(c, vec3(y), 0.55 + 0.4 * dull * dull);
    c = mix(c, flat_ + 2.4 * (dye - dot(dye, vec3(0.3, 0.58, 0.12))) * flat_ * (1.0 - flat_), u_wash);
    c = clamp(c, 0.0, 1.0);
  }
  if (u_dust > 0.001) {
    float f = floor(u_time * 12.0);
    float x = hash(vec2(f, 5.0));
    c += u_dust * 0.10 * step(0.55, hash(vec2(f, 8.0))) * smoothstep(0.0016, 0.0, abs(v_uv.x - x - 0.004 * sin(v_uv.y * 9.0 + f)));
    for (int i = 0; i < 5; i++) {
      vec2 at = vec2(hash(vec2(f, float(i))), hash(vec2(float(i), f + 3.0)));
      vec2 q = (v_uv - at) * vec2(u_size.x / u_size.y, 1.0);
      float size = 0.0015 + 0.004 * hash(at) * hash(at + 1.0);
      c += u_dust * (hash(at + 2.0) > 0.4 ? 0.5 : -0.5) * smoothstep(size, size * 0.3, length(q * vec2(1.0, 1.0 + 2.0 * hash(at + 4.0))) + 0.002 * vnoise(q * 700.0));
    }
  }
  c = mix(c, 1.0 - c, u_invert);
  float line = v_uv.y * u_size.y / max(2.0, u_size.y / 420.0);
  c *= 1.0 - u_scan * (0.5 + 0.5 * cos(line * 6.2832)) * 0.42;
  c *= mix(vec3(1.0), 0.82 + 0.36 * vec3(step(fract(v_uv.x * u_size.x / 4.0), 0.34), step(abs(fract(v_uv.x * u_size.x / 4.0) - 0.5), 0.17), step(0.66, fract(v_uv.x * u_size.x / 4.0))), u_scan * 0.5);
  c *= 1.0 - u_vig * smoothstep(0.35, 0.95, length(dir * vec2(0.92, 1.1)) * 1.25);
  c += (hash(gl_FragCoord.xy + fract(u_frame * 0.618) * 917.0) - 0.5) * u_grain;
  c *= 1.0 - step(0.5 - u_bars, abs(v_uv.y - 0.5));
  o = vec4(c, 1.0);
}`;

/** Gom các hình cần vẽ của một lát thời gian. */
export class Batch {
  constructor(room = 2048) {
    this.data = new Float32Array(room * STRIDE);
    this.count = 0;
  }
  clear() { this.count = 0; return this; }
  /**
   * @param {number[]} pos chỗ đặt, @param {number[]} right @param {number[]} up hai cạnh của ô (dài bằng một em)
   * @param {{ box: number[], uv?: number[], color: number[], alpha?: number, soft?: number, grow?: number, line?: number, kind?: number, core?: number, add?: number }} q
   */
  push(pos, right, up, { box, uv, color, alpha = 1, soft = 0, grow = 0, line = 0, kind = KIND.box, core = 0, add = 0 }) {
    if (alpha <= 0.003) return;
    if ((this.count + 1) * STRIDE > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    const d = this.data;
    let i = this.count++ * STRIDE;
    d[i++] = pos[0]; d[i++] = pos[1]; d[i++] = pos[2];
    d[i++] = right[0]; d[i++] = right[1]; d[i++] = right[2];
    d[i++] = up[0]; d[i++] = up[1]; d[i++] = up[2];
    d[i++] = box[0]; d[i++] = box[1]; d[i++] = box[2]; d[i++] = box[3];
    if (uv) { d[i++] = uv[0]; d[i++] = uv[1]; d[i++] = uv[2]; d[i++] = uv[3]; } else { d[i++] = 0; d[i++] = 0; d[i++] = 0; d[i++] = 0; }
    d[i++] = color[0]; d[i++] = color[1]; d[i++] = color[2]; d[i++] = alpha;
    d[i++] = soft; d[i++] = grow; d[i++] = line; d[i++] = kind;
    d[i++] = core; d[i++] = add;
  }
  /** Một ô ảnh, `m` là phép đặt trên mặt phẳng, `uv` là phần ảnh cần lấy (xem `crop`). */
  photo([a, b, c, d, x, y], w, h, uv, q) {
    this.push([x, y, 0], [a, b, 0], [c, d, 0], { color: [1, 1, 1], ...q, box: [-w / 2, -h / 2, w / 2, h / 2], uv, kind: KIND.photo });
  }
  /** Một hình dán (xem stickers.js), `m` là phép đặt trên mặt phẳng. */
  sticker([a, b, c, d, x, y], w, h, uv, q) {
    this.push([x, y, 0], [a, b, 0], [c, d, 0], { color: [1, 1, 1], ...q, box: [-w / 2, -h / 2, w / 2, h / 2], uv, kind: KIND.sticker });
  }
  /** Một chữ cái; `pos` là chân chữ, `right` và `up` dài bằng cỡ chữ. */
  glyph(cell, pos, right, up, q) {
    this.push(pos, right, up, { ...q, box: [cell.x0, cell.y0, cell.x1, cell.y1], uv: [cell.u0, cell.v0, cell.u1, cell.v1], kind: q.kind ?? KIND.glyph });
  }
}

const CALM = {
  shift: [0, 0], zoom: 1, rot: 0, blur: 0, split: 0, glitch: 0, seed: 0, flash: 0, flashColor: [1, 1, 1], invert: 0, mirror: 1, barrel: 0,
  scan: 0, grain: 0.05, vig: 0.5, glow: 0.7, light: 1, tone: 1, sat: 1.1, tear: 0, bars: 0,
  time: 0, rain: 0, dry: [0.5, 0.2], leak: 0, leakColor: [1.6, 0.55, 0.16], dust: 0, duo: 0, shade: [0, 0, 0], lite: [1, 1, 1], contrast: 1, streak: 0, streakColor: [0.6, 0.8, 1.4], wash: 0, dyeLow: [0, 0, 0], dyeHigh: [1, 1, 1],
};

/** Bộ vẽ, hoặc null nếu máy không có WebGL2. */
export function createGpu() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const wide = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  const FORMAT = wide ? gl.RGBA16F : gl.RGBA8;

  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const made = new Map();
  /** Bắt đầu dịch rồi trả về liền, không chờ: hỏi kết quả ngay là cả trang đứng hình tới khi dịch xong. Đã dịch rồi thì dùng lại. */
  function program(vs, fs) {
    const key = `${vs}\n${fs}`;
    if (made.has(key)) return made.get(key);
    const p = gl.createProgram();
    const parts = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, text]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    const prog = { p, parts, at: null, films: [] };
    made.set(key, prog);
    return prog;
  }
  /** Lần dùng đầu tiên: chờ dịch xong, hỏng thì báo, rồi ghi lại chỗ đưa số vào. */
  function learn(prog) {
    const { p, parts } = prog;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(parts.map((s) => gl.getShaderInfoLog(s)).join("\n") || gl.getProgramInfoLog(p));
    prog.at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name, type } = gl.getActiveUniform(p, i);
      prog.at[name.replace(/\[0\]$/, "")] = { place: gl.getUniformLocation(p, name), type };
    }
    prog.films = Object.keys(prog.at).filter((k) => prog.at[k].type === gl.SAMPLER_2D);
    for (const s of parts) gl.deleteShader(s);
  }
  function use(prog, values) {
    if (!prog.at) learn(prog);
    gl.useProgram(prog.p);
    let unit = 0;
    for (const [name, v] of Object.entries(values)) {
      const u = prog.at[name];
      if (!u) continue;
      if (u.type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, v);
        gl.uniform1i(u.place, unit++);
      } else if (u.type === gl.FLOAT) typeof v === "number" ? gl.uniform1f(u.place, v) : gl.uniform1fv(u.place, v);
      else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.place, v);
      else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.place, v);
      else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.place, v);
      else if (u.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(u.place, false, v);
    }
    // Ảnh nào không đưa vào thì trỏ sang tấm trắng; để trống là nó đọc nhầm ngay tấm đang vẽ và cả lượt vẽ bị bỏ.
    for (const name of prog.films) {
      if (values[name]) continue;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, blank);
      gl.uniform1i(prog.at[name].place, unit++);
    }
  }

  const progs = {
    quad: program(QUAD_VS, QUAD_FS), copy: program(FULL_VS, COPY_FS), join: program(FULL_VS, JOIN_FS),
    down: program(FULL_VS, DOWN_FS), up: program(FULL_VS, UP_FS), last: program(FULL_VS, LAST_FS), near: program(FULL_VS, NEAR_FS), soften: program(FULL_VS, SOFTEN_FS),
  };
  for (const prog of Object.values(progs)) learn(prog); // thiếu một cái là không vẽ được gì, nên hỏng thì biết ngay từ đầu

  /** `steps`: kèm các bản nhỏ dần, để lúc cần nền nhoè thì lấy bản nhỏ. */
  function newTarget(w, h, steps = false) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (steps) gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, wide ? FORMAT : gl.SRGB8_ALPHA8, w, h);
    else gl.texStorage2D(gl.TEXTURE_2D, 1, FORMAT, w, h);
    for (const [k, v] of [["MIN_FILTER", steps ? "LINEAR_MIPMAP_LINEAR" : "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) {
      gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
    }
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); } };
  }

  function newVao(buffer, sizes = [3, 3, 3, 4, 4, 4, 4, 2]) {
    const stride = sizes.reduce((s, n) => s + n, 0) * 4;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let offset = 0;
    for (const [i, size] of sizes.entries()) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(i, 1);
      offset += size * 4;
    }
    gl.bindVertexArray(null);
    return vao;
  }

  const sent = []; // mốc cuối của từng khung đã gửi mà card chưa vẽ xong
  const plates = {};
  const sheets = {};
  const blank = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, blank);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const empty = gl.createVertexArray();
  const live = { buffer: gl.createBuffer(), room: 0 };
  live.vao = newVao(live.buffer);
  let t = null; // các tấm vẽ nháp theo cỡ khung hình

  function resize(w, h) {
    if (t && t.w === w && t.h === h) return;
    if (t) for (const x of [t.back, t.slice, t.front, t.hdr, t.low, ...t.scout, ...t.chain]) x?.free();
    canvas.width = w;
    canvas.height = h;
    const chain = [];
    for (let [cw, ch, i] = [w >> 1, h >> 1, 0]; i < 6 && ch > 8; i++, cw >>= 1, ch >>= 1) chain.push(newTarget(Math.max(1, cw), Math.max(1, ch)));
    const [sw, sh] = [w, h].map((v) => Math.max(1, Math.ceil(v / GUARD.shrink)));
    t = { w, h, scout: [newTarget(sw, sh), newTarget(sw, sh)], back: newTarget(w, h), slice: newTarget(w, h), front: newTarget(w, h), hdr: newTarget(w, h), chain };
  }

  function into(target, w = target?.w, h = target?.h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null);
    gl.viewport(0, 0, w, h);
  }
  function full(prog, values) {
    use(prog, values);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function quads(vao, count, view, { atlas, fill, fit = [1, 1, 0, 0] }, size, scout) {
    if (!count) return;
    use(progs.quad, {
      u_scout: scout ? 1 : 0,
      u_vp: view.vp, u_lens: view.lens, u_wave: view.wave, u_atlas: atlas, u_fill: fill ?? blank, u_fit: fit, u_size: size,
      u_metal: view.metal ?? [0, 0, 0, 0], u_eye: view.eye ?? [0, 0, 24],
    });
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
  /** Vẽ các lớp chồng lên nhau vào tấm đang mở. `scout`: chỉ dò chỗ có chữ. */
  function paint(view, layers, size, scout = false) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const layer of layers) {
      const { still, batch, cloud } = layer;
      const seen = layer.view ?? view;
      if (still && !scout) quads(still.vao, still.count, seen, layer, size);
      if (batch?.count) {
        gl.bindBuffer(gl.ARRAY_BUFFER, live.buffer);
        const bytes = batch.data.subarray(0, batch.count * STRIDE);
        if (bytes.byteLength > live.room) live.room = bytes.byteLength * 2;
        gl.bufferData(gl.ARRAY_BUFFER, live.room, gl.STREAM_DRAW);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, bytes);
        quads(live.vao, batch.count, seen, layer, size, scout);
      }
      if (cloud?.count && !scout) {
        use(layer.prog, { u_vp: seen.vp, u_size: size, ...layer.values });
        gl.bindVertexArray(cloud.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cloud.count);
      }
    }
  }

  return {
    gl, canvas, program,
    /** Còn shader nào chưa dịch xong. Trình duyệt không cho hỏi thì coi như xong. */
    get compiling() {
      return Boolean(parallel) && !gl.isContextLost() && [...made.values()].some((x) => !x.at && !gl.getProgramParameter(x.p, parallel.COMPLETION_STATUS_KHR));
    },
    /** Đánh dấu cuối khung vừa vẽ. */
    mark() {
      sent.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
      gl.flush();
    },
    /** Card còn nợ mấy khung. Nợ nhiều mà cứ dồn thêm thì hình trễ dần rồi đứng hẳn. */
    get owed() {
      while (sent.length && (gl.isContextLost() || gl.getSyncParameter(sent[0], gl.SYNC_STATUS) === gl.SIGNALED)) gl.deleteSync(sent.shift());
      return sent.length;
    },
    /** Việc phải xong trước khi một tấm riêng được vẽ. */
    ready: () => {},
    /** Nền riêng của từng kiểu, dịch một lần rồi dùng mãi. */
    backdrop(fs) {
      return program(FULL_VS, head + fs);
    },
    /** Vẽ riêng một tấm (một cảnh phim nền) để các mẫu dùng như dùng ảnh. */
    plate(slot, prog, values, w, h) {
      let p = plates[slot];
      const key = JSON.stringify([w, h, values]);
      if (p?.prog === prog && p.key === key) return p; // cảnh đứng yên thì khỏi vẽ lại
      if (p?.w !== w || p?.h !== h) {
        p?.free();
        p = plates[slot] = newTarget(w, h, true);
      }
      Object.assign(p, { prog, key });
      gl.disable(gl.BLEND);
      into(p);
      full(prog, { u_size: [w, h], ...values });
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      return p;
    },
    /** Vẽ chữ ra một tấm riêng, nền trong suốt, kèm các bản nhoè dần: để mặt đường, mặt nước soi bóng lại hay màn hình chiếu lên. */
    sheet(slot, w, h, view, layers) {
      let p = sheets[slot];
      if (p?.w !== w || p?.h !== h) {
        p?.free();
        p = sheets[slot] = newTarget(w, h, true);
      }
      this.ready();
      into(p);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      paint(view, layers, [w, h]);
      gl.disable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      return p.tex;
    },
    /** Đám hạt: mỗi hạt vài con số gửi lên một lần, card tự tính chỗ đứng theo thời gian. `sizes` là số con số của từng thuộc tính. */
    cloud(data, sizes) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const stride = sizes.reduce((s, n) => s + n, 0);
      const vao = newVao(buffer, sizes);
      return { vao, count: data.length / stride, free() { gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); } };
    },
    /** Cảnh đứng yên (vách code, hạt bụi) chỉ gửi lên card một lần. */
    still(batch) {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.count * STRIDE), gl.STATIC_DRAW);
      const vao = newVao(buffer);
      return { vao, count: batch.count, free() { gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); } };
    },
    /** Hàng đầu của tấm này là mép trên của ảnh, nên lúc vẽ phải lật chiều dọc. `clear`: ảnh có chỗ trong suốt. */
    image(source, { clear = false } = {}) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, clear);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return { tex, free: () => gl.deleteTexture(tex) };
    },

    /**
     * @param {{ w: number, h: number, frame: number, backdrop: { prog: object, values: object, small?: number },
     *   guard?: number, slices: number, slice: (i: number) => { view: object, layers: { still?: object, batch?: Batch, atlas: WebGLTexture, fill?: WebGLTexture, fit?: number[] }[] }, post: Partial<typeof CALM> }} job
     */
    draw({ w, h, frame, backdrop, slices, slice, post, guard = 1 }) {
      resize(w, h);
      gl.disable(gl.BLEND);
      // Cảnh nặng mà vốn mờ ảo thì vẽ nhỏ rồi kéo giãn ra, mắt không thấy khác mà nhẹ hẳn.
      const [lw, lh] = [w, h].map((v) => Math.round(v / (backdrop.small ?? 1)));
      const low = lw < w;
      if (low && t.low?.w !== lw) {
        t.low?.free();
        t.low = newTarget(lw, lh);
      }
      into(low ? t.low : t.back);
      full(backdrop.prog, { u_size: [lw, lh], u_frame: frame, ...backdrop.values });
      if (low) {
        into(t.back);
        full(progs.copy, { u_tex: t.low.tex, u_k: 1 });
      }

      into(t.front);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (let i = 0; i < slices; i++) {
        const { view, layers } = slice(i);
        into(slices > 1 ? t.slice : t.front);
        if (slices > 1) gl.clear(gl.COLOR_BUFFER_BIT);
        paint(view, layers, [w, h]);
        if (slices > 1) {
          into(t.front);
          gl.blendFunc(gl.ONE, gl.ONE);
          full(progs.copy, { u_tex: t.slice.tex, u_k: 1 / slices });
        }
        if (guard && i === slices >> 1) {
          into(t.scout[0]);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.blendEquation(gl.MAX);
          paint(view, layers, [t.scout[0].w, t.scout[0].h], true);
          gl.blendEquation(gl.FUNC_ADD);
        }
      }
      gl.disable(gl.BLEND);
      if (guard) {
        const [a, b] = t.scout;
        into(b);
        full(progs.near, { u_text: a.tex, u_back: t.back.tex, u_px: [1 / w, 1 / h] });
        into(a);
        full(progs.soften, { u_tex: b.tex, u_step: [2.6 / a.w, 0] });
        into(b);
        full(progs.soften, { u_tex: a.tex, u_step: [0, 2.6 / a.h] });
      }

      into(t.hdr);
      full(progs.join, { u_back: t.back.tex, u_front: t.front.tex, u_near: t.scout[1].tex, u_guard: guard, u_most: GUARD.most / (1 + GUARD.film * (post.tone ?? CALM.tone)) });
      let from = t.hdr;
      for (const [i, to] of t.chain.entries()) {
        into(to);
        full(progs.down, { u_tex: from.tex, u_px: [1 / from.w, 1 / from.h], u_cut: i ? 0 : post.cut ?? 0.9 });
        from = to;
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = t.chain.length - 1; i > 0; i--) {
        into(t.chain[i - 1]);
        full(progs.up, { u_tex: t.chain[i].tex, u_px: [1 / t.chain[i].w, 1 / t.chain[i].h], u_k: 0.85 });
      }
      gl.disable(gl.BLEND);

      into(null, w, h);
      const values = { u_hdr: t.hdr.tex, u_bloom: t.chain[0].tex, u_size: [w, h], u_frame: frame % 997 };
      for (const [k, v] of Object.entries({ ...CALM, ...post })) values[`u_${k}`] = v;
      values.u_glow *= 0.32;
      full(progs.last, values);
      return canvas;
    },
  };
}
