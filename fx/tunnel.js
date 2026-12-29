// Mẫu "Đường hầm bass": lao qua đường hầm khung đèn, hai vách là ảnh, mỗi phách vọt một chặng, khung nào cũng sáng theo sóng nhạc.
// Cuối hầm là tấm ảnh và tên bài. Không cần lời.

import { barAt } from "./bars.js";
import { heading, label, photoAt, planPhotos, stampWords } from "./deck.js";
import { crop } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, camera, clamp, dice, ease, light, mix, mix3, place2, scale3, shape2, short, sway, turn2, vivid } from "./kit.js";

const REEL = ["thanhpho", "pho", "bien", "troi", "lua"];
const GAP = 3.1; // hai khung cách nhau
const RIBS = 19;
const [HALF, TALL] = [4.3, 7.2]; // nửa bề ngang, nửa bề cao của hầm
const END = 15; // tấm ảnh cuối hầm luôn cách máy quay chừng này
const WALLS = 4; // số tấm ảnh khác nhau trên vách

const BACK = `uniform vec3 u_hot, u_cool, u_deep; uniform float u_kick, u_time; uniform vec2 u_size;
void main() {
  vec2 p = (v_uv - vec2(0.5, 0.52)) * vec2(9.0, 16.0); float r = length(p * vec2(1.0, 0.62)), a = atan(p.y, p.x);
  float rays = pow(vnoise(vec2(a * 5.0, u_time * 0.4)), 3.0) + pow(vnoise(vec2(a * 13.0 + 4.0, u_time * 0.7)), 5.0);
  vec3 c = u_deep * 0.16 + mix(u_hot, u_cool, 0.5 + 0.5 * sin(a * 2.0 + u_time * 0.5)) * (0.55 * exp(-r * 0.62) + 0.20 * rays * exp(-r * 0.22)) * (0.55 + 1.3 * u_kick);
  o = vec4(c, 1.0);
}`;

