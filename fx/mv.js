// Đồ nghề của loạt mẫu kiểu kênh nhạc remix: phụ đề, ảnh, chữ chạy vòng, tàn lửa. Mẫu nào cũng hiện lời khi bài có lời,
// bài không lời thì tên bài đứng vào đúng chỗ đó.

import { BARS, barAt } from "./bars.js";
import { lastBefore } from "./beats.js";
import { planPhotos } from "./deck.js";
import { crop, fitOf } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { clamp, dice, ease, join2, leaving, light, mix, mix3, shape2, short, shotAt, stamp, turn2, vivid, wrap } from "./kit.js";

const NOTES = 24;

/** Phần đầu của mọi nền: ảnh đang chiếu, sóng nhạc, nhịp trống, màu. `p` của các nền tính theo khung 9 x 16, tâm ở giữa. */
export const HEAD = `uniform sampler2D u_a, u_b; uniform vec2 u_size, u_fitA, u_fitB;
uniform float u_mix, u_time, u_kick, u_heat, u_bars[${NOTES}]; uniform vec3 u_hot, u_cool, u_deep, u_gold;
const float PI = 3.14159265;
vec3 photo(vec2 q, float lod) {
  q = clamp(q, 0.002, 0.998) - 0.5;
  vec3 a = textureLod(u_a, q * u_fitA + 0.5, lod).rgb;
  return u_mix >= 1.0 ? a : mix(textureLod(u_b, q * u_fitB + 0.5, lod).rgb, a, smoothstep(0.0, 1.0, u_mix));
}
vec2 fold(vec2 q) { return abs(mod(q + 1.0, 2.0) - 1.0); }
float bar(float x) { x = clamp(x, 0.0, 1.0) * ${(NOTES - 1).toFixed(1)}; int i = int(min(floor(x), ${(NOTES - 2).toFixed(1)})); return mix(u_bars[i], u_bars[i + 1], x - float(i)); }
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float slab(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
`;

/** Những thứ mẫu nào cũng cần lúc dựng cảnh. */
export const basics = ({ film, shots, theme, title, sub, seconds, pulse }) => ({
  scenes: shots, film, seconds, title: title || "", sub: sub || "", cuts: planPhotos(pulse.music), hits: pulse.music.kicks.filter((k) => k.power > 0.45),
  hot: vivid(light(theme.id), 1.8), cool: vivid(light(theme.fn), 1.6), gold: light(theme.str), deep: light(theme.bgTop),
});

/** Giá trị cho phần đầu ở trên. `photo` là kết quả của `photoAt`, `aspect` là tỉ lệ của ô sẽ dán ảnh. */
export function shared(s, t, pulse, { photo, aspect = 1, fall = 7 } = {}) {
  const bars = pulse.bars(t);
  const { now, old, go } = photo ?? {};
  return {
    u_time: t, u_kick: clamp(pulse.kick(t, fall)), u_heat: pulse.heat(t), u_bars: Float32Array.from({ length: NOTES }, (_, i) => barAt(bars, i / (NOTES - 1))),
    u_hot: s.hot, u_cool: s.cool, u_deep: s.deep, u_gold: s.gold,
    ...(now && { u_a: now.tex, u_b: (old ?? now).tex, u_fitA: fitOf(now, aspect), u_fitB: fitOf(old ?? now, aspect), u_mix: old ? go : 1 }),
  };
}

/** Lượt cuối: rung, tách màu, loé. Mẫu nào cần khác thì ghi đè. */
export function punch(pulse, t, more = {}) {
  const heat = pulse.heat(t);
  const kick = pulse.kick(t, 11);
  const bung = Math.exp(-pulse.bung(t) * 4);
  return {
    tone: 0.3, cut: 1, glow: 0.5, sat: 1.1, vig: 0.5, grain: 0.035, split: kick * kick * 0.12 * heat + bung * 0.4, blur: bung * 0.3,
    zoom: 1 + bung * 0.1 + kick * 0.014 * heat, light: 1 + bung * 0.7, ...more,
  };
}

