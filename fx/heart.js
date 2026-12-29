// Mẫu "Trái tim code": trái tim ba chiều ghép bằng hàng nghìn ký tự code, đập đúng tiếng trống, nhạc bung thì nổ tung ra rồi tụ lại.

import { Batch } from "./gpu.js";
import { axes, camera, clamp, dice, ease, flat, FLAT_LENS, leaving, light, mix, mix3, scale3, shotAt, short, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { signCloud, signProg, signsOf } from "./signs.js";

const GRAINS = 6400;
const HOME = [0, 1.75]; // tâm trái tim trên khung 9 x 16
const FAR = 20;

const FLY = `uniform vec3 u_right, u_up, u_out, u_mid, u_hot, u_cool; uniform float u_kick, u_heat, u_burst, u_born, u_wave, u_has; uniform vec2 u_fit; uniform sampler2D u_film;
void fly(out vec3 p, out float size, out float turn, out vec4 ink) {
  vec3 h = a_home.xyz; float skin = a_home.w, loose = a_more.x;
  // Chỗ nào xa tâm thì phồng nhiều hơn, như tim thật co bóp
  float puff = 1.0 + u_kick * (0.10 + 0.10 * a_seed.x) * (0.5 + 0.5 * length(h) / 3.0);
  h *= puff;
  vec3 dir = normalize(a_home.xyz + (a_seed.xyz - 0.5) * 0.8);
  // Quầng ký tự bay quanh: cú trống hất ra rồi rơi về
  float far = loose * (0.35 + 1.5 * a_seed.y * a_seed.y + (0.4 + 1.7 * a_seed.w) * u_kick * (0.35 + u_heat));
  h += dir * far + swirl(h * 1.4 + a_seed.xyz * 4.0, u_time * 1.3) * (0.025 + 0.16 * loose);
  h += dir * u_burst * (2.5 + 9.0 * a_seed.z * a_seed.z) + swirl(h * 0.6 + a_seed.xyz, u_time) * u_burst * 1.6;
  // Mở màn: ký tự rơi từ trên xuống xếp thành tim
  float in_ = clamp(u_born * 1.7 - a_seed.y * 0.7, 0.0, 1.0); in_ = 1.0 - pow(1.0 - in_, 3.0);
  vec3 w = u_mid + u_right * h.x + u_up * h.y + u_out * h.z;
  w = mix(vec3((a_seed.x - 0.5) * 12.0, 9.0 + 14.0 * a_seed.w, (a_seed.z - 0.5) * 8.0), w, in_);
  p = w;
  float face = dot(normalize(u_right * a_home.x + u_up * a_home.y * 0.6 + u_out * a_home.z * 2.2), vec3(0.0, 0.0, 1.0));
  float front = smoothstep(-0.5, 0.75, face);
  float lamp = 0.5 + 0.5 * dot(normalize(u_right * a_home.x + u_up * a_home.y + u_out * a_home.z * 1.6), normalize(vec3(-0.5, 0.75, 0.6)));
  float blink = pow(0.5 + 0.5 * sin(u_time * (2.0 + 6.0 * a_seed.z) + a_seed.w * 60.0), 10.0);
  float ring = exp(-abs(length(a_home.xy) - u_wave * 4.6) * 3.2) * (1.0 - u_wave);
  vec3 c = mix(u_hot * 0.16, u_hot * 0.92, lamp * lamp);
  c = mix(c, u_cool, 0.62 * smoothstep(0.35, 1.0, a_seed.x) * (1.0 - lamp));
  if (u_has > 0.5) { vec2 at = a_home.xy / vec2(7.4, 6.8); c = mix(c, textureLod(u_film, at * u_fit + 0.5, 3.0).rgb * 1.8, 0.82); }
  c = mix(c, vec3(max(c.r, max(c.g, c.b))) * 1.2, clamp(0.7 * blink + 0.22 * ring + 0.35 * pow(lamp, 6.0), 0.0, 1.0));
  c *= 0.80 + 1.1 * blink + 0.55 * ring + 0.30 * u_kick * u_heat;
  size = mix(0.20, 0.27, a_seed.y) * mix(0.78, 1.0, front) * (1.0 + 0.5 * blink) * mix(1.0, 0.85, loose);
  turn = (a_seed.w - 0.5) * 0.5 + loose * u_time * (a_seed.x - 0.5) * 2.0;
  ink = vec4(c * mix(0.16, 1.0, front), mix(0.35, 0.96, front) * mix(1.0, 0.85 * (0.25 + 0.75 * blink), loose) * smoothstep(0.0, 0.25, in_) * (1.0 - 0.75 * smoothstep(0.35, 1.2, u_burst * a_seed.z)));
}`;

const BACK = `uniform sampler2D u_film; uniform vec2 u_size, u_fit; uniform vec3 u_hot, u_cool, u_deep; uniform float u_time, u_kick, u_heat, u_has, u_dim, u_bung, u_beat;
float hart(vec2 p) {
  p.y += 0.35; p.x = abs(p.x);
  if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - 0.35355;
  vec2 a = p - vec2(0.0, 1.0), b = p - 0.5 * max(p.x + p.y, 0.0);
  return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0), q = p - vec2(${HOME[0].toFixed(2)}, ${HOME[1].toFixed(2)});
  float d = hart(q / 5.6 - vec2(0.0, -0.10)) * 5.6, r = length(q);
  vec3 c = u_deep * (0.55 + 0.5 * exp(-r * 0.2));
  c += u_hot * exp(-max(d, 0.0) * 0.75) * (0.030 + 0.055 * u_kick);
  // Tim lan sóng ra sau mỗi phách, nét mảnh dần
  for (float i = 0.0; i < 3.0; i++) { float k = u_beat + i, w = 0.25 + k * 1.55; c += mix(u_hot, u_cool, i / 3.0) * smoothstep(0.045, 0.0, abs(d - w)) * exp(-k * 1.3) * 0.38 * (0.4 + 0.6 * u_heat); }
  // Lưới chấm mờ của trang code
  vec2 g = fract(p * 1.55) - 0.5; c += u_cool * smoothstep(0.055, 0.02, length(g)) * 0.05 * (0.4 + 0.6 * exp(-r * 0.25));
  float smoke = fbm(p * 0.32 + vec2(0.0, -u_time * 0.10)); c += mix(u_cool, u_hot, v_uv.y) * smoke * smoke * 0.055;
  c += mix(u_hot, vec3(1.0), 0.4) * exp(-abs(d - u_bung * 9.0) * 3.4) * exp(-u_bung * 3.0) * 0.9;
  if (u_has > 0.5) { vec3 im = textureLod(u_film, (v_uv - 0.5) * u_fit * 0.94 + 0.5, 4.0).rgb; c = c * 0.75 + im * (0.34 - 0.24 * u_dim) * (0.7 + 0.5 * u_kick); }
  o = vec4(c * smoothstep(-0.10, 0.35, v_uv.y + 0.25), 1.0);
}`;

/** Bán kính mặt trái tim theo một hướng: dò dần tới chỗ phương trình đổi dấu. */
function reach([x, y, z]) {
  const inside = (r) => {
    const [a, b, c] = [x * r, y * r, z * r];
    const k = a * a + 2.25 * c * c + b * b - 1;
    return k * k * k - a * a * b * b * b - 0.1125 * c * c * b * b * b < 0;
  };
  let [lo, hi] = [0, 1.6];
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (inside(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Rải đều ký tự lên mặt trái tim, một phần nằm rải rác quanh ngoài. */
function heartGrains() {
  return Array.from({ length: GRAINS }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / GRAINS;
    const a = i * 2.399963;
    const s = Math.sqrt(1 - y * y);
    const dir = [Math.cos(a) * s, y, Math.sin(a) * s * 0.8];
    const n = Math.hypot(...dir);
    const unit = dir.map((v) => v / n);
    const skin = 1 - 0.55 * dice(i, 21) ** 5;
    const r = reach(unit) * skin * 2.95;
    return { home: [unit[0] * r, unit[1] * r, unit[2] * r, skin], more: [dice(i, 22) < 0.13 ? 1 : 0, 0, 0, 0] };
  });
}

export const heart = {
  id: "heart",
  name: "Trái tim code",
  tags: ["code", "teen", "remix", "3d", "photo"],
  pace: [4, 2],
  fonts: ['800 {}px "JetBrains Mono", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [mono], shots, rows, theme, title, pulse }) {
    const scenes = shots.map((s, i) => ({ ...s, i, ...wrap(mono, s.words.map((w) => ({ ...w, text: w.text.toLocaleLowerCase("vi") })), { width: 8.0, size: 1.42, gap: 0.42, lead: 1.24, most: 3, tall: 4.6 }) }));
    const cloud = signCloud(gpu, mono, heartGrains(), signsOf(rows, "01{}<>/;=+*#&01<3"), 3);
    const prog = signProg(gpu, FLY);
    return {
      scenes, film, mono, cloud, prog, back: gpu.backdrop(BACK), live: new Batch(512), beats: pulse.music.beats,
      hot: vivid(light(theme.id), 2.3), cool: vivid(light(theme.fn), 2.0), deep: light(theme.bgTop, 0.55), kw: light(theme.kw), str: light(theme.str), op: light(theme.op),
      code: [["while", 0], [" (tim", 2], [".còn", 1], [" === ", 2], ['"em"', 3], [") {", 2]].map(([x, k]) => [mono.shape(x), k]), name: mono.shape(`// ${short(title, 20) || "gửi em"}`),
      free() { cloud.free(); },
    };
  },

  slide: (s, t, open, pulse) => 0.012 + pulse.kick(t, 9) * 0.03,

  slice(s, t, pulse, aspect) {
    const kick = pulse.kick(t, 6);
    const heat = pulse.heat(t);
    const bung = pulse.bung(t);
    const beat = pulse.beat(t);
    const eye = [0.5 * sway(t * 0.6, 1), HOME[1] * 0.2 + 0.3 * sway(t * 0.5, 2), FAR];
    const fov = 2 * Math.atan(8 / FAR);
    const vp = camera(eye, [0, 0, 0], [0, 1, 0], fov, aspect);
    const f = 1 / Math.tan(fov / 2);
    const a = axes(0.62 * Math.sin(t * 0.55) + 0.25 * sway(t, 3), 0.10 * sway(t, 4), 0.06 * Math.sin(t * 0.8));
    const out = s.live.clear();

    // Mấy dòng code nhỏ trên đầu: vòng lặp còn chạy thì tim còn đập
    const inks = [s.kw, s.cool, s.op, s.str];
    const shown = clamp((t - 0.2) / 1.1) * s.code.reduce((n, [x]) => n + x.glyphs.length, 0);
    let [x, n] = [-3.85, 0];
    for (const [shape, k] of s.code) {
      const from = n;
      stamp(out, shape, turn2(0.4, 0.4, 0, x + shape.width * 0.2, 6.75), { color: inks[k], alpha: 0.95 }, (j) => (from + j < shown ? {} : null));
      n += shape.glyphs.length;
      x += shape.width * 0.4;
    }
    const count = s.mono.shape(`  đập(${String(Math.max(0, beat.i + 1)).padStart(3, "0")});`);
    stamp(out, count, turn2(0.4, 0.4, 0, -3.85 + count.width * 0.2, 6.15), { color: mix3(s.hot, [1, 1, 1], 0.25 + 0.75 * kick), alpha: clamp((t - 1.2) / 0.3) });
    stamp(out, s.name, turn2(0.4, 0.4, 0, -3.85 + s.name.width * 0.2, 7.35), { color: s.op, alpha: 0.5 });

    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const gone = scene === s.scenes[i] ? leaving(scene, t, 0.18) : clamp((t - s.scenes[i].at + 0.1) / 0.1);
      if (gone >= 1) continue;
      for (const w of scene.words) {
        const hit = t - w.t;
        if (hit < -0.05) continue;
        const e = ease.back((hit + 0.05) / 0.2);
        const flash = Math.exp(-Math.max(0, hit) * 5);
        const size = w.size * mix(0.4, 1, e) * (1 + kick * 0.03 * heat);
        const m = turn2(size, size, 0, w.cx, -5.0 + w.cy - gone * 0.5);
        const alpha = clamp(e * 2) * (1 - gone);
        stamp(out, w.shape, m, { color: [0, 0, 0], alpha: alpha * 0.7, soft: 0.13, grow: 0.05 });
        stamp(out, w.shape, m, { color: s.hot, alpha: alpha * (0.35 + 0.7 * flash), soft: 0.13, grow: 0.02, add: 1 });
        stamp(out, w.shape, m, { color: mix3([1.15, 1.1, 1.12], s.hot, 0.55 * flash), alpha });
      }
    }
    const boom = Math.exp(-bung * 2.2) * clamp(bung / 0.05);
    const values = {
      u_time: t, u_lens: [f / aspect, f], u_atlas: s.mono.texture, u_add: 0.12, u_bold: 0.02, u_right: a.right, u_up: a.up, u_out: a.out, u_mid: [HOME[0], HOME[1], 0],
      u_hot: s.hot, u_cool: s.cool, u_kick: kick, u_heat: heat, u_burst: boom, u_born: clamp(t / 1.3), u_wave: clamp(beat.age / 0.7), u_has: s.photo ? 1 : 0, ...(s.photo && { u_film: s.photo.tex, u_fit: s.photo.fit }),
    };
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ cloud: s.cloud, prog: s.prog, values, view: { vp } }, { batch: out, atlas: s.mono.texture }] };
  },

  backdrop(s, t, pulse, { image, dim }) {
    s.photo = image;
    return { prog: s.back, small: 1.5, values: { u_time: t, u_kick: pulse.kick(t, 5), u_heat: pulse.heat(t), u_bung: Math.min(9, pulse.bung(t)), u_beat: Math.min(4, pulse.beat(t).age * 2.2), u_hot: s.hot, u_cool: s.cool, u_deep: s.deep, u_dim: dim, u_has: image ? 1 : 0, ...(image && { u_film: image.tex, u_fit: image.fit }) } };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 10);
    const bung = pulse.bung(t);
    return { tone: 0.6, cut: 0.75, glow: 0.42 + 0.2 * kick * heat, sat: 1.15, vig: 0.28, grain: 0.035, zoom: 1 + kick * 0.02 * heat, split: kick * kick * 0.08 * heat + Math.exp(-bung * 3) * 0.4, blur: Math.exp(-bung * 4) * 0.3, light: 1.1 + Math.exp(-bung * 6) * 0.7 };
  },
};
