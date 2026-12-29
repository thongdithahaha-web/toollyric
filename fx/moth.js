// Mẫu "Đàn bướm": đàn bướm phát sáng bay quanh ảnh, vài con đậu trên khung đập cánh theo nhịp, nhạc bung thì cả đàn ùa ra.

import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, mix, mix3, scale3, shape2, spin, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, embers, photoLayers, punch, shared, shove, writeCaption } from "./mv.js";
import { createStickers } from "./stickers.js";

const REEL = ["trang", "troi", "bien", "phuong"];
const [W, H, MID] = [4.5, 6.3, 2.0];
const [PERCH, FLOCK] = [12, 30];

const BACK = `${HEAD}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0), m = p - vec2(0.0, ${MID.toFixed(2)});
  // Rừng đêm trong sương: ánh trăng xiên qua, thân cây mờ dần về xa
  vec3 c = mix(u_deep * 0.16, u_deep * 0.55 + u_cool * 0.05, exp(-length(m * vec2(0.8, 0.55)) * 0.32));
  float ray = vnoise(vec2((p.x + p.y * 0.42) * 1.3 + u_time * 0.05, 2.0)) * vnoise(vec2((p.x + p.y * 0.42) * 3.1 - u_time * 0.04, 6.0));
  c += mix(u_cool, vec3(1.0), 0.2) * ray * 0.16 * smoothstep(-8.0, 6.0, p.y) * (0.8 + 0.6 * u_kick);
  for (float k = 0.0; k < 3.0; k++) {
    float x = p.x * (1.3 - 0.3 * k) + 3.7 * k + 0.12 * vnoise(vec2(p.y * 0.5, k)) , n = floor(x), f = abs(fract(x) - 0.5 - 0.3 * (hash(vec2(n, k)) - 0.5));
    float trunk = smoothstep(0.02, -0.02, f - mix(0.05, 0.13, hash(vec2(n, k + 5.0))) * (1.0 + 0.05 * (-p.y)) ) * step(0.35, hash(vec2(n, k + 2.0)));
    c = mix(c, u_deep * mix(0.28, 0.07, k / 2.0), trunk * mix(0.55, 0.92, k / 2.0));
  }
  float fog = fbm(vec2(p.x * 0.35 + u_time * 0.05, p.y * 0.6)); c += mix(u_cool, u_hot, 0.5) * 0.17 * smoothstep(0.35, 0.8, fog) * smoothstep(1.0, -7.0, p.y);
  float d = slab(m, vec2(${(W / 2).toFixed(2)}, ${(H / 2).toFixed(2)}), ${(W / 2).toFixed(2)});
  c += mix(u_hot, u_cool, 0.5 + 0.4 * sin(atan(m.y, m.x) + u_time * 0.4)) * exp(-max(d, 0.0) * 1.3) * (0.16 + 0.42 * u_kick);
  // Cỏ dưới chân
  for (float k = 0.0; k < 2.0; k++) { float x = p.x * (5.0 - k * 1.6), n = floor(x), tall = -7.0 + 0.4 * k * -1.0 + 1.5 * hash(vec2(n, 9.0 + k)); float bend = 0.25 * sin(u_time + n) * (p.y + 8.0) * 0.3; float g = abs(fract(x + bend) - 0.5) * 2.0; c = mix(c, u_deep * 0.05, step(g, clamp((tall - p.y) * 0.9, 0.0, 1.0))); }
  o = vec4(c, 1.0);
}`;

