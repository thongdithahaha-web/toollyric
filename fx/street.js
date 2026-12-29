// Mẫu "Phố neon": đi bộ trong hẻm đêm mưa, câu hát là biển neon treo giữa phố, mặt đường ướt soi lại tất cả.

import { tokenize } from "../lyrics.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, axes, biteShots, camera, clamp, dice, ease, light, mix3, scale3, shape2, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";

const [HALF, EYE, FOV] = [4.9, 1.55, 1.12]; // nửa bề ngang hẻm, mắt cao mấy mét, góc nhìn
const [SIGN_W, SIGN_H, SIGN_Y] = [11, 9, 5.2]; // tấm chứa biển chữ: rộng, cao, tâm
const [SIDE_W, SIDE_H] = [18, 9]; // một đoạn vách hẻm trước khi lặp lại
const BACK_OFF = 14; // biển chữ cách máy quay bao xa

const BACK = `uniform sampler2D u_sign, u_side, u_film; uniform vec2 u_size, u_fit; uniform vec3 u_eye, u_hot, u_cool; uniform vec4 u_look;
uniform float u_time, u_kick, u_heat, u_far, u_walk, u_has, u_dim, u_glow;
const float HALF = ${HALF.toFixed(2)};
float sq(float x) { return x * x; }
float limb(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 q = p - a, v = b - a; float k = clamp(dot(q, v) / dot(v, v), 0.0, 1.0); return length(q - v * k) - mix(r0, r1, k); }
float join(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
/** Biển chữ treo giữa phố. */
vec4 board(vec2 q, float lod) {
  vec2 uv = q / vec2(${SIGN_W.toFixed(1)}, ${SIGN_H.toFixed(1)}) + 0.5;
  return textureLod(u_sign, uv, lod) * step(abs(uv.x - 0.5), 0.5) * step(abs(uv.y - 0.5), 0.5);
}
/** Vách nhà hai bên: gạch tối, cửa sổ, biển hiệu; z đi vào sâu. */
vec3 side(float z, float y, float who, float lod) {
  vec2 uv = vec2((z + who * 7.3) / ${SIDE_W.toFixed(1)}, y / ${SIDE_H.toFixed(1)});
  vec3 neon = textureLod(u_side, uv, lod).rgb * step(0.0, y) * smoothstep(9.0, 8.4, y);
  float brick = 0.6 + 0.4 * vnoise(vec2(z * 3.0, y * 9.0)) * step(0.06, fract(y * 3.0));
  vec3 near = textureLod(u_side, uv, 6.0).rgb;
  vec3 c = neon + (vec3(0.010, 0.010, 0.016) + near * 0.10) * brick;
  // Cửa sổ tầng trên, vài ô còn thức
  vec2 g = vec2(z / 0.92, (y - 3.0) / 1.25), id = floor(g), f = fract(g);
  float on = smoothstep(0.70, 0.78, hash(id + who * 9.0)) * smoothstep(0.22, 0.28, f.x) * smoothstep(0.78, 0.72, f.x) * smoothstep(0.28, 0.33, f.y) * smoothstep(0.86, 0.80, f.y) * step(3.0, y) * (0.35 + 0.65 * hash(id + 11.0));
  c += on * mix(vec3(0.42, 0.24, 0.09), vec3(0.10, 0.20, 0.34), step(0.6, hash(id + 4.0))) * (0.45 + 0.55 * step(0.05, abs(f.x - 0.5))) * (0.55 + 0.45 * f.y) * 0.42;
  return c;
}
/** Người cầm ô đi phía trước, chân ở gốc. */
float walker(vec2 p, float k) {
  p.y -= 0.02 * abs(sin(k));
  float s = length((p - vec2(0.0, 1.60)) * vec2(1.1, 1.0)) - 0.115;
  float coat = join(limb(p, vec2(0.0, 1.36), vec2(0.0, 0.72), 0.17, 0.235), limb(p, vec2(-0.16, 1.36), vec2(0.16, 1.36), 0.075, 0.075), 0.08);
  s = join(s, coat, 0.05);
  s = min(s, join(limb(p, vec2(0.18, 1.34), vec2(0.27, 1.08), 0.062, 0.05), limb(p, vec2(0.27, 1.08), vec2(0.13, 1.20), 0.048, 0.04), 0.03));
  float st = sin(k) * 0.13;
  s = min(s, min(limb(p, vec2(-0.08, 0.74), vec2(-0.09 - st * 0.35, 0.06 + max(0.0, st) * 0.9), 0.085, 0.05), limb(p, vec2(0.08, 0.74), vec2(0.09 - st * 0.35, 0.06 + max(0.0, -st) * 0.9), 0.085, 0.05)));
  // Cán ô rồi tán ô
  s = min(s, limb(p, vec2(0.12, 1.15), vec2(0.05, 2.05), 0.012, 0.012));
  vec2 q = p - vec2(0.04, 1.62);
  float a = -0.06; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  float dome = max(length(q * vec2(0.80, 1.0)) - 0.60, 0.17 + 0.030 * cos(q.x * 21.0) - q.y);
  return min(s, min(dome, limb(q, vec2(0.0, 0.58), vec2(0.0, 0.68), 0.012, 0.006)));
}
/** Nhìn theo tia (từ, hướng): trúng vách, biển chữ hay cuối phố; rough là độ nhoè. */
vec3 see(vec3 from, vec3 d, float rough, bool bounce) {
  float wallAt = (sign(d.x) * HALF - from.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
  float zw = from.z + d.z * wallAt;
  float depth = u_far + 26.0;
  float end = depth / max(1e-3, d.z);
  // Cuối phố: trời đêm hắt đèn, có ảnh của khách thì ảnh ấy là cảnh cuối phố
  vec2 sky = vec2(d.x, d.y) / max(0.05, d.z);
  vec3 dusk = mix(u_cool, u_hot, 0.5 + 0.5 * sin(sky.x * 1.6 + 1.0)) * 0.16 * exp(-abs(sky.y - 0.02) * 5.5) + mix(u_cool, u_hot, 0.35) * 0.016 + vec3(0.004, 0.005, 0.012);
  // Đèn xe, đèn phố cuối đường nhoè thành chấm
  for (float i = 0.0; i < 9.0; i++) {
    vec2 at = vec2((hash(vec2(i, 3.0)) - 0.5) * 0.62, 0.015 + 0.10 * hash(vec2(i, 7.0)) * hash(vec2(i, 8.0)));
    float r = 0.012 + 0.016 * hash(vec2(i, 5.0)), l = length(sky - at);
    dusk += mix(vec3(1.0, 0.45, 0.14), i < 4.0 ? u_hot : u_cool, step(3.0, i)) * smoothstep(r, r * 0.82, l) * (0.16 + 0.14 * sin(u_time * (0.7 + i * 0.2) + i));
  }
  if (u_has > 0.5) dusk = mix(dusk, textureLod(u_film, clamp(sky * vec2(0.62, 0.40) + vec2(0.0, -0.10), -0.5, 0.5) * u_fit + 0.5, 1.0 + rough * 3.0).rgb * (0.85 - 0.6 * u_dim), 0.9);
  vec3 c = dusk;
  if (wallAt > 0.0 && wallAt < end) {
    float y = from.y + d.y * wallAt;
    float lod = clamp(log2(1.0 + zw * (0.18 + rough * 1.6)) + rough * 2.0, 0.0, 7.0);
    vec3 w = side(zw + u_walk, y, sign(d.x), lod);
    // Biển chữ hắt màu lên vách gần nó
    vec3 near = board(vec2(sign(d.x) * 3.6, y - ${SIGN_Y.toFixed(1)}), 5.5).rgb;
    w += near * exp(-abs(zw - u_far) * 0.24) * 0.22 * (0.6 + 0.4 * vnoise(vec2(zw * 2.0 + u_walk * 2.0, y * 5.0)));
    c = mix(dusk * 1.15, w, exp(-max(0.0, zw - 4.0) * 0.034));
  }
  // Biển chữ
  float at = (u_far - from.z) / max(1e-3, d.z);
  if (d.z > 0.0) {
    vec2 q = from.xy + d.xy * at - vec2(0.0, ${SIGN_Y.toFixed(1)});
    if (bounce) { vec4 s = board(q, 1.0 + rough * 5.5); c = c * (1.0 - s.a) + s.rgb * 1.25; }
    // Quầng sáng của biển trong mưa
    c += board(q * 0.88, 4.6).rgb * 0.05 + board(q * 0.72, 6.2).rgb * 0.09;
  }
  return c;
}
void main() {
  vec2 p = (v_uv - 0.5) * 2.0 * vec2(u_size.x / u_size.y, 1.0) * ${Math.tan(FOV / 2).toFixed(5)};
  float r = u_look.z; p = mat2(cos(r), -sin(r), sin(r), cos(r)) * p;
  vec3 d = normalize(vec3(p.x + u_look.x, p.y + u_look.y, 1.0));
  vec3 c = see(u_eye, d, 0.0, false);
  if (d.y < 0.0) {
    float at = -u_eye.y / d.y; vec3 hit = u_eye + d * at;
    if (abs(hit.x) < HALF) {
      vec2 g = vec2(hit.x, hit.z + u_walk);
      // Vũng nước: chỗ đọng thì phẳng như gương, chỗ ráo thì nhám
      float wet = smoothstep(0.36, 0.60, fbm(g * vec2(0.55, 0.42) + 3.0));
      float far = 1.0 / (1.0 + at * 0.16);
      vec2 n = (vec2(vnoise(g * 9.0), vnoise(g * 9.0 + 31.0)) - 0.5) * mix(0.16, 0.012, wet) + (vec2(vnoise(g * 34.0), vnoise(g * 34.0 + 17.0)) - 0.5) * mix(0.10, 0.004, wet) * far;
      // Giọt mưa rơi xuống loang thành vòng
      for (float i = 0.0; i < 3.0; i++) {
        vec2 cell = g * (1.3 + i * 0.5) + i * 5.0; vec2 id = floor(cell);
        float h = hash(id + i * 7.0), t = fract(u_time * (0.9 + 0.5 * h) + h * 5.0);
        vec2 q = fract(cell) - 0.5 - (vec2(hash(id + 2.0), hash(id + 5.0)) - 0.5) * 0.5;
        float l = length(q), ring = sin((l - t * 0.42) * 60.0) * exp(-sq(l - t * 0.42) * 900.0) * (1.0 - t);
        n += q / max(l, 0.02) * ring * 0.16 * far;
      }
      vec3 up = normalize(vec3(n.x, 1.0, n.y));
      float fres = mix(0.10, 1.0, pow(1.0 - max(0.0, dot(-d, up)), 3.2));
      float rough = mix(0.62, 0.05, wet);
      vec3 shine = vec3(0.0);
      // Mặt đường nhám kéo bóng đèn dài theo chiều dọc
      for (float i = 0.0; i < 5.0; i++) {
        vec3 m = normalize(up + vec3(0.0, 0.0, (i - 2.0 + hash(gl_FragCoord.xy + i) - 0.5) * 0.055 * rough));
        vec3 rd = reflect(d, m); rd.y = abs(rd.y);
        shine += see(hit, rd, rough, true);
      }
      vec3 road = vec3(0.010, 0.010, 0.014) * (0.5 + vnoise(g * 26.0));
      c = road + shine / 5.0 * fres * mix(0.75, 1.0, wet);
      // Bóng người in xuống nước
      vec2 w = vec2(hit.x + n.x * 0.6, 0.0);
      float back = (u_look.w - hit.z) / max(1e-3, d.z);
      vec3 mir = hit + reflect(d, up) * back;
      if (back > 0.0) c *= 1.0 - 0.85 * smoothstep(0.03, -0.03, walker(vec2(mir.x - 0.1, mir.y), u_time * 5.6));
    }
  }
  // Người đi phía trước
  vec3 w = u_eye + d * (u_look.w / d.z);
  float who = walker(vec2(w.x - 0.1, w.y), u_time * 5.6), e = 1.8 * u_look.w / u_size.y;
  vec3 rim = board(vec2(0.0, 0.0), 7.0).rgb * 1.1 + mix(u_cool, u_hot, step(0.1, w.x)) * 0.16;
  c = mix(c, vec3(0.002, 0.002, 0.004) + rim * smoothstep(-0.045, 0.004, who) * smoothstep(0.6, 2.2, w.y), smoothstep(e, -e, who));

  // Mưa: nhiều lớp sợi, bắt màu đèn
  vec3 lamp = board(vec2(0.0), 7.0).rgb * 0.9 + mix(u_cool, u_hot, 0.5 + 0.5 * p.x) * 0.10;
  for (float i = 0.0; i < 4.0; i++) {
    float size = 9.0 + i * 8.0;
    vec2 q = vec2(p.x + p.y * 0.05 + i, p.y) * vec2(size, size * 0.11) + vec2(0.0, u_time * (4.6 + i * 0.7) * 0.62 + i * 3.0);
    q.y += hash(vec2(floor(q.x), i)) * 9.0;
    float h = hash(floor(q) + i * 3.0);
    vec2 f = fract(q) - 0.5;
    c += lamp * smoothstep(0.055, 0.0, abs(f.x + (h - 0.5) * 0.6)) * smoothstep(0.5, 0.1, abs(f.y)) * step(0.55, h) * (0.30 - 0.05 * i);
  }
  // Hơi nước bốc từ mặt đường
  float mist = fbm(vec2(p.x * 1.8 + u_time * 0.07, p.y * 3.0 - u_time * 0.12));
  c += (lamp * 0.35 + mix(u_cool, u_hot, 0.5) * 0.03) * mist * mist * exp(-sq((p.y + 0.10) * 2.4)) * (0.7 + 0.5 * u_kick);
  o = vec4(c, 1.0);
}`;

