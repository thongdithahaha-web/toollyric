// Mẫu "Đĩa than": đĩa nhạc choán khung, ảnh nằm ở tem giữa, lời hát chạy vòng theo rãnh đĩa.

import { crop } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, ease, flat, light, mix, mix3, scale3, shape2, short, shotAt, turn2, vivid } from "./kit.js";

const [CX, CY] = [0, -0.6];
const [LABEL, SONG, NEXT, NAME] = [2.35, 3.72, 5.72, 2.72]; // tem, vòng lời, vòng ngoài, vòng tên bài
const REEL = ["bien", "trang", "lua"];

const BACK = `uniform float u_turn, u_kick, u_time; uniform vec3 u_disc, u_hot, u_wall;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0) - vec2(${CX.toFixed(1)}, ${CY.toFixed(1)});
  float r = length(p), a = atan(p.y, p.x);
  float big = 7.15 + 0.10 * u_kick;
  vec3 wall = u_wall * (0.75 + 0.35 * v_uv.y + 0.10 * vnoise(gl_FragCoord.xy * 0.4)) * smoothstep(0.0, 1.4, r - big + 0.75);
  float track = smoothstep(0.03, 0.0, abs(fract(r * 0.62) - 0.5) - 0.46);
  float groove = 0.5 + 0.5 * sin(r * 88.0 + 0.6 * sin(a * 3.0 + u_turn));
  float dust = vnoise(vec2(r * 34.0, (a + u_turn) * 1.2));
  // Hai vệt sáng hình quạt đứng yên trong lúc đĩa quay, đúng như đĩa thật dưới đèn.
  float fan = pow(abs(cos(a - 0.85)), 26.0) + 0.55 * pow(abs(cos(a - 2.25)), 40.0) + 0.10 * pow(abs(cos(a - 0.1)), 6.0);
  vec3 c = u_disc * (0.35 + 0.25 * dust) * (0.72 + 0.28 * groove);
  c += mix(vec3(0.9, 0.92, 1.0), u_hot, 0.35) * fan * (0.16 + 0.10 * groove + 0.12 * dust) * (0.8 + 0.8 * u_kick);
  c *= 0.55 + 0.45 * track;
  c += u_hot * 0.05 * smoothstep(0.05, 0.0, abs(r - big + 0.12));
  o = vec4(mix(c, wall, smoothstep(big - 0.012, big + 0.012, r)), 1.0);
}`;

