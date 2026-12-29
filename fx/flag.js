// Mẫu "Phố cờ đỏ": sáng nắng trong phố cũ tường vàng, cờ đỏ sao vàng giăng kín trên đầu, cô gái áo dài nón lá đi phía trước.

import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, leaving, light, mix, shape2, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";

const BACK = `uniform sampler2D u_film; uniform vec2 u_size, u_fit, u_look; uniform float u_time, u_walk, u_kick, u_has, u_dim, u_breeze; uniform vec3 u_hot, u_air; uniform float u_dye;
const float HALF = 2.9;
float sq(float x) { return x * x; }
float limb(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 q = p - a, v = b - a; float k = clamp(dot(q, v) / dot(v, v), 0.0, 1.0); return length(q - v * k) - mix(r0, r1, k); }
float star(vec2 p, float r) {
  const vec2 k1 = vec2(0.809016994, -0.587785252), k2 = vec2(-k1.x, k1.y);
  p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2; p.x = abs(p.x); p.y -= r;
  vec2 ba = 0.382 * vec2(-k1.y, k1.x) - vec2(0.0, 1.0); float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
vec3 sky(vec2 q) {
  vec3 c = mix(vec3(0.78, 0.86, 0.92), vec3(0.16, 0.42, 0.80), smoothstep(-0.05, 0.75, q.y));
  float d = fbm(vec2(q.x * 2.6 + u_time * 0.015, q.y * 4.2 + 2.0));
  c = mix(c, u_air * (0.45 + 0.55 * smoothstep(0.75, -0.05, q.y)), u_dye * 0.75);
  c = mix(c, vec3(1.0, 0.98, 0.94), smoothstep(0.50, 0.80, d) * 0.85);
  return c + vec3(1.0, 0.78, 0.42) * 0.55 * exp(-length(q - vec2(0.10, 0.10)) * 4.0);
}
/** Vách nhà phố cổ: vữa vàng loang lổ, cửa chớp xanh, ban công sắt, giàn hoa giấy. */
vec3 wall(float z, float y, float who, float lod) {
  vec2 g = vec2(z / 2.7 + who * 0.37, y / 3.1); vec2 id = floor(g), f = fract(g);
  float house = floor(z / 5.4 + who * 0.4);
  vec3 lime = mix(vec3(0.90, 0.47, 0.055), vec3(0.84, 0.60, 0.17), hash(vec2(house, who + 3.0)));
  lime = mix(lime, u_air * (0.55 + 0.25 * hash(vec2(house, who + 7.0))), u_dye * 0.8); // đổi màu thì đổi vôi tường với trời, lá cờ giữ nguyên
  float old = fbm(vec2(z * 0.9, y * 0.7 + who * 5.0));
  vec3 c = lime * (0.62 + 0.62 * old) * (1.0 - 0.35 * smoothstep(0.4, 0.0, y / 3.0) * vnoise(vec2(z * 2.0, y * 3.0)));
  vec2 w = (f - vec2(0.5, 0.52)) * vec2(2.7, 3.1); // cửa rộng 1,2 mét, cao 1,8 mét
  float frame = max(abs(w.x) - 0.70, abs(w.y) - 0.98), shut = max(abs(w.x) - 0.60, abs(w.y) - 0.88);
  vec3 wood = mix(vec3(0.030, 0.17, 0.12), vec3(0.045, 0.20, 0.27), step(0.6, hash(vec2(house, 9.0 + who))));
  float slat = mix(0.62 + 0.38 * smoothstep(0.2, 0.5, abs(fract(w.y * 9.0) - 0.5)), 0.8, smoothstep(0.5, 3.0, lod));
  float open = step(0.55, hash(id + who * 3.0)) * step(abs(w.x), 0.30);
  c = mix(c, vec3(0.86, 0.80, 0.66) * (0.7 + 0.3 * old), smoothstep(0.02, 0.0, frame));
  c = mix(c, mix(wood * slat * step(0.012, abs(w.x)), vec3(0.028, 0.020, 0.016), open), smoothstep(0.02, 0.0, shut));
  c *= 1.0 - 0.45 * smoothstep(0.30, 0.0, w.y - 0.86) * step(0.0, w.y - 0.86) * step(abs(w.x), 0.8);
  // Ban công từng tầng
  float rail = y - id.y * 3.1; float bal = step(1.0, id.y) * smoothstep(0.86, 0.84, rail) * step(0.02, rail);
  float bars = max(smoothstep(0.035, 0.02, abs(fract(z * 5.5) - 0.5) - 0.06), max(smoothstep(0.03, 0.015, abs(rail - 0.80)), smoothstep(0.03, 0.015, abs(rail - 0.12))));
  c = mix(c, vec3(0.018, 0.022, 0.024), bal * bars * 0.85 * smoothstep(3.0, 1.0, lod));
  c = mix(c, vec3(0.70, 0.60, 0.42) * 0.8, smoothstep(0.10, 0.08, abs(rail - 0.02)) * step(1.0, id.y));
  // Hoa giấy tràn từ ban công xuống
  float bush = fbm(vec2(z * 1.5 + who * 8.0, y * 1.3)) + 0.55 * exp(-sq((rail - 0.55) * 1.2)) - 0.10 * smoothstep(0.0, 4.0, y);
  float leafy = smoothstep(0.74, 0.84, bush) * step(1.4, y) * step(0.45, hash(vec2(floor(z / 4.2), who + 1.0)));
  float dotty = vnoise(vec2(z * 17.0, y * 17.0));
  return mix(c, mix(vec3(0.05, 0.17, 0.03), vec3(0.92, 0.10, 0.36), smoothstep(0.42, 0.58, dotty)) * (0.55 + 0.75 * vnoise(vec2(z * 40.0, y * 40.0))), leafy);
}
/** Các dây cờ giăng ngang phố: gần che xa. a là độ kín. */
vec4 flags(vec3 eye, vec3 d, float light) {
  float first = 3.6 - mod(u_walk, 2.6), base = floor(u_walk / 2.6);
  for (float i = 0.0; i < 13.0; i++) {
    float z = first + i * 2.6 + 1.4; vec2 q = eye.xy + d.xy * z; float row = base + i;
    if (u_has > 0.5 && z > 8.6) break; // có ảnh thì chỉ treo hai dây trên cùng, chừa mặt người
    if (q.y < 2.4 || q.y > 7.5) continue;
    float lift = 5.0 + 0.55 * sin(row * 2.3) + 0.12 * sin(u_time * 1.1 + row);
    float rope = lift - 0.42 * (1.0 - sq(q.x / HALF));
    float far = z * 1.3 / u_size.y;
    float slot = q.x / 1.72 + 0.5 * mod(row, 2.0), id = floor(slot);
    float sway = u_breeze * sin(u_time * 2.1 + row * 1.7 + id * 0.9);
    vec2 f = vec2((fract(slot) - 0.5) * 1.72, q.y - rope);
    f.x -= -f.y * 0.10 * sway;
    float down = clamp(-f.y / 1.02, 0.0, 1.0);
    float ph = f.x * 4.6 + down * 1.6 - u_time * (3.2 + u_kick) + id * 2.0 + row;
    f.y += 0.045 * sin(ph) * down; // vạt cờ gợn sóng, mép trên buộc vào dây thì đứng yên
    float shade = 0.80 + 0.30 * cos(ph) * (0.35 + 0.65 * down) + 0.06 * sin(f.x * 21.0 + id);
    float cloth = max(abs(f.x) - 0.765, max(f.y, -f.y - 1.02));
    float a = smoothstep(far, -far, cloth);
    float line = smoothstep(0.020 + far, 0.008, abs(q.y - rope)) * step(abs(q.x), HALF);
    if (max(a, line) < 0.02) continue;
    vec3 red = vec3(0.80, 0.012, 0.022), gold = vec3(1.0, 0.72, 0.02);
    vec3 c = mix(red, gold, smoothstep(far * 0.8, -far * 0.8, star(f + vec2(0.0, 0.51), 0.315)));
    c *= shade * light; c += c * 0.45 * smoothstep(0.35, 0.0, abs(d.x - 0.08)) ; // nắng xuyên qua vải
    c = mix(vec3(0.09, 0.08, 0.07), c, a);
    c = mix(c, vec3(0.95, 0.88, 0.74), (1.0 - exp(-max(0.0, z - 8.0) * 0.024)) * (1.0 - u_has));
    return vec4(c, max(a, line));
  }
  return vec4(0.0);
}
/** Cô gái áo dài nhìn từ sau lưng: màu theo từng phần, chân ở gốc. */
vec4 lady(vec2 p, float k, float px) {
  vec4 o = vec4(0.0); p.y -= 0.015 * abs(sin(k)); p.x -= 0.018 * sin(k);
  float st = sin(k), blow = 0.07 * sin(u_time * 1.9 + p.y * 3.0) * smoothstep(0.95, 0.1, p.y);
  #define LAY(dist, col) o = mix(o, vec4(col, 1.0), smoothstep(px, -px, dist))
  float legs = min(limb(p, vec2(-0.07, 0.80), vec2(-0.075, 0.05 + max(0.0, st) * 0.10), 0.085, 0.072), limb(p, vec2(0.07, 0.80), vec2(0.075, 0.05 + max(0.0, -st) * 0.10), 0.085, 0.072));
  LAY(legs, vec3(0.90, 0.88, 0.84) * (0.72 + 0.35 * smoothstep(-0.15, 0.15, p.x)));
  float flap = max(abs(p.x - blow - 0.02) - mix(0.205, 0.125, smoothstep(0.15, 0.95, p.y)), max(p.y - 0.98, 0.14 - p.y + 0.03 * sin(p.x * 14.0)));
  vec3 silk = mix(vec3(1.0, 0.97, 0.93), u_hot, 0.62) * (0.74 + 0.30 * smoothstep(-0.2, 0.2, p.x) + 0.10 * sin((p.x - blow) * 38.0 + p.y * 4.0));
  LAY(flap, silk);
  float torso = max(abs(p.x) - (0.112 + 0.055 * smoothstep(1.06, 1.36, p.y) + 0.05 * smoothstep(1.02, 0.90, p.y)), max(p.y - 1.375, 0.92 - p.y));
  LAY(torso, silk);
  float arms = min(limb(p, vec2(-0.155, 1.31), vec2(-0.215, 0.98), 0.050, 0.036), min(limb(p, vec2(0.155, 1.31), vec2(0.235, 1.10), 0.050, 0.040), limb(p, vec2(0.235, 1.10), vec2(0.17, 1.44), 0.040, 0.030)));
  LAY(arms, silk * 0.94);
  LAY(length((p - vec2(0.17, 1.47)) * vec2(1.0, 0.8)) - 0.032, vec3(0.80, 0.52, 0.36));
  float hair = max(abs(p.x - 0.012 * sin(u_time * 1.5 + p.y * 4.0)) - mix(0.055, 0.098, smoothstep(0.92, 1.42, p.y)), max(p.y - 1.54, 0.93 - p.y));
  LAY(hair, vec3(0.018, 0.012, 0.010) * (1.0 + 1.6 * smoothstep(0.03, 0.0, abs(p.x - 0.035))));
  vec2 h = p - vec2(0.0, 1.735); float cone = max(abs(h.x) * 0.62 + h.y, -h.y - 0.205 - 0.035 * (1.0 - sq(h.x / 0.33)));
  LAY(cone, vec3(0.93, 0.77, 0.47) * (0.72 + 0.42 * smoothstep(-0.25, 0.2, h.x)) * (0.90 + 0.12 * sin(h.y * 130.0)));
  return o;
}
void main() {
  vec2 p = (v_uv - 0.5) * 2.0 * vec2(u_size.x / u_size.y, 1.0) * 0.72;
  vec3 eye = vec3(0.12 * sin(u_time * 0.35), 1.62, 0.0), d = vec3(p.x + u_look.x, p.y + u_look.y, 1.0);
  vec3 c;
  if (u_has > 0.5) {
    c = textureLod(u_film, (v_uv - 0.5) * u_fit + 0.5, 0.0).rgb * (1.12 - 0.6 * u_dim) * mix(vec3(1.0), 0.35 + 0.9 * u_air, u_dye * 0.6);
  } else {
    c = sky(d.xy);
    float at = (sign(d.x) * HALF - eye.x) / d.x, y = eye.y + d.y * at;
    if (at > 0.0 && at < 42.0) {
      // Dãy nhà cao thấp khác nhau, cuối phố tan vào nắng
      float house = floor((at + u_walk) / 5.4 + sign(d.x) * 0.4), roof = 7.0 + 3.6 * hash(vec2(house, sign(d.x) + 5.0));
      if (y < roof && y > 0.0) {
        float sun = d.x < 0.0 ? 1.12 : 0.62;
        c = wall(at + u_walk, y, sign(d.x), log2(1.0 + at * 0.35)) * sun * mix(vec3(1.0, 0.94, 0.82), vec3(0.80, 0.88, 1.05), step(0.0, d.x));
        c = mix(c, vec3(0.98, 0.88, 0.70), 1.0 - exp(-max(0.0, at - 7.0) * 0.032));
      }
    }
    if (d.y < 0.0) {
      float g = -eye.y / d.y; vec2 hit = vec2(eye.x + d.x * g, g + u_walk);
      if (abs(hit.x) < HALF) {
        float brick = vnoise(hit * vec2(7.0, 5.0)) * 0.5 + 0.5 * hash(floor(hit * vec2(2.2, 1.4)));
        vec3 road = vec3(0.42, 0.37, 0.33) * (0.62 + 0.45 * brick);
        // Bóng cờ in xuống đường, nắng lọt qua khe
        vec2 s = vec2(hit.x / 1.72 + 0.5 * mod(floor(hit.y / 2.6), 2.0), hit.y / 2.6); vec2 k = abs(fract(s) - 0.5);
        float dark = smoothstep(0.46, 0.38, k.x) * smoothstep(0.34, 0.24, k.y);
        road *= mix(vec3(1.28, 1.14, 0.90), vec3(0.62, 0.50, 0.56), dark * 0.85);
        road *= mix(1.0, 0.55, smoothstep(HALF - 0.9, HALF, abs(hit.x)));
        c = mix(road, vec3(0.98, 0.88, 0.70), 1.0 - exp(-max(0.0, g - 7.0) * 0.032));
      }
    }
  }
  vec4 f = flags(eye, d, u_has > 0.5 ? 0.95 : 1.05);
  c = mix(c, f.rgb, f.a);
  if (u_has < 0.5) {
    float z = 5.6; vec2 w = eye.xy + d.xy * z - vec2(0.10 * sin(u_time * 0.3), 0.0);
    c *= 1.0 - 0.42 * smoothstep(0.34, 0.05, length((w - vec2(-0.12, 0.02)) * vec2(1.0, 4.5))) * step(d.y, 0.0);
    vec4 l = lady(w, u_time * 4.6, z * 1.2 / u_size.y); c = mix(c, l.rgb * vec3(1.05, 1.0, 0.94), l.a);
    // Vạt nắng xiên
    float beam = smoothstep(0.35, 0.9, vnoise(vec2((p.x + p.y * 0.55) * 5.0, u_time * 0.12))) * smoothstep(-0.6, 0.7, p.y);
    c += vec3(1.0, 0.82, 0.50) * beam * 0.10;
  }
  o = vec4(c, 1.0);
}`;

