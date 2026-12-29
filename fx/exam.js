// Mẫu "Kiểm tra 15 phút": lời bài hát viết tay bằng mực tím lên tờ giấy kiểm tra, có điểm, có lời phê của cô, hình vẽ bậy bên lề.

import { lastBefore } from "./beats.js";
import { crop } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, join2, light, mix, mix3, scale3, shape2, shotAt, short, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { createStickers } from "./stickers.js";

const SQUARE = 1; // một ô ly
const ROW = SQUARE * 2;
const [LEFT, WIDE] = [-3.3, 7.35];
const [TITLE_Y, WORK_Y] = [0, -5];
const RED = [0.80, 0.015, 0.03];
const TEACHER = ["Hát hay, bớt lụy nhé em!", "Chữ đẹp, tình chưa đẹp.", "Cần tập trung học hơn!", "Cô cũng từng như em.", "Yêu ít thôi, ôn bài đi!"];
const DOODLES = ["inkHeart", "inkStar", "inkSwirl", "inkSad", "inkFlower", "inkCloud"];
const CUTE = ["kitty", "daisy", "smile", "cherry", "bow", "bear"];

const BACK = `uniform vec3 u_hot, u_paper, u_line; uniform float u_scroll, u_time, u_kick, u_gain;
float stroke(float x, float w) { return smoothstep(w, w * 0.35, abs(x)); }
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0), q = vec2(p.x, p.y - u_scroll);
  vec3 c = u_paper * (0.955 + 0.05 * fbm(q * 1.4) + 0.035 * vnoise(q * 34.0));
  // Vở ô ly: ô lớn kẻ đậm, trong mỗi ô có bốn dòng kẻ nhạt
  vec2 g = q / ${SQUARE.toFixed(2)}; float px = 9.0 / 540.0 / ${SQUARE.toFixed(2)};
  float big = max(stroke(fract(g.x + 0.5) - 0.5, px * 1.5), stroke(fract(g.y + 0.5) - 0.5, px * 1.5));
  float thin = max(stroke((fract(g.y * 4.0 + 0.5) - 0.5) / 4.0, px * 1.1), 0.7 * stroke((fract(g.x * 4.0 + 0.5) - 0.5) / 4.0, px * 1.0));
  c = mix(c, u_line, 0.50 * big + 0.17 * thin);
  c = mix(c, vec3(0.86, 0.10, 0.16), 0.62 * stroke(q.x + 3.52, 0.032));
  // Nắng qua cửa sổ lớp học: bóng khung cửa và bóng lá đung đưa
  vec2 s = mat2(0.94, 0.34, -0.34, 0.94) * (p + vec2(1.2, -1.0) + vec2(0.05 * sin(u_time * 0.5), 0.0)) * vec2(0.30, 0.23);
  vec2 pane = abs(fract(s * vec2(1.0, 0.8) + 0.5) - 0.5);
  float sun = smoothstep(0.47, 0.40, pane.x) * smoothstep(0.47, 0.41, pane.y) * smoothstep(1.55, 1.25, abs(s.x)) ;
  vec2 l = p * 0.55 + vec2(0.22 * sin(u_time * 0.7 + p.y * 0.4), 0.14 * sin(u_time * 0.9 + p.x * 0.5));
  float leaf = smoothstep(0.44, 0.60, fbm(l * 1.5 + 4.0) + 0.10 * (p.y + p.x) / 8.0);
  sun *= 1.0 - 0.80 * leaf;
  c *= mix(vec3(0.72, 0.75, 0.87), vec3(1.12, 1.07, 0.96), sun * (0.90 + 0.10 * u_kick));
  c += u_hot * 0.05 * sun;
  o = vec4(c * u_gain, 1.0);
}`;

/** Chữ viết tay mà in hoa cả từ thì rối, nên chỉ để hoa chữ đầu. */
const written = (text) => (text.length > 1 && text === text.toLocaleUpperCase("vi") ? text[0] + text.slice(1).toLocaleLowerCase("vi") : text);

