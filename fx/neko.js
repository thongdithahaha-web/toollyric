// Mẫu "Mèo DJ": mèo cam đeo tai nghe quẹt đĩa, đầu gật đúng phách, nhạc bốc thì đeo kính đen, ảnh chiếu trên màn sau lưng.

import { barAt } from "./bars.js";
import { crop } from "./footage.js";
import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, ease, flat, join2, mix, mix3, scale3, shape2, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, photoLayers, punch, shared, shove, writeCaption } from "./mv.js";
import { createStickers } from "./stickers.js";

const REEL = ["troi", "phuong", "bien", "thanhpho"];
const [CX, CY] = [0, 4.75]; // tâm màn hình sau lưng

const BACK = `${HEAD}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0), m = p - vec2(0.0, 1.0);
  // Tia nắng kẹo xoay chậm, chấm tròn nhún theo nhạc
  vec3 a = mix(u_hot, vec3(1.0), 0.50), b = mix(u_cool, vec3(1.0), 0.58);
  float ang = atan(m.y, m.x) + u_time * 0.10, ray = smoothstep(-0.05, 0.05, sin(ang * 9.0));
  vec3 c = mix(a, b, ray); c = mix(c, vec3(1.0), 0.55 * exp(-dot(m, m) * 0.05) + 0.14 * u_kick);
  vec2 g = p * 1.05 + vec2(0.0, -u_time * 0.25), f = fract(g) - 0.5; float n = hash(floor(g));
  c = mix(c, vec3(1.0), 0.42 * smoothstep(0.02, 0.0, length(f) - 0.06 - 0.20 * bar(n)) * step(0.35, n));
  // Bàn DJ: mặt bàn nhìn chếch, mặt trước có cột đèn nhạc
  float top = -1.45, lip = -3.35;
  if (p.y < top) {
    float k = (top - p.y) / (top - lip), wide = mix(3.9, 4.75, clamp(k, 0.0, 1.0));
    vec3 dark = vec3(0.030, 0.026, 0.045);
    if (p.y > lip) { c = mix(dark * 1.5, dark * 2.6, k) + vec3(0.02) * step(0.96, fract(p.y * 3.0)); c += u_hot * 0.05 * (1.0 + u_kick); }
    else {
      c = dark * mix(1.0, 0.5, smoothstep(lip, -8.0, p.y));
      vec2 e = vec2(p.x * 2.6, (lip - 0.35 - p.y) * 5.0); float x = floor(e.x), y = floor(e.y);
      float up = 6.0 - y, level = bar(abs(x + 0.5) / 12.0) * 7.0;
      if (y >= 0.0 && y < 7.0) { vec2 q = fract(e); float cell = step(0.10, q.x) * step(q.x, 0.90) * step(0.18, q.y) * step(q.y, 0.82); vec3 lamp = up > 4.5 ? u_hot : up > 2.5 ? u_gold : u_cool; c = mix(c, lamp * (up < level ? 1.05 : 0.05), cell); }
    }
    c = mix(c, vec3(0.75), smoothstep(0.05, 0.03, abs(p.y - lip)) + smoothstep(0.03, 0.01, abs(p.y - top)) * 0.6);
  }
  o = vec4(c, 1.0);
}`;