export const moth = {
  id: "moth",
  name: "Đàn bướm",
  tags: ["quiet", "chill", "teen", "photo"],
  pace: [8, 4],
  fonts: ['700 italic {}px "Cormorant Garamond", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return {
      ...basics(song), bold, back: gpu.backdrop(BACK), stickers: createStickers(gpu, ["wing"]), say: createCaption(bold, song, { width: 7.7, size: 1.25, gap: 0.25, lead: 1.1, most: 3, tall: 3.7 }),
      rim: new Batch(32), far: new Batch(256), near: new Batch(256), dust: new Batch(256), text: new Batch(512),
    };
  },

  slide: (s, t, open, pulse) => 0.012 + shove(t, open, pulse),

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 7);
    const white = [1, 1, 1];
    const [rim, far, near, dust, text] = [s.rim, s.far, s.near, s.dust, s.text].map((b) => b.clear());
    const open = mix(0.75, 1, ease.back((t - s.from) / 0.9));
    const grow = open * (1 + kick * 0.03);
    const [w, h] = [W * grow, H * grow];
    const gone = Math.exp(-pulse.bung(t) * 0.9);
    const cell = s.stickers.cells.wing;
    /** Một con bướm: `flap` 0 là xoè hết, 1 là khép. */
    const fly = (out, x, y, size, tilt, flap, ink, alpha) => {
      const shut = mix(1, 0.12, flap);
      shape2(dust, turn2(1, 1, 0, x, y), size * 3, size * 3, { color: scale3(ink, 0.9), alpha: alpha * 0.32, kind: KIND.dot });
      for (const side of [-1, 1]) {
        const [c, d] = [Math.cos(tilt), Math.sin(tilt)];
        const half = size * 0.5;
        const m = [side * c * shut, side * d * shut, -d, c, x + side * c * shut * half * 0.96, y + side * d * shut * half * 0.96];
        out.sticker(m, size, size, cell, { color: scale3(ink, 1.5 - 0.5 * flap), alpha });
      }
      shape2(out, turn2(1, 1, tilt, x, y), size * 0.09, size * 0.62, { color: [0.01, 0.01, 0.015], alpha, line: size * 0.045 });
    };
    const inks = [mix3(s.cool, white, 0.22), mix3(s.hot, white, 0.18), mix3(s.gold, white, 0.1), mix3(s.cool, s.hot, 0.5)];
    // Đậu quanh khung, đập cánh một cái mỗi phách
    const beat = pulse.beat(t);
    for (let k = 0; k < PERCH; k++) {
      const a = (k / PERCH) * 6.283 + spin(k, 1) * 0.2;
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      const [rx, ry] = [w / 2 + 0.05, h / 2 - w / 2];
      const [x, y] = [ca * rx, MID + sa * rx + Math.sign(sa) * ry * Math.min(1, Math.abs(sa) * 2.2)];
      const away = gone * mix(1.5, 4, dice(k, 3));
      const flap = clamp(Math.exp(-((beat.age - 0.02 * (k % 4)) ** 2) * 160) * 0.9 + 0.12 + 0.1 * Math.sin(t * 2 + k));
      fly(near, x + ca * away, y + sa * away + 0.4 * gone * Math.sin(t * 9 + k), mix(0.62, 1.05, dice(k, 2)), a - 1.571 + spin(k, 4) * 0.5 + 0.1 * sway(t, k), gone > 0.15 ? 0.5 + 0.5 * Math.sin(t * 22 + k) : flap, inks[k % 4], 1);
    }
    for (let k = 0; k < FLOCK; k++) {
      const speed = mix(0.25, 0.6, dice(k, 11));
      const a = dice(k, 12) * 6.283 + t * speed * (k % 2 ? 1 : -1);
      const ring = mix(3.0, 5.4, dice(k, 13)) + 0.7 * sway(t * 1.4, k) + gone * 2.5;
      const [x, y] = [Math.cos(a) * ring * 0.86 + 0.3 * sway(t * 3, k + 50), MID - 0.6 + Math.sin(a) * ring * 1.35 + 0.35 * sway(t * 2.6, k + 90)];
      const front = k % 3 === 0;
      const calm = y < -2.6 && y > -6 && Math.abs(x) < 4 ? 0.22 : 1; // qua chỗ lời hát thì mờ đi
      const size = front ? mix(0.7, 1.25, dice(k, 14)) : mix(0.28, 0.6, dice(k, 14));
      fly(front && Math.abs(x) > 2.4 ? near : far, x, y, size, a + (k % 2 ? 0 : Math.PI) + 0.4 * sway(t * 2, k), 0.5 + 0.5 * Math.sin(t * mix(11, 17, dice(k, 15)) + k * 2), inks[(k * 3) % 4], (front ? 1 : 0.75) * calm);
    }
    embers(dust, t, { count: 46, color: s.cool, tint: s.gold, size: 0.8, speed: 0.6, glow: 1.5 });
    const m = turn2(1, 1, 0.012 * sway(t, 5), 0, MID);
    rim.push([0, MID, 0], [1, 0, 0], [0, 1, 0], { box: [-w / 2 - 0.1, -h / 2 - 0.1, w / 2 + 0.1, h / 2 + 0.1], color: scale3(mix3(s.gold, white, 0.4), 1.05 + kick * 0.9), line: w / 2 + 0.1 });
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -4.15), { color: white, hot: scale3(mix3(s.cool, white, 0.35), 1.25), shades: [{ color: [0, 0, 0], alpha: 0.65, soft: 0.13, grow: 0.06 }, { color: s.hot, alpha: 0.25 + 0.3 * kick, soft: 0.16, grow: 0.03 }], rise: 0.22, pop: 0.12 });
    const B = s.bold.texture;
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: dust, atlas: B }, { batch: far, atlas: B, fill: s.stickers.tex }, { batch: rim, atlas: B }, ...photoLayers(s, s.photo, B, m, w, h, { line: w / 2 }), { batch: near, atlas: B, fill: s.stickers.tex }, { batch: text, atlas: B }],
    };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "moth" });
    return { prog: s.back, small: 1.25, values: shared(s, t, pulse) };
  },

  post: (s, t, pulse) => punch(pulse, t, { glow: 0.6, vig: 0.45 }),
};
