// Mẫu "Điện thoại gập": điện thoại nắp gập đính đá, lời bài hát gõ lên màn hình bằng chữ ô vuông, phím sáng theo từng chữ.

import { lastBefore } from "./beats.js";
import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, join2, light, mix, mix3, scale3, shape2, shotAt, short, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { createStickers } from "./stickers.js";

const REEL = ["troi", "phuong", "bien", "thanhpho", "pho"];
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
const LETTERS = ["", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz", "", "", ""];
const HINGE = -0.95;
const [SW, SH, SY] = [5.9, 6.7, 3.55]; // màn hình: ngang, dọc, tâm

const BACK = `uniform sampler2D u_pic; uniform vec2 u_size, u_fit; uniform vec4 u_cam; uniform vec3 u_hot, u_cool; uniform float u_time, u_kick, u_gain, u_open, u_beat, u_shade;
float rbox(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
float hart(vec2 p) {
  p.y += 0.35; p.x = abs(p.x);
  if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.35355;
  vec2 a = p - vec2(0.0, 1.0), b = p - 0.5 * max(p.x + p.y, 0.0);
  return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}
/** Nhựa bóng: mép bắt sáng, vệt đèn chéo lướt qua, kim tuyến lấp lánh. */
vec3 plastic(vec2 q, float d, vec3 tone) {
  float edge = clamp(-d / 0.55, 0.0, 1.0), slope = 1.0 - edge * (2.0 - edge);
  float side = clamp(0.5 + 0.5 * (q.y * 0.10 - q.x * 0.10), 0.0, 1.0);
  vec3 c = tone * mix(0.62, 1.10, side) * (1.0 - 0.45 * slope * (1.0 - side)) + slope * side * 0.35;
  float band = q.x * 0.9 + q.y * 0.45 - 2.4 * sin(u_time * 0.5);
  c += 0.30 * smoothstep(0.75, 0.0, abs(band)) * 0.55 + 0.20 * smoothstep(0.16, 0.0, abs(band - 1.25));
  vec2 g = q * 11.0, id = floor(g); float h = hash(id);
  float star = smoothstep(0.24, 0.0, length(fract(g) - 0.5 - (vec2(h, hash(id + 4.0)) - 0.5) * 0.5)) * step(0.62, h);
  c += star * (0.25 + 1.4 * pow(0.5 + 0.5 * sin(u_time * 4.0 + h * 90.0), 6.0)) * (0.55 + 0.6 * u_kick) * mix(tone, vec3(1.0), 0.6);
  return c;
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  // Nền: tim lồng tim phóng ra theo nhịp
  vec2 k = p / 3.4 - vec2(0.0, 0.25);
  float ring = hart(k) * 1.55 - u_beat, line = fract(ring), n = mod(floor(ring), 2.0);
  vec3 c1 = mix(u_hot, vec3(1.0), 0.40), c2 = mix(u_cool, vec3(1.0), 0.52);
  vec3 c = mix(c1, c2, n) * (0.72 + 0.16 * line);
  c += 0.35 * smoothstep(0.10, 0.0, line) * (0.6 + 0.8 * u_kick);
  float r = u_cam.y; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * (p - u_cam.zw) / u_cam.x;
  vec2 lid = vec2(q.x, (q.y - ${HINGE.toFixed(2)}) / u_open + ${HINGE.toFixed(2)});
  float top = rbox(lid - vec2(0.0, 3.50), vec2(3.62, 4.18), 1.15), base = rbox(q - vec2(0.0, -4.95), vec2(3.62, 3.78), 1.15), hinge = rbox(q - vec2(0.0, ${HINGE.toFixed(2)}), vec2(2.75, 0.40), 0.38);
  float body = min(min(top, base), hinge);
  c *= 1.0 - 0.55 * exp(-max(0.0, min(min(rbox(lid - vec2(0.15, 3.15), vec2(3.62, 4.18), 1.15), rbox(q - vec2(0.15, -5.3), vec2(3.62, 3.78), 1.15)), 9.0)) * 1.6);
  vec3 tone = mix(u_hot, vec3(1.0), 0.16);
  float aa = 9.0 / u_size.x;
  if (body < aa) {
    vec3 b = plastic(q, base, tone);
    // Lòng bàn phím lõm xuống
    float pad = rbox(q - vec2(0.0, -5.05), vec2(3.05, 3.10), 0.75);
    b = mix(b, mix(u_hot * 0.42, u_hot * 0.70, clamp(0.5 - q.y * 0.12, 0.0, 1.0)), smoothstep(aa, -aa, pad)); b += 0.35 * smoothstep(0.06, 0.0, abs(pad)) * step(q.y, -5.0);
    vec3 h = tone * (0.55 + 0.75 * exp(-pow((q.y - ${HINGE.toFixed(2)} - 0.12) * 4.5, 2.0))) + 0.5 * exp(-pow((q.y - ${HINGE.toFixed(2)} - 0.18) * 12.0, 2.0));
    h *= 1.0 - 0.45 * smoothstep(0.05, 0.0, abs(abs(q.x) - 2.05));
    b = mix(b, h, smoothstep(aa, -aa, hinge));
    vec3 v = plastic(lid, top, tone);
    float bezel = rbox(lid - vec2(0.0, ${SY.toFixed(2)}), vec2(${(SW / 2 + 0.2).toFixed(2)}, ${(SH / 2 + 0.2).toFixed(2)}), 0.55);
    v = mix(v, vec3(0.012, 0.010, 0.020), smoothstep(aa, -aa, bezel));
    vec2 s = (lid - vec2(0.0, ${SY.toFixed(2)})) / vec2(${SW.toFixed(1)}, ${SH.toFixed(1)});
    float glass = rbox(lid - vec2(0.0, ${SY.toFixed(2)}), vec2(${(SW / 2).toFixed(2)}, ${(SH / 2).toFixed(2)}), 0.30);
    // Ảnh trên màn: điểm ảnh to, sọc màn hình đời cũ
    vec2 dots = vec2(118.0, 134.0), cell = (floor(s * dots) + 0.5) / dots;
    vec3 pic = textureLod(u_pic, mix(s, cell, 0.85) / u_cam.x * u_fit + 0.5, 1.2).rgb;
    pic = floor(pow(clamp(pic, 0.0, 1.0), vec3(1.0 / 2.2)) * 15.0 + 0.5) / 15.0; pic = pow(pic, vec3(2.2)) * 1.25;
    pic *= u_shade * (1.0 - 0.50 * smoothstep(0.12, -0.38, s.y));
    vec2 f = abs(fract(s * dots) - 0.5); pic *= 1.0 - 0.22 * smoothstep(0.30, 0.5, max(f.x, f.y));
    pic += vec3(0.10) * smoothstep(0.22, 0.0, abs(s.x * 1.1 + s.y * 0.7 - 0.32)) ;
    v = mix(v, pic * smoothstep(0.35, 1.0, u_open), smoothstep(aa, -aa, glass));
    b = mix(b, v * mix(0.5, 1.0, u_open), smoothstep(aa, -aa, top) * step(${HINGE.toFixed(2)}, q.y));
    c = mix(c, b, smoothstep(aa, -aa, body));
  }
  o = vec4(c * u_gain, 1.0);
}`;

/** Các điểm chạy quanh một ô bo góc, cách đều nhau, để đính đá. */
function around(w, h, r, n) {
  const side = [w - 2 * r, h - 2 * r];
  const arc = (Math.PI / 2) * r;
  const total = 2 * (side[0] + side[1]) + 4 * arc;
  return Array.from({ length: n }, (_, i) => {
    let d = (i / n) * total;
    for (let k = 0; k < 4; k++) {
      const long = side[k % 2];
      const a = (-Math.PI / 2) * k;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [hw, hh] = k % 2 ? [h / 2, w / 2] : [w / 2, h / 2];
      const spot = (x, y) => [x * c - y * s, x * s + y * c];
      if (d < long) return spot(-long / 2 + d, hh);
      d -= long;
      if (d < arc) { const b = d / r; return spot(hw - r + Math.sin(b) * r, hh - r + Math.cos(b) * r); }
      d -= arc;
    }
    return [0, h / 2];
  });
}

export const flip = {
  id: "flip",
  name: "Điện thoại gập",
  tags: ["teen", "chill", "photo"],
  pace: [4, 4],
  fonts: ['700 {}px "Handjet", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [pixel, plain], shots, theme, title, pulse }) {
    const scenes = shots.map((s, i) => ({ ...s, i, ...wrap(pixel, s.words, { width: SW - 0.7, size: film.count ? 1.5 : 1.95, gap: 0.22, lead: 0.92, most: 4, tall: film.count ? 3 : 4.4, align: 0 }) })).map((s) => ({ ...s, foot: Math.min(...s.words.map((w) => w.cy - w.size * 0.55)) }));
    const [hot, cool] = [vivid(light(theme.id), 1.3), vivid(light(theme.fn), 1.3)];
    const taps = scenes.flatMap((s) => s.words.map((w, k) => ({ t: w.t, key: Math.floor(dice(s.i, k, 2) * 12) }))).sort((a, b) => a.t - b.t);
    return {
      scenes, taps, film, pixel, plain, prog: gpu.backdrop(BACK), stickers: createStickers(gpu, ["puff", "kitty", "bow", "star", "spark", "daisy"]),
      keys: new Batch(256), small: new Batch(256), words: new Batch(1024), toys: new Batch(128), hot, cool,
      digits: KEYS.map((x) => plain.shape(x)), abc: LETTERS.map((x) => plain.shape(x)), name: pixel.shape(short(title, 22) || "Tin nhắn mới"),
      soft: ["Chọn", "Lời", "Thoát"].map((x) => pixel.shape(x)), gems: around(6.85, 7.95, 1.0, 58), beats: pulse.music.beats,
    };
  },

  slide: () => 0.03,

  /** Chỗ đứng của máy lúc này: phóng, nghiêng, dời. */
  hold(t, pulse) {
    const kick = pulse.kick(t, 7);
    return [0.93 + kick * 0.018, 0.028 * sway(t * 0.8, 1) + 0.012 * kick * (pulse.beat(t).i % 2 ? 1 : -1), 0.07 * sway(t * 0.6, 4), 0.10 * sway(t * 0.7, 6) + 0.1];
  },
  open: (t) => mix(0.04, 1, ease.back(clamp((t - 0.05) / 0.5))),

  slice(s, t, pulse) {
    const [keys, small, words, toys] = [s.keys, s.small, s.words, s.toys].map((b) => b.clear());
    const [zoom, rot, dx, dy] = flip.hold(t, pulse);
    const kick = pulse.kick(t, 8);
    const base = turn2(zoom, zoom, rot, dx, dy);
    const open = flip.open(t);
    const lid = join2(base, turn2(1, open, 0, 0, HINGE * (1 - open)));
    const cells = s.stickers.cells;
    const white = [1, 1, 1];

    // Bàn phím: phím tròn dẹt, gõ chữ nào phím đó sáng
    const lit = Array(12).fill(0);
    for (let i = lastBefore(s.taps, t + 0.03), n = 0; i >= 0 && n < 8; i--, n++) lit[s.taps[i].key] = Math.max(lit[s.taps[i].key], Math.exp(-Math.max(0, t - s.taps[i].t) * 5));
    KEYS.forEach((_, k) => {
      const [x, y] = [((k % 3) - 1) * 1.98, -4.55 - Math.floor(k / 3) * 0.93];
      const on = Math.max(lit[k], kick * 0.22);
      const press = 1 - lit[k] * 0.07;
      const m = (ax, ay, g = 1) => join2(base, turn2(press * g, press * g, 0, x + ax, y + ay));
      shape2(keys, m(0.03, -0.09), 1.78, 0.74, { color: scale3(s.hot, 0.16), alpha: 0.75, line: 0.37, soft: 0.05 });
      if (on > 0.03) shape2(keys, m(0, 0), 2.2, 1.15, { color: mix3(s.cool, white, 0.3), alpha: on * 0.9, line: 0.5, soft: 0.28, add: 1 });
      shape2(keys, m(0, 0), 1.78, 0.74, { color: mix3(mix3(s.hot, white, 0.72), [1.35, 1.3, 1.2], on), line: 0.37 });
      shape2(keys, m(0, 0.15), 1.5, 0.26, { color: white, alpha: 0.6, line: 0.13, soft: 0.05 });
      stamp(small, s.digits[k], m(LETTERS[k] ? -0.42 : 0, -0.01, 0.46), { color: scale3(s.hot, 0.22) });
      if (LETTERS[k]) stamp(small, s.abc[k], m(0.28, -0.02, 0.27), { color: scale3(s.hot, 0.32) });
    });
    // Cụm nút giữa: vòng tròn và nút trái tim
    const m = (x, y, g = 1) => join2(base, turn2(g, g, 0, x, y));
    shape2(keys, m(0, -2.93), 2.45, 1.9, { color: mix3(s.hot, white, 0.55), line: 0.9 });
    shape2(keys, m(0, -2.75), 2.1, 1.25, { color: white, alpha: 0.35, line: 0.62, soft: 0.2 });
    shape2(keys, m(0, -2.93), 1.25, 0.98, { color: scale3(s.hot, 0.62), line: 0.48 });
    for (const d of [-1, 1]) {
      shape2(keys, m(d * 2.15, -2.55), 1.35, 0.5, { color: mix3(s.hot, white, 0.7), line: 0.25 });
      shape2(keys, m(d * 2.15, -3.3), 1.35, 0.5, { color: d < 0 ? [0.12, 0.75, 0.30] : [0.95, 0.10, 0.14], line: 0.25 });
    }
    toys.sticker(m(0, -2.93, 1 + kick * 0.25), 0.72, 0.72, cells.puff);

    // Đá đính quanh nắp, lấp lánh chạy vòng
    s.gems.forEach(([x, y], k) => {
      const shine = Math.max(0, Math.sin(k * 0.55 - t * 5)) ** 5;
      const at = join2(lid, turn2(1, 1, 0, x, y + 3.5));
      shape2(keys, at, 0.25, 0.25, { color: mix3(k % 3 ? white : s.cool, white, 0.3), line: 0.125 });
      shape2(keys, join2(at, turn2(1, 1, 0, 0.02, -0.03)), 0.15, 0.15, { color: mix3(s.hot, s.cool, k % 2), line: 0.075, alpha: 0.75 });
      if (shine > 0.25) toys.sticker(at, 0.75 * shine, 0.75 * shine, cells.spark);
    });

    // Trên màn: cột sóng, pin, tên bài, ba nút mềm
    const on = clamp((open - 0.6) / 0.4) * clamp((t - 0.3) / 0.2);
    const [L, T] = [-SW / 2, SY + SH / 2];
    const scr = (x, y, g = 1) => join2(lid, turn2(g, g, 0, x, y));
    shape2(keys, scr(0, T - 0.33), SW, 0.66, { color: scale3(s.hot, 0.35), alpha: 0.78 * on, line: 0.2 });
    shape2(keys, scr(0, SY - SH / 2 + 0.33), SW, 0.66, { color: scale3(s.hot, 0.35), alpha: 0.78 * on, line: 0.2 });
    for (let k = 0; k < 4; k++) shape2(keys, scr(L + 0.35 + k * 0.17, T - 0.45 + k * 0.045), 0.11, 0.14 + k * 0.09, { color: white, alpha: on });
    shape2(keys, scr(-L - 0.52, T - 0.33), 0.62, 0.32, { color: white, alpha: on, line: 0.05 });
    for (let k = 0; k < 3; k++) shape2(keys, scr(-L - 0.7 + k * 0.18, T - 0.33), 0.12, 0.2, { color: k < 2 || Math.floor(t * 2) % 2 ? scale3(s.hot, 0.3) : white, alpha: on });
    const size = Math.min(0.62, 3.6 / s.name.width);
    stamp(words, s.name, scr(0, T - 0.33, size), { color: white, alpha: on });
    s.soft.forEach((shape, k) => stamp(words, shape, scr([L + 0.65, 0, -L - 0.72][k], SY - SH / 2 + 0.33, 0.56), { color: white, alpha: on * (k === 1 ? 1 : 0.85) }));

    // Lời: gõ ra từng chữ cái, con trỏ nhấp nháy ở cuối
    const i = shotAt(s.scenes, s.now); // chữ đổi cho cả khung hình, đừng lẫn hai câu vào nhau
    const scene = s.scenes[i];
    const low = s.film.count ? SY - SH / 2 + 0.85 - scene.foot : SY - 0.25; // có ảnh của khách thì chữ nép xuống đáy màn
    let tip = null;
    for (const w of scene.words) {
      const hit = t - w.t + 0.03;
      if (hit < 0) break;
      const n = w.shape.glyphs.length;
      const shown = Math.min(n, Math.floor(hit / 0.035) + 1);
      const pop = 1 + 0.16 * Math.exp(-hit * 12) + kick * 0.02;
      const at = scr(w.cx, low + w.cy, w.size * pop);
      const each = (j) => (j < shown ? {} : null);
      stamp(words, w.shape, join2(at, turn2(1, 1, 0, 0.035, -0.05)), { color: scale3(s.hot, 0.06), alpha: on, grow: 0.05 }, each);
      stamp(words, w.shape, at, { color: scale3(s.hot, 0.10), alpha: on, grow: 0.05 }, each);
      stamp(words, w.shape, at, { color: hit < 0.35 ? mix3([1.1, 1, 0.45], white, hit / 0.35) : white, alpha: on }, each);
      tip = [w.cx + w.wide / 2 + 0.16, low + w.cy, w.size];
    }
    if (tip && Math.floor(t * 3.2) % 2 === 0) shape2(keys, scr(Math.min(tip[0], SW / 2 - 0.15), tip[1]), 0.12, tip[2] * 0.62, { color: white, alpha: on });

    // Dây treo lủng lẳng bên bản lề
    const swing = 0.16 * Math.sin(t * 2.3) + 0.20 * kick * (pulse.beat(t).i % 2 ? 1 : -1);
    const cord = join2(base, turn2(1, 1, swing, -3.25, HINGE));
    for (let k = 0; k < 9; k++) shape2(keys, join2(cord, turn2(1, 1, 0, 0.02 * k * swing * k, -0.25 - k * 0.24)), 0.21, 0.21, { color: k % 2 ? mix3(s.cool, white, 0.35) : white, line: 0.105 });
    toys.sticker(join2(cord, turn2(1, 1, -swing * 0.5, 0, -2.95)), 1.65, 1.65, cells.kitty);
    toys.sticker(join2(cord, turn2(1, 1, swing, -0.1, -4.05)), 1.0, 1.0, cells.puff);
    toys.sticker(join2(lid, turn2(1, 1, -0.25, -3.1, 7.25)), 1.85, 1.85, cells.bow);
    toys.sticker(join2(base, turn2(1, 1, 0.3, 3.15, -7.2)), 1.35, 1.35, cells.daisy);
    const [X, B] = [s.pixel.texture, s.plain.texture];
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: keys, atlas: B }, { batch: small, atlas: B }, { batch: words, atlas: X }, { batch: toys, atlas: B, fill: s.stickers.tex }] };
  },

  backdrop(s, t, pulse, { dim }) {
    const i = shotAt(s.scenes, t);
    const beat = pulse.beat(t);
    const plate = s.film.plate(Math.floor(i / 2), t, { slot: "flip", reel: REEL, small: 1.5, kick: pulse.kick(t, 7) });
    return {
      prog: s.prog,
      values: {
        u_pic: plate.tex, u_fit: fitOf(plate, SW / SH), u_cam: flip.hold(t, pulse), u_hot: s.hot, u_cool: s.cool, u_time: t, u_kick: pulse.kick(t, 7), u_open: flip.open(t),
        // Mỗi phách tim nở thêm một nấc, giữa hai phách thì trôi chậm.
        u_beat: ((beat.i + ease.out(beat.age / 0.3) * 0.8 + beat.phase * 0.2) % 2000) * 0.5, u_gain: 1, u_shade: 1.12 - dim * 0.62,
      },
    };
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 10);
    const bung = pulse.bung(t);
    return { tone: 0, cut: 1.1, glow: 0.26, sat: 1.08, vig: 0.22, grain: 0.025, zoom: 1 + kick * 0.006 + Math.exp(-bung * 5) * 0.12, blur: Math.exp(-bung * 5) * 0.18, light: 1 + Math.exp(-bung * 7) * 0.3 };
  },
};
