// Kiểu "Nện nhịp": áp phích phẳng, chữ khổng lồ kéo giãn kín khung, đổi màu nền và đổi bố cục liên tục theo trống.

import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, deepen, dice, ease, fillRows, flat, join2, light, mix, mix3, scale3, shape2, shotAt, spin, stamp, turn2, vivid } from "./kit.js";

const [W, H] = [9, 16];
const LAYOUTS = ["stack", "solo", "tile", "tape", "stack", "solo"];
const CUT = 0.2; // đổi cảnh trong chừng này giây

const BACK = `uniform float u_kick, u_hasImage; uniform vec2 u_imageFit; uniform vec3 u_ink, u_paper; uniform sampler2D u_image;
void main() {
  vec3 c = u_paper;
  if (u_hasImage > 0.5) {
    vec3 im = texture(u_image, (v_uv - 0.5) * u_imageFit * (0.92 - 0.08 * u_kick) + 0.5).rgb;
    float l = pow(dot(im, vec3(0.3, 0.6, 0.1)), 0.6);
    vec2 g = fract(gl_FragCoord.xy / 7.0) - 0.5;
    l = mix(l, step(length(g) * 1.25, l), 0.35);
    c = mix(u_ink, u_paper, l);
  }
  o = vec4(c, 1.0);
}`;

