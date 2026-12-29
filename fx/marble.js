// Mẫu "Vân đá": nền đá chảy như sữa pha cà phê, ảnh tròn viền chữ chạy vòng, sóng nhạc xoè hai bên. Kiểu video kênh remix.

import { barAt } from "./bars.js";
import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, mix, mix3, scale3, shape2, short, sway, turn2 } from "./kit.js";
import { HEAD, SOFT, basics, columns, createCaption, embers, photoLayers, punch, ringText, shared, shove, writeCaption } from "./mv.js";

const REEL = ["troi", "bien", "thanhpho", "cotden"];
const R = 2.15;
const MID = 1.9;
const LINES = 7;

const BACK = `${HEAD}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(u_size.x / u_size.y, 1.0) * 2.3;
  float t = u_time * 0.045;
  vec2 q = vec2(fbm(p + vec2(t, -t * 0.6)), fbm(p + vec2(5.2, 1.3) - t * 0.8));
  vec2 r = vec2(fbm(p * 0.8 + 2.3 * q + vec2(1.7, 9.2) + t), fbm(p * 0.8 + 2.3 * q + vec2(8.3, 2.8) - t * 0.7));
  float f = fbm(p * 0.55 + 2.2 * r) + 0.02 * u_kick;
  float wave = 0.5 + 0.5 * sin(f * 26.0);
  float fine = 0.5 + 0.5 * sin(f * 61.0 + 1.0);
  vec3 tone = mix(u_hot, vec3(luma(u_hot)), 0.45);
  vec3 dark = tone * 0.035 + u_deep * 0.25, milk = mix(tone, vec3(1.0, 0.93, 0.85), 0.45) * 0.62;
  vec3 c = mix(dark, tone * 0.24, smoothstep(0.05, 0.5, wave));
  c = mix(c, milk, smoothstep(0.55, 1.0, wave) * (0.65 + 0.35 * fine));
  c = mix(c, dark, 0.45 * smoothstep(0.86, 1.0, fine) * smoothstep(0.7, 0.2, wave));
  // Mặt đá bóng: chỗ dốc bắt đèn
  vec2 g = vec2(dFdx(f), dFdy(f)) * u_size.y;
  c += vec3(1.0, 0.94, 0.86) * pow(max(0.0, dot(normalize(vec3(-g * 0.16, 1.0)), normalize(vec3(-0.35, 0.6, 0.72)))), 14.0) * 0.12;
  c *= 1.0 + u_kick * 0.35 * u_heat;
  c *= 1.0 - 0.55 * smoothstep(0.34, 0.12, v_uv.y);
  o = vec4(c, 1.0);
}`;

export const marble = {
  id: "marble",
  name: "Vân đá",
  tags: ["quiet", "remix", "chill", "photo"],
  pace: [8, 4],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup(song) {
    const { gpu, fonts: [bold, plain], title, sub } = song;
    const ring = [short(title, 26), short(sub, 22)].filter(Boolean).map((x) => x.toLocaleUpperCase("vi")).join("  •  ") || "LYRICCODE";
    return {
      ...basics(song), bold, plain, back: gpu.backdrop(BACK), ring: plain.shape(`${ring}  •  `),
      say: createCaption(bold, song, { upper: true, width: 7.9, size: 0.86, gap: 0.27, lead: 1.32, most: 3, tall: 3.4 }),
      waves: new Batch(256), rim: new Batch(512), sparks: new Batch(256), text: new Batch(512),
    };
  },

  slide: (s, t, open, pulse) => shove(t, open, pulse),

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 8);
    const heat = pulse.heat(t);
    const bars = pulse.bars(t);
    const white = [1, 1, 1];
    const [waves, rim, sparks, text] = [s.waves, s.rim, s.sparks, s.text].map((b) => b.clear());
    const open = ease.back((t - s.from) / 0.8);
    const r = R * mix(0.5, 1, open) * (1 + kick * mix(0.03, 0.09, heat));
    const y = MID + 0.06 * sway(t, 2);
    embers(sparks, t, { count: 56, color: [1, 0.42, 0.14], tint: s.gold, speed: 1.2 });
    // Vệt sáng gấp khúc loé lên rồi tắt
    for (let i = 0; i < LINES; i++) {
      const beat = t * 0.55 + i / LINES;
      const n = Math.floor(beat);
      const go = beat - n;
      const long = mix(0.6, 2.6, dice(i, n, 1)) * ease.out(go * 2);
      const [x, up] = [(dice(i, n, 2) - 0.5) * 8.6, (dice(i, n, 3) - 0.5) * 12];
      const q = { color: scale3(s.gold, 1.5), alpha: Math.sin(go * 3.14) * 0.75, line: 0.02, soft: 0.012 };
      shape2(sparks, turn2(1, 1, 0, x + long / 2, up), long, 0.045, q);
      if (dice(i, n, 4) > 0.4) shape2(sparks, turn2(1, 1, 0, x, up + long * 0.3), 0.045, long * 0.6, q);
    }
    // Sóng xoè đối xứng hai bên ảnh
    for (const side of [-1, 1]) {
      columns(waves, bars, { x0: side * (r + 0.72), x1: side * 4.45, y, count: 13, wide: 0.075, high: 2.3 * open, least: 0.06, ink: (at, v) => scale3(mix3(white, s.gold, 0.3), 1 + v * 0.7), alpha: 0.92 });
    }
    // Vành đen mang chữ, ngoài cùng là vòng gạch nhảy theo tiếng thanh
    for (let k = 0; k < 90; k++) {
      const a = (k / 90) * 6.283 + t * 0.12;
      const v = barAt(bars, 0.15 + 0.8 * Math.abs((k / 45) % 2 - 1));
      const far = r + 0.62 + 0.42 * v * (0.4 + 0.6 * dice(k, Math.floor(t * 12)));
      shape2(rim, turn2(1, 1, a + 1.571, Math.cos(a) * far, y + Math.sin(a) * far), 0.12, 0.035, { color: white, alpha: clamp((v - 0.12) * 3) * 0.9 });
    }
    shape2(rim, turn2(1, 1, 0, 0, y - 0.12), r * 2 + 1.3, r * 2 + 1.3, { color: [0, 0, 0], alpha: 0.5, line: 9, soft: 0.5 });
    shape2(rim, turn2(1, 1, 0, 0, y), r * 2 + 0.98, r * 2 + 0.98, { color: [0.012, 0.012, 0.014], line: 9 });
    for (const [far, wide] of [[r + 0.5, 0.05], [r + 0.03, 0.035]]) rim.push([0, y, 0], [1, 0, 0], [0, 1, 0], { box: [-far, -far, far, far], color: white, alpha: 0.9, line: wide, kind: KIND.ring });
    ringText(rim, s.ring, { y, r: R + 0.25, size: 0.29, turn: t * 0.22, grow: r / R, color: white });
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -2.75), { color: white, hot: mix3(white, s.gold, 0.7), shades: SOFT });
    const [B, P] = [s.bold.texture, s.plain.texture];
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: waves, atlas: B }, { batch: rim, atlas: P }, ...photoLayers(s, s.photo, B, turn2(1, 1, 0.03 * sway(t, 6), 0, y), r * 2, r * 2, { line: r, zoom: 1.05 + kick * 0.05 }), { batch: sparks, atlas: B }, { batch: text, atlas: B }],
    };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "marble" });
    return { prog: s.back, small: 1.5, values: shared(s, t, pulse) };
  },

  post: (s, t, pulse) => punch(pulse, t, { glow: 0.42 }),
};
