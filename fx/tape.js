// Kiểu "Băng từ lỗi": màn hình cũ cong, chữ to giải mã từ ký tự rác, ba màu lệch nhau theo trống, hình bị xé và nhiễu lúc đổi câu.

import { tokenize } from "../lyrics.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, block, clamp, dice, ease, flat, light, mix3, scale3, shape2, shotAt, spin, stamp, turn2, vivid } from "./kit.js";

const NOISE = Array.from("01{}[]<>/;=+*#$%&@!?");
const COLS = 17;

const BACK = `uniform vec2 u_size; uniform float u_time, u_kick, u_heat, u_frame, u_static, u_hasImage, u_dim; uniform vec2 u_imageFit; uniform vec3 u_deep, u_hot; uniform sampler2D u_image;
void main() {
  vec2 p = v_uv - 0.5;
  vec3 c = u_deep + u_hot * exp(-dot(p, p) * 7.0) * (0.10 + 0.22 * u_kick);
  float roll = fract(v_uv.y * 0.8 + u_time * 0.21);
  c += u_hot * 0.09 * smoothstep(0.9, 1.0, roll) ;
  if (u_hasImage > 0.5) {
    float row = floor(v_uv.y * 46.0);
    vec2 q = v_uv; q.x += (hash(vec2(row, floor(u_time * 12.0))) - 0.5) * 0.12 * u_kick * step(0.72, hash(vec2(row, floor(u_time * 9.0) + 4.0)));
    q = (q - 0.5) * u_imageFit * (0.95 - 0.05 * u_kick) + 0.5;
    vec3 im = vec3(texture(u_image, q + vec2(0.012 * (0.4 + u_kick), 0.0)).r, texture(u_image, q).g, texture(u_image, q - vec2(0.012 * (0.4 + u_kick), 0.0)).b);
    float l = dot(im, vec3(0.3, 0.6, 0.1));
    c += mix(u_hot * l * 1.6, im, 0.4) * (1.0 - u_dim) * 0.75;
  }
  float n = hash(floor(gl_FragCoord.xy / max(1.0, u_size.x / 360.0)) + u_frame * 13.0);
  float streak = step(0.985, hash(vec2(floor(v_uv.y * 240.0), u_frame))) * step(0.4, hash(vec2(floor(v_uv.x * 30.0), u_frame + 3.0)));
  c = mix(c, vec3(n * n) * 1.1, u_static) + streak * (0.06 + 0.5 * u_static);
  o = vec4(c, 1.0);
}`;