const NOISE = ["</>", "{ }", "01", "if", "await", "null", "=>", "404", "&&", "#!", "love()", "run"];

export const street = {
  id: "street",
  name: "Phố neon",
  tags: ["chill", "3d", "code"],
  reads: "code",
  pace: [4, 2],
  fonts: ['700 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big, mono], shots, theme, rows }) {
    const inks = [theme.id, theme.fn, theme.kw, theme.str].map((x) => vivid(light(x), 2.3));
    const scenes = biteShots(shots, 5, 20).map((s, i) => {
      const body = wrap(big, s.words, { width: 8.7, size: 2.7, gap: 0.26, lead: 1.16, most: 3, tall: 6 });
      return { ...s, i, words: body.words, height: body.height, ink: inks[i % 2], sick: Math.floor(dice(i, 4) * body.words.length) };
    });

    // Vách hẻm: biển hiệu neon lấy chữ từ chính code của bài, vẽ một lần rồi lặp dọc phố.
    const wall = new Batch(2048);
    const words = [...new Set(rows.flatMap((r) => tokenize(r.code).filter(([txt, kind]) => (kind === "fn" || kind === "kw") && /\w/.test(txt)).map(([txt]) => txt.trim())))].filter((w) => w.length > 1 && w.length < 12);
    const pool = [...words, ...NOISE];
    for (let k = 0; k < 13; k++) {
      const text = pool[Math.floor(dice(k, 41) * pool.length)];
      const ink = inks[Math.floor(dice(k, 42) * inks.length)];
      const shape = mono.shape(text);
      const tall = k % 3 === 0 && Array.from(text).length > 2; // biển dọc
      const size = tall ? 0.72 : Math.min(1.15, 2.7 / shape.width);
      const [w, h] = tall ? [0.95, Array.from(text).length * 0.74 + 0.4] : [shape.width * size + 0.5, size * 1.25];
      const x = (k + 0.5) * (SIDE_W / 13) - SIDE_W / 2 + spin(k, 43) * 0.4;
      const y = (tall ? 4.4 + spin(k, 44) * 1.3 : 2.1 + dice(k, 44) * 4.6) - SIDE_H / 2;
      shape2(wall, turn2(1, 1, 0, x, y), w, h, { color: scale3(ink, 0.05), alpha: 0.95 });
      wall.push([x, y, 0], [1, 0, 0], [0, 1, 0], { box: [-w / 2, -h / 2, w / 2, h / 2], color: scale3(ink, 1.3), kind: KIND.frame, line: 0.07 });
      if (tall) Array.from(text).forEach((ch, n) => stamp(wall, mono.shape(ch), turn2(size, size, 0, x, y + h / 2 - 0.55 - n * 0.74), { color: scale3(mix3(ink, [1, 1, 1], 0.25), 1.6), core: 0.5 }));
      else stamp(wall, shape, turn2(size, size, 0, x, y), { color: scale3(mix3(ink, [1, 1, 1], 0.2), 1.6), core: 0.5 });
      // Cửa hàng sáng đèn ở tầng trệt
      if (dice(k, 45) < 0.55) shape2(wall, turn2(1, 1, 0, x, 0.95 - SIDE_H / 2), 1.0 + dice(k, 46) * 0.5, 1.7, { color: scale3(mix3([1, 0.55, 0.2], ink, 0.5), 0.24), soft: 0.16 });
    }
    const side = gpu.sheet("street-side", 1024, 512, { vp: new Float32Array([2 / SIDE_W, 0, 0, 0, 0, 2 / SIDE_H, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), lens: FLAT_LENS, wave: 0 }, [{ batch: wall, atlas: mono.texture }]);
    gpu.gl.bindTexture(gpu.gl.TEXTURE_2D, side);
    gpu.gl.texParameteri(gpu.gl.TEXTURE_2D, gpu.gl.TEXTURE_WRAP_S, gpu.gl.REPEAT);
    return { scenes, film, gpu, big, side, live: new Batch(512), glass: new Batch(512), hot: inks[0], cool: inks[1], backdrop: gpu.backdrop(BACK) };
  },

  slide(s, t) { const scene = s.scenes[shotAt(s.scenes, t)]; return scene.until - t < 0.3 || t - scene.at < 0.2 ? 0.1 : 0.03; },

  /** Máy quay tiến chậm về phía biển, hết câu thì lao xuyên qua. */
  where(s, t, pulse) {
    const scene = s.scenes[shotAt(s.scenes, t)];
    const run = clamp((t - scene.at) / Math.max(0.6, scene.until - scene.at));
    const come = 1 - ease.out((t - scene.at) / 0.5);
    const kick = pulse.kick(t, 7) * pulse.heat(t);
    return { scene, far: BACK_OFF + 1.1 - 1.1 * run + come * 5 - kick * 0.25, eye: [sway(t, 1) * 0.22, EYE + sway(t, 2) * 0.10, 0], look: [sway(t, 4) * 0.03, 0.125 + sway(t, 5) * 0.010, sway(t, 3) * 0.018 + kick * 0.006] };
  },

  /** Ống neon của từng chữ: chưa hát thì tắt, hát tới thì chớp mấy cái rồi sáng hẳn. */
  sign(s, out, scene, t, pulse, put, core = 0.72) {
    const kick = pulse.kick(t, 8);
    const gone = clamp((t - scene.until + 0.16) / 0.16);
    for (const [k, w] of scene.words.entries()) {
      const hit = t - w.t + 0.03;
      const flick = hit < 0 ? 0 : hit < 0.16 ? (Math.floor(hit * 38) % 2 ? 0.25 : 1.3) : 1;
      const sick = k === scene.sick && dice(Math.floor(t * 17), scene.i) < 0.06 ? 0.35 : 1; // có chữ hơi chập điện
      const on = flick * sick * (1 - gone);
      const flash = hit > 0 ? Math.exp(-hit * 5) : 0;
      const { ink } = scene;
      put(w, { color: scale3(ink, 0.05), line: 0.05, alpha: 0.9 * (1 - gone) });
      if (on > 0.01) put(w, { color: scale3(ink, (0.95 + flash * 1.0 + kick * 0.25) * on), core });
    }
  },

  slice(s, t, pulse, aspect) {
    const { scene, far, eye, look } = this.where(s, t, pulse);
    const out = s.live.clear();
    const vp = camera(eye, [eye[0] + look[0] * 10, eye[1] + look[1] * 10, -10], [Math.sin(look[2]), Math.cos(look[2]), 0], FOV, aspect);
    const a = axes(0, 0, 0);
    this.sign(s, out, scene, t, pulse, (w, q) => {
      for (const g of w.shape.glyphs) out.glyph(g.cell, [w.cx + (g.x - w.shape.width / 2) * w.size, SIGN_Y + w.cy - 0.35 * w.size, -far], scale3(a.right, w.size), scale3(a.up, w.size), q);
    });
    return { view: { vp, lens: [far, 0, 0, 0], wave: 0 }, layers: [{ batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { image, dim }) {
    const { scene, far, eye, look } = this.where(s, t, pulse);
    const out = s.glass.clear();
    this.sign(s, out, scene, t, pulse, (w, q) => stamp(out, w.shape, turn2(w.size, w.size, 0, w.cx, w.cy), q), 0.3); // bóng dưới nước giữ màu đèn, không trắng lõi
    const kick = pulse.kick(t, 7);
    const sign = s.gpu.sheet("street-sign", 512, 512, { vp: new Float32Array([2 / SIGN_W, 0, 0, 0, 0, 2 / SIGN_H, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), lens: FLAT_LENS, wave: 0 }, [{ batch: out, atlas: s.big.texture }]);
    return {
      prog: s.backdrop, small: 1.5,
      values: {
        u_sign: sign, u_side: s.side, u_time: t, u_kick: kick, u_heat: pulse.heat(t), u_eye: eye, u_far: far, u_look: [...look, 7.6], u_walk: t * 0.9, u_hot: s.hot, u_cool: s.cool, u_glow: 1,
        u_dim: dim, u_has: image ? 1 : 0, ...(image && { u_film: image.tex, u_fit: image.fit }),
      },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 10);
    const bung = pulse.bung(t);
    return {
      tone: 0.9, cut: 0.7, glow: 0.42 + kick * 0.14, sat: 1.12, vig: 0.62, grain: 0.055, light: 1.25 + Math.exp(-bung * 6) * 0.8, split: 0.03 + kick * kick * 0.06 * heat,
      streak: 0.16, streakColor: mix3(s.cool, [1, 1, 1], 0.4), zoom: 1.01,
    };
  },
};
