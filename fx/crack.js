// Mẫu "Kính vỡ": ảnh là tấm kính, trống nện thì rạn, sang nhịp thì vỡ tung từng mảnh bay về phía mắt, lộ ảnh sau.

import { lastBefore } from "./beats.js";
import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, dice, ease, flat, light, mix, planCuts, shotAt, short, spin, stamp, turn2, vivid, wrap } from "./kit.js";
import { createScreen } from "./screen.js";

const REEL = ["cotden", "pho", "troi", "thanhpho", "duong", "trang"];
const FALL = 1.15; // mảnh vỡ bay chừng này giây là ra hết khung
const HITS = [[-0.9, 2.2], [1.3, 0.4], [-0.4, -1.8]]; // ba kiểu rạn, mỗi kiểu một chỗ bị đập

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 a_ab; layout(location=1) in vec4 a_cd; layout(location=2) in vec4 a_dice;
uniform float u_age, u_open; uniform vec2 u_hit;
out vec2 v_at, v_c, v_on; flat out vec3 v_n; flat out vec4 v_dice; flat out float v_gone;
vec3 spinBy(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
void main() {
  vec2 c[4] = vec2[4](a_ab.xy, a_ab.zw, a_cd.xy, a_cd.zw);
  vec2 mid = (c[0] + c[1] + c[2] + c[3]) * 0.25, at = c[gl_VertexID];
  float far = length(mid - u_hit);
  float t = max(0.0, u_age - far * 0.016);
  vec3 axis = normalize(a_dice.xyz * 2.0 - 1.0 + vec3(0.01, 0.02, 0.0));
  // Còn trên khung thì mỗi mảnh nghiêng một chút; vỡ rồi thì xoay tít, văng ra và rơi
  float turn = u_open * (a_dice.w - 0.5) * 0.10 + t * mix(1.6, 7.5, a_dice.x);
  vec3 p = spinBy(vec3(at - mid, 0.0), axis, turn);
  vec2 out2 = normalize(mid - u_hit + (a_dice.yz - 0.5) * 1.4);
  p += vec3(mid + out2 * t * mix(2.0, 9.0, a_dice.y) / (1.0 + far * 0.10), t * mix(5.0, 17.0, a_dice.z));
  p.y -= 13.0 * t * t;
  float w = (15.0 - p.z) / 15.0;
  v_gone = step(w, 0.08);
  gl_Position = vec4(p.x / 4.5, p.y / 8.0, 0.0, max(w, 0.02)); v_on = p.xy / max(w, 0.02);
  v_at = at; v_c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  v_n = spinBy(vec3(0.0, 0.0, 1.0), axis, turn); v_dice = a_dice;
}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D u_pic; uniform vec2 u_fit, u_hit; uniform vec3 u_cam, u_tone, u_words; uniform float u_open, u_age, u_fade, u_reach;
in vec2 v_at, v_c, v_on; flat in vec3 v_n; flat in vec4 v_dice; flat in float v_gone; out vec4 o;
void main() {
  if (v_gone > 0.5) discard;
  float far = length(v_at - u_hit);
  float seen = u_age > 0.0 ? 1.0 : smoothstep(0.0, 0.8, u_reach - far); // vết rạn lan dần từ chỗ bị đập
  if (seen < 0.01) discard;
  vec2 q = v_at / vec2(9.0, 16.0);
  float r = u_cam.y; q = mat2(cos(r), -sin(r), sin(r), cos(r)) * (q * vec2(0.5625, 1.0)) / vec2(0.5625, 1.0) / u_cam.x;
  q += v_n.xy * 0.045 * u_open + (v_dice.xy - 0.5) * 0.020 * u_open;
  vec3 c = textureLod(u_pic, clamp(q, -0.5, 0.5) * u_fit + 0.5, 0.0).rgb * u_tone;
  vec2 e = min(v_c, 1.0 - v_c) / max(fwidth(v_c), 1e-4);
  float edge = min(e.x, e.y);
  float glint = pow(max(0.0, dot(normalize(v_n + vec3(0.0, 0.0, 0.6)), normalize(vec3(0.35, 0.55, 0.8)))), 40.0);
  float line = smoothstep(2.4, 0.4, edge), bevel = smoothstep(9.0, 0.0, edge);
  c *= 0.86 + 0.30 * abs(v_n.z) * v_dice.w;
  c += vec3(0.75, 0.90, 1.0) * (line * (0.35 + 0.9 * v_dice.z) + bevel * 0.10 * v_dice.x + glint * (u_age > 0.0 ? 1.5 : 0.10));
  // Mảnh kính nằm trước nền nên tự nó phải tối bớt ở chỗ có lời
  float words = smoothstep(1.5, 0.75, length(vec2(v_on.x / 5.6, (v_on.y - u_words.x) / u_words.y))) * u_words.z;
  c *= mix(1.0, min(1.0, 0.17 / max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.001)), words);
  float a = seen * u_fade;
  o = vec4(c * a, a);
}`;

/** Tấm kính rạn từ một điểm: các tia toả ra và các vòng cắt ngang, đỉnh dùng chung nên không hở. */
function pane(gpu, [hx, hy], seed) {
  const [rays, radii] = [17, [0, 0.55, 1.25, 2.3, 3.8, 5.9, 8.8, 13, 20]];
  const spot = (i, r) => {
    const a = ((i % rays) + (r > 1 ? spin(seed, i % rays, r, 1) * 0.3 : 0) + spin(seed, i % rays, 7) * 0.28) / rays * Math.PI * 2;
    const far = r === 0 ? 0 : radii[r] * (1 + spin(seed, i % rays, r, 2) * 0.2);
    return [hx + Math.cos(a) * far, hy + Math.sin(a) * far];
  };
  const data = [];
  for (let i = 0; i < rays; i++) for (let r = 0; r < radii.length - 1; r++) {
    const four = [spot(i, r), spot(i + 1, r), spot(i, r + 1), spot(i + 1, r + 1)];
    if (four.every(([x]) => x > 4.6) || four.every(([x]) => x < -4.6) || four.every(([, y]) => y > 8.1) || four.every(([, y]) => y < -8.1)) continue;
    data.push(...four.flat(), dice(seed, i, r, 3), dice(seed, i, r, 4), dice(seed, i, r, 5), dice(seed, i, r, 6));
  }
  return gpu.cloud(new Float32Array(data), [4, 4, 4]);
}

export const crack = {
  id: "crack",
  name: "Kính vỡ",
  tags: ["teen", "remix", "photo"],
  wash: 1,
  pace: [2, 2],
  fonts: ['italic 900 {}px "Montserrat", "JetBrainsMono"', '400 {}px "Vujahday Script", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big, pen], shots, theme, pulse, title, sub }) {
    const scenes = biteShots(shots, 3, 12).map((s, i) => ({
      ...s, i, ...wrap(big, s.words.map((w) => ({ ...w, text: w.text.toLocaleUpperCase("vi") })), { width: 7.9, size: 1.9, gap: 0.2, lead: 1.2, most: 3 }),
    }));
    const name = pen.shape([short(title, 24), short(sub, 18)].filter(Boolean).join(" ~ "));
    const panes = HITS.map((h, k) => pane(gpu, h, k + 3));
    return {
      scenes, film, big, pen, panes, live: new Batch(512), notes: new Batch(64), screen: createScreen(gpu), shards: gpu.program(VS, FS),
      cuts: planCuts(pulse.music, (heat) => (heat > 0.6 ? 2 : 4)),
      hot: vivid(light(theme.id, 1.2), 2.1), name, size: Math.min(0.85, 7.6 / Math.max(1, name.width)),
      free() { for (const p of panes) p.free(); },
    };
  },

  slide: (s, t) => (t - s.cuts[Math.max(0, lastBefore(s.cuts, t))].t < 0.7 ? 0.07 : 0.03),

  slice(s, t, pulse) {
    const out = s.live.clear();
    const notes = s.notes.clear();
    const { at, cut, next, now, old, cam, tone, aspect } = s.view;
    const layers = [];
    const low = s.film.count ? -3 : -0.4;
    const scene = s.scenes[shotAt(s.scenes, t)];
    const tall = Math.max(...scene.words.map((w) => Math.abs(w.cy) + w.size * 0.6)) + 0.7;
    const shown = clamp((t - scene.words[0].t + 0.05) / 0.13);
    const pane = (plate, k, age, open, camOf, fade, reach) => layers.push({
      cloud: s.panes[k % s.panes.length], prog: s.shards,
      values: { u_pic: plate.tex, u_fit: fitOf(plate, aspect), u_hit: HITS[k % HITS.length], u_cam: camOf, u_tone: tone, u_age: age, u_open: open, u_fade: fade, u_reach: reach, u_words: [low - 0.3, tall, shown] },
    });
    // Kính đang treo bắt đầu rạn ở giữa quãng, tới ba phần tư thì rạn thêm.
    const mid = mix(cut.t, next, 0.5);
    if (t > mid) {
      const late = clamp((t - mix(cut.t, next, 0.75)) / 0.05);
      pane(now, at, 0, 0.45 + 0.55 * late + pulse.kick(t, 10) * 0.25, cam, 1, 22 * ease.out((t - mid) / 0.16) * (0.4 + 0.6 * late));
    }
    const age = t - cut.t;
    if (old && age < FALL) pane(old.plate, at - 1, Math.max(1e-3, age), 1, old.cam, clamp((FALL - age) / 0.35), 99);

    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 9);
    for (const [k, w] of scene.words.entries()) {
      const hit = t - w.t;
      if (hit < -0.05) continue;
      const e = ease.out((hit + 0.05) / 0.13);
      const size = w.size * (mix(1.9, 1, e) + (hit > 0 ? 0.07 * Math.exp(-hit * 11) * Math.cos(hit * 34) : 0) + kick * 0.05 * heat);
      const shake = kick * 0.09 * heat;
      const [x, y] = [w.cx + spin(Math.floor(t * 30), k) * shake, low + w.cy + spin(Math.floor(t * 30), k, 2) * shake];
      stamp(out, w.shape, turn2(size, size, 0, x, y - 0.06), { color: [0, 0, 0], alpha: 0.9 * e, soft: 0.12, grow: 0.06 });
      stamp(out, w.shape, turn2(size, size, 0, x, y), { color: s.hot, alpha: 0.9 * e, soft: 0.11, grow: 0.035, add: 0.6 });
      stamp(out, w.shape, turn2(size, size, 0, x, y), { color: [1.15, 1.15, 1.15], alpha: clamp(e * 2) });
    }
    const top = Math.max(...scene.words.map((w) => w.cy - w.size * 0.6).map((v) => -v));
    stamp(notes, s.name, turn2(s.size, s.size, 0.03, 0.02, low - top - 0.80), { color: [0, 0, 0], alpha: 0.7 * clamp((t - 0.4) / 0.5), soft: 0.12, grow: 0.06 });
    stamp(notes, s.name, turn2(s.size, s.size, 0.03, 0, low - top - 0.75), { grow: 0.008, color: [1, 1, 1], alpha: 0.9 * clamp((t - 0.4) / 0.5) });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [...layers, { batch: notes, atlas: s.pen.texture }, { batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const at = Math.max(0, lastBefore(s.cuts, t));
    const cut = s.cuts[at];
    const next = s.cuts[at + 1]?.t ?? pulse.music.beats.at(-1)?.t ?? cut.t + 2;
    const kick = pulse.kick(t, 6);
    const camOf = (k, since) => [1.04 + 0.05 * since + kick * 0.05 * pulse.heat(t), spin(k, 8) * 0.02, 0];
    const plate = (k, slot) => s.film.plate(k, t, { slot, reel: REEL, kick });
    const gain = 1.12 - dim * 0.7;
    const cam = camOf(at, t - cut.t);
    const now = plate(at, `kinh${at % 2}`);
    const old = at && t - cut.t < FALL + 0.1 ? { plate: plate(at - 1, `kinh${(at + 1) % 2}`), cam: camOf(at - 1, cut.t - s.cuts[at - 1].t) } : null;
    s.view = { at, cut, next, now, old, cam, aspect, tone: [gain, gain, gain * 1.02] };
    return s.screen({ plate: now, cam: [cam[0], cam[1], 0, 0] }, null, { gain, sat: 0.95, aspect });
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 12);
    const { at, cut } = s.view;
    const age = at ? t - cut.t : 9;
    const bang = Math.exp(-Math.max(0, age) * 9);
    return {
      tone: 0.35, cut: 1.35, glow: 0.35, sat: 1.05, contrast: 1.08, vig: 0.55, grain: 0.05, flash: bang * 0.22, flashColor: [0.85, 0.95, 1],
      split: 0.02 + kick * kick * 0.16 * heat + bang * 0.35, zoom: 1 + bang * 0.07 + kick * 0.02, rot: spin(at, 3) * bang * 0.05, blur: bang * 0.22, seed: 0,
    };
  },
};