export const tunnel = {
  id: "tunnel",
  name: "Đường hầm bass",
  tags: ["bare", "quiet", "3d", "remix", "photo"],
  pace: [8, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [bold, plain], shots, theme, title, sub, pulse }) {
    return {
      scenes: shots, film, bold, plain, back: gpu.backdrop(BACK), cuts: planPhotos(pulse.music), hot: vivid(light(theme.id), 2), cool: vivid(light(theme.fn), 1.8), deep: light(theme.bgMid),
      name: heading(bold, title, { long: 34, upper: true, width: 7.6, size: 1.15, gap: 0.25, lead: 1.14, most: 2, tall: 2.6 }),
      by: plain.shape(short(sub, 28)), ribs: new Batch(1024), walls: Array.from({ length: WALLS }, () => new Batch(32)), plate: new Batch(64), slab: new Batch(4), pics: new Batch(4), olds: new Batch(4), text: new Batch(256), small: new Batch(128),
    };
  },

  /** Đi được mấy chặng: mỗi phách vọt lên rồi trôi chậm lại. */
  way(s, t, pulse) {
    const { i, phase } = pulse.beat(t);
    if (i < 0) return t * 1.4 - 40;
    return i + mix(phase, ease.out(phase * 1.15), 0.72);
  },

  slide(s, t, open, pulse) { return Math.min(0.25, Math.abs(this.way(s, t + open, pulse) - this.way(s, t, pulse)) * 0.5) + 0.01; },

  slice(s, t, pulse, aspect) {
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const bars = pulse.bars(t);
    const white = [1, 1, 1];
    const go = this.way(s, t, pulse);
    const bung = Math.exp(-pulse.bung(t) * 2);
    const roll = 0.1 * sway(t * 0.6, 2) + bung * 0.8;
    const eye = [0.8 * sway(t * 0.7, 1), 0.7 * sway(t * 0.6, 5), 0];
    const vp = camera(eye, [eye[0] * 0.3, eye[1] * 0.3, -10], [Math.sin(roll), Math.cos(roll), 0], 1.5 + kick * 0.12 * heat + bung * 0.35, aspect);
    const [ribs, plate, pics, olds, text, small] = [s.ribs, s.plate, s.pics, s.olds, s.text, s.small].map((b) => b.clear());
    for (const w of [...s.walls, s.slab]) w.clear();
    const first = Math.floor(go);

    for (let n = RIBS; n >= -1; n--) {
      const id = first + n;
      const z = -(id - go) * GAP - 0.4;
      if (z > -0.5) continue;
      const deep = -z;
      const fade = Math.exp(-Math.max(0, deep - 6) * 0.05) * clamp((RIBS * GAP - deep) / 9) * clamp((deep - 0.5) / 1.6);
      // Sóng nhạc chạy dọc hầm: khung gần là tiếng trầm, khung xa là tiếng thanh
      const v = barAt(bars, clamp(n / RIBS) * 0.85);
      const beam = 0.06 + 0.07 * v + 0.05 * kick;
      const color = scale3(((id % 2) + 2) % 2 ? s.hot : s.cool, 0.45 + 0.85 * v + 0.35 * kick);
      for (const [x, y, w, h] of [[0, TALL, HALF * 2, beam], [0, -TALL, HALF * 2, beam], [HALF, 0, beam, TALL * 2], [-HALF, 0, beam, TALL * 2]]) {
        ribs.push([x, y, z], [1, 0, 0], [0, 1, 0], { box: [-w / 2 - 0.35, -h / 2 - 0.35, w / 2 + 0.35, h / 2 + 0.35], color, alpha: 0.13 * fade, line: 0.4, soft: 0.22 });
        ribs.push([x, y, z], [1, 0, 0], [0, 1, 0], { box: [-w / 2, -h / 2, w / 2, h / 2], color, alpha: fade, line: beam / 2, core: 0.12 + 0.4 * v * v });
      }
      // Cột sóng mọc từ sàn và trần vào trong hầm
      for (let k = 0; k < 9; k++) {
        const u = barAt(bars, Math.abs(k - 4) / 5) * (0.55 + 0.45 * Math.cos(id * 1.7 + k));
        const high = 0.1 + 2.6 * Math.max(0, u) * (0.6 + 0.6 * heat);
        for (const side of [-1, 1]) ribs.push([(k - 4) * 0.93, side * (TALL - high / 2), z], [1, 0, 0], [0, 1, 0], { box: [-0.13, -high / 2, 0.13, high / 2], color: scale3(color, 0.75), alpha: 0.62 * fade, line: 0.06 });
      }
      // Ảnh trên vách, so le hai bên
      const side = ((id % 2) + 2) % 2 ? 1 : -1;
      const w = s.walls[(((Math.floor(id / 2) + (side > 0 ? 1 : 0)) % WALLS) + WALLS) % WALLS];
      const tex = s.now.walls[s.walls.indexOf(w)];
      const lit = mix(0.42, 1, clamp(kick * 0.8 + v * 0.5));
      const [long, high] = [GAP * 1.62, 8.2];
      w.push([side * (HALF - 0.06), 0, z - GAP * 0.9], [0, 0, -side], [0, 1, 0], { box: [-long / 2, -high / 2, long / 2, high / 2], uv: crop(tex, long / high), color: [lit, lit, lit], alpha: fade, line: 0.18, kind: KIND.photo });
    }
    // Vệt sáng lao ngược qua hai bên
    for (let i = 0; i < 46; i++) {
      const span = RIBS * GAP;
      const z = -(((dice(i, 1) * span - go * GAP * 1.5) % span) + span) % span;
      const a = dice(i, 2) * 6.283;
      const r = mix(1.9, 3.9, dice(i, 3));
      ribs.push([Math.cos(a) * r, Math.sin(a) * r * 1.6, z], [0, 0, 1], [Math.sin(a) * 1, -Math.cos(a), 0], { box: [-0.9 - kick, -0.018, 0.9 + kick, 0.018], color: mix3(white, s.cool, 0.4), alpha: 0.75 * clamp((-z - 1) / 4) * clamp((span + z) / 12), line: 0.018 });
    }

    // Tấm ảnh cuối hầm
    const { now, old, go: turn } = s.now;
    const show = mix(0.45, 1, ease.back((t - s.from) / 0.7));
    const grow = (1.62 + kick * 0.16 * mix(0.6, 1.2, heat)) * show;
    const tilt = 0.06 * sway(t, 8);
    const [c, sn] = [Math.cos(tilt) * grow, Math.sin(tilt) * grow];
    const face = { vp: place2(vp, [eye[0] * 0.35, 1.5, -END], [c, sn, 0], [-sn, c, 0]), lens: FLAT_LENS, wave: 0 };
    const [PW, PH] = [4.9, 5.9];
    shape2(plate, turn2(1, 1), PW + 1.4, PH + 1.4, { color: scale3(s.hot, 0.8 + 2.2 * kick), alpha: 0.35 + 0.4 * kick, line: 0.9, soft: 0.5 });
    shape2(plate, turn2(1, 1), PW + 0.2, PH + 0.2, { color: white, line: 0.42 });
    if (old) olds.photo(turn2(1, 1), PW, PH, crop(old, PW / PH, { zoom: 1.04 }), { line: 0.34 });
    pics.photo(turn2(1, 1), PW, PH, crop(now, PW / PH, { zoom: 1.04 + kick * 0.06 }), { line: 0.34, alpha: old ? turn : 1, core: old ? Math.exp(-turn * 6) * 0.5 : 0 });
    const words = { vp: place2(vp, [eye[0] * 0.35, -4.9, -END + 0.6], [grow, 0, 0], [0, grow, 0]), lens: FLAT_LENS, wave: 0 };
    // Tấm nền tối cho chữ khỏi chìm vào khung đèn
    const room = (s.name ? s.name.height : 0) + 1.7;
    shape2(s.slab, turn2(1, 1, 0, 0, -0.42), 7.9, room, { color: [0.01, 0.01, 0.02], alpha: 0.78, line: 0.6, soft: 0.25 });
    if (s.name) {
      stampWords(text, s.name, turn2(1, 1, 0, 0, -0.06), { color: [0, 0, 0], alpha: 0.8, soft: 0.14, grow: 0.06 });
      stampWords(text, s.name, turn2(1, 1), { color: scale3(white, 1.1) });
    }
    const by = { x: 0, y: -(s.name ? s.name.height / 2 : 0) - 0.4, size: 0.5, side: 0.5, wide: 7 };
    label(small, s.by, turn2(1, 1, 0, 0, -0.04), { ...by, color: [0, 0, 0], alpha: 0.7, soft: 0.12, grow: 0.05 });
    label(small, s.by, turn2(1, 1), { ...by, color: mix3(white, s.cool, 0.35) });

    const [B, P] = [s.bold.texture, s.plain.texture];
    return {
      view: { vp, lens: FLAT_LENS, wave: 0 },
      layers: [
        ...s.walls.map((batch, k) => ({ batch, atlas: P, fill: s.now.walls[k].tex })), { batch: ribs, atlas: P },
        { batch: plate, atlas: B, view: face }, { batch: olds, atlas: B, fill: old?.tex, view: face }, { batch: pics, atlas: B, fill: now.tex, view: face },
        { batch: s.slab, atlas: B, view: words }, { batch: text, atlas: B, view: words }, { batch: small, atlas: P, view: words },
      ],
    };
  },

  backdrop(s, t, pulse) {
    const kick = pulse.kick(t, 6);
    s.now = {
      ...photoAt(s.cuts, s.film, t, { reel: REEL, kick, slot: "tunnel" }),
      walls: Array.from({ length: WALLS }, (_, k) => s.film.plate(k, 3 + k, { slot: `wall${k}`, reel: REEL, small: 2 })), // vách lao vun vút nên cảnh đứng yên là đủ
    };
    return { prog: s.back, small: 2, values: { u_hot: s.hot, u_cool: s.cool, u_deep: s.deep, u_kick: kick * mix(0.4, 1, pulse.heat(t)), u_time: t } };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 10);
    const bung = Math.exp(-pulse.bung(t) * 3.5);
    const open = Math.exp(-(t - s.from) * 3);
    return { tone: 0.35, cut: 0.9, glow: 0.38, sat: 1.15, vig: 0.5, grain: 0.035, split: 0.03 + kick * kick * 0.2 * heat + bung * 0.4 + open * 0.3, blur: 0.06 + kick * 0.14 * heat + bung * 0.3 + open * 0.5, light: 1 + bung + open * 0.6 };
  },
};