export const neko = {
  id: "neko",
  name: "Mèo DJ",
  tags: ["quiet", "teen", "remix", "photo"],
  pace: [8, 4],
  fonts: ['900 {}px "Phudu", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return { ...basics(song), bold, back: gpu.backdrop(BACK), stickers: createStickers(gpu, ["djHead", "djBody", "djPaw", "cans", "shades", "spark", "puff"]), say: createCaption(bold, song, { upper: true, width: 7.9, size: 1.25, gap: 0.26, lead: 1.14, most: 2, tall: 2.7 }), screen: new Batch(64), body: new Batch(32), discs: new Batch(64), label: new Batch(8), paws: new Batch(32), text: new Batch(512) };
  },

  slide: (s, t, open, pulse) => shove(t, open, pulse, 0.05),

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const white = [1, 1, 1];
    const dark = [0.03, 0.02, 0.045];
    const [screen, body, discs, label, paws, text] = [s.screen, s.body, s.discs, s.label, s.paws, s.text].map((b) => b.clear());
    const cells = s.stickers.cells;
    const beat = pulse.beat(t);
    const side = beat.i % 2 ? 1 : -1;
    const open = ease.back((t - s.from) / 0.7);
    // Màn hình sau lưng, viền bóng đèn
    const [w, h] = [7.4 * mix(0.7, 1, open), 5.1 * mix(0.7, 1, open)];
    const m = turn2(1, 1, 0.01 * sway(t, 3), CX, CY);
    shape2(screen, join2(m, turn2(1, 1, 0, 0, -0.12)), w + 0.55, h + 0.55, { color: [0.1, 0.03, 0.1], alpha: 0.35, line: 0.5, soft: 0.2 });
    shape2(screen, m, w + 0.5, h + 0.5, { color: dark, line: 0.48 });
    const loop = 2 * (w + h);
    for (let k = 0; k < 40; k++) {
      let d = (k / 40) * loop;
      const [a, b] = [w / 2 + 0.12, h / 2 + 0.12];
      let at;
      if (d < w) at = [-w / 2 + d, b];
      else if ((d -= w) < h) at = [a, h / 2 - d];
      else if ((d -= h) < w) at = [w / 2 - d, -b];
      else at = [-a, -h / 2 + d - w];
      const lit = (k + beat.i) % 2;
      shape2(screen, join2(m, turn2(1, 1, 0, ...at)), 0.17, 0.17, { color: lit ? scale3(s.gold, 1.05) : mix3(s.hot, dark, 0.35), line: 0.085 });
    }
    // Mèo: gật xuống ngay trên phách rồi nảy lại, nghiêng đầu qua lại
    const nod = kick * mix(0.22, 0.42, heat);
    const tilt = 0.09 * side * ease.inOut(clamp(beat.age / 0.2)) + 0.03 * sway(t, 5);
    // Thân chỉ lấy phần trên mặt bàn
    const [u0, v0, u1, v1] = cells.djBody;
    const chest = 3.05 * (1 - 0.05 * kick);
    body.sticker(turn2(1 + 0.03 * kick, 1, 0, 0, -1.46 + chest / 2), 5.1, chest, [u0, mix(v1, v0, 0.6), u1, v1], { color: mix3(s.cool, white, 0.25) });
    const head = turn2(1 + 0.05 * kick, 1 - 0.06 * kick, tilt, 0.12 * side * kick, 1.62 - nod);
    body.sticker(head, 4.7, 4.7, cells.djHead);
    body.sticker(join2(head, turn2(1, 1, 0, 0, 0.12)), 4.75, 4.75, cells.cans, { color: mix3(s.hot, white, 0.12) });
    // Nhạc bốc thì kính đen rơi xuống mắt, êm lại thì hất lên
    const cool = ease.inOut(clamp((heat - 0.42) / 0.16));
    if (cool > 0.01) body.sticker(join2(head, turn2(1, 1, (1 - cool) * 0.5, 0, mix(2.6, -0.3, cool))), 3.1, 3.1, cells.shades, { alpha: clamp(cool * 2) });
    // Hai mâm đĩa nhìn chếch, nhãn đĩa là ảnh
    for (const x of [-1, 1]) {
      const scratch = 0.55 * Math.sin(t * 13) * (side === x ? kick : 0);
      const flatDisc = turn2(1, 0.46, 0, x * 2.55, -2.42);
      shape2(discs, join2(flatDisc, turn2(1, 1, 0, 0, -0.16)), 3.5, 3.5, { color: [0, 0, 0], alpha: 0.6, line: 1.75, soft: 0.2 });
      shape2(discs, flatDisc, 3.3, 3.3, { color: [0.42, 0.42, 0.48], line: 1.65 });
      shape2(discs, flatDisc, 3.12, 3.12, { color: [0.014, 0.012, 0.02], line: 1.56 });
      for (const far of [1.4, 1.2, 1.0, 0.8]) discs.push([flatDisc[4], flatDisc[5], 0], [1, 0, 0], [0, 0.46, 0], { box: [-far, -far, far, far], color: [0.07, 0.065, 0.09], line: 0.03, kind: KIND.ring });
      const turn = t * 3.4 + scratch;
      for (const a of [0.6, 0.6 + Math.PI]) shape2(discs, join2(flatDisc, turn2(1, 1, a + 0.1 * Math.sin(turn), Math.cos(a) * 1.05, Math.sin(a) * 1.05)), 0.85, 0.34, { color: white, alpha: 0.13, line: 0.17, soft: 0.16 });
      label.photo(join2(flatDisc, turn2(1, 1, -turn)), 1.25, 1.25, crop(s.photo.now, 1, { zoom: 1.1 }), { line: 0.62 });
    }
    // Bàn trộn ở giữa: cần gạt chạy theo sóng nhạc
    const bars = pulse.bars(t);
    for (let k = 0; k < 4; k++) {
      const x = -0.42 + k * 0.28;
      shape2(discs, turn2(1, 1, 0, x, -2.45), 0.05, 1.15, { color: [0.005, 0.005, 0.01] });
      shape2(discs, turn2(1, 1, 0, x, -2.95 + 1.0 * barAt(bars, 0.1 + k * 0.22)), 0.21, 0.15, { color: [s.hot, s.gold, s.cool, white][k], line: 0.03 });
    }
    // Hai tay: tay nào tới lượt thì quẹt, tay kia nhịp trên mép đĩa
    for (const x of [-1, 1]) {
      const mine = side === x;
      const swipe = mine ? 0.42 * Math.sin(t * 13) * kick : 0;
      const lift = mine ? 0 : 0.34 * Math.abs(Math.sin(clamp(beat.phase ?? 0) * Math.PI));
      paws.sticker(join2(turn2(1, 1, x * 0.34, x * 1.92 + swipe, -1.42 + lift), turn2(1, 1, 0)), 1.95, 1.95, cells.djPaw);
    }
    for (const [k, [x, y]] of [[-3.7, 1.1], [3.65, 1.5], [-3.3, -0.4], [3.4, -0.1]].entries()) {
      const go = (t * 0.55 + k * 0.27) % 1;
      const size = (0.75 + 0.35 * kick) * Math.sin(go * Math.PI) ** 0.5;
      paws.sticker(turn2(1, 1, 0.35 * Math.sin(t * 2 + k), x + 0.2 * Math.sin(t * 2 + k * 2), y + go * 1.5), size, size, k % 2 ? cells.puff : cells.spark, k % 2 ? {} : { color: scale3(s.gold, 1) });
    }
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -6.35), { color: white, hot: mix3(s.gold, white, 0.1), shades: [{ color: dark, grow: 0.12, soft: 0.012, y: -0.08 }, { color: dark, grow: 0.12, soft: 0.012 }], pop: 0.35, rise: 0.4 });
    const [B, tex] = [s.bold.texture, s.stickers.tex];
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: screen, atlas: B }, ...photoLayers(s, s.photo, B, m, w, h, { line: 0.28 }), { batch: body, atlas: B, fill: tex }, { batch: discs, atlas: B }, { batch: label, atlas: B, fill: s.photo.now.tex }, { batch: paws, atlas: B, fill: tex }, { batch: text, atlas: B }],
    };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "neko" });
    return { prog: s.back, values: shared(s, t, pulse) };
  },

  post: (s, t, pulse) => punch(pulse, t, { tone: 0, glow: 0.1, cut: 1.5, vig: 0.12, split: 0, sat: 1.12, grain: 0.012, light: 1 + Math.exp(-pulse.bung(t) * 4) * 0.25 }),
};
