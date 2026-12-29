// Mẫu "Biển LED": tấm biển đèn chạy chữ như ngoài phố, ảnh và lời đều ghép bằng bóng đèn, chữ trôi đúng nhịp hát.

import { photoAt } from "./deck.js";
import { Batch } from "./gpu.js";
import { barAt } from "./bars.js";
import { FLAT_LENS, clamp, ease, flat, leaving, mix, mix3, scale3, shape2, short, shotAt, stamp, sway, turn2, wrap } from "./kit.js";
import { HEAD, basics, photoLayers, punch, shared } from "./mv.js";

const REEL = ["phuong", "troi", "cotden", "thanhpho"];
const [ACROSS, DOWN] = [84, 148]; // số bóng đèn
const [WIDE, TALL] = [8.4, 14.8];
const LINE = -4.5; // hàng chữ chạy

const BACK = `${HEAD}uniform sampler2D u_sheet; uniform vec2 u_lean;
const vec2 N = vec2(${ACROSS.toFixed(1)}, ${DOWN.toFixed(1)}), BOARD = vec2(${WIDE.toFixed(2)}, ${TALL.toFixed(2)});
vec3 bulb(vec2 id) { return id.x < 0.0 || id.y < 0.0 || id.x >= N.x || id.y >= N.y ? vec3(0.0) : textureLod(u_sheet, (id + 0.5) / N, 2.0).rgb; }
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  p *= 1.0 + u_lean.x * p.x * 0.012 + u_lean.y * p.y * 0.006; // tấm biển hơi chếch
  vec2 b = p / BOARD + 0.5;
  float edge = slab(p, BOARD * 0.5 + 0.14, 0.12);
  vec3 near = textureLod(u_sheet, clamp(b, 0.02, 0.98), 6.0).rgb;
  // Tường ngoài phố ăn ánh đèn từ biển hắt ra
  vec3 c = vec3(0.012) * (0.7 + 0.6 * vnoise(p * 9.0)) + near * 0.35 * exp(-max(edge, 0.0) * 2.2);
  if (edge < 0.0) {
    c = vec3(0.05) + vec3(0.16) * smoothstep(-0.14, 0.0, edge) * (p.y + p.x > 0.0 ? 1.0 : 0.35);
    vec2 g = b * N, id = floor(g), f = fract(g) - 0.5;
    if (all(greaterThan(b, vec2(0.0))) && all(lessThan(b, vec2(1.0)))) {
      vec3 lamp = bulb(id);
      lamp *= 0.90 + 0.10 * sin(u_time * 47.0 + id.y * 0.35);          // quét hàng
      lamp *= 0.82 + 0.25 * hash(id);                                  // bóng cũ bóng mới
      lamp *= step(0.0022, hash(id + 71.0)) + vec3(0.5, 0.0, 0.0) * step(hash(id + 71.0), 0.0022); // vài bóng hỏng
      float r = length(f), body = smoothstep(0.43, 0.34, r);
      c = vec3(0.006) + body * (vec3(0.020, 0.016, 0.016) + lamp * (1.15 + 1.1 * smoothstep(0.30, 0.0, r)));
      vec3 spill = vec3(0.0);
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 o_ = vec2(float(x), float(y)); spill += bulb(id + o_) * exp(-dot(f - o_, f - o_) * 2.6); }
      c += spill * 0.16;
      vec2 seam = abs(fract(b * vec2(4.0, 7.0)) - 0.5); c *= 1.0 - 0.45 * smoothstep(0.494, 0.499, max(seam.x, seam.y));
    }
  }
  o = vec4(c, 1.0);
}`;

