// Mẫu "Biển đêm": lời dựng trên mặt biển dưới trăng, sóng lay làm bóng chữ vỡ ra, hoa đăng trôi quanh.

import { Batch } from "./gpu.js";
import { FLAT_LENS, biteShots, camera, clamp, dice, early, ease, light, mix3, scale3, shotAt, stamp, sway, turn2, vivid, wrap } from "./kit.js";

const [EYE, FOV, FAR] = [1.75, 1.02, 15]; // mắt cao hơn mặt nước, góc nhìn, chữ đứng cách bao xa
const [WIDE, HIGH, MID] = [11, 9, 4.1]; // tấm chứa chữ: rộng, cao, tâm

const BACK = `uniform sampler2D u_words, u_film; uniform vec2 u_size, u_fit; uniform vec3 u_eye, u_look, u_hot, u_cool, u_warm;
uniform float u_time, u_kick, u_heat, u_has, u_dim, u_moon;
float sq(float x) { return x * x; }
vec4 words(vec2 q, float lod) {
  vec2 uv = q / vec2(${WIDE.toFixed(1)}, ${HIGH.toFixed(1)}) + 0.5;
  return textureLod(u_words, uv, lod) * step(abs(uv.x - 0.5), 0.5) * step(abs(uv.y - 0.5), 0.5);
}
const vec3 MOON = vec3(0.11, 0.470, 1.0);
vec3 night(vec3 d, float soft) {
  vec3 n = d / max(0.05, d.z);
  float y = max(0.0, n.y);
  if (u_has > 0.5) return textureLod(u_film, clamp(vec2(n.x * 0.92, n.y * 0.62 - 0.02), -0.5, 0.5) * u_fit + 0.5, 1.0 + soft * 4.0).rgb * (0.90 - 0.8 * u_dim);
  vec3 c = mix(u_cool * 0.026 + vec3(0.006, 0.011, 0.028), vec3(0.0022, 0.0036, 0.011), smoothstep(0.0, 0.62, y));
  c += mix(u_hot, u_cool, 0.35) * 0.045 * exp(-y * 9.0);
  vec2 m = n.xy - MOON.xy; float r = length(m);
  // Dải ngân hà và sao
  float band = exp(-sq((n.x * 0.75 - n.y * 0.62 + 0.42) * 2.6));
  c += (u_cool * 0.05 + u_hot * 0.035) * band * smoothstep(0.35, 0.9, fbm(n.xy * 4.5 + 3.0)) * smoothstep(0.02, 0.3, y);
  for (float i = 0.0; i < 2.0; i++) {
    vec2 g = n.xy * (34.0 + 26.0 * i), id = floor(g); float h = hash(id + i * 19.0);
    vec2 f = fract(g) - 0.5 - (vec2(hash(id + 4.0), hash(id + 8.0)) - 0.5) * 0.6;
    c += step(0.86 - 0.16 * band, h) * exp(-dot(f, f) * 260.0) * vec3(0.8, 0.9, 1.25) * (0.3 + 2.0 * pow(hash(id + 2.0), 5.0)) * (0.7 + 0.4 * sin(u_time * 2.4 + h * 80.0)) * smoothstep(0.03, 0.2, y) * (1.0 - soft);
  }
  // Trăng
  vec2 q = m / 0.082; float z = sqrt(max(0.0, 1.0 - dot(q, q)));
  float mare = smoothstep(0.36, 0.64, fbm(q * 1.5 + 11.0)) * 0.46 + 0.32 * fbm(q * 6.0 + 2.0);
  vec3 ball = vec3(1.55, 1.42, 1.18) * max(0.1, 1.10 - mare) * (0.55 + 0.45 * z);
  c = mix(c, ball, smoothstep(0.0832, 0.0806, r) * step(soft, 0.1));
  c += vec3(0.50, 0.62, 0.95) * (0.10 + 0.05 * u_kick) * exp(-max(0.0, r - 0.07) * 6.5) * 0.75 + vec3(0.45, 0.55, 0.85) * 0.20 * exp(-max(0.0, r - 0.08) * 30.0) * smoothstep(0.074, 0.084, r) * step(soft, 0.1);
  // Mây mỏng lướt qua, mép mây gần trăng thì sáng
  vec2 w = n.xy * vec2(1.7, 5.0) + vec2(u_time * 0.028, 0.0);
  float cloud = smoothstep(0.50, 0.84, fbm(w + fbm(w * 1.8 + 2.0) * 1.1)) * smoothstep(0.02, 0.16, y) * smoothstep(0.95, 0.4, y);
  c = mix(c, mix(vec3(0.006, 0.010, 0.022) + u_cool * 0.012, vec3(0.42, 0.48, 0.62), exp(-r * 7.5)), cloud * 0.66);
  return c;
}
/** Độ cao mặt nước: vài lớp sóng chéo nhau. */
float swell(vec2 g) {
  float t = u_time, h = 0.0, a = 0.105;
  vec2 d = vec2(0.8, 0.6);
  for (int i = 0; i < 4; i++) {
    float f = dot(g, d) + t * (0.9 + 0.28 * float(i)) + vnoise(g * 0.5 + float(i) * 7.0) * 2.2;
    h += a * exp(sin(f) - 1.0) * 1.7;
    g = g * 1.82 + 3.1; a *= 0.46; d = vec2(d.x * 0.5 - d.y * 0.866, d.x * 0.866 + d.y * 0.5);
  }
  return h;
}
void main() {
  vec2 p = (v_uv - 0.5) * 2.0 * vec2(u_size.x / u_size.y, 1.0) * ${Math.tan(FOV / 2).toFixed(5)};
  float r = u_look.z; p = mat2(cos(r), -sin(r), sin(r), cos(r)) * p;
  vec3 d = normalize(vec3(p + u_look.xy, 1.0));
  vec3 c;
  if (d.y >= -0.0015) c = night(d, 0.0);
  else {
    float at = -u_eye.y / d.y; vec3 hit = u_eye + d * at;
    for (int i = 0; i < 3; i++) { at = (swell(hit.xz) * exp(-at * 0.05) - u_eye.y) / d.y; hit = u_eye + d * at; }
    float e = 0.025 + at * 0.007, calm = exp(-at * 0.030);
    float h = swell(hit.xz);
    vec2 n = vec2(swell(hit.xz + vec2(e, 0.0)) - h, swell(hit.xz + vec2(0.0, e)) - h) / e * calm;
    n += (vec2(vnoise(hit.xz * 5.0 + u_time * 0.8), vnoise(hit.xz * 5.0 - u_time * 0.7 + 9.0)) - 0.5) * 0.20 * calm;
    n += (vec2(vnoise(hit.xz * vec2(13.0, 17.0) + u_time * 1.7), vnoise(hit.xz * vec2(14.0, 11.0) - u_time * 1.4 + 5.0)) - 0.5) * 0.26 * calm * calm;
    vec3 up = normalize(vec3(-n.x, 1.0, -n.y));
    float fres = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(-d, up)), 4.2);
    vec3 rd = reflect(d, up); rd.y = abs(rd.y) + 0.004;
    vec3 shine = night(normalize(rd), 0.75);
    // Vệt trăng vỡ trên sóng
    vec3 m = normalize(MOON);
    float glint = pow(max(0.0, dot(normalize(rd), m)), 900.0) * 2.6 + pow(max(0.0, dot(normalize(rd), m)), 160.0) * 0.05;
    // Bóng chữ: tia phản chiếu chạy tới tấm chữ
    vec3 glow = vec3(0.0);
    for (float i = 0.0; i < 4.0; i++) {
      vec3 k = normalize(rd + vec3(0.0, (i - 1.5 + hash(gl_FragCoord.xy + i) - 0.5) * 0.035, 0.0));
      float far = (${FAR.toFixed(1)} - hit.z) / max(0.05, k.z);
      vec2 q = hit.xy + k.xy * far - vec2(0.0, ${MID.toFixed(1)});
      glow += far > 0.0 ? words(q, 1.5).rgb : vec3(0.0);
    }
    vec3 deep = vec3(0.0018, 0.0050, 0.0115) + u_cool * 0.010 * (0.4 + h * 4.0);
    c = deep + shine * fres * 1.1 + glow * 0.25 * (0.34 + 0.66 * fres) * 0.92 + vec3(1.0, 0.92, 0.76) * glint * (u_has > 0.5 ? 0.0 : 1.0) * (0.35 + 0.65 * calm);
    c = mix(c, night(vec3(d.x, 0.004, d.z), 0.0) * 0.75, smoothstep(24.0, 120.0, at));
    c += words(vec2(hit.x, -2.6), 6.0).rgb * exp(-abs(hit.z - ${FAR.toFixed(1)}) * 0.20) * 0.22;
  }
  // Hoa đăng trôi: ngọn nến ấm trong cánh sen giấy, dưới nước là vệt sáng dài
  for (float i = 0.0; i < 15.0; i++) {
    float h = hash(vec2(i, 2.0)), z = 3.4 + 15.0 * h * h + 0.6 * sin(u_time * 0.10 + i);
    float x = (hash(vec2(i, 5.0)) - 0.5) * (1.5 + z * 0.98) + sin(u_time * 0.13 + i * 2.1) * 0.5;
    if (abs(x) < 0.16 * z * step(z, 5.0)) x += sign(x + 0.001) * 0.7;
    float lift = swell(vec2(x, z)) * 0.8;
    vec2 at = vec2(x - u_eye.x, lift + 0.09 - u_eye.y) / z - u_look.xy;
    vec2 q = (p - at) * z;
    float flick = 0.85 + 0.15 * sin(u_time * (9.0 + h * 5.0) + i * 3.0) + 0.25 * u_kick * u_heat;
    float px = 2.2 * z / u_size.y;
    if (abs(q.x) < 0.3 && abs(q.y) < 0.3) {
      // Năm cánh sen giấy xoè ra, nến ở giữa hắt sáng lên cánh
      float petal = 9.0, fold = 0.0;
      for (float k = -2.0; k < 3.0; k++) {
        float a = k * 0.50; vec2 w = q - vec2(0.0, -0.075); w = vec2(w.x * cos(a) - w.y * sin(a), w.x * sin(a) + w.y * cos(a));
        float along = clamp(w.y / 0.185, 0.0, 1.0), e = (abs(w.x) - 0.052 * sin(3.1416 * pow(along, 0.75)) - 0.004) + step(w.y, 0.0) + step(0.185, w.y);
        if (e < petal) { petal = e; fold = along; }
      }
      vec3 paper = mix(vec3(2.0, 0.95, 0.30), vec3(0.75, 0.16, 0.20), smoothstep(0.15, 1.0, fold)) * (0.55 + 0.45 * smoothstep(0.0, -0.022, petal));
      c = mix(c, paper * flick * 0.85, smoothstep(px, -px, petal) * 0.96);
    }
    c += u_warm * flick * (0.020 / (dot(q, q) * 9.0 + 0.030)) * 0.20;
    if (q.y < -0.05) {
      float wob = (vnoise(vec2(q.y * 13.0 + i * 7.0, u_time * 1.6)) - 0.5) * 0.22 * min(1.0, -q.y * 3.0);
      c += u_warm * flick * exp(-sq((q.x + wob) / (0.055 - q.y * 0.05))) * exp((q.y + 0.05) * 2.3) * (0.35 + 0.65 * vnoise(vec2(q.y * 22.0, u_time * 2.0 + i))) * 0.42;
    }
  }
  // Hơi sương sát chân trời
  c += (u_cool * 0.05 + vec3(0.02, 0.03, 0.05)) * exp(-sq((p.y + u_look.y) * 16.0)) * (0.5 + fbm(vec2(p.x * 3.0 + u_time * 0.03, 1.0))) * (u_has > 0.5 ? 0.4 : 1.0);
  o = vec4(c, 1.0);
}`;

