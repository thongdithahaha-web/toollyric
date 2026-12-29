// Mẫu "Bụi sao": hàng vạn hạt sáng xoáy trong không gian, tới chữ nào thì tụ lại thành chữ ấy, trống nện thì bắn tung ra, hết câu thì gió cuốn đi.

import { Batch } from "./gpu.js";
import { axes, biteShots, camera, clamp, dice, early, ease, light, mix, mix3, place, scale3, shotAt, spin, sway, vivid, wrap } from "./kit.js";

const GRAINS = 26000; // số hạt của một câu
const WIND = 0.75; // câu cũ bay hết trong chừng này giây sau khi câu mới vào
const EARLY = 0.42; // gió nổi lên trước khi câu mới vào nhiều nhất chừng này giây
const KEEP = 3;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 a_home;  // chỗ đứng trong chữ, rồi sắc độ
layout(location=1) in vec4 a_seed;
layout(location=2) in float a_on;   // giây chữ này vang lên
uniform mat4 u_vp; uniform vec2 u_size; uniform vec3 u_right, u_up, u_out, u_hot, u_cool;
uniform float u_time, u_open, u_end, u_kick, u_heat, u_beat, u_dot, u_focus;
out vec2 v_p; out vec3 v_c;
vec3 swirl(vec3 p, float t) {
  return vec3(sin(p.y * 0.9 + t * 1.1) + sin(p.z * 1.3 - t * 0.7), sin(p.z * 0.8 + t * 0.9) + sin(p.x * 1.2 + t * 0.6), sin(p.x * 1.0 - t * 0.8) + sin(p.y * 1.4 + t)) * 0.5;
}
vec3 at(float t) {
  // Lúc chưa tới lượt: bay thành cơn lốc quanh khung hình
  float r = 2.6 + 7.5 * pow(a_seed.y, 0.8), a = a_seed.z * 6.2832 + t * (0.55 + 2.2 / r);
  vec3 cloud = vec3(cos(a) * r, (a_seed.w - 0.5) * 17.0 + 1.2 * sin(a * 2.0 + a_seed.x * 6.0), sin(a) * r * 0.9 - 1.0);
  cloud += swirl(cloud, t) * 0.8;
  // Trong chữ: rung khẽ, sóng nhạc chạy qua, cú trống hất văng một ít hạt
  vec3 h = a_home.xyz;
  h.z += sin(length(a_home.xy) * 1.3 - u_beat * 6.2832) * 0.30 * u_heat;
  h += swirl(a_home.xyz * 2.0 + a_seed.xyz * 3.0, t * 1.6) * (0.012 + 0.03 * a_seed.x * a_seed.x);
  float loose = pow(a_seed.w, 9.0);
  h += normalize(vec3(a_home.xy * 0.35 + (a_seed.xy - 0.5) * 2.0, (a_seed.z - 0.5) * 3.0)) * u_kick * (0.05 + 4.2 * loose) * (0.35 + u_heat);
  vec3 home = u_right * h.x + u_up * h.y + u_out * h.z;
  float k = clamp((t - a_on + 0.50 - 0.16 * a_seed.x) / 0.46, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k); k = 1.0 - (1.0 - k) * (1.0 - k);
  vec3 p = mix(cloud, home, k) + swirl(home * 0.7 + a_seed.xyz * 2.0, t) * sin(k * 3.1416) * 1.5;
  // Hết câu: gió thổi từ trái sang phải, bóc dần từng hạt
  float g = max(0.0, t - u_end - 0.24 * (a_home.x / 9.0 + 0.5) - 0.08 * a_seed.x) * 1.5;
  float go = g * g;
  return p + vec3(5.0 + 9.0 * a_seed.y, 2.0 + 5.0 * (a_seed.w - 0.35), 12.0 * (a_seed.z - 0.42)) * go * 1.7 + swirl(p * 0.55 + 3.0, t * 1.3) * min(1.4, g * 3.2);
}
void main() {
  vec3 w = at(u_time);
  vec4 now = u_vp * vec4(w, 1.0), old = u_vp * vec4(at(u_time - u_open), 1.0);
  float in_ = clamp((u_time - a_on + 0.50) / 0.4, 0.0, 1.0), g = max(0.0, u_time - u_end - 0.24 * (a_home.x / 9.0 + 0.5)) * 1.5;
  float life = (0.10 + 0.90 * in_) * (1.0 - smoothstep(0.25, 0.85, g));
  if (now.w < 0.5 || old.w < 0.5 || life < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 a = now.xy / now.w, b = old.xy / old.w, asp = vec2(u_size.x / u_size.y, 1.0);
  vec2 along = (a - b) * asp; float len = length(along);
  vec2 dir = len > 1e-5 ? along / len : vec2(1.0, 0.0);
  float star = pow(a_seed.x, 26.0);
  float base = u_dot * (0.6 + 0.8 * a_seed.y + 3.2 * star) / now.w;
  float blur = abs(now.w - u_focus) * 0.0011 * (now.w < u_focus ? 1.8 : 1.0);
  float r = max(base + blur, 1.1 / u_size.y);
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 off = dir * c.x * (r + len * 0.5) + vec2(-dir.y, dir.x) * c.y * r;
  gl_Position = vec4((mix(a, b, 0.5) * asp + off) / asp, 0.0, 1.0);
  v_p = c;
  float wash = clamp(a_home.w + 0.25 * sin(u_time * 0.8 + a_home.x * 0.6), 0.0, 1.0);
  vec3 ink = mix(u_cool, u_hot, wash);
  float flash = exp(-max(0.0, u_time - a_on) * 6.0) * in_;
  ink = mix(ink, vec3(max(max(ink.r, ink.g), ink.b)), 0.06 + 0.5 * flash + 0.6 * star);
  float twinkle = 0.75 + 0.45 * sin(u_time * (5.0 + 9.0 * a_seed.z) + a_seed.w * 40.0);
  v_c = ink * life * twinkle * (0.36 + 0.75 * flash + 0.45 * u_kick * u_heat + 4.5 * star) * min(1.0, (base * base) / (r * r)) * r / (r + len * 0.5);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 v_p; in vec3 v_c; out vec4 o;
void main() { float d = dot(v_p, v_p); if (d > 1.0) discard; o = vec4(v_c * (1.0 - d) * (1.0 - d) * 1.6, 0.0); }`;

const BACK = `uniform vec2 u_size, u_fit; uniform sampler2D u_film; uniform float u_time, u_kick, u_heat, u_has, u_dim, u_bung; uniform vec3 u_hot, u_cool; uniform vec2 u_aim;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(u_size.x / u_size.y, 1.0) * 2.0 - u_aim;
  float r = length(p * vec2(1.0, 0.8)), a = atan(p.y, p.x);
  // Khói sau lưng chữ, sáng từ giữa ra
  vec2 q = p * 1.15; vec2 w = vec2(fbm(q + u_time * 0.05), fbm(q + 5.2 - u_time * 0.04));
  float smoke = fbm(q * 1.2 + w * 2.2 + vec2(0.0, -u_time * 0.06));
  vec3 tint = mix(u_cool, u_hot, clamp(0.5 + p.x * 0.7 + (w.x - 0.5) * 1.6, 0.0, 1.0));
  vec3 c = tint * smoke * smoke * (0.36 * exp(-r * 1.5) + 0.018) * (0.75 + 0.9 * u_kick * u_heat);
  // Luồng sáng xoè từ sau chữ
  float ray = vnoise(vec2(a * 7.0 + u_time * 0.10, u_time * 0.25)) * vnoise(vec2(a * 17.0 - u_time * 0.16, 3.0));
  c += tint * ray * exp(-r * 1.9) * (0.10 + 0.42 * u_kick * u_heat);
  // Vòng sóng loé ra lúc nhạc bung
  c += mix(tint, vec3(1.0), 0.4) * exp(-abs(r - u_bung * 2.2) * 26.0) * exp(-u_bung * 2.6) * 1.4;
  if (u_has > 0.5) { vec3 im = textureLod(u_film, (v_uv - 0.5) * u_fit * (0.94 - 0.03 * u_kick) + 0.5, 2.5).rgb * (0.55 - 0.45 * u_dim) * (0.6 + 0.5 * u_kick); im *= min(1.0, mix(0.10, 0.5, smoothstep(0.55, 1.5, r)) / max(0.001, dot(im, vec3(0.2126, 0.7152, 0.0722)))); c = c * 0.7 + im; }
  o = vec4(c + vec3(0.0016, 0.0016, 0.004), 1.0);
}`;

export const dust = {
  id: "dust",
  name: "Bụi sao",
  tags: ["remix", "3d"],
  pace: [4, 2],
  fonts: [{ css: '900 {}px "Be Vietnam Pro", "JetBrainsMono"', dots: 1400 }],

  setup({ gpu, film, fonts: [big], shots, theme }) {
    const scenes = biteShots(shots, 4, 14).map((s, i) => ({
      ...s, i, words: wrap(big, s.words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") })), { width: 7.9, size: 3.0, gap: 0.22, lead: 1.2, most: 4, tall: 9 }).words, side: i % 2 ? 1 : -1,
    }));
    const clouds = new Map();
    return {
      scenes, film, gpu, big, clouds, live: new Batch(256), prog: gpu.program(VS, FS), backdrop: gpu.backdrop(BACK),
      hot: vivid(light(theme.id), 2.1), cool: vivid(light(theme.fn), 2.1),
      free() { for (const c of clouds.values()) c.free(); },
    };
  },

  /** Hạt của một câu, dựng lúc cần rồi giữ lại vài câu gần nhất. */
  cloud(s, scene) {
    if (s.clouds.has(scene.i)) return s.clouds.get(scene.i);
    const glyphs = scene.words.flatMap((w) => w.shape.glyphs.map((g) => ({ w, g, room: g.cell.adv * w.size * w.size })));
    const total = glyphs.reduce((sum, x) => sum + x.room, 0) || 1;
    const rows = [];
    glyphs.forEach(({ w, g, room }, n) => {
      const spots = g.cell.dots;
      const many = Math.round((GRAINS * room) / total);
      for (let k = 0; spots?.length && k < many; k++) {
        const j = (k * 2) % spots.length;
        const x = w.cx + (g.x - w.shape.width / 2 + spots[j] + spin(n, k, 1) * 0.004) * w.size;
        const y = w.cy + (spots[j + 1] - 0.35 + spin(n, k, 2) * 0.004) * w.size;
        rows.push([x, y, spin(n, k, 3) * 0.16 * w.size, clamp(0.5 - x / 9 + y / 14), dice(n, k, 4), dice(n, k, 5), dice(n, k, 6), dice(n, k, 7), w.t]);
      }
    });
    // Xáo lên, để máy yếu chỉ vẽ một phần đầu mà chữ nào cũng đủ hạt.
    rows.forEach((_, i) => { const j = Math.floor(dice(i, scene.i, 9) * rows.length); [rows[i], rows[j]] = [rows[j], rows[i]]; });
    const made = s.gpu.cloud(Float32Array.from(rows.flat()), [4, 4, 1]);
    s.clouds.set(scene.i, made);
    if (s.clouds.size > KEEP) {
      const [old, c] = s.clouds.entries().next().value;
      c.free();
      s.clouds.delete(old);
    }
    return made;
  },

  slide: () => 0.03,

  slice(s, t, pulse, aspect, { open, h }) {
    const i = shotAt(s.scenes, t);
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const bung = pulse.bung(t);
    const beat = pulse.beat(t);
    const eye = [Math.sin(t * 0.32) * 4.4 + sway(t, 1) * 0.6, sway(t, 2) * 1.5, 15.2 - kick * 0.9 * heat - Math.exp(-bung * 2.4) * 4];
    const vp = camera(eye, [0, 0, 0], [Math.sin(sway(t, 4) * 0.06), 1, 0], 0.98, aspect);
    const out = s.live.clear();
    const layers = [];
    // Máy yếu xem trước ở khung nhỏ thì bớt hạt và cho hạt to hơn.
    const share = clamp(h / 1280, 0.35, 1);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene || (scene !== s.scenes[i] && t - scene.until > WIND)) continue;
      const run = clamp((t - scene.at) / Math.max(0.5, scene.until - scene.at));
      const a = axes(scene.side * mix(0.34, -0.12, run), spin(scene.i, 1) * 0.12, spin(scene.i, 2) * 0.05);
      const cloud = this.cloud(s, scene);
      layers.push({
        cloud: { vao: cloud.vao, count: Math.floor(cloud.count * share) }, prog: s.prog,
        values: { u_time: t, u_open: open, u_end: scene.until - early(scene, EARLY), u_kick: kick, u_heat: heat, u_beat: beat.phase, u_dot: 0.024 / Math.sqrt(share), u_focus: eye[2], u_right: a.right, u_up: a.up, u_out: a.out, u_hot: s.hot, u_cool: s.cool },
      });
      // Lót một lớp chữ mờ cho dễ đọc.
      const gone = clamp((t - scene.until + early(scene, EARLY)) / 0.2);
      for (const w of scene.words) {
        const on = ease.out((t - w.t + 0.06) / 0.2) * (1 - gone);
        if (on <= 0) continue;
        const flash = Math.exp(-Math.max(0, t - w.t) * 6);
        for (const g of w.shape.glyphs) {
          const at = place([0, 0, 0], a, w.cx + (g.x - w.shape.width / 2) * w.size, w.cy - 0.35 * w.size, 0);
          const ink = mix3(s.cool, s.hot, clamp(0.5 - w.cx / 9 + w.cy / 14));
          out.glyph(g.cell, at, scale3(a.right, w.size), scale3(a.up, w.size), { color: scale3(ink, 0.34 + flash * 0.45), alpha: 0.85 * on });
        }
      }
    }
    return { view: { vp, lens: [eye[2], 0, 0, 0], wave: 0, eye }, layers: [{ batch: out, atlas: s.big.texture }, ...layers] };
  },

  backdrop(s, t, pulse, { image, dim }) {
    return {
      prog: s.backdrop, small: 2,
      values: { u_time: t, u_kick: pulse.kick(t, 6), u_heat: pulse.heat(t), u_bung: Math.min(9, pulse.bung(t)), u_hot: s.hot, u_cool: s.cool, u_aim: [Math.sin(t * 0.32) * -0.06, 0], u_dim: dim, u_has: image ? 1 : 0, ...(image && { u_film: image.tex, u_fit: image.fit }) },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 10);
    const bung = pulse.bung(t);
    return {
      tone: 0.8, cut: 0.6, glow: 0.42 + kick * 0.2 * heat, sat: 1.15, vig: 0.55, grain: 0.04, light: 1.2 + Math.exp(-bung * 6) * 0.8,
      split: 0.04 + kick * kick * 0.12 * heat + Math.exp(-bung * 3) * 0.4, blur: kick * kick * 0.05 * heat + Math.exp(-bung * 4) * 0.35,
    };
  },
};
