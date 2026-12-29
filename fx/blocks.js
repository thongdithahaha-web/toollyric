// Mẫu "Khối lệnh": lời bài hát là những khối lệnh kéo thả như ở phòng tin học, câu hát tới đâu khối bay vào gắn "tách" tới đó; phía trên là sân khấu chiếu ảnh.

import { crop } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, join2, light, mix, mix3, scale3, shadow2, shape2, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { createStickers } from "./stickers.js";

const REEL = ["troi", "phuong", "bien", "trang", "pho"];
const STAGE = { y: 4.45, w: 8.2, h: 5.1 };
const LEFT = -4.1;
const VERBS = { line: ["nói", "nghĩ", "hát", "gửi em"], title: ["mở bài"], beat: ["phát", "nhảy"] };
const HATS = ["khi tim rung", "khi nhớ em", "khi nhạc lên", "khi trời mưa", "khi em cười"];
const LOOPS = ["lặp lại mãi mãi", "lặp lại 1000 lần", "nếu còn thương thì", "lặp tới khi em về", "chờ em rồi"];

const BACK = `uniform vec3 u_hot, u_cool; uniform vec2 u_size; uniform float u_time, u_kick;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  vec3 c = mix(mix(vec3(1.0), u_hot, 0.13), mix(vec3(1.0), u_cool, 0.16), smoothstep(-8.0, 8.0, p.y + p.x * 0.6));
  vec2 g = fract(p / 0.62 + vec2(0.0, u_time * 0.10)) - 0.5; float px = 9.0 / u_size.x / 0.62;
  c = mix(c, mix(u_cool, vec3(0.35), 0.35), 0.42 * smoothstep(0.075 + px, 0.075 - px, length(g)));
  c += 0.04 * u_kick;
  o = vec4(c, 1.0);
}`;

