// Mẫu "Thẻ code": mỗi câu hát là một thẻ code trắng nổi trên nền lụa màu, chữ vừa hát tới thì được tô bút dạ quang, thẻ cũ lùi ra sau thành chồng.

import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, axes, camera, clamp, ease, flat, light, mix, mix3, place2, scale3, shadow2, shape2, shotAt, short, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { codeNames } from "../codegen.js";

const WIDE = 8.1;
const HEAD = 0.95; // thanh đầu thẻ
const FAR = 22;
const STACK = 3;

const BACK = `uniform sampler2D u_film; uniform vec2 u_size, u_fit; uniform vec3 u_a, u_b, u_c; uniform float u_time, u_kick, u_has, u_dim, u_soft;
float silk(vec2 p, float T) {
  p += 0.55 * vec2(sin(p.y * 1.3 + T * 0.31), cos(p.x * 1.1 - T * 0.23));
  p += 0.32 * vec2(sin(p.y * 2.9 - T * 0.27 + 1.0), cos(p.x * 2.4 + T * 0.35));
  return sin(p.x * 1.6 + p.y * 1.1 + 1.6 * sin(p.y * 0.9 - T * 0.2)) * 0.5 + sin(p.x * 3.1 - p.y * 2.2 + T * 0.3) * 0.22;
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0), q = p * 0.26; float T = u_time * 0.9;
  float e = 0.03, h = silk(q, T), hx = silk(q + vec2(e, 0.0), T) - h, hy = silk(q + vec2(0.0, e), T) - h;
  vec3 n = normalize(vec3(-hx / e * 0.85, -hy / e * 0.85, 1.0));
  float lit = dot(n, normalize(vec3(-0.5, 0.75, 0.75)));
  float where = clamp(0.5 + 0.42 * h + 0.045 * p.y, 0.0, 1.0);
  vec3 c = mix(mix(u_a, u_b, smoothstep(0.05, 0.60, where)), u_c, smoothstep(0.55, 1.0, where));
  c *= 0.62 + 0.52 * lit; c += 0.42 * pow(max(0.0, dot(n, normalize(vec3(-0.25, 0.42, 1.0)))), 34.0) * (0.55 + 0.5 * u_kick);
  if (u_has > 0.5) { vec2 at = clamp(v_uv - 0.5, -0.5, 0.5) * u_fit * (0.96 - 0.02 * u_kick) + 0.5; vec3 im = textureLod(u_film, at, 0.0).rgb; c = mix(im * (1.18 - 0.6 * u_dim), c, 0.10); }
  o = vec4(c, 1.0);
}`;

/** Mực đủ sậm để đọc rõ trên thẻ trắng, vẫn giữ sắc của bảng màu. */
function onWhite(c, lum = 0.085) {
  const v = vivid(c, 2.4);
  return scale3(v, lum / Math.max(0.02, v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722)).map((x) => Math.min(0.8, x));
}

/** Thẻ dài thêm một dòng mỗi khi lời sang hàng mới; `row` là hàng cần hỏi đã mở ra được bao nhiêu. */
const opened = (scene, row, t) => (row === 0 ? 1 : ease.out(clamp((t - scene.starts[row] + 0.14) / 0.2)));
const highOf = (scene, t) => scene.high - scene.starts.reduce((sum, _, r) => sum + (1 - opened(scene, r, t)), 0) * (scene.height / scene.rows);

