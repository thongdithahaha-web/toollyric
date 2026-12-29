// Mẫu "Sàn sóng": cả bản nhạc thành một cánh đồng cột sáng, tiếng vừa vang là một hàng cột trồi lên rồi trôi ra xa,
// cuối sàn là mặt trăng mang ảnh của khách. Không cần lời.

import { barAt } from "./bars.js";
import { heading, label, photoAt, planPhotos, stampWords } from "./deck.js";
import { crop, fitOf } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, camera, clamp, ease, flat, light, mix, mix3, place2, scale3, shape2, short, sway, turn2, vivid } from "./kit.js";

const REEL = ["bien", "trang", "thanhpho", "troi", "lua"];
const [COLS, ROWS] = [25, 26];
const [WIDE, STEP] = [0.86, 1.02]; // bước cột, bước hàng
const LAG = 0.052; // hàng sau là tiếng của chừng này giây trước
const MOON = { y: 6.3, z: -31, r: 6.6 };

const BACK = `uniform sampler2D u_a; uniform vec2 u_size, u_fitA; uniform vec3 u_hot, u_cool, u_deep; uniform float u_time, u_kick, u_dim;
void main() {
  vec2 p = v_uv; float line = 0.47;
  vec3 far = vec3(0.0); float a = hash(gl_FragCoord.xy) * 6.2832;
  for (float i = 0.0; i < 8.0; i++) far += textureLod(u_a, clamp((p - 0.5) * 0.7 + vec2(cos(a + i * 2.4), sin(a + i * 2.4)) * sqrt((i + 0.5) / 8.0) * 0.05, -0.5, 0.5) * u_fitA + 0.5, 4.5).rgb / 8.0;
  vec3 sky = u_deep * 0.35 + far * (0.34 - 0.26 * u_dim) + mix(u_cool, u_hot, exp(-(p.y - line) * 5.0)) * exp(-max(0.0, p.y - line) * 6.0) * (0.30 + 0.35 * u_kick);
  // Sao và cực quang mỏng phía trên
  vec2 g = p * vec2(26.0, 46.0); vec2 id = floor(g); float h = hash(id);
  sky += step(0.86, h) * smoothstep(0.16, 0.0, length(fract(g) - 0.5 - (vec2(hash(id + 3.0), hash(id + 7.0)) - 0.5) * 0.6)) * (0.6 + 0.4 * sin(u_time * (1.0 + 3.0 * h) + h * 40.0)) * smoothstep(line, 0.8, p.y);
  float band = fbm(vec2(p.x * 3.0 + u_time * 0.05, p.y * 1.5 - u_time * 0.03));
  sky += mix(u_hot, u_cool, p.x) * smoothstep(0.45, 0.85, band) * smoothstep(line, 0.75, p.y) * 0.22;
  vec3 ground = u_deep * 0.10 + mix(u_hot, u_cool, 0.4) * 0.16 * exp(-(line - p.y) * 9.0) * (1.0 + u_kick);
  o = vec4(p.y > line ? sky : ground, 1.0);
}`;

