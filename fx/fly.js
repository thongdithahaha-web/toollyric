// Kiểu "Bay xuyên code": máy quay lao trong đường hầm dựng bằng chính code của bài, mỗi câu là một biển đèn, chữ nện vào đúng lúc hát.

import { tokenize } from "../lyrics.js";
import { Batch, KIND } from "./gpu.js";
import { axes, add3, block, camera, clamp, dice, ease, light, mix, mix3, place, scale3, shotAt, spin, sway, vivid } from "./kit.js";

const STEP = 17; // khoảng cách giữa hai câu
const FOV = 1.05;
const WIDTH = 6;
const NOISE = Array.from("01{}[]<>/;=+*#$%&");

const BACK = `uniform vec2 u_size; uniform float u_time, u_kick, u_heat, u_frame, u_hasImage, u_dim; uniform vec2 u_aim, u_imageFit; uniform vec3 u_deep, u_mid, u_hot;
uniform sampler2D u_image;
void main() {
  vec2 p = v_uv - 0.5; p.x *= u_size.x / u_size.y; p -= u_aim;
  float r = length(p), a = atan(p.y, p.x);
  float rays = 0.0;
  for (int i = 1; i < 4; i++) { float f = float(i); rays += pow(0.5 + 0.5 * sin(a * (f * 3.0 + 2.0) + u_time * (0.23 * f) * (i == 2 ? -1.0 : 1.0) + f * 1.7), 5.0); }
  vec3 c = mix(u_deep, u_mid, exp(-r * 3.4));
  c += u_hot * exp(-r * 9.0) * (0.35 + 0.9 * u_kick * (0.4 + u_heat));
  c += u_hot * rays * exp(-r * 4.2) * (0.05 + 0.16 * u_heat + 0.22 * u_kick);
  if (u_hasImage > 0.5) {
    vec2 q = (v_uv - 0.5) * u_imageFit * (0.9 - 0.05 * u_kick) - u_aim * 0.12 + 0.5;
    vec3 im = texture(u_image, q).rgb;
    c = c * (0.35 + 0.65 * u_dim) + im * (1.0 - u_dim) * (0.58 + 0.34 * u_kick);
  }
  o = vec4(c, 1.0);
}`;

const HOP = 0.42; // mỗi chặng ngắn hơn thì mắt không kịp đọc

/** Cứ ba câu thì một câu không treo cả bảng mà rải dọc hầm, máy quay lao qua từng chữ. Nhạc bung cũng vào kiểu này. */
function dash(shot, pulse) {
  const bung = pulse.music.drops.some((d) => Math.abs(d - shot.at) < 0.6);
  if (shot.kind !== "line" || shot.words.length < 3 || (shot.n % 3 !== 2 && !bung)) return [shot];
  const stops = [];
  for (const w of shot.words) {
    const last = stops.at(-1);
    // Hát dồn thì gộp hai ba chữ vào một chặng.
    if (last && (w.t - last[0].t < HOP || shot.until - w.t < HOP) && last.length < 3) last.push(w);
    else stops.push([w]);
  }
  return stops.map((words, k) => ({
    ...shot, kind: "dash", words, at: k ? words[0].t - 0.16 : shot.at, until: stops[k + 1] ? stops[k + 1][0].t - 0.16 : shot.until,
  }));
}