/**
 * Chỗ phụ đề: câu đang hát, lúc dạo đầu thì tên bài; bài không có câu nào thì tên bài đứng suốt.
 * @param {object} how cách xếp dòng, xem `wrap`; `upper` là viết hoa hết
 */
export function createCaption(font, { shots, title }, { upper = false, long = 44, ...how }) {
  const sung = shots.some((s) => s.kind === "line");
  const kept = new Map();
  const write = (words) => wrap(font, words.map((w) => ({ ...w, text: upper ? w.text.toLocaleUpperCase("vi") : w.text })), how);
  const name = short(title || "", long).split(/\s+/).filter(Boolean);
  const head = name.length ? write(name.map((text, i) => ({ text, t: 0.15 + i * 0.11, end: 0.5 + i * 0.11 }))) : null;
  return {
    sung,
    /** @param {number} from giây mà video bắt đầu, để tên bài bật lên đúng lúc đó */
    at(t, from = 0) {
      const i = shotAt(shots, t);
      const shot = shots[i];
      if (!sung || shot?.kind === "title") return head && { body: head, start: sung ? 0 : from, out: sung ? leaving(shot, t) : 0, title: true };
      if (shot?.kind !== "line") return null;
      if (!kept.has(i)) kept.set(i, write(shot.words));
      return { body: kept.get(i), start: 0, out: leaving(shot, t), title: false };
    },
  };
}

/**
 * Viết phụ đề: chữ nào hát tới thì bật lên và ngả sang màu `hot`.
 * @param {{ color: number[], hot?: number[], ghost?: number, shades?: object[], rise?: number, pop?: number, each?: Function }} how
 *   `ghost`: chữ chưa hát mờ chừng nào; `shades`: các lớp nằm dưới chữ (bóng, viền), mỗi lớp thêm `x`, `y` là lệch bao nhiêu
 */
export function writeCaption(out, now, t, m, { color, hot = color, ghost = 0, shades = [], rise = 0.35, pop = 0.18, alpha = 1, each, ...q }) {
  if (!now) return;
  const words = now.body.words.map((w) => {
    const age = t - w.t - now.start + 0.05;
    const show = Math.max(ghost, clamp(age / 0.12)) * (1 - now.out) * alpha;
    const big = w.size * (1 + (age > 0 ? pop * Math.exp(-age * 9) : 0));
    const y = w.cy - (ghost ? 0 : (1 - ease.out(age / 0.34)) * rise) + now.out * 0.25;
    const live = clamp(age / 0.08) * clamp(1 - (age - (w.end - w.t)) / 0.35);
    return { ...w, show, big, y, live };
  }).filter((w) => w.show > 0.004);
  for (const { x = 0, y = 0, alpha: dark = 1, ...shade } of shades) {
    for (const w of words) stamp(out, w.shape, join2(m, turn2(w.big, w.big, 0, w.cx + x, w.y + y)), { ...shade, alpha: dark * w.show }, each && ((j, g) => each(w, j, g)));
  }
  for (const w of words) stamp(out, w.shape, join2(m, turn2(w.big, w.big, 0, w.cx, w.y)), { ...q, color: mix3(color, hot, w.live), alpha: w.show }, each && ((j, g) => each(w, j, g)));
}
/** Bóng mềm dưới chữ, để chữ đọc được trên nền sáng tối gì cũng được. */
export const SOFT = [{ color: [0, 0, 0], alpha: 0.55, soft: 0.12, grow: 0.04, y: -0.05 }];