export const sign = {
  id: "sign",
  name: "Biển LED",
  tags: ["quiet", "remix", "teen", "photo"],
  wash: 0.6,
  pace: [8, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup(song) {
    const { gpu, fonts: [bold], title, sub, shots } = song;
    const line = (words) => wrap(bold, words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") })), { width: 1e4, size: 2.05, gap: 0.34, most: 1, tall: 99 });
    const name = [short(title, 40), short(sub, 30)].filter(Boolean).join(" ★ ") || "NHẠC HAY";
    return {
      ...basics(song), gpu, bold, line, back: gpu.backdrop(BACK), rows: new Map(), sung: shots.some((x) => x.kind === "line"),
      name: line(name.split(/\s+/).map((text) => ({ text, t: 0, end: 0 }))), star: bold.shape("★"), small: bold.shape(short(title || "NHẠC HAY", 22).toLocaleUpperCase("vi")),
      base: new Batch(1024), text: new Batch(512),
    };
  },

  slide: () => 0,
  slice: () => ({ view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [] }),

  /** Hình trên biển, vẽ thường rồi mới chia ra từng bóng đèn. */
  board(s, t, pulse) {
    const [base, text] = [s.base, s.text].map((b) => b.clear());
    const kick = pulse.kick(t, 8);
    const [red, green, amber] = [mix3(s.hot, [1, 0.02, 0.02], 0.45), mix3(s.cool, [0.02, 1, 0.12], 0.35), mix3(s.gold, [1, 0.5, 0.02], 0.4)];
    const [w, h] = [WIDE / 2, TALL / 2];
    // Đèn viền ba màu đuổi nhau
    const step = Math.floor(t * 11);
    const loop = [];
    for (let x = 0; x < 28; x++) loop.push([-w + 0.15 + x * 0.3, h - 0.15]);
    for (let y = 0; y < 49; y++) loop.push([w - 0.15, h - 0.2 - y * 0.3]);
    for (let x = 0; x < 28; x++) loop.push([w - 0.15 - x * 0.3, -h + 0.15]);
    for (let y = 0; y < 49; y++) loop.push([-w + 0.15, -h + 0.2 + y * 0.3]);
    loop.forEach(([x, y], k) => { const at = (((k - step) % 9) + 9) % 9; if (at < 6) shape2(base, turn2(1, 1, 0, x, y), 0.3, 0.3, { color: scale3([red, amber, green][Math.floor(at / 3) + (Math.floor(step / 60) % 2)], 1.1 + kick * 0.7) }); });
    // Hàng cột nhạc ngay dưới ảnh
    const bars = pulse.bars(t);
    for (let k = 0; k < 26; k++) {
      const tall = Math.ceil(barAt(bars, Math.abs(k - 12.5) / 13) * 9);
      for (let j = 0; j < Math.min(7, Math.max(1, tall)); j++) shape2(base, turn2(1, 1, 0, -3.75 + k * 0.3, -2.55 + j * 0.2), 0.2, 0.1, { color: j > 5 ? red : j > 2 ? amber : green });
    }
    const say = (body, x, alpha, live) => {
      for (const word of body.words) {
        const cx = word.cx + x;
        if (alpha <= 0 || Math.abs(cx) > w + word.wide) continue;
        const on = live ? live(word) : 0;
        stamp(text, word.shape, turn2(word.size, word.size * 1.12, 0, cx, LINE), { color: scale3(mix3(red, amber, on), 1.25 + 0.5 * on), alpha });
      }
    };
    const i = shotAt(s.scenes, t);
    const shot = s.scenes[i];
    if (s.sung && shot?.kind === "line") {
      if (!s.rows.has(i)) s.rows.set(i, s.line(shot.words));
      const body = s.rows.get(i);
      // Chữ đang hát luôn trôi tới giữa biển
      const { words } = body;
      const at = words.findLastIndex((x) => x.t <= t);
      const next = words[at + 1];
      const from = at < 0 ? words[0].cx - 7 : words[at].cx;
      const since = at < 0 ? words[0].t - 0.45 : words[at].t;
      const x = next ? mix(from, next.cx, ease.inOut(clamp((t - since) / Math.max(0.12, next.t - since)))) : from;
      say(body, -x - leaving(shot, t) * 9, 1, (word) => clamp((t - word.t) / 0.08) * clamp(1 - (t - word.end) / 0.3));
    } else {
      const long = s.name.words.at(-1).cx + s.name.words.at(-1).wide / 2 - s.name.words[0].cx + s.name.words[0].wide / 2 + 3;
      const run = (((t - s.from) * 4.2 + 5) % long + long) % long;
      for (const k of [-1, 0, 1]) say(s.name, long / 2 - run + k * long, 1, () => 0.5 + 0.5 * Math.sin(t * 3));
    }
    // Tên bài nhỏ chớp ở dưới cùng, hai ngôi sao hai bên
    const small = Math.min(0.62, 5.4 / s.small.width);
    stamp(text, s.small, turn2(small, small, 0, 0, -6.55), { color: green });
    for (const side of [-1, 1]) stamp(text, s.star, turn2(0.95 + kick * 0.3, 0.95 + kick * 0.3, 0, side * 3.4, -6.5), { color: Math.sin(t * 7) * side > 0 ? amber : red });
    const pics = photoLayers(s, s.photo, s.bold.texture, turn2(1, 1, 0, 0, 3.05), 7.5, 7.9, { zoom: 1.03 + kick * 0.05, color: [1.25, 1.2, 1.2] });
    const view = { vp: new Float32Array([2 / WIDE, 0, 0, 0, 0, 2 / TALL, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), lens: FLAT_LENS, wave: 0 };
    return s.gpu.sheet("sign", ACROSS * 4, DOWN * 4, view, [{ batch: base, atlas: s.bold.texture }, ...pics, { batch: text, atlas: s.bold.texture }]);
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "sign" });
    const sheet = this.board(s, t, pulse);
    return { prog: s.back, values: { ...shared(s, t, pulse), u_sheet: sheet, u_lean: [sway(t * 0.4, 1), sway(t * 0.35, 3)] } };
  },

  post: (s, t, pulse) => punch(pulse, t, { zoom: 1.0 + 0.012 * pulse.kick(t, 10), split: 0.02, glow: 0.6, cut: 0.8, tone: 0.35, vig: 0.4 }),
};