export const poster = {
  id: "poster",
  name: "Nện nhịp",
  tags: ["remix"],
  pace: [2, 1],
  fonts: ['900 {}px "Phudu", "JetBrainsMono"', '700 {}px "JetBrainsMono"'],

  setup({ gpu, fonts: [big, mono], shots, theme, pulse }) {
    const p = Object.fromEntries(["id", "fn", "kw", "str", "cm"].map((k) => [k, vivid(light(theme[k]), 2.1)]));
    const dark = light(theme.bgBot, 1.4);
    const white = light("#fffaf4");
    const flat3 = (c) => deepen(c, 0.30); // giấy màu vừa đủ sậm để cả chữ đen lẫn chữ trắng đều nổi
    // Nền, chữ, chữ nhấn: luôn một bên sáng một bên tối cho dễ đọc.
    const looks = [
      [dark, p.id, white], [flat3(p.id), dark, white, p.id], [flat3(p.fn), dark, white, p.fn], [dark, white, p.fn], [p.str, dark, deepen(p.kw.map((v) => v * 0.55), 0.11)], [white, dark, flat3(p.id)], [flat3(p.kw), dark, white, p.kw], [dark, p.str, p.id],
    ];
    let last = -1;
    const scenes = shots.map((shot, i) => {
      let k = Math.floor(dice(i, 1) * looks.length);
      if (k === last || looks[k][0] === looks[Math.max(0, last)][0]) k = (k + 1 + Math.floor(dice(i, 2) * 3)) % looks.length;
      last = k;
      const few = shot.words.length < 3;
      const layout = shot.kind === "beat" ? (i % 2 ? "tile" : "solo") : shot.kind === "title" ? "stack" : few || pulse.music.drops.some((d) => Math.abs(d - shot.at) < 0.5) ? "solo" : LAYOUTS[Math.floor(dice(i, 3) * LAYOUTS.length)];
      const words = layout === "stack" ? fillRows(big, shot.words, 7.7, 12.6) : layout === "tape" ? fillRows(big, shot.words, 7.8, 9.2)
        : shot.words.flatMap((w) => fillRows(big, [w], 8, 8.4));
      const long = Math.max(...words.map((w) => w.shape.glyphs.length));
      return {
        ...shot, i, layout, words, look: looks[k], hero: words.findLast((w) => w.shape.glyphs.length === long),
        way: Math.floor(dice(i, 4) * 4), prop: Math.floor(dice(i, 5) * 4), tilt: spin(i, 6) * 0.05,
        head: mono.shape((shot.line?.head || (shot.kind === "title" ? "play(" : "drop(")).slice(0, 26)),
        no: mono.shape(String(shot.line ? shot.line.row + 1 : i + 1).padStart(3, "0")),
        ticker: big.shape(`${shot.words.map((w) => w.text).join(" ")}  `.toLocaleUpperCase("vi").repeat(6).slice(0, 90)),
        sub: mono.shape((shot.sub || "").toUpperCase().slice(0, 24)),
      };
    });
    return { scenes, live: new Batch(1024), backdrop: gpu.backdrop(BACK), big, mono, arrows: mono.shape(">>>>>>>>"), dark };
  },

  busy(s, t) {
    const i = shotAt(s.scenes, t);
    const now = s.scenes[i];
    return t - now.at < CUT || now.words.some((w) => t > w.t - 0.1 && t < w.t + 0.16);
  },
  slide(s, t) { return this.busy(s, t) ? 0.12 : 0.03; },

  slice(s, t, pulse) {
    const { live, scenes } = s;
    live.clear();
    const small = (s.small ??= new Batch(256)).clear();
    const i = shotAt(scenes, t);
    const now = scenes[i];
    const age = t - now.at;
    const beat = pulse.beat(t);
    const heat = pulse.heat(t);
    // Đoạn nhạc êm không có trống thì vẫn nhún theo phách.
    const kick = Math.max(pulse.kick(t, 9), 0.5 * (1 - heat) * Math.exp(-beat.age * 8) * ease.out(beat.age / 0.05));
    const pump = turn2(1 + kick * (0.03 + 0.05 * heat), 1 + kick * (0.03 + 0.05 * heat), (beat.bar % 2 ? 1 : -1) * kick * 0.022 * heat);
    const u = ease.out(age / CUT);
    // Cảnh mới trượt vào đè lên cảnh cũ, cảnh cũ bị đẩy đi.
    const dir = [[0, -1], [1, 0], [0, 1], [-1, 0]][now.way];
    if (i > 0 && age < CUT) this.sheet(s, scenes[i - 1], t, pulse, join2(turn2(1 + u * 0.2, 1 + u * 0.2, 0, dir[0] * W * -0.35 * u, dir[1] * H * -0.35 * u), pump), live, small, true);
    const zoomIn = now.i % 3 === 0 && i > 0;
    const enter = i === 0 ? turn2(1, 1) : zoomIn ? turn2(mix(0.02, 1, u), mix(0.02, 1, u), (1 - u) * 1.2) : turn2(1, 1, 0, dir[0] * W * 1.15 * (1 - u), dir[1] * H * 1.15 * (1 - u));
    this.sheet(s, now, t, pulse, join2(enter, pump), live, small, false);
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: live, atlas: s.big.texture }, { batch: small, atlas: s.mono.texture }],
    };
  },

  sheet(s, scene, t, pulse, m, out, small, old) {
    const { look: [paper, ink, hot, bright = paper], words } = scene;
    const beat = pulse.beat(s.now);
    const heat = pulse.heat(s.now);
    const age = t - scene.at;
    const at = (n) => join2(m, n);
    // Khi nhạc bốc, cứ phách chẵn là nền và chữ đổi vai cho nhau.
    const bare = s.picture && scene.i % 2 === 0; // chừa nền cho ảnh của khách
    const swap = !bare && heat > 0.72 && beat.bar % 2 === 1 && scene.layout !== "tape" && !old;
    const [bg, fg] = swap ? [ink, bright] : [paper, ink];
    if (!bare) shape2(out, m, W * 1.35, H * 1.35, { color: bg, kind: KIND.box });

    // Hình trang trí quay từng nấc theo phách.
    const live = pulse.beat(t);
    const notch = live.i + ease.back(live.age / 0.18);
    const faint = mix3(bg, fg, 0.16);
    if (scene.prop === 0) {
      for (let n = 0; n < 18; n++) {
        const ang = (n / 18) * Math.PI * 2 + notch * 0.174;
        shape2(out, at(turn2(1, 1, ang, Math.cos(ang) * 9, Math.sin(ang) * 9)), 16, 0.9, { color: faint });
      }
    } else if (scene.prop === 1) {
      for (let n = 0; n < 5; n++) {
        const r = 2 + ((n + (live.i + live.phase) * 0.5) % 5) * 3;
        shape2(out, m, r * 2, r * 2, { color: faint, kind: KIND.ring, line: 0.5 });
      }
    } else if (scene.prop === 2) {
      for (let y = 0; y < 9; y++) for (let x = 0; x < 6; x++) if ((x + y + beat.i) % 2) shape2(out, at(turn2(1, 1, 0, (x - 2.5) * 1.9, (y - 4) * 1.9)), 1.9, 1.9, { color: mix3(bg, fg, 0.09) });
    } else {
      for (let y = 0; y < 13; y++) for (let x = 0; x < 8; x++) {
        const r = 0.16 + 0.42 * (0.5 + 0.5 * Math.sin(x * 0.9 + y * 0.7 - (live.i + live.phase) * 1.57));
        shape2(out, at(turn2(1, 1, 0, (x - 3.5) * 1.35, (y - 6) * 1.35)), r * 2, r * 2, { color: faint, kind: KIND.ring, line: r });
      }
    }

    if (scene.layout === "tape") {
      // Băng chữ chạy chéo khung.
      for (const [k, y] of [6.3, -6.3].entries()) {
        const tilt = turn2(1, 1, k ? 0.13 : -0.1, 0, y);
        shape2(out, at(tilt), W * 1.7, 1.75, { color: k ? hot : fg });
        const run = ((t * 3.1 + (k ? 3 : 0)) % 12) * (k ? 1 : -1);
        stamp(out, scene.ticker, at(join2(tilt, turn2(1.35, 1.55, 0, run, 0))), { color: k ? s.dark : bg });
      }
    }

    const said = words.findLastIndex((w) => t >= w.t - 0.03);
    // Thẻ tên bài: chữ nhấn chuyền tay nhau theo phách.
    const star = scene.kind === "title" ? words[Math.max(0, beat.i) % words.length] : scene.hero;
    if (scene.layout === "stack" || scene.layout === "tape") {
      for (const [k, w] of words.entries()) {
        const hit = t - w.t;
        if (hit < -0.07) continue;
        const p = clamp((hit + 0.07) / 0.13);
        const e = ease.out(p);
        const bounce = hit > 0 ? 0.09 * Math.exp(-hit * 11) * Math.cos(hit * 30) : 0;
        const grow = mix(2.6, 1, e) + bounce;
        const place = join2(turn2(1, 1, scene.layout === "tape" ? 0 : scene.tilt), turn2(w.sx * grow, w.sy * grow, (1 - e) * spin(scene.i, k, 7) * 0.5, w.cx, w.cy));
        const fresh = k === said && scene.kind !== "title" && hit < 0.24;
        if (fresh) shape2(out, at(join2(turn2(1, 1, scene.layout === "tape" ? 0 : scene.tilt), turn2(1, 1, 0, w.cx, w.cy))), (w.wide + 0.35) * ease.out(hit / 0.08 + 0.4), w.high * 0.97, { color: fg });
        stamp(out, w.shape, at(place), { color: fresh ? bg : w === star && words.length > 1 ? (swap ? fg : hot) : fg, alpha: clamp(p * 2), soft: (1 - e) * 0.05 });
      }
    } else {
      const w = words[Math.max(0, said)];
      const hit = t - w.t;
      const e = ease.out((hit + 0.07) / 0.14);
      const bounce = hit > 0 ? 0.07 * Math.exp(-hit * 10) * Math.cos(hit * 30) : 0;
      const grow = mix(1.9, 1, e) + bounce;
      if (scene.layout === "tile") {
        // Cùng một chữ xếp kín khung, hàng chẵn hàng lẻ trôi ngược nhau.
        const rows = 7;
        const sy = 2.45;
        const sx = clamp(8.4 / w.shape.width, 1.6, 4.4);
        for (let r = 0; r < rows; r++) {
          const mid = r === (rows - 1) / 2;
          const span = (w.shape.width + 0.3) * sx;
          const run = mid ? 0 : ((t * 1.3) % span) * (r % 2 ? 1 : -1);
          const show = clamp((hit + 0.07) / 0.05 - Math.abs(r - 3) * 0.7);
          for (let n = -2; n <= 2; n++) {
            if (mid && n) continue;
            const big = mid ? grow * 1.04 : 1;
            stamp(out, w.shape, at(turn2(sx * big, sy * big, 0, n * span + run, (r - 3) * -2.35)), mid ? { color: hot } : { color: fg, line: 0.022, alpha: show });
          }
        }
      } else {
        const prev = words[said - 1];
        if (prev && hit < 0.16) {
          const go = ease.out((hit + 0.05) / 0.18);
          stamp(out, prev.shape, at(turn2(prev.sx, prev.sy, 0, 0, prev.cy + go * 13)), { color: fg, alpha: 1 - go });
        }
        const from = turn2(w.sx * grow, w.sy * grow, (1 - e) * spin(scene.i, said, 8) * 0.35, 0, w.cy);
        // Bóng nét dây lùi dần phía sau.
        for (let n = 5; n > 0; n--) {
          const k = 1 + n * 0.12 * ease.out(hit / 0.3) + n * 0.02 * pulse.kick(t, 6);
          stamp(out, w.shape, at(join2(turn2(k, k), from)), { color: mix3(bg, fg, 0.6 - n * 0.09), line: 0.014 });
        }
        stamp(out, w.shape, at(from), { color: said % 2 ? hot : fg, soft: (1 - e) * 0.04 });
      }
    }

    // Chi tiết nhỏ ở bốn góc như tờ áp phích in.
    if (!old && scene.layout !== "tape") {
      const tag = mix3(bg, fg, 0.85);
      const corner = (shape, size, x, y, side) => stamp(small, shape, at(turn2(size, size, 0, x - side * (shape.width * size) / 2, y)), { color: tag });
      corner(scene.head, 0.36, -4.1, 7.3, -1);
      corner(scene.no, 0.36, 4.1, 7.3, 1);
      if (scene.kind === "title") corner(scene.sub, 0.4, -4.1, -7.2, -1);
      else corner(s.arrows, 0.36, -4.1, -7.2, -1);
      shape2(small, at(turn2(1, 1, 0, 4.1 - 1.1, -7.2)), 2.2, 0.09, { color: mix3(bg, fg, 0.3) });
      const run = clamp(age / Math.max(0.2, scene.until - scene.at));
      shape2(small, at(turn2(1, 1, 0, 4.1 - 2.2 + 1.1 * run, -7.2)), 2.2 * run, 0.16, { color: tag });
    }
  },

  backdrop(s, t, pulse, { image }) {
    const scene = s.scenes[shotAt(s.scenes, t)];
    s.picture = Boolean(image);
    const [paper, ink] = scene.look;
    const sum = (c) => c[0] + c[1] + c[2];
    const [deep, pale] = sum(paper) < sum(ink) ? [paper, ink] : [ink, paper];
    return {
      prog: s.backdrop,
      values: {
        u_kick: pulse.kick(t, 7), u_ink: sum(paper) < sum(ink) ? scale3(deep, 0.6) : mix3(deep, pale, 0.42), u_paper: image && sum(paper) < sum(ink) ? mix3(deep, pale, 0.4) : paper,
        u_hasImage: image ? 1 : 0, ...(image && { u_image: image.tex, u_imageFit: image.fit }),
      },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 11);
    const beat = pulse.beat(t);
    const bung = pulse.bung(t);
    const now = s.scenes[shotAt(s.scenes, t)];
    const cut = now.i ? Math.exp(-Math.max(0, t - now.at) * 16) : 0;
    const beatLen = 60 / (pulse.music.bpm || 120);
    const split4 = bung < beatLen ? (bung < beatLen / 2 ? 3 : 2) : heat > 0.85 && beat.bar === 3 && Math.floor(beat.i / 4) % 4 === 3 && beat.phase > 0.5 ? 2 : 1;
    return {
      cut: 1.6, glow: 0.12, tone: 0, light: 1, sat: 1.06, vig: 0.16, grain: 0.075,
      mirror: split4,
      blur: cut * 0.1 + Math.exp(-bung * 3) * 0.3, split: 0.02 + kick * kick * (0.1 + 0.3 * heat) + cut * 0.18 + Math.exp(-bung * 3) * 0.5,
      zoom: 1 + Math.exp(-bung * 4) * 0.2, rot: Math.exp(-bung * 3) * 0.06 * Math.sin(t * 50),
      glitch: heat > 0.7 && beat.bar === 3 && beat.age < 0.07 ? 0.4 : 0, seed: Math.floor(t * 30) % 211,
      invert: bung < 0.06 ? 1 : 0,
    };
  },
};
