// Mẫu "Thành phố code": bay giữa phố đêm mà mỗi ô cửa sổ là một ký tự code, đèn các toà nhà nhảy lên xuống theo trống, lời bài hát là biển sáng soi bóng xuống đường ướt.

import { Batch } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, ease, flat, leaving, light, mix, mix3, scale3, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";

const SIGNS = Array.from("{}[]()<>=;+*/#&%yêuemnhớ01?!~$@if");
const ACROSS = 8;
const DOWN = Math.ceil(SIGNS.length / ACROSS);
const LENS = 7.6;

const BACK = `uniform sampler2D u_film, u_signs; uniform vec2 u_size, u_fit; uniform vec3 u_hot, u_cool, u_deep, u_warm; uniform vec4 u_eye, u_look; uniform vec4 u_text; uniform float u_time, u_kick, u_heat, u_has, u_dim, u_flash, u_beat;
const vec2 K = vec2(${ACROSS.toFixed(1)}, ${DOWN.toFixed(1)});
float tall(vec2 id) {
  float side = abs(id.x); if (side < 0.5) return 0.0; // đại lộ ở giữa
  float h = hash(id * 1.37 + 2.1); return (0.9 + 3.6 * h * h) * (0.75 + 0.35 * min(side, 4.0)) * step(0.06, hash(id + 9.7));
}
vec3 sky(vec2 p, vec3 rd) {
  float up = rd.y;
  vec3 c = mix(mix(u_hot, u_cool, 0.35) * 0.50, u_deep, smoothstep(-0.02, 0.42, up));
  c = mix(c, mix(u_cool, u_hot, 0.3) * 0.20, 0.55 * smoothstep(0.5, 1.0, up + 0.35));
  if (u_has > 0.5) c = c * 0.4 + textureLod(u_film, (v_uv - 0.5) * u_fit * 0.95 + 0.5, 0.0).rgb * (0.95 - 0.6 * u_dim);
  // Trăng to sau dãy nhà
  vec2 m = p - u_look.zw; float r = length(m) / 2.35;
  float face = 0.80 + 0.30 * fbm(m * 0.9 + 4.0) - 0.22 * smoothstep(0.45, 0.65, fbm(m * 0.55 + 1.0));
  vec3 moon = mix(vec3(1.0, 0.94, 0.86), u_warm, 0.35) * face * (0.95 + 0.25 * u_kick);
  float on = 1.0 - 0.85 * u_has;
  c = mix(c, moon, smoothstep(1.01, 0.985, r) * on);
  c += mix(u_warm, u_hot, 0.5) * (exp(-max(r - 1.0, 0.0) * 2.6) * 0.32 + exp(-max(r - 1.0, 0.0) * 0.9) * 0.12) * step(1.0, r) * on * (0.8 + 0.6 * u_kick * u_heat);
  vec2 g = p * 2.6, id = floor(g); float h = hash(id + 41.0);
  c += vec3(1.0) * step(0.94, h) * smoothstep(0.10, 0.0, length(fract(g) - 0.5)) * (0.4 + 0.6 * sin(u_time * 2.0 + h * 90.0)) * smoothstep(0.05, 0.3, up) * on * step(1.05, r);
  return c;
}
void main() {
  vec2 p0 = (v_uv - 0.5) * vec2(9.0, 16.0), p = p0; float cr = cos(u_eye.w), sr = sin(u_eye.w); p = mat2(cr, -sr, sr, cr) * p;
  vec3 rd = normalize(vec3(p.x + u_look.x, p.y - u_look.y, ${LENS.toFixed(1)})), ro = u_eye.xyz;
  vec3 back = sky(p0, rd);
  vec2 id = floor(ro.xz + 0.5), st = sign(rd.xz), inv = 1.0 / max(abs(rd.xz), 1e-4);
  vec2 side = ((id + 0.5 * st) - ro.xz) * st * inv; // tới vạch ô kế tiếp
  float hit = 1e5, H = 0.0; vec2 who = vec2(0.0); float axis = 0.0;
  for (int i = 0; i < 46; i++) {
    float h = tall(id);
    if (h > 0.0) {
      vec2 a = (id - 0.41 * st - ro.xz) / rd.xz, b = (id + 0.41 * st - ro.xz) / rd.xz;
      float near = max(a.x, a.y), far = min(b.x, b.y);
      if (near < far && far > 0.0) {
        float y = ro.y + rd.y * near;
        if (y < h && near > 0.0) { hit = near; H = h; who = id; axis = a.x > a.y ? 0.0 : 1.0; break; }
        float top = (h - ro.y) / rd.y; if (rd.y < 0.0 && top > near && top < far) { hit = top; H = h; who = id; axis = 2.0; break; }
      }
    }
    if (side.x < side.y) { side.x += inv.x; id.x += st.x; } else { side.y += inv.y; id.y += st.y; }
    if (min(side.x, side.y) > 44.0) break;
  }
  float floorAt = rd.y < 0.0 ? -ro.y / rd.y : 1e5;
  vec3 c = back; float d = 1e5;
  vec3 haze = mix(mix(u_hot, u_cool, 0.35) * 0.42, u_deep, 0.25);
  if (hit < floorAt && hit < 60.0) {
    d = hit; vec3 at = ro + rd * d; float kind = hash(who + 5.0);
    vec3 paint = kind < 0.42 ? u_hot : kind < 0.80 ? u_cool : u_warm;
    c = mix(u_deep, paint, 0.10) * 0.35;
    if (axis < 1.5) {
      float along = axis < 0.5 ? at.z : at.x, flip = axis < 0.5 ? -st.x : 1.0;
      vec2 g = vec2(along * flip * 8.0, at.y * 7.0), cell = floor(g), f = fract(g);
      float h = hash(cell + who * 13.0 + axis * 3.0), slow = hash(cell + who * 7.0 + floor(u_time * (0.5 + 1.5 * h) + h * 20.0));
      float pick = floor(hash(vec2(h, floor(u_time * 1.3 + h * 9.0))) * ${SIGNS.length.toFixed(1)});
      vec2 spot = (vec2(mod(pick, K.x), floor(pick / K.x)) + vec2(0.12 + 0.76 * f.x, 0.10 + 0.80 * f.y)) / K;
      float px = d / ${LENS.toFixed(1)} * 16.0 / u_size.y * 8.0; // một điểm ảnh rộng bao nhiêu ô cửa
      float ink = textureLod(u_signs, spot, max(0.0, log2(px * 64.0))).r;
      ink = mix(ink, 0.26, smoothstep(0.35, 1.0, px));
      // Mỗi toà nhà là một cột đo nhạc: đèn dâng lên theo trống
      float level = (0.30 + 0.70 * hash(who + floor(u_beat))) * (0.30 + 0.85 * u_kick * u_heat);
      float rise = smoothstep(level + 0.04, level - 0.04, at.y / H);
      float lit = step(0.52, slow) * 0.55 + rise * 1.15 + 0.05;
      c += mix(paint, vec3(1.0), 0.18 + 0.30 * step(0.86, h)) * ink * lit * 2.0;
      c += paint * rise * 0.10 * u_heat;
      float brim = (H - at.y) * 9.0; c += mix(paint, vec3(1.0), 0.4) * smoothstep(1.0 + px, 0.0, brim) * (0.5 + 1.6 * u_kick * u_heat);
      c *= axis < 0.5 ? 1.0 : 0.72;
    } else c += paint * 0.10;
  } else if (floorAt < 60.0) {
    // Đường ướt: vạch đèn xe chạy hai chiều và ánh trời hắt xuống
    d = floorAt; vec3 at = ro + rd * d;
    c = haze * 0.42; float road = smoothstep(0.62, 0.50, abs(at.x));
    for (float k = 0.0; k < 4.0; k++) {
      float lane = -0.42 + 0.28 * k, way = k < 1.5 ? 1.0 : -1.0; float run = fract(at.z * 0.16 + way * u_time * (0.55 + 0.12 * k) + hash(vec2(k, 3.0)));
      vec3 ink = k < 1.5 ? mix(u_hot, vec3(1.0, 0.1, 0.1), 0.4) : mix(u_warm, vec3(1.0), 0.5);
      c += ink * exp(-abs(at.x - lane) * 46.0) * (0.25 + 2.6 * pow(run, 5.0)) * road;
    }
    float wet = fbm(vec2(at.x * 6.0, at.z * 1.6)); c += mix(u_hot, u_cool, wet) * 0.16 * wet * (0.6 + 1.2 * u_kick * u_heat);
  }
  if (d < 1e4) c = mix(haze + back * 0.25, c, exp(-d * 0.052));
  c += haze * 0.35 * exp(-abs(rd.y) * 9.0);
  // Sau lưng lời thì phố dịu đèn xuống cho dễ đọc
  vec2 k = abs(p0 - u_text.xy) - u_text.zw; c *= 1.0 - 0.62 * smoothstep(1.5, -0.4, length(max(k, 0.0)) + min(max(k.x, k.y), 0.0));
  c *= 1.0 + 0.6 * u_flash;
  o = vec4(c, 1.0);
}`;

