// Mẫu "Vườn hoa code": mỗi câu hát mọc thêm một bông hoa sáng, thân lá cánh hoa đều ghép bằng ký tự code, soi bóng xuống mặt hồ.

import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, leaving, light, mix, mix3, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { signCloud, signProg, signsOf } from "./signs.js";

const LAKE = -4.35; // mép nước
// Chỗ đứng của từng bông: x, cao, to, nghiêng, kiểu hoa. Bông nở trước nằm giữa.
const SPOTS = [
  [0.15, 6.2, 1.95, 0.04, 0], [-2.45, 4.3, 1.45, -0.13, 1], [2.5, 4.75, 1.5, 0.13, 2], [-0.95, 2.35, 0.95, -0.16, 2], [1.35, 2.5, 0.92, 0.10, 1],
  [-3.7, 2.2, 0.95, -0.12, 0], [3.75, 2.4, 0.95, 0.10, 0], [0.2, 1.25, 0.62, 0.02, 1], [-2.5, 1.35, 0.66, -0.05, 0], [2.65, 1.3, 0.66, 0.05, 2],
];

const FLY = `uniform float u_kick, u_heat, u_flip, u_beat, u_grow[10]; uniform vec3 u_tones[4];
void fly(out vec3 p, out float size, out float turn, out vec4 ink) {
  int k = int(a_more.x + 0.5); float when = a_more.y, part = a_more.z; // part: 0 thân, 1 lá, 2 cánh, 3 nhuỵ, 4 phấn hoa
  float grow = u_grow[k], go = clamp((grow - when) / 0.10, 0.0, 1.0); go = go * go * (3.0 - 2.0 * go);
  vec2 q = a_home.xy; float lift = max(0.0, q.y - ${LAKE.toFixed(2)});
  // Gió: ngọn đu đưa nhiều hơn gốc
  float wind = sin(u_time * 0.9 + float(k) * 1.7) * 0.6 + sin(u_time * 1.7 + float(k) * 0.9) * 0.4;
  q.x += wind * 0.030 * lift * lift * 0.35;
  if (part > 1.5 && part < 3.5) { vec2 c = a_home.zw; c.x += wind * 0.030 * pow(max(0.0, c.y - ${LAKE.toFixed(2)}), 2.0) * 0.35; vec2 d = q - c; float open = go * (1.0 + 0.10 * u_kick * u_heat); q = c + d * mix(0.15, 1.0, open); }
  float alpha = go; size = a_more.w;
  if (part > 3.5) {
    float life = fract(u_time * (0.06 + 0.07 * a_seed.x) + a_seed.y);
    q = a_home.xy + vec2(sin(u_time * 0.8 + a_seed.z * 20.0) * 0.5 + (a_seed.x - 0.5) * 2.0 * life, life * (3.0 + 4.0 * a_seed.w));
    alpha = go * sin(life * 3.1416) * 0.9;
  }
  vec3 c = part < 1.5 ? u_tones[2] : part < 2.5 ? mix(u_tones[k % 2 == 0 ? 0 : 1], u_tones[k % 2 == 0 ? 1 : 0], pow(a_seed.w, 3.0) * 0.5) : u_tones[3];
  // a_seed.y: chỗ này của cánh, của lá sáng tới đâu
  if (part > 1.5 && part < 2.5) c = mix(c * c * 0.35, mix(c, vec3(1.0), 0.18) * 0.95, a_seed.y);
  if (part < 1.5) c *= 0.30 + 0.75 * a_seed.y;
  float wave = exp(-abs(lift - u_beat * 9.0) * 0.9) * (1.0 - u_beat);
  float blink = pow(0.5 + 0.5 * sin(u_time * (1.5 + 4.0 * a_seed.z) + a_seed.w * 60.0), 12.0);
  float fresh = exp(-max(0.0, grow - when) * 3.0) * step(when, grow);
  c = mix(c, vec3(max(c.r, max(c.g, c.b))) * 1.1, clamp(blink * 0.45 + fresh * 0.4 + wave * 0.12, 0.0, 1.0));
  c *= 0.86 + 0.5 * blink + 0.6 * fresh + 0.45 * wave * u_heat + 0.22 * u_kick * u_heat;
  if (u_flip > 0.5) { float deep = ${LAKE.toFixed(2)} - q.y; q.y = ${LAKE.toFixed(2)} + deep * 0.62; q.x += sin(q.y * 7.0 + u_time * 2.2) * 0.05 * (1.0 - deep * 0.2); c *= 0.42 * exp(deep * 0.16); }
  p = vec3(q, 0.0); turn = (a_seed.x - 0.5) * (part > 3.5 ? 3.0 : 0.35); ink = vec4(c, alpha);
}`;

