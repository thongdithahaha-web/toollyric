// Mẫu "Suy": một tấm ảnh đen trắng ở giữa, nền là chính nó nhoè đi, chữ nhỏ có chân xen một chữ viết tay to.

import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, ease, flat, leaving, light, mix, shotAt, short, spin, stamp, sway, turn2, vivid } from "./kit.js";

const REEL = ["cotden", "trang", "duong", "bien"];
const [WIDE, HIGH, MID] = [8.1, 10.8, 0.5]; // tấm ảnh 3:4

const BACK = `uniform sampler2D u_a, u_b; uniform vec2 u_size, u_fitA, u_fitB; uniform vec4 u_cam; uniform vec3 u_tone;
uniform float u_mix, u_time, u_kick, u_ghost, u_gain, u_has;
float grey(vec3 c) { return dot(c, vec3(0.32, 0.52, 0.16)); }
float film(bool old, vec2 q, float lod) {
  return grey(old ? textureLod(u_b, clamp(q, -0.5, 0.5) * u_fitB + 0.5, lod).rgb : textureLod(u_a, clamp(q, -0.5, 0.5) * u_fitA + 0.5, lod).rgb);
}
float both(vec2 q, float lod) { return u_mix >= 1.0 ? film(false, q, lod) : mix(film(true, q, lod), film(false, q, lod), smoothstep(0.0, 1.0, u_mix)); }
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  // Nền: chính tấm ảnh ấy phóng to, nhoè, tối
  float l = 0.0, a = hash(gl_FragCoord.xy) * 6.2832;
  for (float i = 0.0; i < 12.0; i++) l += both(p / vec2(9.0, 16.0) * 0.62 + vec2(cos(a + i * 2.4), sin(a + i * 2.4)) * sqrt((i + 0.5) / 12.0) * 0.05, 4.5);
  l = l / 12.0 * 0.30;
  vec2 q = p - vec2(0.0, ${MID.toFixed(2)});
  vec2 box = abs(q) - vec2(${(WIDE / 2).toFixed(2)}, ${(HIGH / 2).toFixed(2)});
  float d = max(box.x, box.y);
  l *= 1.0 - 0.6 * exp(-max(0.0, d) * 1.4);
  if (d < 0.0) {
    float r = u_cam.y; vec2 w = mat2(cos(r), -sin(r), sin(r), cos(r)) * q / u_cam.x + u_cam.zw;
    vec2 g = w / vec2(${WIDE.toFixed(1)}, ${HIGH.toFixed(1)});
    float c = both(g, 0.0);
    // Trống nện thì hình nhân đôi, bóng mờ phóng ra như người đang say
    c = mix(c, both(g / (1.0 + 0.10 * u_ghost) + vec2(0.012, 0.0) * u_ghost, 1.0), 0.45 * u_ghost);
    c = mix(c, both(g / (1.0 + 0.20 * u_ghost) - vec2(0.016, 0.0) * u_ghost, 1.5), 0.25 * u_ghost);
    c = pow(c, 0.95) * u_gain;
    c = c / (1.0 + 0.55 * c);
    // Khói thuốc bay ngang qua tấm ảnh
    vec2 s = vec2(q.x * 0.34 + 0.5 * sin(q.y * 0.35 + u_time * 0.2), q.y * 0.20 - u_time * 0.16);
    float smoke = fbm(s * 1.7 + fbm(s * 2.3 + u_time * 0.05) * 1.6);
    c += smoothstep(0.48, 0.86, smoke) * 0.10 * (0.6 + 0.6 * smoothstep(5.0, -5.0, q.y));
    c *= 1.0 - 0.72 * smoothstep(1.6, 5.4, length(q * vec2(1.05, 0.80)));
    l = c * (1.0 - 0.42 * smoothstep(1.5, -3.5, q.y)); // chỗ chữ đứng phải đủ tối
  }
  o = vec4(l * mix(vec3(1.0), u_tone, 0.35), 1.0);
}`;