export const blocks = {
  id: "blocks",
  name: "Khối lệnh",
  tags: ["code", "teen", "chill", "photo"],
  wash: 0.7,
  pace: [4, 4],
  fonts: ['800 {}px "Baloo 2", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [round], shots, theme, seconds }) {
    const [hot, cool] = [vivid(light(theme.id), 1.9), vivid(light(theme.fn), 1.9)];
    // Mỗi loại khối một màu tươi như hộp đồ chơi, hai màu theo bảng màu của khách.
    const paints = [scale3(mix3(hot, [1, 0.1, 0.4], 0.15), 0.78), scale3(mix3(cool, [0.05, 0.3, 1], 0.3), 0.68), [0.30, 0.13, 0.86], [0.05, 0.50, 0.24]];
    const scenes = shots.map((s, i) => {
      const body = wrap(round, s.words, { width: 5.7, size: 1.5, gap: 0.34, lead: 1, most: 4, tall: 20, align: -1 });
      const rows = Array.from({ length: body.rows }, (_, r) => body.words.filter((w) => w.row === r));
      const verbs = VERBS[s.kind];
      const tall = body.size * 0.98 + 0.42;
      const said = rows.map((words, r) => ({ words, at: words[0].t, verb: round.shape(verbs[(i + r) % verbs.length]), paint: paints[(i + r) % paints.length] }));
      const long = Math.max(...said.map((r) => r.verb.width * 0.62 + r.words.at(-1).cx + r.words.at(-1).wide / 2 - r.words[0].cx + r.words[0].wide / 2)) + 1.9;
      return {
        ...s, i, long, size: body.size, tall, high: 0.95 + 1.0 + rows.length * tall + 0.62,
        rows: said,
        hat: round.shape(s.kind === "title" ? "khi mở bài hát" : HATS[i % HATS.length]), loop: round.shape(LOOPS[Math.floor(dice(i, 3) * LOOPS.length)]),
      };
    });
    return { scenes, film, round, seconds, prog: gpu.backdrop(BACK), stickers: createStickers(gpu, ["puff", "star", "spark"]), live: new Batch(3000), photo: new Batch(2), over: new Batch(256), hot, cool, orange: [1.0, 0.36, 0.02], yellow: [1.0, 0.58, 0.02] };
  },

  slide(s, t) { const c = s.scenes[shotAt(s.scenes, t)]; return t - c.at < 0.35 || c.rows.some((r) => Math.abs(t - r.at) < 0.2) ? 0.06 : 0.006; },

  /** Một khối: góc trên trái ở (x, y), khía ở trên, mấu ở dưới; `glow` là viền vàng khi khối đang chạy. */
  brick(out, m, x, y, w, h, paint, { glow = 0, hat = false, knob = true, foot = 0 } = {}) {
    const at = (cx, cy) => join2(m, turn2(1, 1, 0, x + cx, y + cy));
    const dark = scale3(paint, 0.52);
    const knobs = (color, dy, grow = 0) => { if (knob) shape2(out, at(0.95, -h - 0.06 + dy), 0.95 + grow, 0.32 + grow, { color, line: 0.13 }); };
    if (glow > 0.01) {
      shape2(out, at(w / 2, -h / 2), w + 0.34, h + 0.34, { color: [1.3, 1.0, 0.12], alpha: glow, line: 0.34, soft: 0.05 });
      knobs([1.3, 1.0, 0.12], 0, 0.3);
    }
    if (hat) shape2(out, at(1.35, -0.05), 2.7, 0.9, { color: dark, line: 0.45 });
    shape2(out, at(w / 2, -h / 2 - 0.09), w, h, { color: dark, line: 0.2 });
    knobs(dark, -0.09);
    if (hat) shape2(out, at(1.35, 0), 2.62, 0.82, { color: paint, line: 0.41 });
    shape2(out, at(w / 2, -h / 2), w, h, { color: paint, line: 0.2 });
    knobs(paint, 0);
    shape2(out, at(w / 2, -0.07), w - 0.36, 0.055, { color: mix3(paint, [1, 1, 1], 0.55), alpha: hat ? 0 : 0.9, line: 0.027 });
    // Khía phía trên: mấu của khối trên lọt vào đây
    if (!hat) shape2(out, at(0.95, -0.03), 0.99, 0.26, { color: dark, alpha: 0.75, line: 0.12 });
    if (foot) shape2(out, at(w / 2, -h / 2), w, h, { color: paint, alpha: 0 });
  },

  stack(s, out, scene, m, t, pulse, old) {
    const kick = old ? 0 : pulse.kick(t, 8);
    const top = 0;
    const label = (shape, x, y, size = 0.62, alpha = 1) => stamp(out, shape, join2(m, turn2(size, size, 0, x + (shape.width * size) / 2, y)), { color: [1, 1, 1], alpha, grow: 0.004 });
    // Khối lặp há miệng rộng dần theo số khối đã gắn vào
    const inner = scene.tall * scene.rows.reduce((sum, row, r) => sum + (old || r === 0 ? 1 : ease.out(clamp((t - row.at + 0.24) / 0.2))), 0);
    const run = old ? 0 : 0.30 + 0.7 * kick;
    const headH = 0.95;
    const bar = 1.0; // bề cao khối "lặp lại"
    const loopY = top - headH;
    const wideLoop = Math.max(5.6, scene.loop.width * 0.62 + 2.7);
    // Vẽ từ dưới lên để mấu của khối trên đè vào khía của khối dưới
    const footY = loopY - bar - inner;
    blocks.brick(out, m, LEFT, footY, wideLoop, 0.62, s.orange, { glow: run });
    shape2(out, join2(m, turn2(1, 1, 0, LEFT + 0.24, loopY - bar - inner / 2)), 0.48, inner + 1.0, { color: s.orange, line: 0.1 });
    shape2(out, join2(m, turn2(1, 1, 0, LEFT + 0.03, loopY - bar - inner / 2)), 0.06, inner + 0.9, { color: mix3(s.orange, [1, 1, 1], 0.4) });
    // Mũi tên quay vòng ở góc
    const turn = join2(m, turn2(1, 1, old ? 0 : -t * 3, LEFT + wideLoop - 0.5, footY - 0.31));
    shape2(out, turn, 0.40, 0.40, { color: [1, 1, 1], kind: KIND.ring, line: 0.07 });
    for (let r = scene.rows.length - 1; r >= 0; r--) {
      const row = scene.rows[r];
      const hit = old ? 9 : t - row.at;
      const come = ease.out(clamp((hit + 0.26) / 0.26));
      if (come <= 0) continue;
      const snap = hit > 0 ? 0.10 * Math.exp(-hit * 11) * Math.cos(hit * 30) : 0;
      const side = r % 2 ? 1 : -1;
      const y = loopY - bar - r * scene.tall + (1 - come) * -1.8 - snap;
      const x = LEFT + 0.48 + (1 - come) * side * 8;
      const tilt = join2(m, turn2(1, 1, (1 - come) * side * -0.22, 0, 0));
      const verbW = row.verb.width * 0.62;
      const textW = row.words.at(-1).cx + row.words.at(-1).wide / 2 - (row.words[0].cx - row.words[0].wide / 2);
      const w = 0.35 + verbW + 0.25 + textW + 0.56 + 0.25;
      const live = hit > -0.02 && t < row.words.at(-1).end;
      if (come < 1) shadow2(out, join2(tilt, turn2(1, 1, 0, x + w / 2, y - scene.tall / 2 - 0.35)), w, scene.tall, 0.2, { alpha: 0.35 * (1 - come * 0.6), spread: 0.5, steps: 5 });
      blocks.brick(out, tilt, x, y, w, scene.tall, row.paint, { glow: old ? 0 : live ? 1 : run * 0.6 });
      stamp(out, row.verb, join2(tilt, turn2(0.62, 0.62, 0, x + 0.35 + verbW / 2, y - scene.tall / 2)), { color: [1, 1, 1] });
      const pillX = x + 0.35 + verbW + 0.25;
      shape2(out, join2(tilt, turn2(1, 1, 0, pillX + (textW + 0.56) / 2, y - scene.tall / 2 - 0.03)), textW + 0.56, scene.tall - 0.30, { color: scale3(row.paint, 0.5), line: (scene.tall - 0.3) / 2 });
      shape2(out, join2(tilt, turn2(1, 1, 0, pillX + (textW + 0.56) / 2, y - scene.tall / 2)), textW + 0.56, scene.tall - 0.32, { color: [1, 1, 1], line: (scene.tall - 0.32) / 2 });
      const from = row.words[0].cx - row.words[0].wide / 2;
      for (const word of row.words) {
        const age = old ? 9 : t - word.t;
        if (age < -0.02) continue;
        const pop = 1 + 0.30 * Math.exp(-Math.max(0, age) * 11);
        stamp(out, word.shape, join2(tilt, turn2(word.size * pop, word.size * pop, 0, pillX + 0.28 + word.cx - from, y - scene.tall / 2 - 0.02)), { color: age < 0.2 ? row.paint : scale3(mix3(row.paint, [0.03, 0.02, 0.06], 0.75), 0.5) });
      }
    }
    blocks.brick(out, m, LEFT, loopY, wideLoop, bar, s.orange, { glow: run });
    blocks.brick(out, m, LEFT, top, scene.hat.width * 0.62 + 1.7, headH, s.yellow, { hat: true, glow: run });
    label(scene.loop, LEFT + 1.62, loopY - 0.54);
    label(scene.hat, LEFT + 1.05, top - 0.42);
    out.sticker(join2(m, turn2(1 + kick * 0.25, 1 + kick * 0.25, 0, LEFT + 0.6, top - 0.38)), 0.72, 0.72, s.stickers.cells.star);
  },

  slice(s, t, pulse) {
    const [out, photo, over] = [s.live.clear(), s.photo.clear(), s.over.clear()];
    const i = shotAt(s.scenes, s.now);
    const scene = s.scenes[i];
    const old = s.scenes[i - 1];
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const [w, h] = [STAGE.w, STAGE.h];
    const at = (x, y) => turn2(1, 1, 0, x, STAGE.y + y);
    // Sân khấu: khung trắng, ảnh, hai nút cờ và dừng
    shadow2(out, at(0, -0.25), w + 0.3, h + 0.3, 0.45, { color: s.cool, alpha: 0.35, spread: 0.6, steps: 7 });
    shape2(out, at(0, 0), w + 0.34, h + 0.34, { color: [1, 1, 1], line: 0.45 });
    const push = 1.05 + 0.03 * Math.sin(t * 0.5) + kick * 0.05 * heat;
    photo.photo(at(0, 0), w, h, crop(s.now2.plate, w / h, { zoom: push }), { line: 0.32 });
    const bar = 7.45;
    shape2(over, turn2(1, 1, 0, -3.78, bar), 0.62, 0.62, { color: [0.05, 0.62, 0.22], line: 0.31 });
    over.push([-3.76, bar, 0], [1, 0, 0], [0, 1, 0], { box: [-0.13, -0.16, 0.18, 0.16], color: [1, 1, 1], kind: KIND.tri });
    const track = 7.0;
    shape2(over, turn2(1, 1, 0, 0.52, bar), track, 0.2, { color: s.cool, alpha: 0.28, line: 0.1 });
    shape2(over, turn2(1, 1, 0, 0.52 - track / 2 + (track * clamp(t / s.seconds)) / 2, bar), Math.max(0.2, track * clamp(t / s.seconds)), 0.2, { color: s.hot, line: 0.1 });
    shape2(over, turn2(1 + kick * 0.2, 1 + kick * 0.2, 0, 0.52 - track / 2 + track * clamp(t / s.seconds), bar), 0.46, 0.46, { color: [1, 1, 1], line: 0.23 });
    shape2(over, turn2(1 + kick * 0.2, 1 + kick * 0.2, 0, 0.52 - track / 2 + track * clamp(t / s.seconds), bar), 0.28, 0.28, { color: s.hot, line: 0.14 });
    // Hình dán nhảy theo nhịp trong sân khấu
    const hop = Math.abs(Math.sin(pulse.beat(t).phase * Math.PI)) * (0.2 + 0.5 * heat);
    const cells = s.stickers.cells;
    over.sticker(at(-3.1 + 0.2 * sway(t, 2), -1.75 + hop), 1.5, 1.5 * (0.88 + 0.2 * hop), cells.puff);
    over.sticker(join2(at(3.2, 1.55), turn2(1, 1, 0.3 * Math.sin(t * 2))), 1.15 + kick * 0.25, 1.15 + kick * 0.25, cells.star);
    for (let k = 0; k < 5; k++) { const shine = Math.max(0, Math.sin(t * (2.2 + dice(k, 1)) + k * 1.9)) ** 4; over.sticker(at(spin(k, 3) * 3.7, spin(k, 4) * 2.2), 0.7 * shine, 0.7 * shine, cells.spark); }

    // Chồng khối: canh giữa phần khung bên dưới sân khấu; câu cũ rơi xuống
    const room = [1.15, -7.7];
    const spotOf = (c) => { const g = Math.min(1.3, (room[0] - room[1]) / (c.high + 0.1), 8.25 / c.long); return [g, (room[0] + room[1]) / 2 + (c.high * g) / 2]; };
    const since = t - scene.at;
    if (old && since < 0.55 && since > -1) {
      const [g, y] = spotOf(old);
      const fall = clamp(since + 0.05) ** 2;
      blocks.stack(s, out, old, turn2(g, g, -fall * 0.9, (1 - g) * LEFT + fall * 2, y - 34 * fall), t, pulse, true);
    }
    const [g, y] = spotOf(scene);
    const drop = 1 - ease.back(clamp((since + 0.03) / 0.26));
    blocks.stack(s, out, scene, turn2(g * (1 + kick * 0.010 * heat), g * (1 + kick * 0.010 * heat), 0, (1 - g) * LEFT, y - drop * 9), t, pulse, false);
    const A = s.round.texture;
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: A, fill: s.stickers.tex }, { batch: photo, atlas: A, fill: s.now2.plate.tex }, { batch: over, atlas: A, fill: s.stickers.tex }] };
  },

  backdrop(s, t, pulse) {
    const i = shotAt(s.scenes, t);
    s.now2 = { plate: s.film.plate(s.film.count ? i : Math.floor(i / 2), t, { slot: "khoi", reel: REEL, small: 1.3, kick: pulse.kick(t, 7) }) };
    return { prog: s.prog, values: { u_hot: s.hot, u_cool: s.cool, u_time: t, u_kick: pulse.kick(t, 6) } };
  },

  post(s, t, pulse) {
    const bung = pulse.bung(t);
    return { tone: 0, cut: 1.3, glow: 0.12, sat: 1.06, vig: 0.06, grain: 0.012, zoom: 1 + pulse.kick(t, 9) * 0.008 + Math.exp(-bung * 5) * 0.08, blur: Math.exp(-bung * 5) * 0.12, light: 1 };
  },
};