export const snap = {
  id: "snap",
  name: "Thẻ code",
  tags: ["code", "teen", "chill", "photo"],
  reads: "code",
  pace: [8, 4],
  fonts: ['800 {}px "JetBrains Mono", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [mono], shots, theme, title }) {
    const own = film.count > 0;
    const file = codeNames(title || "bài hát").camel.slice(0, 16);
    const [hot, cool] = [light(theme.id), light(theme.fn)];
    const ink = { kw: onWhite(light(theme.kw)), str: [0.022, 0.018, 0.035], op: [0.20, 0.19, 0.24], mark: mix3(vivid(hot, 1.4), [1, 1, 1], 0.36), cool: onWhite(cool), hot: onWhite(hot) };
    const scenes = shots.map((s, i) => {
      const body = wrap(mono, s.words, { width: WIDE - 1.75, size: own ? 1.15 : 1.42, gap: 0.5, lead: 1.26, most: 5, tall: own ? 4.2 : 6.6, align: -1 });
      const [head, tail] = s.kind === "line" ? [s.line.head, s.line.tail] : s.kind === "title" ? ["/* tên bài", "*/"] : ["tim.đập(", ");"];
      const top = body.height / 2;
      const starts = Array.from({ length: body.rows }, (_, r) => body.words.find((w) => w.row === r).t);
      const high = HEAD + 1.05 + body.height + (tail ? 0.95 : 0.35);
      return { ...s, i, ...body, starts, words: body.words.map((w) => ({ ...w, cx: w.cx + 0.55 })), high, top, head: mono.shape(head || "//"), tail: tail && mono.shape(tail), number: Array.from({ length: body.rows + 2 }, (_, k) => mono.shape(String(((i * 4 + k) % 90) + 1))) };
    });
    return { scenes, own, mono, prog: gpu.backdrop(BACK), cards: Array.from({ length: STACK }, () => new Batch(512)), ink, tab: mono.shape(`${short(file, 16)}.js`), a: mix3(vivid(hot, 1.7), [1, 1, 1], 0.10), b: mix3(vivid(cool, 1.6), [1, 1, 1], 0.16), c: mix3(mix3(hot, cool, 0.4), [1, 0.96, 0.9], 0.66) };
  },

  slide(s, t) { return t - s.scenes[shotAt(s.scenes, t)].at < 0.4 ? 0.10 : 0.012; },

  /** Vẽ một thẻ, gốc ở tâm thẻ. */
  card(s, out, scene, t, pulse, old) {
    const { ink } = s;
    const [w, h] = [WIDE, highOf(scene, old ? 1e9 : t)];
    const up = h / 2;
    const at = (x, y, g = 1) => turn2(g, g, 0, x, y);
    shadow2(out, at(0.1, -0.55), w, h, 0.55, { color: scale3(ink.kw, 0.3), alpha: 0.42, spread: 1.1 });
    shadow2(out, at(0, -0.10), w, h, 0.55, { color: scale3(ink.kw, 0.6), alpha: 0.30, spread: 0.16, steps: 4 });
    shape2(out, at(0, 0), w, h, { color: [0.98, 0.975, 0.99], alpha: s.own ? 0.94 : 0.985, line: 0.55 });
    shape2(out, at(0, up - HEAD), w, 0.022, { color: ink.op, alpha: 0.18 });
    [[1, 0.16, 0.12], [1, 0.55, 0.06], [0.10, 0.62, 0.14]].forEach((c, k) => shape2(out, at(-w / 2 + 0.6 + k * 0.46, up - HEAD / 2), 0.27, 0.27, { color: c, line: 0.135 }));
    stamp(out, s.tab, at(0, up - HEAD / 2, 0.36), { color: ink.op, alpha: 0.85 });
    const kick = old ? 0 : pulse.kick(t, 8);
    out.push([w / 2 - 0.62, up - HEAD / 2, 0], [1 + kick * 0.3, 0, 0], [0, 1 + kick * 0.3, 0], { box: [-0.15, -0.17, 0.17, 0.17], color: ink.hot, kind: KIND.tri });
    const y0 = up - HEAD - 0.62;
    const number = (k, y) => scene.number[k] && stamp(out, scene.number[k], at(-w / 2 + 0.52, y, 0.3), { color: ink.op, alpha: 0.42 });
    number(0, y0);
    const shown = clamp((t - scene.at + 0.18) / 0.16) * scene.head.glyphs.length;
    stamp(out, scene.head, at(-w / 2 + 0.95 + scene.head.width * 0.25, y0, 0.5), { color: ink.kw }, (j) => (j < shown || old ? undefined : null));
    const mid = y0 - 0.48 - scene.top;
    let tip = null;
    let row = -1;
    for (const word of scene.words) {
      if (word.row !== row) { row = word.row; if (old || opened(scene, row, t) > 0.6) number(row + 1, mid + word.cy); }
      const hit = old ? 9 : t - word.t;
      if (hit < -0.03) continue;
      const n = word.shape.glyphs.length;
      const seen = Math.floor((hit + 0.03) / 0.026) + 1;
      // Bút dạ quang quét theo chữ đang hát
      const go = ease.out(clamp((hit + 0.02) / 0.16));
      const fade = old ? 0.25 : mix(1, 0.42, clamp((t - word.end) / 0.3));
      shape2(out, at(word.cx - (word.wide * (1 - go)) / 2, mid + word.cy + word.size * 0.05), (word.wide + 0.26) * go, word.size * 1.12, { color: ink.mark, alpha: fade, line: word.size * 0.16 });
      const pop = 1 + 0.09 * Math.exp(-Math.max(0, hit) * 12) + kick * 0.012;
      stamp(out, word.shape, at(word.cx, mid + word.cy, word.size * pop), { color: ink.str }, (j) => (j < seen ? undefined : null));
      if (hit < 9) tip = [word.cx - word.wide / 2 + (Math.min(seen, n) / n) * word.wide + 0.14, mid + word.cy, word.size];
    }
    if (tip && Math.floor(t * 3) % 2 === 0) shape2(out, at(Math.min(tip[0], w / 2 - 0.12), tip[1]), 0.1, tip[2] * 0.92, { color: ink.hot });
    const over = old || t > scene.words.at(-1).t + 0.18;
    if (scene.tail) { number(scene.rows + 1, -up + 0.62); if (over) stamp(out, scene.tail, at(-w / 2 + 0.95 + scene.tail.width * 0.25, -up + 0.62, 0.5), { color: ink.kw }); }
  },

  slice(s, t, pulse, aspect) {
    const i = shotAt(s.scenes, t);
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const vp = camera([0, 0, FAR], [0, 0, 0], [0, 1, 0], 2 * Math.atan(8 / FAR), aspect);
    const enter = ease.back(clamp((t - s.scenes[i].at + 0.12) / 0.42));
    const low = s.own ? -3.3 : 0.1;
    const layers = [];
    for (let k = STACK - 1; k >= 0; k--) {
      const scene = s.scenes[i - k];
      if (!scene) continue;
      const out = s.cards[k].clear();
      snap.card(s, out, scene, s.now, pulse, k > 0);
      const back = k === 0 ? 0 : k - 1 + clamp(enter); // lùi ra sau bao nhiêu bậc
      const side = scene.i % 2 ? 1 : -1;
      const rise = k === 0 ? (1 - enter) * -11 : 0;
      const a = axes(side * 0.09 + 0.13 * sway(t * 0.7, 2), -0.05 + 0.08 * sway(t * 0.6, 5) + (k === 0 ? (1 - enter) * 0.9 : 0), side * 0.018 + 0.012 * sway(t * 0.5, 7) + (k === 0 ? (1 - enter) * 0.12 * side : 0));
      const size = (1 + kick * 0.018 * heat) * (1 - back * 0.035);
      const lift = back * (0.62 + (highOf(s.scenes[i], t) - highOf(scene, t)) / 2); // thẻ sau luôn ló đầu lên trên thẻ trước
      const origin = [0.1 * sway(t * 0.6, 9) - side * back * 0.10, low + lift + rise + 0.12 * sway(t * 0.8, 3), -back * 2.0];
      if (back > STACK - 1.05) continue;
      layers.push({ batch: out, atlas: s.mono.texture, view: { vp: place2(vp, origin, scale3(a.right, size), scale3(a.up, size)), lens: FLAT_LENS, wave: 0 } });
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers };
  },

  backdrop(s, t, pulse, { image, dim }) {
    return { prog: s.prog, values: { u_time: t, u_kick: pulse.kick(t, 5), u_a: s.a, u_b: s.b, u_c: s.c, u_dim: dim, u_has: image ? 1 : 0, ...(image && { u_film: image.tex, u_fit: image.fit }) } };
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 9);
    const bung = pulse.bung(t);
    return { tone: 0, cut: 1.2, glow: 0.16, sat: 1.1, vig: 0.14, grain: 0.02, zoom: 1 + kick * 0.008 + Math.exp(-bung * 5) * 0.10, blur: Math.exp(-bung * 5) * 0.14, light: 1 + Math.exp(-bung * 7) * 0.25 };
  },
};
