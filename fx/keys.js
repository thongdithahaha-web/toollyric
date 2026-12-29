// Mẫu "Phím cơ": cả khung là một bàn phím cơ màu kẹo nhìn nghiêng, lời bài hát nổi lên trên mặt phím, hát tới chữ nào thì hàng phím ấy lún xuống và đèn dưới đế loé lên.

import { Batch, KIND } from "./gpu.js";
import { biteShots, camera, clamp, dice, ease, inkOn, light, mix, mix3, scale3, shotAt, spin, sway, vivid } from "./kit.js";
import { createStickers } from "./stickers.js";

const COLS = 11;
const TOP = 9; // hàng xa nhất
const LOW = -8;
const HIGH = 0.50; // phím cao chừng này
const CELLS = 5; // một hàng tối đa chừng này chữ cái thì mới ghép hai chữ, để phím luôn to
const SIGNS = Array.from("{}[]();=<>/*+#!?&01");
const TOYS = ["puff", "star", "cherry", "daisy"];
const REST = 0.42; // hai câu cách nhau: phím cũ lặn xuống, phím mới trồi lên trong chừng này giây

const BACK = `uniform vec3 u_hot, u_cool; uniform float u_time, u_kick;
void main() { vec2 p = v_uv - 0.5; float w = 0.5 + 0.5 * sin(p.x * 3.0 + p.y * 5.0 + u_time * 0.8); o = vec4(mix(u_hot, u_cool, w) * (0.10 + 0.16 * u_kick), 1.0); }`;

/** Hàng phím so le nhau nửa phím. */
const shift = (row) => (row & 1 ? 0.25 : -0.25);

/** Xếp chữ thành từng hàng phím: chữ ngắn đứng chung hàng, cách nhau một phím. */
function rowsOf(words) {
  const rows = [];
  let used = 99;
  for (const w of words) {
    const letters = Array.from(w.text.toLocaleLowerCase("vi"));
    if (used + 1 + letters.length > CELLS) { rows.push([]); used = -1; }
    rows.at(-1).push(...(used >= 0 ? [null] : []), ...letters.map((ch, k) => ({ ch, t: w.t + k * Math.min(0.045, (w.end - w.t) / letters.length / 1.5), word: w })));
    used += 1 + letters.length;
  }
  return rows;
}