const BACK = `uniform sampler2D u_film; uniform vec2 u_size, u_fit; uniform vec3 u_hot, u_cool, u_deep; uniform float u_time, u_kick, u_heat, u_has, u_dim, u_bloom;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0); float lake = ${LAKE.toFixed(2)};
  bool wet = p.y < lake; float deep = lake - p.y;
  vec2 q = p; if (wet) { q.y = lake + deep * 1.5; q.x += (vnoise(vec2(p.x * 2.0, deep * 7.0 - u_time * 1.1)) - 0.5) * 0.5 * smoothstep(0.0, 1.0, deep); }
  float h = (q.y - lake) / 12.4;
  vec3 c = mix(u_deep * 1.5 + u_hot * 0.050, u_deep * 0.35, smoothstep(0.0, 0.85, h));
  c += mix(u_hot, u_cool, 0.5 + 0.5 * sin(q.x * 0.4 + 1.0)) * 0.13 * exp(-max(0.0, h) * 5.5);
  // Dải sáng phương bắc trôi chậm sau vườn hoa
  for (float i = 0.0; i < 3.0; i++) { float w = fbm(vec2(q.x * 0.35 + u_time * 0.05 * (1.0 + i), i * 7.0)) * 5.0 + 1.6 + i * 1.6 + lake + 3.0; float d = q.y - w; c += mix(u_cool, u_hot, i / 2.0) * exp(-abs(d) * (d > 0.0 ? 0.55 : 3.2)) * 0.075 * (0.6 + 0.6 * vnoise(vec2(q.x * 3.0 + i, u_time * 0.4))) * (0.8 + 0.7 * u_kick * u_heat); }
  vec2 g = q * 3.2, id = floor(g); float s = hash(id);
  c += step(0.90, s) * smoothstep(0.10, 0.0, length(fract(g) - 0.5 - (vec2(hash(id + 3.0), hash(id + 7.0)) - 0.5) * 0.6)) * (0.35 + 0.65 * sin(u_time * 2.0 + s * 90.0)) * smoothstep(0.2, 0.6, h) * vec3(0.8, 0.9, 1.2);
  if (u_has > 0.5) { vec2 at = vec2(q.x / 9.0, (q.y - 1.8) / 16.0) * u_fit * 0.92 + 0.5; vec3 im = textureLod(u_film, at, 1.5).rgb; c = c * 0.45 + im * (0.62 - 0.45 * u_dim); }
  // Quầng sáng của các bông hoa hắt lên không khí
  c += mix(u_hot, u_cool, smoothstep(-3.0, 3.0, q.x)) * 0.12 * u_bloom * exp(-length((q - vec2(0.0, 0.2)) * vec2(0.42, 0.40)));
  if (wet) { c *= 0.50 * exp(-deep * 0.10); c += mix(u_hot, u_cool, v_uv.x) * smoothstep(0.62, 1.0, vnoise(vec2(p.x * 3.0 + u_time * 0.3, deep * 13.0 - u_time))) * 0.055 * exp(-deep * 0.7); }
  c += mix(u_cool, vec3(1.0), 0.3) * 0.10 * exp(-abs(p.y - lake) * 26.0);
  o = vec4(c, 1.0);
}`;

const FORMS = [
  { petals: 8, wide: 1.25, rings: 3, tip: 1.5 }, // sen: cánh nhọn, nhiều lớp
  { petals: 13, wide: 0.95, rings: 2, tip: 0.8 }, // cúc: cánh dài mảnh
  { petals: 5, wide: 1.35, rings: 2, tip: 0.55 }, // năm cánh tròn
];

