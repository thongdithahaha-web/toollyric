// Mẫu "Trình phát nhạc": màn nghe nhạc trên điện thoại, lời cuộn lên từng câu, hát tới chữ nào sáng chữ đó.

import { clock } from "./deck.js";
import { crop } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, ease, flat, light, mix, mix3, shape2, short, shotAt, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { createScreen } from "./screen.js";

const REEL = ["bien", "lua", "thanhpho", "pho"];
const [TOP, SIZE] = [3.35, 0.98]; // câu đang hát đứng ở độ cao này, chữ cỡ này
const GAP = 0.62;

export const player = {
  id: "player",
  name: "Trình phát nhạc",
  tags: ["chill", "photo"],
  wash: 0.9,
  pace: [8, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big, small], shots, theme, title, sub, seconds }) {
    const sung = shots.filter((s) => s.kind === "line");
    let y = 0;
    const lines = (sung.length ? sung : shots).map((s, i) => {
      const body = wrap(big, s.words, { width: 7.5, size: SIZE, gap: 0.26, lead: 1.24, most: 4, align: -1 });
      const made = { ...s, i, ...body, y };
      y -= body.height + GAP;
      return made;
    });
    return {
      scenes: shots, lines, seconds, film, big, small, live: new Batch(1024), notes: new Batch(256), art: new Batch(4), screen: createScreen(gpu), hot: vivid(light(theme.id, 1.1), 1.3),
      name: small.shape(short(title, 22) || "Bài hát"), sub: small.shape(short(sub, 26)), end: small.shape(clock(seconds)),
    };
  },

  slide: () => 0.03,

  slice(s, t, pulse) {
    const out = s.live.clear();
    const notes = s.notes.clear();
    const art = s.art.clear();
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const white = [1, 1, 1];
    const { lines } = s;
    // Cuộn sang câu mới sớm hơn một chút, dừng êm.
    const i = shotAt(lines, t + 0.3);
    const move = i ? ease.inOut((t + 0.3 - lines[i].at) / 0.55) : 1;
    const scroll = i ? mix(lines[i - 1].y, lines[i].y, move) : lines[0].y;
    for (let n = Math.max(0, i - 2); n < Math.min(lines.length, i + 5); n++) {
      const line = lines[n];
      const y = TOP + line.y - scroll;
      if (y < -7.5 || y > 6) continue;
      const live = n === i ? move : n === i - 1 ? 1 - move : 0;
      const far = Math.abs(n - i) - (n > i ? 1 - move : 0);
      const grow = 1 + 0.035 * live + kick * 0.015 * live * heat;
      for (const w of line.words) {
        const wy = y - line.height / 2 + w.cy * grow;
        const fade = clamp((4.1 - wy) / 0.9) * clamp((wy + 4.75) / 1.6);
        const at = turn2(w.size * grow, w.size * grow, 0, -3.75 + (w.cx + 3.75) * grow, wy);
        const n2 = w.shape.glyphs.length;
        const run = ((t - w.t + 0.04) / Math.max(0.14, Math.min(0.5, w.end - w.t))) * n2;
        stamp(out, w.shape, at, { color: white, soft: 0.012 * Math.max(0, far) * (1 - live) }, (j) => {
          const lit = t > line.until + 0.4 ? 0 : clamp(run - j + 0.5) * live;
          return { y: 0.045 * Math.sin(clamp((run - j + 0.5) / 2) * Math.PI) * live, q: { alpha: mix(0.3, 1, lit) * fade } };
        });
      }
    }
    // Dạo nhạc: ba chấm thở theo nhịp.
    if (t < lines[0].at - 0.6) {
      const beat = pulse.beat(t);
      for (let k = 0; k < 3; k++) {
        const r = 0.36 + 0.12 * Math.sin((beat.i + beat.phase) * 1.57 - k * 0.7);
        shape2(notes, turn2(1, 1, 0, -3.55 + k * 0.62, TOP + 0.75), r, r, { color: white, line: r / 2, alpha: 0.85 });
      }
    }
    // Bìa bài hát, tên, ca sĩ.
    const big = 2.3 * (1 + kick * 0.03 * heat);
    shape2(notes, turn2(1, 1, 0, -2.6, 5.62), big + 0.1, big + 0.1, { color: [0, 0, 0], alpha: 0.45, soft: 0.22, line: 0.3 });
    art.photo(turn2(1, 1, 0, -2.6, 5.75), big, big, crop(s.now.plate, 1), { line: 0.26 });
    const text = (shape, size, x, y, alpha, side = 0) => stamp(notes, shape, turn2(size, size, 0, x + (0.5 - side) * shape.width * size, y), { color: white, alpha });
    const fit = Math.min(0.6, 5 / Math.max(1, s.name.width));
    text(s.name, fit, -1.05, 6.05, 1);
    text(s.sub, Math.min(0.42, 5 / Math.max(1, s.sub.width)), -1.05, 5.3, 0.65);
    // Thanh thời gian và ba nút.
    const run = clamp(t / s.seconds);
    shape2(notes, turn2(1, 1, 0, 0, -5.15), 7.5, 0.13, { color: white, alpha: 0.25, line: 0.07 });
    shape2(notes, turn2(1, 1, 0, -3.75 + 3.75 * run, -5.15), Math.max(0.13, 7.5 * run), 0.13, { color: white, line: 0.07 });
    shape2(notes, turn2(1, 1, 0, -3.75 + 7.5 * run, -5.15), 0.34, 0.34, { color: white, line: 0.17 });
    text(s.small.shape(clock(t)), 0.34, -3.75, -5.6, 0.65);
    text(s.end, 0.34, 3.75, -5.6, 0.65, 1);
    const tri = (x, w, h, turn) => notes.push([x, -6.55, 0], [turn, 0, 0], [0, 1, 0], { box: [-w / 2, -h / 2, w / 2, h / 2], color: white, kind: KIND.tri });
    for (const side of [-1, 1]) {
      tri(side * 2.25 - side * 0.21, 0.46, 0.62, side);
      tri(side * 2.25 + side * 0.21, 0.46, 0.62, side);
    }
    for (const x of [-0.24, 0.24]) shape2(notes, turn2(1, 1, 0, x, -6.55), 0.27, 1.02, { color: white, line: 0.08 });
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: out, atlas: s.big.texture }, { batch: notes, atlas: s.small.texture }, { batch: art, atlas: s.small.texture, fill: s.now.plate.tex }],
    };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 5);
    const k = Math.floor(s.film.count ? shotAt(s.lines, t) / 2 : 0);
    s.now = { plate: s.film.plate(k, t * 0.5, { reel: REEL, kick }) };
    return s.screen({ plate: s.now.plate, cam: [1.5 + 0.1 * sway(t, 1) + kick * 0.06, t * 0.03, 0.06 * sway(t, 2), 0.04 * sway(t, 3)] }, null, { soft: 6, sat: 1.35, gain: mix3([1, 1, 1], s.hot, 0.25).map((v) => v * (0.72 - dim * 0.5) * (1 + kick * 0.12)), tame: 0.45, aspect });
  },

  post(s, t, pulse) {
    const bung = pulse.bung(t);
    return { tone: 0.3, cut: 1.2, glow: 0.16, sat: 1.05, vig: 0.25, grain: 0.03, light: 1 + Math.exp(-bung * 5) * 0.5 };
  },
};