export const flag = {
  id: "flag",
  name: "Phố cờ đỏ",
  tags: ["3d", "remix", "photo"],
  guard: 0.6, // chữ có viền đỏ sẫm riêng
  about: /\b(viet nam|to quoc|que huong|dat nuoc|non song|tu hao|hoa binh|co do|chien si|quoc khanh|giai phong)\b/,
  pace: [4, 2],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big], shots, theme }) {
    const scenes = shots.map((s, i) => ({ ...s, i, ...wrap(big, s.words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") })), { width: 7.9, size: 1.5, gap: 0.24, lead: 1.24, most: 4, tall: 5.4 }) }));
    return { scenes, film, big, live: new Batch(1024), bits: new Batch(256), prog: gpu.backdrop(BACK), hot: vivid(light(theme.id), 1.7), air: vivid(light(theme.id), 1.1), dye: theme.own ? 0 : 1 };
  },

  slide: (s, t) => (s.scenes[shotAt(s.scenes, t)].words.some((w) => t > w.t - 0.08 && t < w.t + 0.1) ? 0.08 : 0.02),

  slice(s, t, pulse) {
    const out = s.live.clear();
    const bits = s.bits.clear();
    const kick = pulse.kick(t, 8);
    const heat = pulse.heat(t);
    // Giấy đỏ giấy vàng bay lả tả, nhạc càng bốc càng nhiều
    for (let k = 0; k < 60; k++) {
      const [a, b, c] = [dice(k, 1), dice(k, 2), dice(k, 3)];
      const y = 9 - ((t * (1.3 + a * 1.4) + b * 18) % 18);
      const x = -5 + c * 10 + Math.sin(t * (0.8 + a) + k) * 0.8;
      const flip = Math.sin(t * (3 + b * 4) + k);
      shape2(bits, turn2(1, Math.abs(flip) * 0.9 + 0.1, t * spin(k, 4) * 2 + k, x, y), 0.15, 0.24, { color: k % 3 ? [0.85, 0.02, 0.03] : [1, 0.74, 0.05], alpha: clamp(heat * 2.2 - b), line: 0.01 });
    }
    const low = s.film.count ? -4.1 : -4.7;
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = leaving(scene, t, 0.18);
      if (gone >= 1) continue;
      for (const [k, w] of scene.words.entries()) {
        const e = ease.out((t - w.t + 0.06) / 0.16);
        if (t < w.t - 0.06) continue;
        const size = w.size * (mix(1.7, 1, e) + kick * 0.035 * heat) * (1 - 0.1 * gone);
        const m = (dx = 0, dy = 0) => turn2(size, size, 0, w.cx + dx, low + w.cy + dy - gone * 0.4);
        const alpha = clamp(e * 2) * (1 - gone);
        const sung = t < w.end + 0.05 && k === scene.words.findLastIndex((x) => x.t <= t);
        stamp(out, w.shape, m(0.05, -0.12), { color: [0.10, 0, 0], alpha: 0.75 * alpha, soft: 0.12, grow: 0.08 });
        stamp(out, w.shape, m(), { color: [0.30, 0.002, 0.008], alpha, grow: 0.074 });
        stamp(out, w.shape, m(), { color: sung ? [1, 0.76, 0.03] : [1, 0.98, 0.93], alpha });
      }
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: bits, atlas: s.big.texture }, { batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const plate = s.film.count ? s.film.plate(Math.floor(shotAt(s.scenes, t) / 2), t) : null;
    return {
      prog: s.prog,
      values: {
        ...(plate ? { u_film: plate.tex, u_fit: fitOf(plate, aspect) } : { u_fit: [1, 1] }), u_has: plate ? 1 : 0, u_dim: dim, u_time: t, u_walk: t * 1.15, u_kick: pulse.kick(t, 5), u_hot: s.hot, u_air: s.air, u_dye: s.dye,
        u_breeze: 1 + 0.5 * sway(t, 6), u_look: [0.02 * sway(t * 0.6, 1), (plate ? -0.05 : 0.0) + 0.012 * sway(t * 0.7, 4)],
      },
    };
  },

  post(s, t, pulse) {
    const bung = pulse.bung(t);
    return {
      tone: 0.15, cut: 1.15, glow: 0.3, sat: 1.12, contrast: 1.05, vig: 0.25, grain: 0.03, zoom: 1.01 + pulse.kick(t, 8) * 0.014 + Math.exp(-bung * 4) * 0.08,
      blur: Math.exp(-bung * 5) * 0.14, leak: 0.10, leakColor: [1.3, 0.7, 0.25], time: t, rot: 0.004 * sway(t, 2),
    };
  },
};