export const exam = {
  id: "exam",
  name: "Kiểm tra 15 phút",
  tags: ["teen", "chill", "photo"],
  pace: [8, 8],
  fonts: ['400 {}px "Playwrite VN", "JetBrainsMono"', '700 {}px "Mali", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [hand, label], shots, theme, title, sub, pulse }) {
    const own = film.count > 0;
    let row = 0; // dòng vở đang viết tới
    const scenes = shots.map((s, i) => {
      const top = s.kind === "title";
      const body = wrap(hand, s.words.map((w) => ({ ...w, text: written(w.text) })), { width: WIDE, size: own ? 1.14 : 1.24, gap: 0.3, lead: 1, most: top ? 2 : own ? 3 : 4, tall: 99, align: -1 });
      const start = top ? 0 : row;
      if (!top) row += body.rows;
      const baseOf = (r) => (top ? TITLE_Y : WORK_Y) - (start + r) * ROW;
      const list = body.words.map((w, k) => {
        const next = body.words[k + 1]?.t ?? s.until;
        return { ...w, x: w.cx - w.wide / 2 + WIDE / 2 + LEFT, base: baseOf(w.row), span: clamp(Math.min(0.07 * w.shape.glyphs.length + 0.06, next - w.t), 0.08, 0.9) };
      });
      const long = Math.max(...list.map((w) => w.shape.glyphs.length));
      const last = list.at(-1);
      return { ...s, i, words: list, star: list.findLastIndex((w) => w.shape.glyphs.length === long), mid: (baseOf(0) + baseOf(body.rows - 1)) / 2, end: last.x + last.wide, foot: last.base, head: baseOf(0), done: last.t + last.span };
    });
    const hot = vivid(light(theme.id), 1.5);
    const seed = Array.from(title || "").reduce((a, c) => a + c.codePointAt(0), 3);
    return {
      scenes, film, hand, label, own, prog: gpu.backdrop(BACK), stickers: createStickers(gpu, [...DOODLES, ...CUTE, "inkRing", "inkTick", "pen", "clip", "plane"]),
      marks: new Batch(128), ink: new Batch(2048), print: new Batch(128), frames: [new Batch(4), new Batch(4)], cards: new Batch(32), art: new Batch(128), tools: new Batch(16),
      hot, pale: mix3([1, 1, 1], hot, 0.62), paper: mix3([0.97, 0.955, 0.92], hot, 0.05), line: mix3([0.20, 0.30, 0.78], hot, 0.25), dye: mix3([0.045, 0.012, 0.27], scale3(hot, 0.16), 0.35),
      drops: pulse.music.drops.map((d) => ({ t: d })),
      who: hand.shape(short(sub, 17) || "Người đang yêu"), named: shots[0].kind !== "title" ? wrap(hand, (title || "Bài hát").split(/\s+/).map((text) => ({ text: written(text), t: 0, end: 1 })), { width: WIDE, size: 1.2, gap: 0.3, lead: 1, most: 2, tall: 99, align: -1 }).words : [],
      txt: Object.fromEntries(Object.entries({ name: "Họ và tên:", room: "Lớp: 12A3", head: "KIỂM TRA 15 PHÚT", score: "Điểm", say: "Lời phê của cô giáo", topic: "Đề bài:", work: "Bài làm" }).map(([k, v]) => [k, label.shape(v)])),
      ten: hand.shape("10"), note: hand.shape(TEACHER[seed % TEACHER.length]),
    };
  },

  slide: () => 0.02,

  /** Trang vở kéo lên bao nhiêu để dòng đang viết nằm vừa tầm mắt. */
  scroll(s, t) {
    const i = shotAt(s.scenes, t);
    const want = (k) => { const sc = s.scenes[k]; return !sc || sc.kind === "title" ? 0 : Math.max(0, (s.own ? -4.4 : -2.9) - sc.mid); };
    return mix(want(i - 1), want(i), ease.inOut((t - s.scenes[i].at + 0.12) / 0.5));
  },

  slice(s, t, pulse) {
    const [marks, ink, print, cards, art, tools] = [s.marks, s.ink, s.print, s.cards, s.art, s.tools].map((b) => b.clear());
    const up = exam.scroll(s, t);
    const kick = pulse.kick(t, 8);
    const seen = (y) => y + up > -9 && y + up < 9.5;
    const tick = Math.floor(t * 6); // hình vẽ bậy nhúc nhích như phim vẽ tay
    const cells = s.stickers.cells;
    const put = (out, shape, size, x, y, color, alpha = 1) => stamp(out, shape, turn2(size, size, 0, x + (shape.width * size) / 2, y + up + 0.35 * size), { color, alpha });
    const doodle = (name, x, y, size, color, alpha, k) => art.sticker(turn2(1, 1, spin(tick, k, 1) * 0.07, x, y + up), size, size, cells[name], { color, alpha });

    // Đầu tờ giấy: họ tên, bảng điểm, lời phê
    if (seen(1)) {
      put(print, s.txt.name, 0.5, LEFT, 6.55, s.dye);
      put(ink, s.who, Math.min(0.58, 1.95 / s.who.width), LEFT + s.txt.name.width * 0.5 + 0.2, 6.55, s.dye);
      put(print, s.txt.room, 0.5, 4.1 - s.txt.room.width * 0.5, 6.55, s.dye);
      put(print, s.txt.head, 0.72, (LEFT + 4.05) / 2 - s.txt.head.width * 0.36, 5.45, RED);
      const [mid, h] = [3.55, 2.7];
      for (const [x, y, w, tall] of [[0.37, mid + h / 2, 7.4, 0.045], [0.37, mid - h / 2, 7.4, 0.045], [0.37, mid + h / 2 - 0.72, 7.4, 0.03], [-3.33, mid, 0.045, h], [4.07, mid, 0.045, h], [-1.2, mid, 0.045, h]]) shape2(marks, turn2(1, 1, 0, x, y + up), w, tall, { color: s.dye, alpha: 0.85 });
      put(print, s.txt.score, 0.44, -2.27 - s.txt.score.width * 0.22, mid + h / 2 - 0.54, s.dye);
      put(print, s.txt.say, 0.44, 1.43 - s.txt.say.width * 0.22, mid + h / 2 - 0.54, s.dye);
      const graded = clamp((t - 0.25) / 0.35);
      put(ink, s.ten, 1.25, -2.27 - s.ten.width * 0.625, 2.55, RED, graded);
      art.sticker(turn2(1, 1, 0.1, -2.27, 3.05 + up), 2.3 * mix(1.5, 1, ease.out(graded)), 1.95 * mix(1.5, 1, ease.out(graded)), cells.inkRing, { color: RED, alpha: graded });
      const size = Math.min(0.6, 4.9 / s.note.width);
      stamp(ink, s.note, turn2(size, size, 0.03, 1.43, 3.05 + up), { color: RED }, (j) => ({ q: { alpha: clamp((t - 0.5) * 26 - j) } }));
      put(print, s.txt.topic, 0.46, LEFT, 1.55, s.dye);
      for (const w of s.named) put(ink, w.shape, w.size, w.cx - w.wide / 2 + WIDE / 2 + LEFT, TITLE_Y - w.row * ROW, s.dye);
      put(print, s.txt.work, 0.62, 0.37 - s.txt.work.width * 0.31, -3.3, s.dye);
      shape2(marks, turn2(1, 1, 0, 0.37, -3.47 + up), s.txt.work.width * 0.62, 0.05, { color: s.dye });
    }

    const now = shotAt(s.scenes, t);
    for (const scene of s.scenes) {
      if (scene.i > now + 1) break;
      if (!seen(scene.head) && !seen(scene.foot)) continue;
      const faded = scene.kind === "title" ? 1 : mix(1, 0.5, clamp((t - scene.until - 0.1) / 0.5)); // câu đã qua thì mực nhạt đi cho câu đang hát nổi lên
      for (const [k, w] of scene.words.entries()) {
        const age = t - w.t + 0.04;
        if (age <= 0) continue;
        // Bút dạ quang tô chữ quan trọng nhất
        if (k === scene.star && scene.words.length > 1) {
          const run = ease.out((age - w.span) / 0.28);
          const long = (w.wide + 0.3) * run;
          if (run > 0) shape2(marks, turn2(1, 1, 0.012, w.x - 0.15 + long / 2, w.base + 0.30 * w.size + up), long, 0.92 * w.size, { color: s.pale, alpha: 0.9, line: 0.12 });
        }
        const n = w.shape.glyphs.length;
        const fresh = scene.i === now ? 1 + 0.03 * kick : 1;
        stamp(ink, w.shape, turn2(w.size * fresh, w.size * fresh, 0, w.x + w.wide / 2, w.base + 0.35 * w.size + up), { color: s.dye, grow: 0.014 }, (j) => {
          const alpha = clamp((age / w.span) * (n + 0.5) - j) * faded;
          return alpha > 0 ? { q: { alpha } } : null;
        });
      }
      if (scene.kind === "title") continue;
      const after = t - scene.done;
      if (after > 0.1) {
        // Cô chấm đỏ bên lề, trò vẽ bậy cuối dòng
        const e = ease.back((after - 0.1) / 0.18);
        if (scene.kind === "line") art.sticker(turn2(1, 1, 0, -3.98, scene.foot + 0.35 + up), 0.95 * e, 0.95 * e, cells.inkTick, { color: RED });
        const room = LEFT + WIDE - scene.end;
        const cute = room > 2 && scene.i % 2;
        if (room > 1.5 && !cute) doodle(DOODLES[Math.floor(dice(scene.i, 8) * DOODLES.length)], scene.end + Math.min(1.0, room / 2), scene.foot + 0.42, 1.35 * e * (1 + kick * 0.1), scene.i % 2 ? s.dye : RED, 1, scene.i);
        if (cute) art.sticker(turn2(1, 1, spin(scene.i, 3) * 0.25, scene.end + Math.min(1.5, room - 0.8), scene.foot + 0.45 + up), 1.95 * e, 1.95 * e, cells[CUTE[(scene.i >> 1) % CUTE.length]]);
      }
    }

    // Ảnh của khách: in ra, kẹp ghim lên đầu trang
    const layers = [];
    if (s.now) for (const [slot, { plate, age, k }] of s.now.entries()) {
      const out = s.frames[slot].clear();
      const e = ease.back(age / 0.32);
      if (age <= 0) continue;
      const m = turn2(mix(1.25, 1, e), mix(1.25, 1, e), spin(k, 2) * 0.05 + (k % 2 ? 0.03 : -0.03), 0.35 + (1 - clamp(e)) * 7, 3.35 + 0.04 * sway(t, k));
      shape2(slot ? cards : marks, join2(m, turn2(1, 1, 0, 0.12, -0.2)), 7.3, 7.7, { color: [0.05, 0.03, 0.1], alpha: 0.35, soft: 0.3 });
      shape2(slot ? cards : marks, join2(m, turn2(1, 1)), 7.2, 7.6, { color: [0.98, 0.97, 0.95], line: 0.06 });
      out.photo(join2(m, turn2(1, 1, 0, 0, 0.25)), 6.6, 6.5, crop(plate, 6.6 / 6.5, { zoom: 1.02 + kick * 0.02 }), {});
      if (slot) tools.sticker(join2(m, turn2(1, 1, 0.12, 2.4, 3.6)), 2.1, 2.1, cells.clip);
      layers.push({ batch: out, fill: plate.tex });
    }

    // Cây bút chạy theo chữ đang viết
    const scene = s.scenes[now];
    const at = Math.max(0, lastBefore(scene.words, t + 0.06));
    const [w, next] = [scene.words[at], scene.words[at + 1]];
    const run = clamp((t - w.t + 0.04) / w.span);
    let [x, y] = [w.x + w.wide * run, w.base + 0.18 * w.size + 0.2 * w.size * Math.sin(run * w.shape.glyphs.length * 3.1)];
    if (next) { const go = ease.inOut((t - next.t + 0.14) / 0.12); [x, y] = [mix(x, next.x, go), mix(y, next.base + 0.2, go)]; }
    const rest = next ? 0 : ease.inOut((t - scene.done - 0.05) / 0.5);
    const size = 5.2;
    const lift = rest * 1.1;
    const lean = 0.05 * Math.sin(run * 9) - 0.42 - rest * 0.12; // bút ngả sang phải để khỏi che câu đang viết
    const [c, r] = [0.423 * size * (Math.cos(lean) - Math.sin(lean)), 0.423 * size * (Math.sin(lean) + Math.cos(lean))];
    tools.sticker(turn2(1, 1, lean, x + c + rest * 0.9, y + up + r - lift), size, size, cells.pen);
    // Nhạc bung thì máy bay giấy lướt qua lớp
    const bung = pulse.bung(t);
    if (bung < 2.4) { const k = bung / 2.4; tools.sticker(turn2(1, 1, 0.25 + 0.3 * Math.sin(k * 6), mix(-6.5, 6.5, k), 2.5 + 3 * Math.sin(k * 3.3) - k * 1.5), 2.8, 2.8, cells.plane); }

    const [H, L] = [s.hand.texture, s.label.texture];
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: marks, atlas: L }, { batch: ink, atlas: H }, { batch: print, atlas: L }, { batch: art, atlas: L, fill: s.stickers.tex },
        ...layers.flatMap((l, k) => [...(k === layers.length - 1 && k ? [{ batch: cards, atlas: L }] : []), { ...l, atlas: L }]), { batch: tools, atlas: L, fill: s.stickers.tex }],
    };
  },

  backdrop(s, t, pulse, { dim }) {
    s.now = null;
    if (s.film.count) {
      // Cứ hai câu đổi một ảnh; ảnh đầu bay vào khi vào câu đầu tiên.
      const turns = s.turns ??= s.scenes.filter((x) => x.kind !== "title").filter((_, k) => k % 2 === 0).map((x, k) => ({ t: x.at, k }));
      const at = lastBefore(turns, t);
      if (at >= 0) s.now = [turns[at - 1], turns[at]].map((x) => x && { plate: s.film.plate(x.k, t, { slot: `ex${x.k % 2}` }), age: t - x.t, k: x.k }).map((x) => x ?? { plate: s.film.plate(0, t, { slot: "ex9" }), age: -1, k: 0 });
    }
    return { prog: s.prog, values: { u_hot: s.hot, u_paper: s.paper, u_line: s.line, u_scroll: exam.scroll(s, t), u_time: t, u_kick: pulse.kick(t, 6), u_gain: 1.02 - dim * 0.18 } };
  },

  post(s, t, pulse) {
    const bung = pulse.bung(t);
    const kick = pulse.kick(t, 8);
    return { tone: 0, cut: 1.9, glow: 0.05, sat: 1.1, vig: 0.34, grain: 0.03, rot: 0.008 * sway(t * 0.6, 2), zoom: 1.015 + kick * 0.010 + Math.exp(-bung * 5) * 0.07, blur: Math.exp(-bung * 6) * 0.1 };
  },
};