export const vinyl = {
  id: "vinyl",
  name: "Đĩa than",
  tags: ["chill", "photo"],
  pace: [4, 2],
  fonts: ['400 {}px "Dela Gothic One", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big, small], shots, theme, title, sub }) {
    // Lời xếp nối đuôi nhau quanh rãnh; mỗi miếng biết mình nằm ở góc nào.
    let along = 0;
    const scenes = biteShots(shots, 4, 11).map((s, i) => {
      const text = s.words.map((w) => ({ ...w, shape: big.shape(w.text) }));
      const wide = text.reduce((sum, w) => sum + w.shape.width + 0.3, -0.3);
      const size = Math.min(1.42, 6.6 / wide);
      let x = -(wide * size) / 2;
      const words = text.map((w) => {
        const at = { ...w, x: x + (w.shape.width * size) / 2 };
        x += (w.shape.width + 0.3) * size;
        return at;
      });
      along += i ? ((wide * size) / 2 + 1.3) / SONG : 0;
      const made = { ...s, i, words, size, angle: along };
      along += (wide * size) / 2 / SONG;
      return made;
    });
    const hot = vivid(light(theme.id), 1.6);
    return {
      scenes, film, big, small, live: new Batch(1024), notes: new Batch(256), label: new Batch(8), backdrop: gpu.backdrop(BACK),
      name: small.shape(`${[short(title, 26), short(sub, 20)].filter(Boolean).join("  ●  ") || "LyricCode"}  ●  `), hot, cool: vivid(light(theme.fn), 1.6), disc: scale3(light(theme.bgMid), 0.75), wall: mix3(hot, [1, 0.9, 0.8], 0.25).map((v) => v * 0.55),
    };
  },

  slide(s, t) { const scene = s.scenes[shotAt(s.scenes, t + 0.12)]; return t + 0.12 - scene.at < 0.4 ? 0.1 : 0.03; },

  slice(s, t, pulse) {
    const out = s.live.clear();
    const notes = s.notes.clear();
    const i = shotAt(s.scenes, t + 0.12);
    const [scene, old] = [s.scenes[i], s.scenes[i - 1]];
    const kick = pulse.kick(t, 8);
    const heat = pulse.heat(t);
    const go = ease.back((t + 0.12 - scene.at) / 0.42);
    const at = mix(old?.angle ?? scene.angle, scene.angle, go);
    /** Đặt một chuỗi chữ theo cung tròn, đầu chữ hướng ra ngoài. */
    const arc = (batch, shape, angle, radius, size, q) => {
      for (const g of shape.glyphs) {
        const mid = g.x + g.cell.adv / 2;
        const a = Math.PI / 2 - (angle + ((mid - shape.width / 2) * size) / radius);
        const [c, sn] = [Math.cos(a - Math.PI / 2) * size, Math.sin(a - Math.PI / 2) * size];
        const foot = radius - 0.35 * size;
        batch.glyph(g.cell, [CX + Math.cos(a) * foot - (c * g.cell.adv) / 2, CY + Math.sin(a) * foot - (sn * g.cell.adv) / 2, 0], [c, sn, 0], [-sn, c, 0], q);
      }
    };
    for (const n of [-2, -1, 0, 1, 2]) {
      const part = s.scenes[i + n];
      if (!part) continue;
      const near = clamp(1 - Math.abs(part.angle - at) * 1.1);
      for (const [k, w] of part.words.entries()) {
        const hit = t - w.t;
        const said = clamp((hit + 0.05) / 0.12);
        const size = part.size * (1 + (hit > 0 ? 0.16 * Math.exp(-hit * 8) : 0) + (n === 0 ? kick * 0.05 * heat : 0));
        const angle = part.angle - at + w.x / SONG;
        if (Math.abs(angle) > 2.6) continue;
        const color = mix3([0.55, 0.55, 0.6], n === 0 ? (k % 2 ? s.hot : [1, 0.97, 0.92]) : [0.5, 0.5, 0.55], said);
        arc(out, w.shape, angle, SONG + 0.04, size, { color: [0, 0, 0], alpha: 0.6, soft: 0.1 });
        arc(out, w.shape, angle, SONG, size, { color, alpha: mix(0.32, 1, said) * mix(0.35, 1, near) });
      }
    }
    // Vòng ngoài là cả câu, trôi ngược chiều.
    const line = scene.line?.words ?? scene.words;
    const whole = s.big.shape(line.map((w) => w.text).join(" ").toLocaleUpperCase("vi").slice(0, 34));
    arc(out, whole, 0.35 - (t - scene.words[0].t) * 0.12, NEXT, 1.05, { color: s.cool, line: 0.02, alpha: 0.55 });
    // Tên bài lặp cho kín vòng, không lần nào bị cụt.
    const round = (Math.PI * 2 * NAME) / s.name.width;
    const times = Math.max(1, Math.round(round / 0.4));
    for (let k = 0; k < times; k++) arc(notes, s.name, t * 0.5 + (k * Math.PI * 2) / times, NAME, Math.min(0.42, round / times), { color: [1, 0.95, 0.88], alpha: 0.85 });
    // Tem giữa đĩa.
    const spinning = t * 1.9 + kick * 0.05;
    const label = s.label.clear();
    const d = LABEL * 2 * (1 + kick * 0.05);
    shape2(label, turn2(1, 1, 0, CX, CY), d + 0.18, d + 0.18, { color: s.hot, line: d / 2 });
    label.photo(turn2(1, 1, -spinning, CX, CY), d, d, crop(s.now.plate, 1, { zoom: 1.05 }), { line: d / 2 });
    shape2(label, turn2(1, 1, 0, CX, CY), 0.62, 0.62, { color: [0.02, 0.02, 0.03], line: 0.31 });
    shape2(label, turn2(1, 1, 0, CX, CY), 0.26, 0.26, { color: scale3(s.wall, 1.4), line: 0.13 });
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: label, atlas: s.big.texture, fill: s.now.plate.tex }, { batch: out, atlas: s.big.texture }, { batch: notes, atlas: s.small.texture }],
    };
  },

  backdrop(s, t, pulse) {
    const kick = pulse.kick(t, 6);
    const scene = s.scenes[shotAt(s.scenes, t)];
    s.now = { plate: s.film.plate(scene.line?.row ?? scene.i, t, { reel: REEL, kick, small: 2 }) };
    return { prog: s.backdrop, values: { u_turn: t * 1.9, u_kick: kick, u_time: t, u_disc: s.disc, u_hot: s.hot, u_wall: s.wall } };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 10);
    const bung = pulse.bung(t);
    return { tone: 0.45, cut: 1.1, glow: 0.25, sat: 1.1, vig: 0.45, grain: 0.06, split: 0.015 + kick * kick * 0.08 * heat, zoom: 1 + kick * 0.02 + Math.exp(-bung * 4) * 0.18, rot: Math.sin(t * 0.6) * 0.02, blur: Math.exp(-bung * 4) * 0.25 };
  },
};
