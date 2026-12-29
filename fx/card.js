// Mẫu "Thẻ nhạc 3D": thẻ nghe nhạc lơ lửng trước chính tấm ảnh nhoè đi, sóng nhạc nhảy trên thẻ rồi chảy xuống mép dưới,
// máy bay giấy lượn quanh, mặt nước soi bóng. Vào bài thì hình bị kéo giãn ra bốn góc rồi thu về. Không cần lời.

import { barAt } from "./bars.js";
import { clock, heading, label, photoAt, planPhotos, progress, stampWords, transport } from "./deck.js";
import { crop, fitOf } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, axes, camera, clamp, dice, light, mix, mix3, place, place2, scale3, shape2, short, spin, sway, turn2, vivid } from "./kit.js";

const REEL = ["pho", "troi", "bien", "thanhpho", "cotden"];
const [W, H] = [8.3, 5.7];
const PIC = { x: -2.1, w: 3.6, h: 5.06 };
const COL = { x: 0.04, w: 3.78 }; // cột chữ bên phải ảnh
const MID = 0.75; // tâm thẻ cao hơn giữa khung, vì dưới đáy là chỗ TikTok đè chữ
const PLANES = 15;
const DRIPS = 46;
const SHORE = 0.185; // mặt nước cao chừng này phần khung

const BACK = `uniform sampler2D u_a, u_b, u_sheet; uniform vec2 u_size, u_fitA, u_fitB; uniform vec3 u_tone;
uniform float u_mix, u_time, u_kick, u_gain, u_zoom;
vec3 film(bool old, vec2 q, float lod) { return old ? textureLod(u_b, q * u_fitB + 0.5, lod).rgb : textureLod(u_a, q * u_fitA + 0.5, lod).rgb; }
vec3 soft(vec2 uv) {
  vec2 q = (uv - 0.5) / u_zoom; vec3 c = vec3(0.0); float a = hash(gl_FragCoord.xy) * 6.2832;
  for (float i = 0.0; i < 12.0; i++) {
    vec2 at = clamp(q + vec2(cos(a + i * 2.4), sin(a + i * 2.4) * 0.6) * sqrt((i + 0.5) / 12.0) * 0.030, -0.5, 0.5);
    c += mix(film(true, at, 3.4), film(false, at, 3.4), u_mix);
  }
  return c / 12.0;
}
void main() {
  const float SHORE = ${SHORE};
  vec2 uv = v_uv; float wet = step(uv.y, SHORE), deep = (SHORE - uv.y) / SHORE;
  if (wet > 0.5) {
    // Mặt nước: sóng càng gần càng to, bóng trên đó bị nén lại cho thấy đủ cái thẻ
    float far = 1.0 / (deep + 0.09);
    vec2 w = vec2(uv.x * 5.0 * (0.4 + deep), far * 1.7 + u_time * 0.9);
    float n = vnoise(w * vec2(1.0, 2.2)) + 0.5 * vnoise(w * vec2(2.3, 5.0) + u_time * 0.6) - 0.75;
    uv = vec2(uv.x + n * (0.020 + 0.055 * deep) * (1.0 + u_kick), SHORE + deep * 0.62 + n * 0.05);
  }
  vec3 c = soft(uv);
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.15) * u_gain;
  c = mix(c, c * u_tone * 1.6, 0.22);
  c *= 1.0 - 0.45 * smoothstep(0.42, 0.0, abs(uv.y - 0.55));
  if (wet > 0.5) {
    vec4 s = textureLod(u_sheet, uv, 0.8 + 1.4 * deep);
    c = c * (1.0 - s.a) * 0.55 + s.rgb * 0.62;
    c += u_tone * 0.10 * pow(vnoise(vec2(uv.x * 9.0, 1.0 / (deep + 0.05) + u_time)), 5.0);
    c *= smoothstep(0.0, 0.03, deep) * 0.75 + 0.25;
  }
  o = vec4(c, 1.0);
}`;