export const city = {
  id: "city",
  name: "Thành phố code",
  tags: ["code", "3d", "remix", "chill"],
  pace: [4, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"', '800 {}px "JetBrains Mono", "JetBrainsMono"'],

  setup({ gpu, fonts: [big, mono], shots, theme }) {
    const scenes = biteShots(shots, 4, 14).map((s, i) => ({ ...s, i, ...wrap(big, s.words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") })), { width: 7.7, size: 2.1, gap: 0.24, lead: 1.2, most: 3, tall: 6 }) }));
    const strip = new Batch(128);
    SIGNS.forEach((ch, k) => { const cell = mono.get(ch); if (!cell.blank) strip.glyph(cell, [(k % ACROSS) + 0.5 - cell.adv * 0.70, Math.floor(k / ACROSS) + 0.25, 0], [1.4, 0, 0], [0, 0.78, 0], { color: [1, 1, 1], grow: 0.03 }); });
    const signs = gpu.sheet("city-signs", ACROSS * 64, DOWN * 64, { vp: new Float32Array([2 / ACROSS, 0, 0, 0, 0, 2 / DOWN, 0, 0, 0, 0, 0, 0, -1, -1, 0, 1]), lens: FLAT_LENS, wave: 0 }, [{ batch: strip, atlas: mono.texture }]);
    const [hot, cool] = [vivid(light(theme.id), 2.1), vivid(light(theme.fn), 2.1)];
    return { scenes, big, signs, prog: gpu.backdrop(BACK), live: new Batch(512), hot, cool, warm: mix3(light(theme.str), [1, 0.72, 0.35], 0.6), deep: light(theme.bgTop, 0.5) };
  },

  slide(s, t) { return s.scenes[shotAt(s.scenes, t)].words.some((w) => t > w.t - 0.08 && t < w.t + 0.10) ? 0.06 : 0.02; },

  slice(s, t, pulse) {
    const out = s.live.clear();
    const kick = pulse.kick(t, 8);
    const heat = pulse.heat(t);
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = scene.i === i ? 0 : leaving(scene, t, 0.16);
      if (gone >= 1) continue;
      for (const [k, w] of scene.words.entries()) {
        const hit = t - w.t;
        if (hit < -0.08) continue;
        // Chữ lao từ xa cuối phố tới; hết câu thì bay vượt qua đầu mình
        const e = ease.out((hit + 0.08) / 0.24);
        const far = mix(0.12, 1, e) * (1 + gone * gone * 2.2);
        const mid = 0.5;
        const size = w.size * far * (1 + kick * 0.035 * heat);
        const [x, y] = [w.cx * far, -2.6 + (w.cy + mid + 2.6) * far];
        const flash = Math.exp(-Math.max(0, hit) * 5);
        const ink = (k + scene.i) % 2 ? s.cool : s.hot;
        const alpha = clamp(e * 1.6) * (1 - gone);
        const m = turn2(size, size, 0.012 * sway(t, k), x, y);
        // Bóng chữ soi trên mặt đường
        const wet = [size, 0, 0.03 * Math.sin(t * 6 + k), -size * 0.62, x, -4.35 - (y + 2.6) * 0.42];
        stamp(out, w.shape, wet, { color: ink, alpha: alpha * (0.20 + 0.25 * kick), soft: 0.10, grow: 0.02, add: 1 });
        stamp(out, w.shape, turn2(size, size, 0, x + 0.05, y - 0.07), { color: [0, 0, 0], alpha: alpha * 0.85, soft: 0.13, grow: 0.08 });
        stamp(out, w.shape, m, { color: ink, alpha: alpha * (0.5 + 0.5 * Math.max(flash, kick * heat)), soft: 0.13, grow: 0.04, add: 1 });
        stamp(out, w.shape, m, { color: mix3([1.12, 1.10, 1.10], ink, 0.5 * flash), alpha });
      }
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { image, dim }) {
    const beat = pulse.beat(t);
    const heat = pulse.heat(t);
    const bung = pulse.bung(t);
    const i = shotAt(s.scenes, t);
    // Bay tới, mỗi phách rướn lên một đoạn
    const z = t * 0.9 + 0.55 * (beat.i + ease.out(clamp(beat.phase * 1.4)) * 1) + (bung < 1e3 && bung >= 0 ? 3 * ease.out(clamp(bung / 1.2)) : 0);
    const lean = 0.05 * sway(t * 0.5, 7) + 0.035 * spin(i, 3) * Math.exp(-(t - s.scenes[i].at) * 2);
    return {
      prog: s.prog,
      small: 1.5,
      values: {
        u_time: t, u_kick: pulse.kick(t, 5), u_heat: 0.35 + 0.65 * heat, u_beat: beat.i, u_hot: s.hot, u_cool: s.cool, u_warm: s.warm, u_deep: s.deep, u_signs: s.signs,
        u_eye: [0.22 * sway(t * 0.4, 1), 0.95 + 0.25 * sway(t * 0.3, 2) + 0.5 * Math.exp(-bung * 1.2), z, lean], u_look: [0.7 * sway(t * 0.35, 5), -2.6, 1.3 + 0.2 * sway(t * 0.2, 8), 4.7],
        u_text: [0, 0.5, 4.2, s.scenes[i].height / 2 - 0.3], u_flash: Math.exp(-bung * 5), u_dim: dim, u_has: image ? 1 : 0, ...(image && { u_film: image.tex, u_fit: image.fit }),
      },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 9);
    const bung = pulse.bung(t);
    return { tone: 0.5, cut: 0.75, glow: 0.46, sat: 1.14, vig: 0.34, grain: 0.03, light: 1.12 + Math.exp(-bung * 5) * 0.6, zoom: 1 + kick * 0.015 * heat, blur: Math.exp(-bung * 3) * 0.2, split: kick * kick * 0.06 * heat + Math.exp(-bung * 4) * 0.35 };
  },
};