export const suy = {
  id: "suy",
  name: "Suy",
  tags: ["teen", "chill", "photo"],
  wash: 0.8,
  pace: [8, 4],
  fonts: ['500 {}px "Lora", "JetBrainsMono"', '400 {}px "Vujahday Script", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [plain, pen], shots, theme, title, sub }) {
    const scenes = shots.map((s, i) => {
      // Chữ dài nhất nửa sau của câu được viết tay, thật to; các chữ còn lại nhỏ và đều.
      const words = s.words.map((w) => ({ ...w, text: w.text.toLocaleLowerCase("vi") }));
      const back = words.slice(Math.floor(words.length / 2));
      const long = Math.max(...back.map((w) => Array.from(w.text).length));
      const star = Math.floor(words.length / 2) + back.findLastIndex((w) => Array.from(w.text).length === long);
      const rows = [];
      let row = null;
      words.forEach((w, k) => {
        const hero = k === star;
        const size = hero ? 2.5 : 0.74;
        const shape = (hero ? pen : plain).shape(w.text);
        const wide = shape.width * size;
        if (!row || (row.wide + wide > 7.4 && row.list.length)) rows.push(row = { list: [], wide: 0, tall: 0 });
        row.list.push({ ...w, shape, size, hero, x: row.wide, wide });
        row.wide += wide + (hero ? 0.3 : 0.26);
        row.tall = Math.max(row.tall, hero ? 1.75 : 1.12);
      });
      const height = rows.reduce((a, r) => a + r.tall, 0);
      let y = height / 2;
      const list = rows.flatMap((r) => {
        y -= r.tall;
        const fit = Math.min(1, 7.6 / r.wide);
        return r.list.map((w) => ({ ...w, size: w.size * fit, cx: (w.x + w.wide / 2 - r.wide / 2) * fit, cy: y + r.tall / 2 }));
      });
      return { ...s, i, words: list, height };
    });
    const name = plain.shape([short(title, 26), short(sub, 20)].filter(Boolean).join("  |  ").toLocaleLowerCase("vi"));
    return { scenes, film, plain, pen, prog: gpu.backdrop(BACK), live: new Batch(512), hand: new Batch(128), tone: vivid(light(theme.id), 0.7), name, size: Math.min(0.4, 6.6 / Math.max(1, name.width)) };
  },

  slide: () => 0.01,

  slice(s, t, pulse) {
    const out = s.live.clear();
    const hand = s.hand.clear();
    const i = shotAt(s.scenes, t);
    const kick = pulse.kick(t, 6);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = leaving(scene, t, 0.34);
      if (gone >= 1) continue;
      const low = s.film.count ? -2.6 : -2.1;
      for (const [k, w] of scene.words.entries()) {
        const e = clamp((t - w.t + 0.1) / 0.4);
        if (e <= 0) continue;
        const slow = ease.out(e);
        const drift = 0.05 * sway(t * 0.7, k + scene.i);
        const m = turn2(w.size * (1 + kick * 0.012), w.size * (1 + kick * 0.012), w.hero ? 0.04 : 0, w.cx + drift, low + w.cy - (1 - slow) * 0.18 + (w.hero ? 0.1 : 0));
        const to = w.hero ? hand : out;
        // Chữ viết tay hiện dần theo từng nét, chữ in thì tỏ dần.
        const each = w.hero ? (j) => ({ q: { alpha: clamp(e * (w.shape.glyphs.length + 2) - j) * (1 - gone) } }) : null;
        stamp(to, w.shape, m, { color: [0, 0, 0], alpha: 0.7 * slow * (1 - gone), soft: 0.13, grow: 0.02 });
        stamp(to, w.shape, m, { color: [1, 1, 1], alpha: slow * (1 - gone), soft: (1 - slow) * 0.09 + gone * 0.1 }, each);
      }
    }
    stamp(out, s.name, turn2(s.size, s.size, 0, 0, -5.55), { color: [1, 1, 1], alpha: 0.62 * clamp((t - 0.5) / 1) });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.plain.texture }, { batch: hand, atlas: s.pen.texture }] };
  },

  backdrop(s, t, pulse, { dim }) {
    const i = shotAt(s.scenes, t);
    const [scene, old] = [s.scenes[i], s.scenes[i - 1]];
    const kick = pulse.kick(t, 5);
    const go = old ? clamp((t - scene.at) / 0.9) : 1;
    // Cứ hai câu mới đổi ảnh, đổi thật chậm.
    const pic = (sc) => Math.floor(sc.i / 2);
    const same = !old || pic(old) === pic(scene);
    const plate = (sc) => s.film.plate(pic(sc), t, { slot: `suy${pic(sc) % 2}`, reel: REEL, kick: kick * 0.5 });
    const now = plate(scene);
    const was = same || go >= 1 ? now : plate(old);
    const box = WIDE / HIGH;
    return {
      prog: s.prog,
      values: {
        u_a: now.tex, u_b: was.tex, u_fitA: fitOf(now, box), u_fitB: fitOf(was, box), u_mix: same ? 1 : go, u_time: t, u_kick: kick, u_tone: s.tone, u_has: s.film.count ? 1 : 0,
        u_ghost: kick * kick * mix(0.35, 1, pulse.heat(t)), u_gain: (s.film.count ? 1.5 : 2.5) - dim * 0.7,
        u_cam: [1.05 + 0.03 * Math.sin(t * 0.21) + kick * 0.02, 0.012 * sway(t, 4), 0.06 * sway(t * 0.8, 1), 0.06 * sway(t * 0.8, 2)],
      },
    };
  },

  post(s, t, pulse) {
    const f = Math.floor(t * 24);
    const bung = pulse.bung(t);
    return {
      tone: 0.25, cut: 1.1, glow: 0.4, sat: 1, contrast: 1.2, vig: 0.35, grain: 0.13, dust: 0.8, time: t, light: 1 + 0.03 * spin(f, 3),
      shift: [0.0008 * spin(f, 1), 0.0012 * spin(f, 2)], zoom: 1 + Math.exp(-bung * 4) * 0.06, blur: Math.exp(-bung * 4) * 0.12,
    };
  },
};