/** Ký tự của một bông hoa: thân cong từ mặt nước lên, vài chiếc lá, rồi cánh xếp quanh nhuỵ, cánh ngoài trước cánh trong sau. */
function flower(k) {
  const [x, high, big, lean, kind] = SPOTS[k];
  const out = [];
  const stem = (v) => [x + lean * high * v * v + 0.18 * Math.sin(v * 3 + k) * v, LAKE + high * v];
  const head = stem(1);
  const add = (pos, part, when, size, lit) => out.push({ home: [...pos, ...head], seed: [dice(out.length, k, 1), lit, dice(out.length, k, 3), dice(out.length, k, 4)], more: [k, when, part, size] });
  const steps = Math.round(high / 0.105);
  for (let i = 0; i < steps; i++) add(stem(i / steps), 0, (i / steps) * 0.55, 0.19, 0.25 + 0.6 * (i / steps));
  for (let n = 0; n < (high > 4 ? 4 : 2); n++) {
    const v = 0.14 + n * (high > 4 ? 0.15 : 0.26);
    const side = (n + k) % 2 ? 1 : -1;
    const long = Math.min(1.5, big * (1.05 - n * 0.12));
    const [bx, by] = stem(v);
    // Lá: từng hàng ký tự đi từ cuống ra ngọn, gân giữa sáng
    for (let i = 0; i < 15; i++) {
      const u = (i + 0.5) / 15;
      const half = 0.27 * long * Math.sin(Math.PI * u ** 0.8) ** 0.9;
      const m = Math.max(1, Math.round((half * 2) / 0.115));
      const bend = 0.75 - u * 0.75;
      for (let j = 0; j < m; j++) {
        const w = m === 1 ? 0 : (j / (m - 1)) * 2 - 1;
        const [c, r] = [Math.cos(bend), Math.sin(bend)];
        add([bx + side * (u * long * c - w * half * r), by + u * long * r + w * half * c], 1, 0.12 + v * 0.5 + u * 0.12, 0.16, 0.25 + 0.55 * (1 - Math.abs(w)) + 0.2 * u);
      }
    }
  }
  const { petals, wide, rings, tip } = FORMS[kind];
  for (let ring = 0; ring < rings; ring++) {
    const reach = big * (1 - ring * 0.29);
    const many = Math.max(4, petals - ring * 2);
    for (let p = 0; p < many; p++) {
      const a = ((p + ring * 0.5) / many) * Math.PI * 2 + 0.35 * k;
      const rowsN = Math.round(reach / 0.115);
      for (let i = 0; i < rowsN; i++) {
        const u = 0.12 + (0.88 * (i + 0.5)) / rowsN;
        const half = reach * (Math.PI / many) * wide * 0.62 * Math.sin(Math.PI * u ** (0.75 + tip * 0.35)) ** (0.55 + tip * 0.35);
        const m = Math.max(1, Math.round((half * 2) / 0.105));
        for (let j = 0; j < m; j++) {
          const w = m === 1 ? 0 : (j / (m - 1)) * 2 - 1;
          const [c, r] = [Math.cos(a), Math.sin(a)];
          const [dx, dy] = [u * reach * c - w * half * r, u * reach * r + w * half * c];
          // Mép cánh bắt sáng, lòng cánh sậm dần về phía nhuỵ; cánh trong sáng hơn cánh ngoài.
          const lit = clamp(0.10 + 0.55 * u ** 1.4 + 0.42 * Math.abs(w) ** 5 + 0.13 * ring + 0.10 * Math.sin(a) + 0.12 * (dice(i, j, p) - 0.5));
          add([head[0] + dx, head[1] + dy * 0.88 + ring * 0.04], 2, 0.60 + ring * 0.07 + u * 0.12, 0.165, lit);
        }
      }
    }
  }
  for (let i = 0; i < 30; i++) { const a = i * 2.4, r = Math.sqrt(i / 30) * 0.19 * big; add([head[0] + Math.cos(a) * r, head[1] + Math.sin(a) * r * 0.88 + 0.08], 3, 0.6, 0.15, 1); }
  for (let i = 0; i < 14; i++) add([head[0] + spin(k, i, 8) * big, head[1] + spin(k, i, 9) * big * 0.5], 4, 0.85, 0.18, 1);
  return out;
}