export const fly = {
  id: "fly",
  name: "Bay 3D",
  tags: ["remix", "code"],
  reads: "code",
  pace: [2, 2],
  fonts: ['700 {}px "JetBrainsMono"'],

  setup({ gpu, fonts: [mono], shots: plan, theme, rows, seconds, pulse }) {
    const shots = plan.flatMap((shot) => dash(shot, pulse));
    const c = Object.fromEntries(["kw", "fn", "str", "cm", "par", "id", "br", "op", "cursor", "star"].map((k) => [k, light(theme[k])]));
    c.glow = theme.glow.split(",").map((v) => (Number(v) / 255) ** 2.2);
    const inks = [c.id, c.fn, c.kw, c.str, c.cm].map((x) => vivid(x));

    const scenes = shots.map((shot, i) => {
      const side = i % 2 ? 1 : -1;
      const alone = shot.kind === "beat" || shot.kind === "dash"; // một hai chữ đứng giữa hầm
      const wild = alone ? 1.35 : shot.kind === "title" ? 0.3 : 1;
      const a = axes(side * (0.16 + dice(i, 1) * 0.3) * wild, spin(i, 2) * 0.16 * wild, side * -(0.02 + dice(i, 3) * 0.09) * wild);
      const body = block(mono, shot.words.map((w) => ({ ...w })), { width: WIDTH, most: alone ? 4 : 2.35, tall: 8.6, gap: 0.42 });
      const long = Math.max(...body.words.map((w) => w.shape.glyphs.length));
      return {
        ...shot, i, a, body,
        at3: [side * (1.2 + dice(i, 4) * 1.8), spin(i, 5) * 1.7, -i * STEP],
        ink: shot.kind === "title" ? vivid(c.glow) : inks[i % inks.length],
        ink2: inks[(i + 1) % inks.length],
        close: shot.kind === "line" && body.words.length > 3 && dice(i, 7) < 0.6,
        hero: body.words.findLast((w) => w.shape.glyphs.length === long),
        way: alone ? "slam" : ["slam", "flip", "decode", "scatter", "swing"][Math.floor(dice(i, 6) * 5)],
        head: tokenize(shot.kind === "line" ? shot.line.head : ""), tail: tokenize(shot.kind === "line" ? shot.line.tail : ""),
      };
    });

    // Vách hầm: code của bài viết dọc theo đường bay. Chừa chỗ trống để không rối.
    const deep = Math.max(1, shots.length) * STEP + 70;
    const wall = new Batch(4096);
    const source = rows.map((r) => tokenize(r.code)).filter((x) => x.length);
    const faces = [
      { at: [-9.5, 0], right: [0, 0, -1], up: [0, 1, 0], across: [0, 1], half: 13 },
      { at: [9.5, 0], right: [0, 0, 1], up: [0, 1, 0], across: [0, 1], half: 13 },
      { at: [0, -13], right: [0, 0, -1], up: [-1, 0, 0], across: [1, 0], half: 9 },
      { at: [0, 13], right: [0, 0, -1], up: [1, 0, 0], across: [1, 0], half: 9 },
    ];
    faces.forEach((f, k) => {
      for (let lane = -f.half + 1; source.length && lane < f.half; lane += 1.9) {
        const size = 0.7 + dice(k, lane, 1) * 0.75;
        for (let z = 26 - dice(k, lane, 2) * 20, n = 0; z > -deep; n++) {
          const tokens = source[Math.floor(dice(k, lane, n, 3) * source.length)];
          const bright = 0.1 + 0.5 * dice(k, lane, n, 5) ** 3;
          const length = tokens.reduce((s, [txt]) => s + Array.from(txt).length, 0) * 0.6 * size;
          let along = 0;
          for (const [txt, kind] of tokens) {
            for (const { cell, x } of mono.shape(txt).glyphs) {
              const d = (along + x) * size;
              const pz = f.right[2] < 0 ? z - d : z - length + d;
              wall.glyph(cell, [f.at[0] + f.across[0] * lane, f.at[1] + f.across[1] * lane, pz], scale3(f.right, size), scale3(f.up, size), { color: scale3(c[kind] ?? c.op, bright * 1.5), alpha: 0.9 });
            }
            along += Array.from(txt).length * 0.6;
          }
          z -= length + 2 + dice(k, lane, n, 4) * 16;
        }
      }
    });
    // Cổng đèn và bụi sáng.
    for (let i = -1; i < shots.length + 3; i++) {
      const z = -i * STEP - STEP * 0.42;
      const ink = scale3(mix3(c.glow, inks[(i + 5) % inks.length], 0.5), 1.1);
      const tilt = axes(0, 0, spin(i, 21) * 0.12);
      wall.push([0, 0, z], tilt.right, tilt.up, { box: [-8.6, -12.4, 8.6, 12.4], color: ink, alpha: 0.85, kind: KIND.frame, line: 0.1 });
      wall.push([0, 0, z - 0.6], tilt.right, tilt.up, { box: [-8.2, -12, 8.2, 12], color: ink, alpha: 0.22, kind: KIND.frame, line: 0.03 });
    }
    for (let i = 0; i < deep * 2.2; i++) {
      const size = 0.05 + dice(i, 31) ** 3 * 0.24;
      wall.push([spin(i, 32) * 8.5, spin(i, 33) * 12, 20 - dice(i, 34) * deep], [1, 0, 0], [0, 1, 0], { box: [-size, -size, size, size], color: scale3(mix3(c.star, c.glow, dice(i, 35)), 2.2), alpha: 0.8, kind: KIND.dot, add: 1 });
    }

    const still = gpu.still(wall);
    return { c, scenes, seconds, still, free: still.free, backdrop: gpu.backdrop(BACK), live: new Batch(1024), mono };
  },

  /** Máy quay ở giây t: đứng trước câu đang hát rồi lao xuyên qua nó sang câu sau. */
  look(s, t, pulse, aspect) {
    const i = shotAt(s.scenes, t);
    const now = s.scenes[i];
    const next = s.scenes[i + 1];
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 7);
    const stand = (scene) => {
      const len = Math.max(0.5, scene.until - scene.at);
      const p = clamp((t - scene.at) / len, -0.3, 1.2);
      const near = (WIDTH / aspect / 2 / Math.tan(FOV / 2)) / 0.76;
      const wide = Math.max(near, scene.body.height / 2 / Math.tan(FOV / 2) / 0.72) * (1.12 - 0.16 * p);
      // Bám theo chữ đang hát, tới chữ cuối thì lùi ra cho thấy cả câu.
      const words = scene.body.words;
      const k = Math.max(0, words.findLastIndex((w) => w.t <= t + 0.12));
      const go = ease.inOut((t - words[k].t + 0.12) / 0.3);
      const spot = (w) => [(w.x + (w.shape.width * w.size) / 2) * 0.12, (w.y + 0.36 * w.size) * 0.8];
      const [from, to] = [spot(words[Math.max(0, k - 1)]), spot(words[k])];
      const whole = scene.close ? ease.inOut((t - words.at(-1).t - 0.1) / 0.5) : 1;
      const [x, y] = [mix(from[0], to[0], go) * (1 - whole), mix(mix(from[1], to[1], go), words[k].y * 0.12, whole)];
      const d = wide * mix(0.95, 1, whole) * (1 - 0.07 * kick * (0.35 + heat));
      const focus = place(scene.at3, scene.a, x, y);
      const orbit = scene.kind === "title" ? 3.4 : 1.5;
      const eye = place(focus, scene.a, sway(t, scene.i) * 0.5 + (p - 0.5) * orbit * (scene.i % 2 ? 1 : -1), sway(t + 9, scene.i) * 0.55, d);
      return { eye, focus, up: scene.a.up, d };
    };
    const a = stand(now);
    if (!next) return { ...a, fov: FOV, rush: 0, i };
    const gap = Math.min(0.46, (next.at - now.at) * 0.55);
    const u = ease.inOut((t - (next.at - gap * 0.78)) / gap);
    const rush = Math.sin(Math.PI * u);
    if (u <= 0) return { ...a, fov: FOV, rush: 0, i };
    const b = stand(next);
    const roll = (dice(next.i, 8) < 0.5 ? -1 : 1) * rush * (0.35 + 0.5 * heat);
    const up = mix3(a.up, b.up, u);
    return {
      eye: add3(mix3(a.eye, b.eye, u), [spin(next.i, 9) * rush * 1.6, spin(next.i, 10) * rush * 1.6, 0]),
      focus: mix3(a.focus, b.focus, ease.out(u * 1.15)),
      up: [up[0] + Math.sin(roll), up[1], up[2]], d: mix(a.d, b.d, u), fov: FOV + rush * 0.42, rush, i,
    };
  },

  slice(s, t, pulse, aspect) {
    const cam = this.look(s, t, pulse, aspect);
    const { live, mono, c } = s;
    live.clear();
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 7);
    const beat = pulse.beat(t);
    for (let i = Math.max(0, cam.i - 1); i <= Math.min(s.scenes.length - 1, cam.i + 1); i++) this.sign(s, s.scenes[i], t, kick, live, mono, c);
    const shake = (0.05 + 0.16 * heat) * kick * kick;
    const eye = add3(cam.eye, [Math.sin(t * 91) * shake, Math.cos(t * 77) * shake, 0]);
    return {
      view: {
        vp: camera(eye, cam.focus, cam.up, cam.fov - kick * 0.03, aspect),
        lens: [cam.d, 0.008 + cam.rush * 0.01, 0.026, beat.power * (1.5 + 5 * heat) * Math.exp(-beat.age * 1.6)],
        wave: beat.age * 62,
      },
      layers: [{ still: s.still, atlas: mono.texture }, { batch: live, atlas: mono.texture }],
    };
  },

  /** Một câu: khung code nhỏ phía trên, chữ to nện vào từng chữ, chữ chưa hát chỉ là nét dây. */
  sign(s, scene, t, kick, out, mono, c) {
    const { a, at3, body, ink, ink2 } = scene;
    const lead = 0.09;
    if (t < scene.at - 0.75) return;
    const gone = Math.max(0, t - scene.until + 0.12);
    if (gone > 0.7) return;
    const fade = 1 - ease.out(gone / 0.5);
    const born = ease.out((t - scene.at + 0.7) / 0.5);
    const beatOnly = scene.kind === "beat";
    let caret = null;

    for (const [k, w] of body.words.entries()) {
      const hit = t - w.t;
      const isHero = w === scene.hero && body.words.length > 1;
      const heatUp = Math.max(0, hit);
      const flare = hit >= -lead ? Math.exp(-heatUp * 6) : 0;
      // Chữ đang hát trắng rực, hát xong thì nguội về màu đèn; màu chuyển dần từ hàng trên xuống hàng dưới.
      const rest = isHero ? ink2 : mix3(ink, ink2, (w.row / Math.max(1, body.words.at(-1).row)) * 0.55);
      const tone = mix3(rest, c.cursor, Math.max(0.12, flare * 0.9));
      const pop = 1 + (hit > 0 ? 0.2 * Math.exp(-heatUp * 8) * Math.cos(heatUp * 24) : 0) + kick * 0.03;
      if (hit >= -lead) caret = { x: w.x + w.shape.width * w.size, y: w.y, size: w.size };
      for (const [j, g] of w.shape.glyphs.entries()) {
        const mid = [w.x + (g.x + g.cell.adv / 2) * w.size, w.y + 0.36 * w.size];
        const p = (hit + lead - j * 0.014) / 0.2;
        if (p <= 0) {
          if (beatOnly) continue;
          const o = place(at3, a, mid[0], mid[1]);
          this.letter(out, g.cell, o, a, w.size, 0, 0, 0, { color: scale3(ink, 0.9), alpha: 0.17 * born * fade, line: 0.016, soft: 0 });
          continue;
        }
        const e = scene.way === "slam" ? ease.out(p) : ease.back(p);
        const q = Math.max(0, 1 - e);
        let [x, y, z, rx, ry, rz, size, cell] = [mid[0], mid[1], 0, 0, 0, 0, w.size * pop, g.cell];
        if (scene.way === "slam") { z = q * 7; size *= 1 + q * 1.1; }
        else if (scene.way === "flip") { rx = q * 2.1; y -= q * 1.1 * w.size; z = q * 1.5; }
        else if (scene.way === "swing") { ry = q * 2.4; x -= q * 1.6; z = q * 2; }
        else if (scene.way === "scatter") { x += spin(scene.i, k, j, 1) * q * 5; y += spin(scene.i, k, j, 2) * q * 5; z = q * 5 * dice(scene.i, k, j, 3); rz = spin(scene.i, k, j, 4) * q * 3; }
        else {
          z = q * 1.2;
          if (hit < 0.1 + j * 0.02) cell = mono.get(NOISE[Math.floor(dice(scene.i, k, j, Math.floor(s.now * 30)) * NOISE.length)]);
        }
        if (gone) {
          // Máy quay lao xuyên qua: chữ dạt ra hai bên.
          const push = ease.out(gone / 0.7) * 3.2;
          x += (Math.sign(mid[0]) * 0.6 + spin(scene.i, k, j, 5)) * push;
          y += (Math.sign(mid[1]) * 0.6 + spin(scene.i, k, j, 6)) * push;
          z += spin(scene.i, k, j, 7) * push;
          rz += spin(scene.i, k, j, 8) * push * 0.5;
        }
        const o = place(at3, a, x, y, z);
        const bright = (isHero ? 1.7 : 1.05) * (1 + kick * 0.18) + flare * 1.9;
        this.letter(out, cell, o, a, size, rx, ry, rz, { color: scale3(tone, bright), alpha: clamp(p * 1.6) * fade, core: flare * 0.6, soft: q * 0.1, grow: 0.006 });
      }
      // Chữ vừa nện thì toé một vạch sáng và một vòng xung.
      if (hit > -0.02 && hit < 0.4 && (isHero || beatOnly || w.size > 1.5)) {
        const e = ease.out(hit / 0.4);
        const o = place(at3, a, w.x + (w.shape.width * w.size) / 2, w.y + 0.36 * w.size, -0.3);
        const r = 0.6 + e * (beatOnly ? 7 : 4.4);
        out.push(o, a.right, a.up, { box: [-r, -r, r, r], color: scale3(ink, 3 * (1 - e)), alpha: 0.8 * (1 - e), kind: KIND.ring, line: 0.05 + 0.25 * (1 - e), add: 1 });
        for (let n = 0; n < 12; n++) {
          const ang = dice(scene.i, k, n, 11) * Math.PI * 2;
          const far = e * (2 + dice(scene.i, k, n, 12) * 4.5);
          const dir = [Math.cos(ang), Math.sin(ang)];
          const at = place(o, a, dir[0] * far, dir[1] * far, dice(scene.i, k, n, 13) * 3 * e);
          const right = place([0, 0, 0], a, dir[0], dir[1]);
          const up = place([0, 0, 0], a, -dir[1], dir[0]);
          const len = 0.5 * (1 - e) + 0.05;
          out.push(at, right, up, { box: [-len, -0.022, len, 0.022], color: scale3(mix3(ink, [1, 1, 1], 0.4), 5 * (1 - e)), alpha: 1, kind: KIND.shard, add: 1 });
        }
      }
    }
    // Chữ "bật theo nhịp" có bóng nét dây chồng trên dưới.
    if (beatOnly) {
      for (const w of body.words) {
        const age = clamp((t - w.t) / 0.3);
        for (let n = 1; n <= 4; n++) for (const dir of [-1, 1]) {
          const y = w.y + dir * n * w.size * 1.22 * ease.out(age * 1.3 - n * 0.08);
          for (const g of w.shape.glyphs) this.letter(out, g.cell, place(at3, a, w.x + (g.x + g.cell.adv / 2) * w.size, y + 0.36 * w.size, -0.5 * n), a, w.size, 0, 0, 0, { color: scale3(ink, 1.3), alpha: (0.7 / n) * age * fade, line: 0.018 });
        }
      }
    }

    const typed = clamp((t - scene.at + 0.35) / 0.4);
    const top = body.height / 2 + 0.55;
    const small = 0.46;
    const write = (tokens, x, y, show) => {
      let left = Math.ceil(tokens.reduce((n, [txt]) => n + Array.from(txt).length, 0) * show);
      for (const [txt, kind] of tokens) {
        const { glyphs, width } = mono.shape(txt);
        for (const g of glyphs) if (left-- > 0) out.glyph(g.cell, place(at3, a, x + g.x * small, y), scale3(a.right, small), scale3(a.up, small), { color: scale3(c[kind] ?? c.op, 1.1), alpha: fade });
        x += width * small;
      }
    };
    write(scene.head, -WIDTH / 2, top, typed);
    if (scene.kind === "title") write([[(scene.sub || "").slice(0, 26), "fn"]], -WIDTH / 2, -top - 0.1, clamp((t - 0.5) / 0.8));
    const lastWord = body.words.at(-1);
    write(scene.tail, WIDTH / 2 - mono.shape(scene.tail.map(([x]) => x).join("")).width * small, -top + 0.05, clamp((t - lastWord.t - 0.1) / 0.15));
    if (caret && !beatOnly && (t - scene.at < 0.4 || Math.sin(t * 9) > -0.4)) {
      const o = place(at3, a, Math.min(WIDTH / 2 + 0.12, caret.x + 0.12 * caret.size), caret.y - 0.12 * caret.size);
      out.push(o, a.right, a.up, { box: [0, 0, 0.1 * caret.size + 0.04, caret.size * 0.98], color: scale3(c.cursor, 2.6 + kick), alpha: fade });
    }
  },

  /** Một chữ cái xoay quanh tâm của nó. */
  letter(out, cell, o, a, size, rx, ry, rz, q) {
    let { right, up } = a;
    if (rx || ry || rz) {
      const b = axes(ry, rx, rz);
      const turn = (v) => place([0, 0, 0], a, v[0], v[1], v[2]);
      [right, up] = [turn(b.right), turn(b.up)];
    }
    right = scale3(right, size);
    up = scale3(up, size);
    const w = cell.adv / 2;
    out.glyph(cell, [o[0] - right[0] * w - up[0] * 0.36, o[1] - right[1] * w - up[1] * 0.36, o[2] - right[2] * w - up[2] * 0.36], right, up, q);
  },

  /** Trong lúc cửa trập mở, hình trượt bao nhiêu phần khung hình: trượt nhiều thì phải gộp nhiều lát mới mịn. */
  slide(s, t, open, pulse, aspect) {
    const [a, b] = [this.look(s, t - open / 2, pulse, aspect), this.look(s, t + open / 2, pulse, aspect)];
    return (Math.hypot(...a.eye.map((v, i) => v - b.eye[i])) + Math.hypot(...a.focus.map((v, i) => v - b.focus[i])) * 0.5) / a.d + Math.abs(a.fov - b.fov)
      + (s.scenes[a.i].body.words.some((w) => t > w.t - 0.12 && t < w.t + 0.25) ? 0.09 : 0.04);
  },

  backdrop(s, t, pulse, { theme, image, dim, aspect }) {
    const cam = this.look(s, t, pulse, aspect);
    return {
      prog: s.backdrop,
      values: {
        u_time: t, u_kick: pulse.kick(t, 6), u_heat: pulse.heat(t), u_aim: [clamp(-cam.eye[0] * 0.02, -0.2, 0.2), clamp(-cam.eye[1] * 0.02, -0.2, 0.2)],
        u_deep: light(theme.bgBot, 1.2), u_mid: light(theme.bgTop, 1.5), u_hot: scale3(s.c.glow, 0.5),
        u_hasImage: image ? 1 : 0, u_dim: dim, ...(image && { u_image: image.tex, u_imageFit: image.fit }),
      },
    };
  },

  post(s, t, pulse, aspect) {
    const cam = this.look(s, t, pulse, aspect);
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 9);
    const beat = pulse.beat(t);
    const bung = pulse.bung(t);
    const hard = Math.exp(-bung * 2.4);
    const wild = clamp((heat - 0.45) * 2);
    return {
      blur: cam.rush * 0.55 + kick * kick * 0.16 * (0.3 + heat) + hard * 0.5,
      split: 0.05 + cam.rush * 0.45 + kick * kick * (0.12 + 0.5 * wild) + hard * 0.8,
      zoom: 1 + kick * 0.02 + hard * 0.08,
      rot: hard * 0.05 * Math.sin(t * 60) + (beat.bar % 2 ? 1 : -1) * kick * 0.012 * wild,
      glitch: beat.bar === 3 && wild > 0.5 && beat.age < 0.09 ? 0.55 : bung < 0.14 ? 0.8 : 0,
      seed: Math.floor(s.now * 30) % 211,
      flash: bung < 0.05 ? 0 : Math.exp(-(bung - 0.05) * 12) * 0.5, flashColor: mix3(s.c.glow, [1, 1, 1], 0.35),
      invert: bung < 0.05 ? 1 : 0,
      glow: 0.4 + kick * 0.14, light: 1.1 + (bung < 0.05 ? 0 : 3.5 * Math.exp(-(bung - 0.05) * 7)), grain: 0.055, vig: 0.62, barrel: 0, sat: 1.18,
    };
  },
};