export const card = {
  id: "card",
  name: "Thẻ nhạc 3D",
  tags: ["bare", "quiet", "3d", "remix", "chill", "photo"],
  wash: 0.7,
  pace: [8, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [bold, plain], shots, theme, title, sub, seconds, pulse }) {
    return {
      scenes: shots, gpu, film, bold, plain, seconds, back: gpu.backdrop(BACK), cuts: planPhotos(pulse.music),
      hot: vivid(light(theme.id), 1.7), cool: vivid(light(theme.fn), 1.5),
      name: heading(bold, title || "Đang phát", { long: 40, width: COL.w, most: 3, size: 0.66, gap: 0.26, lead: 1.22, tall: 1.3, align: -1 }),
      by: plain.shape(short(sub, 24)), end: plain.shape(clock(seconds)), tip: plain.shape("Đeo tai nghe vào nha"),
      panel: new Batch(256), pics: new Batch(4), olds: new Batch(4), text: new Batch(256), small: new Batch(256), behind: new Batch(64), front: new Batch(64),
    };
  },

  /** Vào bài và mỗi lần nhạc bung: máy quay áp sát thẻ bằng ống kính thật rộng rồi lùi ra. 1 là đang áp sát. */
  near(s, t, pulse) {
    return Math.max(clamp(1 - (t - s.from) / 4.6) ** 2.6, 0.62 * Math.exp(-pulse.bung(t) * 1.9));
  },

  slide(s, t, open, pulse) { return Math.abs(this.near(s, t + open, pulse) - this.near(s, t, pulse)) * 0.9 + 0.012; },

  scene(s, t, pulse, aspect) {
    const near = this.near(s, t, pulse);
    const kick = pulse.kick(t, 7) * mix(0.5, 1, pulse.heat(t));
    const bars = pulse.bars(t);
    const white = [1, 1, 1];
    const away = mix(13.4, 3.1, near) - kick * 0.35;
    const eye = [sway(t * 0.6, 4) * 1.0 + near * 1.6, sway(t * 0.6, 8) * 0.7 - near * 0.5, away];
    const vp = camera(eye, [near * 0.5, -0.1, 0], [Math.sin(0.03 * sway(t, 3) + near * 0.16), 1, 0], 2 * Math.atan(8 / mix(13.4, 3.1, near)), aspect);
    const pose = axes(0.2 * sway(t * 0.7, 1) + 0.1, 0.1 * sway(t * 0.8, 5) - kick * 0.03, 0.025 * sway(t * 0.9, 2));
    const origin = [0, MID + 0.12 * sway(t, 6), 0];
    const grow = 0.95 + kick * 0.025;
    const flat = { vp: place2(vp, origin, scale3(pose.right, grow), scale3(pose.up, grow)), lens: FLAT_LENS, wave: 0 };
    const [panel, pics, olds, text, small] = [s.panel, s.pics, s.olds, s.text, s.small].map((b) => b.clear());
    const at = (x, y) => turn2(1, 1, 0, x, y);

    // Sóng chảy xuống mép dưới thẻ, vẽ trước để thẻ đè lên gốc
    for (let k = 0; k < DRIPS; k++) {
      const x = mix(-W / 2 + 0.45, W / 2 - 0.45, k / (DRIPS - 1));
      const v = barAt(bars, Math.abs((k / (DRIPS - 1)) * 2 - 1) * 0.9);
      const long = 0.1 + 2.1 * v ** 1.5;
      shape2(panel, at(x, -H / 2 - long / 2 + 0.2), 0.13, long + 0.4, { color: mix3([0.5, 0.5, 0.55], s.hot, 0.35), alpha: 0.8, line: 0.05 });
      shape2(panel, at(x, -H / 2 - long / 2 + 0.22), 0.095, long + 0.4, { color: [0.012, 0.013, 0.022], line: 0.04 });
    }
    shape2(panel, at(0, -0.12), W + 0.5, H + 0.5, { color: [0, 0, 0], alpha: 0.45, line: 0.7, soft: 0.4 });
    shape2(panel, at(0, 0), W + 0.05, H + 0.05, { color: [0.55, 0.55, 0.6], alpha: 0.85, line: 0.43 });
    shape2(panel, at(0, 0), W, H, { color: [0.012, 0.013, 0.022], line: 0.41 });
    // Quầng sáng sau ảnh đập theo trống
    shape2(panel, at(PIC.x, 0), PIC.w + 0.06, PIC.h + 0.06, { color: scale3(s.hot, 1 + kick * 2), alpha: 0.9, line: 0.32, soft: 0.03 });
    shape2(panel, at(PIC.x, 0), PIC.w + 0.14, PIC.h + 0.14, { color: scale3(s.hot, 0.8 + kick * 1.6), alpha: 0.3 + 0.55 * kick, line: 0.4, soft: 0.2 });
    const { now, old, go } = s.now;
    const zoom = 1.04 + kick * 0.05;
    if (old) olds.photo(at(PIC.x, 0), PIC.w, PIC.h, crop(old, PIC.w / PIC.h, { zoom }), { line: 0.3 });
    pics.photo(at(PIC.x, 0), PIC.w, PIC.h, crop(now, PIC.w / PIC.h, { zoom }), { line: 0.3, alpha: old ? go : 1, core: Math.exp(-go * 9) * (old ? 0.4 : 0) });

    // Cột chữ: tên bài, người hát, sóng, thanh thời gian, nút
    const m = at(0, 0);
    if (s.name) stampWords(text, s.name, at(COL.x + COL.w / 2, 2.38 - s.name.height / 2), { color: white });
    const under = s.name ? 2.38 - s.name.height - 0.24 : 2.0;
    label(small, s.by, m, { x: COL.x, y: under, size: 0.36, wide: COL.w, color: white, alpha: 0.62 });
    const n = 27;
    for (let k = 0; k < n; k++) {
      const v = barAt(bars, k / (n - 1));
      const high = 0.06 + 1.25 * v;
      shape2(panel, at(COL.x + ((k + 0.5) / n) * COL.w, -0.72 + high / 2), (COL.w / n) * 0.62, high, { color: mix3(white, s.cool, 0.25 + 0.5 * v), line: 0.03, core: 0.2 });
    }
    progress(panel, m, { x: COL.x, y: -0.98, wide: COL.w, high: 0.12, run: t / s.seconds });
    label(small, s.plain.shape(clock(t)), m, { x: COL.x, y: -1.34, size: 0.27, color: white, alpha: 0.7 });
    label(small, s.end, m, { x: COL.x + COL.w, y: -1.34, size: 0.27, side: 1, color: white, alpha: 0.7 });
    transport(panel, m, { x: COL.x + COL.w / 2, y: -1.86, gap: 1.1, size: 1 });
    label(small, s.tip, m, { x: COL.x + COL.w, y: -2.42, size: 0.28, side: 1, color: white, alpha: 0.75 });

    // Máy bay giấy lượn vòng quanh thẻ, nửa vòng ở sau, nửa vòng ở trước
    const [behind, front] = [s.behind.clear(), s.front.clear()];
    for (let i = 0; i < PLANES; i++) {
      const way = dice(i, 5) > 0.3 ? 1 : -1;
      const a = i * 2.4 + way * t * (0.3 + 0.25 * dice(i, 1));
      const [rx, ry, rz] = [4.9 + 1.5 * dice(i, 2), 4.2 + 2.2 * dice(i, 3), 3.2];
      const lean = spin(i, 4) * 0.7;
      const spot = (q) => [Math.cos(q) * rx, MID + Math.sin(q) * ry * Math.cos(lean) + 0.35 * Math.sin(q * 3 + i), Math.sin(q + lean * 1.6) * rz];
      const [p, ahead] = [spot(a), spot(a + way * 0.05)];
      const dir = ahead.map((v, k) => v - p[k]);
      const long = Math.hypot(...dir) || 1;
      const right = dir.map((v) => v / long);
      const bank = a * 1.3 + i;
      const side = Math.hypot(right[0], right[1]) || 1;
      const over = [-right[1] / side, right[0] / side, 0];
      const cross = [right[1] * over[2] - right[2] * over[1], right[2] * over[0] - right[0] * over[2], right[0] * over[1] - right[1] * over[0]];
      const size = 0.62 + 0.3 * dice(i, 6);
      const out = p[2] < 0 ? behind : front;
      const tint = i % 4 === 0 ? mix3(white, s.hot, 0.55) : white;
      const alpha = clamp((t - s.from) / 0.8 - i * 0.05);
      for (const [fold, k] of [[0.55, 0.5], [-0.35, 1]]) {
        const [c, sn] = [Math.cos(bank * 0.35 + fold), Math.sin(bank * 0.35 + fold)];
        out.push(p, scale3(right, size), over.map((v, q) => (v * c + cross[q] * sn) * size), { box: [-0.55, -0.34, 0.55, 0.34], color: scale3(tint, k), alpha, kind: KIND.tri });
      }
      out.push(place(p, { right, up: over, out: cross }, -size * 1.15, 0), scale3(right, size), scale3(over, size), { box: [-0.5, -0.018, 0.5, 0.018], color: tint, alpha: 0.45 * alpha, line: 0.018 });
    }
    const air = { vp, lens: [away, 0.004, 0, 0], wave: 0 };
    const [B, P] = [s.bold.texture, s.plain.texture];
    return {
      view: flat,
      layers: [
        { batch: behind, atlas: P, view: air }, { batch: panel, atlas: B }, { batch: olds, atlas: B, fill: old?.tex }, { batch: pics, atlas: B, fill: now.tex },
        { batch: text, atlas: B }, { batch: small, atlas: P }, { batch: front, atlas: P, view: air },
      ],
    };
  },

  slice(s, t, pulse, aspect) { return this.scene(s, t, pulse, aspect); },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 5);
    s.now = photoAt(s.cuts, s.film, t, { reel: REEL, kick });
    const { now, old, go } = s.now;
    const { view, layers } = this.scene(s, t, pulse, aspect);
    const sheet = s.gpu.sheet("card", 288, 512, view, layers);
    return {
      prog: s.back,
      values: {
        u_a: now.tex, u_b: (old ?? now).tex, u_fitA: fitOf(now, aspect), u_fitB: fitOf(old ?? now, aspect), u_mix: old ? go : 1, u_sheet: sheet, u_tone: s.hot,
        u_time: t, u_kick: kick, u_gain: (1.02 - dim * 0.75) * (1 + kick * 0.2), u_zoom: 1.35 + 0.06 * sway(t * 0.5, 7) + kick * 0.05,
      },
    };
  },

  post(s, t, pulse) {
    const near = this.near(s, t, pulse);
    const kick = pulse.kick(t, 11);
    return { tone: 0.25, cut: 1.15, glow: 0.3, sat: 1.05, vig: 0.38, grain: 0.03, barrel: -1.15 * near ** 1.3, split: 0.01 + near * 0.12 + kick * kick * 0.07, blur: near * 0.22, light: 1 + Math.exp(-pulse.bung(t) * 6) * 0.7 };
  },
};