export const keys = {
  id: "keys",
  name: "Phím cơ",
  tags: ["code", "teen", "chill", "3d"],
  noPhoto: true,
  pace: [4, 4],
  fonts: ['800 {}px "Baloo 2", "JetBrainsMono"'],

  setup({ gpu, fonts: [round], shots, theme, rows: lyrics }) {
    const said = Array.from(new Set(lyrics.map((r) => r.code).join("").toLocaleLowerCase("vi").replace(/[^\p{L}]/gu, "")));
    const pool = [...said.slice(0, 30), ...SIGNS];
    const scenes = biteShots(shots, 4, 15).map((s, i) => {
      const lines = rowsOf(s.words);
      const spots = new Map();
      const start = Math.ceil(lines.length / 2) - 1;
      lines.forEach((line, r) => {
        const row = start - r;
        const first = Math.round((COLS - line.length) / 2 - shift(row)); // cho hàng chữ nằm giữa khung
        line.forEach((c, k) => { if (c) spots.set(`${row}|${first + k}`, c); });
      });
      return { ...s, i, spots, long: Math.max(...lines.map((x) => x.length)) };
    });
    const [hot, cool] = [vivid(light(theme.id), 1.7), vivid(light(theme.fn), 1.7)];
    const pastel = (c, k) => mix3(c, [1, 0.97, 0.95], k);
    const caps = [];
    for (let r = TOP; r >= LOW; r--) for (let k = 0; k < COLS; k++) {
      const d = dice(r, k, 1);
      const toy = dice(r, k, 7) < 0.07 && TOYS[Math.floor(dice(r, k, 8) * TOYS.length)];
      caps.push({ r, k, key: `${r}|${k}`, x: k - (COLS - 1) / 2 + shift(r), y: r * 1.02, tone: d < 0.6 ? 0 : d < 0.82 ? 1 : 2, toy, sign: round.shape(pool[Math.floor(dice(r, k, 3) * pool.length)]), turn: spin(r, k, 5) * 0.012, lag: dice(r, k, 6) });
    }
    return {
      scenes, round, caps, stickers: createStickers(gpu, [...TOYS, "spark"]), prog: gpu.backdrop(BACK), live: new Batch(6000), hot, cool,
      tones: [[0.98, 0.95, 0.92], pastel(hot, 0.42), pastel(cool, 0.42)], inks: [[0.20, 0.17, 0.22], scale3(hot, 0.30), scale3(cool, 0.26)], shape: new Map(),
    };
  },

  slide(s, t) { return Math.abs(t - s.scenes[shotAt(s.scenes, t + 0.2)].at) < 0.3 ? 0.03 : 0.012; },

  slice(s, t, pulse, aspect) {
    const out = s.live.clear();
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const beat = pulse.beat(t);
    const i = shotAt(s.scenes, t);
    const scene = s.scenes[i];
    const next = s.scenes[i + 1];
    const letter = (ch) => { if (!s.shape.has(ch)) s.shape.set(ch, s.round.shape(ch)); return s.shape.get(ch); };
    const run = clamp((t - scene.at) / Math.max(1, scene.until - scene.at));
    const eye = [0.55 * sway(t * 0.5, 1), -7.6 + 0.5 * sway(t * 0.4, 2), 13.0 - 0.6 * run - kick * 0.25 * heat - Math.exp(-pulse.bung(t) * 3) * 2.5];
    // Câu ngắn thì máy vào gần cho chữ to, câu dài thì lùi ra cho đủ chữ
    const go = ease.inOut(clamp((t - scene.at + 0.12) / 0.4));
    const long = mix((s.scenes[i - 1] ?? scene).long, scene.long, go);
    const lean = 0.07 * mix(i % 2 ? 1 : -1, i % 2 ? -1 : 1, go);
    const vp = camera(eye, [0.12 * sway(t * 0.5, 4), 0.1, 0], [lean + 0.04 * sway(t * 0.4, 6), 1, 0], 2 * Math.atan(0.0585 * (Math.max(4.4, long) + 1.45)), aspect);
    const X = [1, 0, 0];
    const Y = [0, 1, 0];

    // Đèn dưới đế: chạy sóng theo hai màu, chỗ phím vừa gõ thì loé
    const lamps = [];
    for (const c of s.caps) {
      const go = 0.5 + 0.5 * Math.sin(c.x * 0.55 + c.y * 0.4 - t * 2.4);
      const ring = Math.exp(-Math.abs(Math.hypot(c.x, c.y) - beat.age * 16) * 0.7) * Math.exp(-beat.age * 3) * beat.power;
      lamps.push([c, mix3(s.hot, s.cool, go), 0.22 + 0.5 * kick * heat + 1.3 * ring * (0.4 + heat)]);
    }
    for (const [c, color, power] of lamps) out.push([c.x + 0.5, c.y + 0.5, 0], X, Y, { box: [-1.1, -1.1, 1.1, 1.1], color: scale3(color, 1.4), alpha: Math.min(1, power), kind: KIND.dot, add: 1 });

    s.caps.forEach((c, n) => {
      // Hàng phím của câu này trồi lên; sắp sang câu mới thì lặn xuống rồi mọc chữ khác
      const come = ease.back(clamp((t - scene.at + 0.1 - c.lag * 0.08) / 0.24));
      const out_ = next ? clamp((t - next.at + 0.16 + 0.05 * c.lag) / 0.12) : 0;
      const spot = scene.spots.get(c.key);
      const coming = out_ > 0.5 && next?.spots.get(c.key);
      const up = spot ? come * (1 - out_) : 0;
      const hit = spot ? t - spot.t : -9;
      const press = hit > -0.05 && spot ? Math.exp(-Math.max(0, hit - 0.03) * 9) * clamp((hit + 0.05) / 0.06) : 0;
      const wave = Math.exp(-Math.abs(Math.hypot(c.x, c.y) - beat.age * 16) * 0.8) * Math.exp(-beat.age * 3.4) * heat;
      const lit = spot ? clamp((hit + 0.03) / 0.07) : 0;
      const z0 = 0.14 + up * 0.62 - press * 0.60 - wave * 0.12;
      const tone = spot ? mix3(s.tones[0], [1.0, 1.0, 1.0], 0.6) : s.tones[c.tone];
      const pick = n % 2 ? s.cool : s.hot;
      const word = spot && scene.words.indexOf(spot.word) % 2 ? s.cool : s.hot;
      const pale = inkOn(scale3(word, 1.2))[0] < 0.5; // phím sáng quá thì chữ phải sậm
      const body = spot ? mix3(tone, mix3(word, [1, 1, 1], 0.08), lit * up) : tone;
      const [cr, sr] = [Math.cos(c.turn), Math.sin(c.turn)];
      const right = [cr, sr, 0];
      const fore = [-sr, cr, 0];
      const lamp = lamps[n];
      const SIDES = up > 0.05 ? 13 : 8;
      // Bóng phím nổi đổ lên hàng dưới
      if (up > 0.05) out.push([c.x, c.y - 0.42 * up, 0.52], right, fore, { box: [-0.52, -0.46, 0.52, 0.46], color: [0, 0, 0], alpha: 0.34 * up, line: 0.2, soft: 0.10 });
      for (let q = 0; q < SIDES; q++) {
        const v = q / (SIDES - 1);
        const w = mix(0.475, 0.385, v ** 1.3);
        const z = z0 + HIGH * v * (1 + up * 0.25);
        // Thành phím: dưới chân nhuốm màu đèn, lên trên sáng dần
        const shade = mix(0.30, 0.70, v);
        const glow = (1 - v) ** 2 * lamp[2] * (up > 0 ? 1.3 : 0.75);
        out.push([c.x, c.y, z], right, fore, { box: [-w, -w, w, w], color: [0, 1, 2].map((g) => body[g] * shade * (up ? 0.92 : 0.86) + lamp[1][g] * glow * 0.6), line: 0.13 });
      }
      const z = z0 + HIGH * (1 + up * 0.25) + 0.004;
      const face = up > 0.05 ? 1 : 0.90;
      out.push([c.x, c.y, z], right, fore, { box: [-0.385, -0.385, 0.385, 0.385], color: scale3(body, face), line: 0.12 });
      // Lòng phím hơi trũng: mép trên tối, mép dưới bắt sáng
      out.push([c.x, c.y + 0.02, z + 0.002], right, fore, { box: [-0.325, -0.335, 0.325, 0.335], color: scale3(body, face * 0.93), line: 0.16, soft: 0.04 });
      out.push([c.x, c.y - 0.05, z + 0.003], right, fore, { box: [-0.30, -0.27, 0.30, 0.27], color: scale3(body, face * 1.05), line: 0.2, soft: 0.08 });
      const text = spot && up > 0.02 ? letter(spot.ch) : null;
      if (text) {
        const size = 0.86;
        const ink = mix3(mix3(s.inks[0], tone, 0.42), pale ? [0.05, 0.04, 0.07] : [1.0, 1.0, 1.0], lit);
        const base = [c.x - (right[0] * text.width * size) / 2 - fore[0] * 0.28 * size, c.y - (right[1] * text.width * size) / 2 - fore[1] * 0.28 * size, z + 0.006];
        for (const g of text.glyphs) {
          if (lit > 0.3 && !pale) out.glyph(g.cell, [base[0] + g.x * size + 0.012, base[1] - 0.025, base[2]], scale3(right, size), scale3(fore, size), { color: scale3(word, 0.25), alpha: 0.75 * lit * up, grow: 0.02, soft: 0.03 });
          out.glyph(g.cell, [base[0] + right[0] * g.x * size, base[1] + right[1] * g.x * size, base[2]], scale3(right, size), scale3(fore, size), { color: ink, alpha: clamp(up * 1.5), grow: 0.008 });
        }
      } else if (c.toy && !coming) {
        out.push([c.x, c.y, z + 0.006], right, fore, { box: [-0.36, -0.36, 0.36, 0.36], uv: s.stickers.cells[c.toy], color: [1, 1, 1], alpha: 1 - up, kind: KIND.sticker });
      } else {
        const size = 0.52;
        for (const g of c.sign.glyphs) out.glyph(g.cell, [c.x + (g.x - c.sign.width / 2) * size, c.y - 0.27 * size, z + 0.006], scale3(right, size), scale3(fore, size), { color: s.inks[c.tone], alpha: 0.62 * (1 - up) });
      }
      if (hit > 0 && hit < 0.26 && spot) {
        const k = hit / 0.26;
        out.push([c.x, c.y, z + 0.01], right, fore, { box: [-0.46 - k * 0.25, -0.46 - k * 0.25, 0.46 + k * 0.25, 0.46 + k * 0.25], color: mix3(pick, [1, 1, 1], 0.5), alpha: 0.55 * (1 - k), kind: KIND.ring, line: 0.04, add: 1 });
      }
    });
    return { view: { vp, lens: [Math.hypot(eye[1], eye[2]), 0.0035, 0, 0], wave: 0, eye }, layers: [{ batch: out, atlas: s.round.texture, fill: s.stickers.tex }] };
  },

  backdrop(s, t, pulse) { return { prog: s.prog, small: 4, values: { u_time: t, u_kick: pulse.kick(t, 5), u_hot: s.hot, u_cool: s.cool } }; },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 9);
    const bung = pulse.bung(t);
    return { tone: 0.12, cut: 1.05, glow: 0.30, sat: 1.12, vig: 0.2, grain: 0.02, light: 1.2 + 0.06 * kick + Math.exp(-bung * 6) * 0.35 };
  },
};