export const floor = {
  id: "floor",
  name: "Sàn sóng",
  tags: ["bare", "quiet", "3d", "remix", "chill", "photo"],
  pace: [8, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [bold, plain], shots, theme, title, sub, pulse }) {
    return {
      scenes: shots, film, bold, plain, back: gpu.backdrop(BACK), cuts: planPhotos(pulse.music), hot: vivid(light(theme.id), 1.9), cool: vivid(light(theme.fn), 1.7), deep: light(theme.bgMid),
      name: heading(bold, title, { long: 36, upper: true, width: 7.8, size: 1.1, gap: 0.25, lead: 1.12, most: 2, tall: 2.3 }),
      by: plain.shape(short(sub, 30)), field: new Batch(6000), halo: new Batch(32), pics: new Batch(4), olds: new Batch(4), text: new Batch(256), small: new Batch(128),
    };
  },

  slide: () => 0.012,

  slice(s, t, pulse, aspect) {
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const white = [1, 1, 1];
    const [field, halo, pics, olds, text, small] = [s.field, s.halo, s.pics, s.olds, s.text, s.small].map((b) => b.clear());
    const open = ease.out((t - s.from) / 1.6);
    const eye = [2.2 * sway(t * 0.5, 1), mix(9.5, 5.1, open) + 0.5 * sway(t * 0.6, 4) - kick * 0.25, 7.6 - kick * 0.5];
    const vp = camera(eye, [eye[0] * 0.25, 2.1, -10], [0.05 * sway(t, 2), 1, 0], 1.12, aspect);
    // Hàng trôi liền mạch ra xa chứ không nhảy từng nấc
    const drift = (t / LAG) % 1;
    const born = Math.floor(t / LAG);
    for (let r = ROWS - 1; r >= 0; r--) {
      const bars = pulse.bars((born - r) * LAG);
      const z = 2.6 - (r + drift) * STEP;
      const fade = clamp((ROWS - r - drift) / 7) * mix(1, 0.75, r / ROWS) * (r ? 1 : drift);
      for (let c = 0; c < COLS; c++) {
        const side = Math.abs(c - (COLS - 1) / 2) / ((COLS - 1) / 2);
        const v = barAt(bars, side * 0.92);
        const high = 0.05 + 2.7 * v ** 1.7 * mix(0.55, 1.05, heat) * mix(0.8, 1, r / ROWS) * open;
        const x = (c - (COLS - 1) / 2) * WIDE;
        const hue = mix3(s.cool, s.hot, clamp(v * 1.5));
        const color = scale3(hue, 0.05 + 0.95 * v * v);
        const half = WIDE * 0.36;
        field.push([x, 0, z], [1, 0, 0], [0, -1, 0], { box: [-half, 0.02, half, high * 0.8], color, alpha: 0.2 * fade, soft: 0.05 }); // bóng trên sàn
        field.push([x, 0, z], [1, 0, 0], [0, 1, 0], { box: [-half, 0, half, high], color: scale3(color, 0.5), alpha: fade });
        field.push([x, high, z], [1, 0, 0], [0, 0, -1], { box: [-half, 0, half, STEP * 0.62], color: scale3(color, 1.5), alpha: fade, core: 0.3 * v * v });
      }
    }

    // Mặt trăng mang ảnh, đập theo trống
    const { now, old, go } = s.now;
    const low = Math.max(0, (s.name?.height ?? 0) - 1.2); // tên hai dòng thì trăng hạ xuống nhường chỗ
    const r = (MOON.r - low * 0.7) * (1 + kick * 0.06) * mix(0.6, 1, ease.back((t - s.from) / 0.9));
    const moon = { vp: place2(vp, [eye[0] * 0.25, MOON.y - low * 1.7, MOON.z], [r, 0, 0], [0, r, 0]), lens: FLAT_LENS, wave: 0 };
    halo.push([0, 0, 0], [1, 0, 0], [0, 1, 0], { box: [-2.1, -2.1, 2.1, 2.1], color: scale3(s.hot, 0.9 + kick * 1.6), alpha: 0.75, kind: KIND.dot });
    shape2(halo, turn2(1, 1), 2.06, 2.06, { color: mix3(white, s.hot, 0.35), line: 1.03 });
    const tilt = turn2(1, 1, 0.04 * sway(t, 7));
    if (old) olds.photo(tilt, 2, 2, crop(old, 1, { zoom: 1.04 }), { line: 1 });
    pics.photo(tilt, 2, 2, crop(now, 1, { zoom: 1.04 + kick * 0.05 }), { line: 1, alpha: old ? go : 1, core: old ? Math.exp(-go * 6) * 0.5 : 0 });

    const show = clamp((t - s.from - 0.3) / 0.5);
    const beat = 1 + kick * 0.025;
    if (s.name) {
      const y = 7.0 - s.name.height / 2;
      stampWords(text, s.name, turn2(beat, beat, 0, 0, y - 0.05), { color: [0, 0, 0], alpha: 0.65 * show, soft: 0.13, grow: 0.04 });
      stampWords(text, s.name, turn2(beat, beat, 0, 0, y), { color: white, alpha: show });
    }
    const by = { x: 0, y: 7.0 - (s.name ? s.name.height : 0) - 0.3, size: 0.42, side: 0.5, wide: 7.5 };
    label(small, s.by, turn2(1, 1, 0, 0, -0.04), { ...by, color: [0, 0, 0], alpha: 0.6 * show, soft: 0.1, grow: 0.04 });
    label(small, s.by, turn2(1, 1), { ...by, color: mix3(white, s.cool, 0.4), alpha: show });
    const front = { vp: flat(), lens: FLAT_LENS, wave: 0 };
    const [B, P] = [s.bold.texture, s.plain.texture];
    return {
      view: { vp, lens: [12, 0.0008, 0, 0], wave: 0 },
      layers: [
        { batch: halo, atlas: P, view: moon }, { batch: olds, atlas: P, fill: old?.tex, view: moon }, { batch: pics, atlas: P, fill: now.tex, view: moon },
        { batch: field, atlas: P }, { batch: text, atlas: B, view: front }, { batch: small, atlas: P, view: front },
      ],
    };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 6);
    s.now = photoAt(s.cuts, s.film, t, { reel: REEL, kick, slot: "floor" });
    return { prog: s.back, small: 2, values: { u_a: s.now.now.tex, u_fitA: fitOf(s.now.now, aspect), u_hot: s.hot, u_cool: s.cool, u_deep: s.deep, u_time: t, u_kick: kick, u_dim: dim } };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 11);
    const bung = Math.exp(-pulse.bung(t) * 4);
    return { tone: 0.35, cut: 0.9, glow: 0.42, sat: 1.15, vig: 0.3, grain: 0.035, split: 0.01 + kick * kick * 0.1 * heat + bung * 0.35, blur: bung * 0.25, zoom: 1 + bung * 0.08, light: 1 + bung * 0.9 };
  },
};