export const garden = {
  id: "garden",
  name: "Vườn hoa code",
  tags: ["code", "teen", "chill", "photo"],
  pace: [8, 4],
  fonts: ['800 {}px "JetBrains Mono", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [mono], shots, rows, theme }) {
    const scenes = shots.map((s, i) => ({ ...s, i, ...wrap(mono, s.words.map((w) => ({ ...w, text: w.text.toLocaleLowerCase("vi") })), { width: 7.9, size: 1.25, gap: 0.42, lead: 1.24, most: 3, tall: 3.9 }) }));
    const cloud = signCloud(gpu, mono, [0, 2, 1, 5, 6, 4, 3, 9, 8, 7].flatMap(flower), signsOf(rows, "{}<>/;=*#01"), 5);
    const prog = signProg(gpu, FLY);
    // Mỗi câu hát trồng một bông; bài ít câu thì các bông còn lại mọc rải theo thời gian.
    const lines = scenes.filter((x) => x.kind !== "beat");
    const sown = SPOTS.map((_, k) => (k === 0 ? -0.35 : lines[Math.round((k * Math.max(1, Math.min(lines.length - 1, 9))) / 9)]?.at ?? k * 1.6));
    const [hot, cool] = [vivid(light(theme.id), 2.0), vivid(light(theme.fn), 2.0)];
    return {
      scenes, film, mono, cloud, prog, sown, back: gpu.backdrop(BACK), live: new Batch(512), hot, cool, deep: light(theme.bgTop, 0.6), pale: light(theme.cursor),
      tones: new Float32Array([...hot, ...cool, ...mix3([0.10, 0.62, 0.36], cool, 0.35), 1.3, 0.85, 0.32]),
      free() { cloud.free(); },
    };
  },

  slide: () => 0.004,

  grow: (s, t) => s.sown.map((at) => clamp((t - at) / 2.6, 0, 1.2) ** 0.8),

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 4);
    const heat = pulse.heat(t);
    const beat = pulse.beat(t);
    const out = s.live.clear();
    const i = shotAt(s.scenes, t);
    const cast = s.scenes[i];
    for (const scene of [s.scenes[i - 1], cast]) {
      if (!scene) continue;
      const gone = scene === cast ? leaving(scene, t, 0.3) : clamp((t - cast.at + 0.12) / 0.12);
      if (gone >= 1) continue;
      for (const w of scene.words) {
        const hit = t - w.t;
        if (hit < -0.12) continue;
        const e = ease.inOut((hit + 0.12) / 0.34);
        const flash = Math.exp(-Math.max(0, hit) * 3);
        const m = turn2(w.size, w.size, 0, w.cx, 5.2 + w.cy - (1 - e) * 0.3 + gone * 0.35);
        const alpha = e * (1 - gone);
        stamp(out, w.shape, m, { color: [0, 0, 0], alpha: alpha * 0.9, soft: 0.13, grow: 0.08 });
        stamp(out, w.shape, m, { color: s.hot, alpha: alpha * (0.16 + 0.55 * flash), soft: 0.13, grow: 0.02, add: 1 });
        stamp(out, w.shape, m, { color: mix3([1.1, 1.08, 1.1], s.hot, 0.35 * flash), alpha, soft: (1 - e) * 0.08 });
      }
    }
    const vp = flat(1 + 0.012 * sway(t * 0.5, 2), 0, 0.12 * sway(t * 0.4, 6), 0);
    const values = {
      u_time: t, u_lens: [1 / 4.5, 1 / 8], u_atlas: s.mono.texture, u_add: 0.08, u_bold: 0.02, u_kick: kick, u_heat: heat, u_beat: clamp(beat.age / 0.9), u_flip: 0, u_tones: s.tones, u_grow: new Float32Array(garden.grow(s, t)),
    };
    const plants = (flip) => ({ cloud: s.cloud, prog: s.prog, values: { ...values, u_flip: flip } });
    return { view: { vp, lens: FLAT_LENS, wave: 0 }, layers: [plants(1), plants(0), { batch: out, atlas: s.mono.texture }] };
  },

  backdrop(s, t, pulse, { image, dim, aspect }) {
    const bloom = garden.grow(s, t).reduce((n, g) => n + clamp((g - 0.6) / 0.3), 0) / 5;
    const plate = s.film.count ? s.film.plate(Math.floor(shotAt(s.scenes, t) / 3), t, { slot: "vuon" }) : null;
    return { prog: s.back, small: 1.5, values: { u_time: t, u_kick: pulse.kick(t, 3), u_heat: pulse.heat(t), u_hot: s.hot, u_cool: s.cool, u_deep: s.deep, u_dim: dim, u_bloom: Math.min(1.4, bloom), u_has: image ? 1 : 0, ...(plate && { u_film: plate.tex, u_fit: fitOf(plate, aspect) }) } };
  },

  post(s, t, pulse) {
    const bung = pulse.bung(t);
    return { tone: 0.55, cut: 0.7, glow: 0.5 + 0.12 * pulse.kick(t, 5), sat: 1.12, vig: 0.35, grain: 0.03, light: 1.12 + Math.exp(-bung * 4) * 0.5, zoom: mix(1.0, 1.05, Math.exp(-bung * 3)) };
  },
};