export const sea = {
  id: "sea",
  name: "Biển đêm",
  tags: ["chill", "3d"],
  pace: [8, 4],
  fonts: ['italic 700 {}px "Cormorant Garamond", "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [serif], shots, theme }) {
    const scenes = biteShots(shots, 9, 36).map((s, i) => {
      const body = wrap(serif, s.words, { width: 7.8, size: 2.3, gap: 0.26, lead: 0.98, most: 3, tall: 6.4 });
      return { ...s, i, words: body.words.map((w) => ({ ...w, cy: w.cy + body.height / 2 + 0.55 - MID })) }; // hàng cuối luôn đứng sát mặt nước
    });
    return { scenes, film, gpu, serif, live: new Batch(512), glass: new Batch(512), backdrop: gpu.backdrop(BACK), hot: vivid(light(theme.id), 1.7), cool: vivid(light(theme.fn), 1.8), pale: light(theme.cursor), warm: [1.75, 0.72, 0.20] };
  },

  slide: () => 0.03,

  view: (t) => ({ eye: [sway(t * 0.5, 1) * 0.35, EYE + sway(t * 0.6, 2) * 0.12, 0], look: [sway(t * 0.4, 4) * 0.02, 0.055 + sway(t * 0.5, 5) * 0.008, sway(t * 0.5, 3) * 0.012] }),

  /** Chữ nhô lên từ mặt nước, hết câu thì chìm xuống. */
  rise(s, out, t, pulse, put) {
    const i = shotAt(s.scenes, t);
    const kick = pulse.kick(t, 5) * pulse.heat(t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = clamp((t - scene.until + early(scene, 0.42)) / 0.44);
      if (gone >= 1) continue;
      for (const [k, w] of scene.words.entries()) {
        const hit = t - w.t + 0.14;
        if (hit < 0) continue;
        const e = ease.out(hit / 0.85);
        const flash = Math.exp(-hit * 2.6);
        const dy = -0.75 * (1 - e) - gone * gone * 1.1 + 0.05 * sway(t, k + scene.i);
        put(w, dy, scale3(mix3(s.pale, s.hot, 0.12 + 0.3 * flash), 0.80 + flash * 0.6 + kick * 0.2), clamp(e * 1.4) * (1 - gone), (1 - e) * 0.10 + gone * 0.12);
      }
    }
  },

  slice(s, t, pulse, aspect) {
    const { eye, look } = this.view(t);
    const out = s.live.clear();
    const vp = camera(eye, [eye[0] + look[0] * 10, eye[1] + look[1] * 10, -10], [Math.sin(look[2]), Math.cos(look[2]), 0], FOV, aspect);
    this.rise(s, out, t, pulse, (w, dy, color, alpha, soft) => {
      for (const g of w.shape.glyphs) {
        const pos = [w.cx + (g.x - w.shape.width / 2) * w.size, MID + w.cy + dy - 0.35 * w.size, -FAR];
        const [right, up] = [[w.size, 0, 0], [0, w.size, 0]];
        out.glyph(g.cell, pos, right, up, { color: scale3(s.hot, 0.55), alpha: 0.4 * alpha, soft: 0.13, grow: 0.04, add: 1 });
        out.glyph(g.cell, pos, right, up, { color, alpha, soft, grow: 0.006 });
      }
    });
    return { view: { vp, lens: [FAR, 0, 0, 0], wave: 0 }, layers: [{ batch: out, atlas: s.serif.texture }] };
  },

  backdrop(s, t, pulse, { image, dim }) {
    const { eye, look } = this.view(t);
    const out = s.glass.clear();
    this.rise(s, out, t, pulse, (w, dy, color, alpha, soft) => stamp(out, w.shape, turn2(w.size, w.size, 0, w.cx, w.cy + dy), { color: scale3(mix3(color, s.hot, 0.35), 1.5), alpha, soft, grow: 0.02 }));
    const words = s.gpu.sheet("sea-words", 512, 420, { vp: new Float32Array([2 / WIDE, 0, 0, 0, 0, 2 / HIGH, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), lens: FLAT_LENS, wave: 0 }, [{ batch: out, atlas: s.serif.texture }]);
    return {
      prog: s.backdrop, small: 1.5,
      values: { u_words: words, u_eye: eye, u_look: look, u_time: t + dice(3) * 40, u_kick: pulse.kick(t, 5), u_heat: pulse.heat(t), u_hot: s.hot, u_cool: s.cool, u_warm: s.warm, u_dim: dim, u_has: image ? 1 : 0, ...(image && { u_film: image.tex, u_fit: image.fit }) },
    };
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 6) * pulse.heat(t);
    const bung = pulse.bung(t);
    return { tone: 0.8, cut: 0.8, glow: 0.36 + kick * 0.12, sat: 1.1, vig: 0.5, grain: 0.04, light: 1.25 + Math.exp(-bung * 4) * 0.5 };
  },
};