/** Chữ chạy quanh vòng tròn, lặp lại cho kín vòng. `turn` là góc xoay; vòng nở theo trống thì để ở `grow`, chữ mới không bị xô. */
export function ringText(out, shape, { x = 0, y = 0, r, size, turn = 0, grow = 1, ...q }) {
  if (!shape.width) return;
  const round = (2 * Math.PI * r) / size;
  const copies = Math.max(1, Math.floor(round / (shape.width + 0.6)));
  for (let c = 0; c < copies; c++) {
    for (const g of shape.glyphs) {
      const mid = (g.cell.x0 + g.cell.x1) / 2;
      const a = Math.PI / 2 - turn - (((c * round) / copies + g.x + mid) * size) / r;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const em = size * grow;
      const far = (r - 0.35 * size) * grow;
      const [right, up] = [[sin * em, -cos * em, 0], [cos * em, sin * em, 0]];
      out.glyph(g.cell, [x + cos * far - right[0] * mid, y + sin * far - right[1] * mid, 0], right, up, q);
    }
  }
}

/** Ảnh của khách trong một ô (vuông, tròn, chữ nhật), kèm ảnh cũ đang nhường chỗ. Trả về các lớp để đưa vào `layers`. */
export function photoLayers(s, { now, old, go }, atlas, m, w, h, { line = 0, zoom = 1.04, x = 0, y = 0, ...q } = {}) {
  s.pics ??= [new Batch(8), new Batch(8)];
  const [olds, news] = s.pics.map((b) => b.clear());
  if (old) olds.photo(m, w, h, crop(old, w / h, { zoom, x, y }), { line, ...q });
  news.photo(m, w, h, crop(now, w / h, { zoom, x, y }), { line, ...q, alpha: (q.alpha ?? 1) * (old ? go : 1), core: old ? Math.exp(-go * 6) * 0.4 : 0 });
  return [{ batch: olds, atlas, fill: old?.tex }, { batch: news, atlas, fill: now.tex }];
}

/** Trống nện làm hình nở ra xẹp vào nhanh chừng nào, để `slide` biết cần bao nhiêu lát cho khỏi thấy nhiều bóng. */
export const shove = (t, open, pulse, far = 0.03) => 0.004 + Math.abs(pulse.kick(t + open, 8) - pulse.kick(t, 8)) * far;

/** Những cú trống vừa nện, mới nhất trước. */
export function recent(hits, t, span, each) {
  for (let i = lastBefore(hits, t), n = 0; i >= 0 && n < 6; i--, n++) {
    const age = t - hits[i].t;
    if (age > span) break;
    each(age, hits[i].power, i);
  }
}

/** Tàn lửa, bụi sáng bay lên từ mép dưới. */
export function embers(out, t, { count = 50, color, tint = color, size = 1, speed = 1, seed = 0, glow = 1.6, wide = 10, low = -8.6, high = 17 }) {
  for (let i = 0; i < count; i++) {
    const life = (dice(i, 1, seed) + t * (0.05 + 0.09 * dice(i, 2, seed)) * speed) % 1;
    const big = (0.05 + 0.2 * dice(i, 4, seed) ** 4) * size * (0.7 + 0.3 * Math.sin(t * (3 + 5 * dice(i, 6, seed)) + i));
    const x = (dice(i, 3, seed) - 0.5) * wide + 0.7 * Math.sin(t * 0.6 + i * 1.7) * life;
    shape2(out, turn2(1, 1, 0, x, low + life ** 1.15 * high), big * 3, big * 3, { color: mix3(color, tint, dice(i, 5, seed)).map((v) => v * glow), alpha: Math.sin(life * 3.14) ** 0.7, kind: KIND.dot });
  }
}

/** Sóng nhạc dạng cột đứng trên một đường thẳng, từ `x0` tới `x1`, trầm ở `x0`. */
export function columns(out, bars, { x0, x1, y, count, wide = 0.1, high = 1.6, least = 0.08, align = 0, ink, ...q }) {
  for (let k = 0; k < count; k++) {
    const at = count > 1 ? k / (count - 1) : 0;
    const v = barAt(bars, at * 0.92);
    const long = least + high * v ** 1.2;
    shape2(out, turn2(1, 1, 0, mix(x0, x1, at), y + (align * long) / 2), wide, long, { ...q, color: ink(at, v), line: wide / 2 });
  }
}
export { BARS };