export const tape = {
  id: "tape",
  name: "Băng từ",
  tags: ["chill", "code"],
  reads: "code",
  pace: [2, 1],
  fonts: ['700 {}px "JetBrainsMono"'],

  setup({ gpu, fonts: [mono], shots, theme, title, seconds }) {
    const c = Object.fromEntries(["kw", "fn", "str", "cm", "par", "id", "br", "op", "cursor"].map((k) => [k, light(theme[k])]));
    const glow = vivid(theme.glow.split(",").map((v) => (Number(v) / 255) ** 2.2));
    const inks = [glow, vivid(c.fn), vivid(c.str), vivid(c.kw)];
    const scenes = shots.map((shot, i) => {
      const body = block(mono, shot.words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") })), { width: 7.6, most: 4.2, least: 1, tall: 11.5, gap: 0.45, lead: 1.22 });
      const long = Math.max(...body.words.map((w) => w.shape.glyphs.length));
      return {
        ...shot, i, body, ink: inks[i % inks.length], hero: body.words.findLast((w) => w.shape.glyphs.length === long),
        head: tokenize(shot.line?.head || (shot.kind === "title" ? "loading(" : "")), y: spin(i, 1) * 0.7,
      };
    });
    const letters = Array.from(new Set(Array.from(shots.map((x) => x.words.map((w) => w.text).join("")).join("").toLocaleUpperCase("vi")))).concat(NOISE).map((ch) => mono.get(ch)).filter((x) => !x.blank);
    return { c, glow, scenes, letters, seconds, mono, live: new Batch(2048), backdrop: gpu.backdrop(BACK), name: mono.shape((title || "").toLocaleUpperCase("vi").slice(0, 17)), rec: mono.shape("REC"), play: mono.shape("PLAY ►") };
  },

  slide(s, t) {
    const now = s.scenes[shotAt(s.scenes, t)];
    return now.body.words.some((w) => t > w.t - 0.1 && t < w.t + 0.14) ? 0.07 : 0.03;
  },

  slice(s, t, pulse) {
    const { live: out, mono, c } = s;
    out.clear();
    const kick = pulse.kick(t, 8);
    const heat = pulse.heat(t);
    const beat = pulse.beat(t);
    const scene = s.scenes[shotAt(s.scenes, t)];
    const { body, ink } = scene;
    const age = t - scene.at;

    // Mưa chữ phía sau, rơi nhanh hơn khi nhạc bốc.
    for (let x = 0; x < COLS; x++) {
      const speed = 3 + dice(x, 1) * 6;
      const long = 9 + Math.floor(dice(x, 2) * 9);
      const top = 9 - ((t * speed + dice(x, 3) * 40) % 30);
      for (let n = 0; n < long; n++) {
        const y = top + n * 0.72;
        const slot = Math.floor(y / 0.72);
        if (y > 8.6 || y < -8.6) continue;
        const cell = s.letters[Math.floor(dice(x, slot, Math.floor(s.now * 5 + dice(x, slot) * 9)) * s.letters.length)];
        const bright = n === 0 ? 0.55 : 0.26 * (1 - n / long) * (0.6 + heat * 0.6 + kick * 0.8);
        out.glyph(cell, [(x - COLS / 2 + 0.2) * 0.56, slot * 0.72, 0], [0.62, 0, 0], [0, 0.62, 0], { color: scale3(n ? s.glow : c.cursor, bright), alpha: n ? 0.8 : 0.9, add: 1 });
      }
    }

    // Ba lớp đỏ, lục, lam cộng vào nhau; trống nện thì tách ra.
    const wide = 0.02 + kick * (0.1 + 0.22 * heat) + 0.35 * Math.exp(-age * 14) + 0.8 * Math.exp(-pulse.bung(t) * 4);
    const wobble = [Math.sin(t * 13) * 0.02, Math.cos(t * 11) * 0.02];
    const said = body.words.findLastIndex((w) => t >= w.t - 0.02);
    for (const [k, w] of body.words.entries()) {
      const hit = t - w.t;
      const [cx, cy] = [w.x + (w.shape.width * w.size) / 2, w.y + scene.y + 0.35 * w.size];
      if (hit < -0.1) {
        if (scene.kind !== "beat") stamp(out, w.shape, turn2(w.size, w.size, 0, cx, cy), { color: scale3(ink, 0.6), alpha: 0.18 * clamp(age * 5 + 1), line: 0.02 });
        continue;
      }
      const e = ease.out((hit + 0.1) / 0.16);
      const flare = Math.exp(-Math.max(0, hit) * 7);
      const size = w.size * (1 + (1 - e) * 0.6 + kick * 0.05);
      const isHero = w === scene.hero && body.words.length > 1;
      const base = isHero ? mix3(ink, [1, 1, 1], 0.05) : mix3(ink, c.cursor, 0.6);
      const color = mix3(base, [1.3, 1.3, 1.3], flare);
      const tick = Math.floor(s.now * 15);
      const jerk = dice(scene.i, k, tick) < 0.012 + 0.22 * kick * heat ? spin(scene.i, k, tick, 3) * 0.45 : 0;
      if (k === said && hit < 0.12) shape2(out, turn2(1, 1, 0, cx, cy), (w.shape.width * w.size + 0.3) * clamp(hit / 0.05 + 0.3), w.size * 1.02, { color: scale3(ink, 0.5), alpha: 0.8 - hit * 6 });
      for (const [ch, off] of [[0, -1], [1, 0], [2, 1]]) {
        const rgb = [0, 0, 0];
        rgb[ch] = color[ch] * (1.05 + kick * 0.3 + flare * 1.2);
        stamp(out, w.shape, turn2(size, size, 0, cx + jerk + off * wide * w.size * 0.4 + wobble[0] * off, cy + off * wobble[1]), { color: rgb, add: 1, alpha: e }, (j, g) => {
          const raw = hit < 0.02 + j * 0.022;
          const slip = dice(scene.i, k, j, tick) < 0.02 * heat + (raw ? 0.2 : 0) ? spin(j, tick) * 0.12 : 0;
          return { cell: raw ? s.letters[Math.floor(dice(scene.i, k, j, Math.floor(s.now * 30)) * s.letters.length)] : g.cell, y: slip };
        });
      }
    }
    if (said >= 0 && scene.kind !== "beat") {
      const w = body.words[said];
      if (Math.sin(t * 11) > -0.3) shape2(out, turn2(1, 1, 0, Math.min(4, w.x + w.shape.width * w.size + 0.34 * w.size), w.y + scene.y + 0.34 * w.size), 0.44 * w.size, 0.86 * w.size, { color: scale3(ink, 1.6) });
    }

    let x = -3.8;
    for (const [txt, kind] of scene.head) {
      const shape = mono.shape(txt);
      stamp(out, shape, turn2(0.5, 0.5, 0, x + (shape.width * 0.5) / 2, body.height / 2 + scene.y + 0.75), { color: scale3(c[kind] ?? c.op, 1.1) });
      x += shape.width * 0.5;
    }

    // Chữ của máy quay: REC, giờ chạy, cột âm thanh.
    const ui = scale3(c.cursor, 0.95);
    const text = (shape, size, px, py, side = -1, color = ui) => stamp(out, shape, turn2(size, size, 0, px - (side * shape.width * size) / 2, py), { color });
    text(s.rec, 0.46, -3.15, 7.1);
    if (Math.floor(t * 2) % 2 === 0) shape2(out, turn2(1, 1, 0, -3.5, 7.1), 0.62, 0.62, { color: [2.2, 0.05, 0.08], kind: KIND.ring, line: 0.31 });
    const two = (n) => String(Math.floor(n)).padStart(2, "0");
    text(mono.shape(`${two(t / 60)}:${two(t % 60)}:${two((t % 1) * 30)}`), 0.46, 3.7, 7.1, 1);
    text(s.name, 0.4, -3.7, -7.15);
    for (let n = 0; n < 10; n++) {
      const level = clamp((0.25 + 0.75 * dice(n, beat.i, 5)) * (0.25 + 0.75 * heat) * (0.35 + 0.65 * Math.exp(-beat.age * 5)) + 0.06);
      shape2(out, turn2(1, 1, 0, 3.6 - (9 - n) * 0.17, -7.3 + level * 0.5), 0.11, level, { color: n > 7 ? ink : ui });
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: mono.texture }] };
  },

  backdrop(s, t, pulse, { theme, image, dim }) {
    const scene = s.scenes[shotAt(s.scenes, t)];
    const cut = scene.i ? clamp(1 - Math.abs(t - scene.at) / 0.07) : clamp(1 - t / 0.25);
    return {
      prog: s.backdrop,
      values: {
        u_time: t, u_kick: pulse.kick(t, 6), u_heat: pulse.heat(t), u_static: Math.max(cut * 0.75, Math.exp(-pulse.bung(t) * 6) * 0.9), u_deep: light(theme.bgMid, 0.8), u_hot: s.glow, u_dim: dim,
        u_hasImage: image ? 1 : 0, ...(image && { u_image: image.tex, u_imageFit: image.fit }),
      },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 9);
    const beat = pulse.beat(t);
    const bung = pulse.bung(t);
    const scene = s.scenes[shotAt(s.scenes, t)];
    const cut = scene.i ? Math.exp(-Math.max(0, t - scene.at) * 13) : 0;
    return {
      barrel: 0.13, scan: 0.5, grain: 0.07, vig: 0.7, glow: 0.42 + kick * 0.25, light: 1.35 + Math.exp(-bung * 7) * 1.5, sat: 1.15, cut: 0.6,
      split: 0.12 + kick * kick * 0.35 * (0.4 + heat) + cut * 0.6, blur: kick * kick * 0.06 + Math.exp(-bung * 4) * 0.3,
      tear: 0.06 + cut * 0.9 + kick * kick * 0.35 * heat + Math.exp(-bung * 3),
      glitch: Math.max(cut > 0.35 ? 0.8 : 0, kick > 0.62 && heat > 0.6 && beat.bar % 2 === 1 ? 0.42 : 0), seed: Math.floor(t * 24) % 211,
      zoom: 1.03 + kick * 0.035 + Math.exp(-bung * 4) * 0.25, invert: bung < 0.05 ? 1 : 0,
    };
  },
};
