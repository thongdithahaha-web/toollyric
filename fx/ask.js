// Mẫu "Hỏi AI": một khung chat, người ta hỏi mấy câu chuyện lòng, quả cầu màu nghĩ theo nhịp trống rồi trả lời bằng chính lời bài hát.

import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, ease, flat, join2, light, mix, mix3, scale3, shape2, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";

const QUESTIONS = ["làm sao để quên một người?", "crush xem tin mà không trả lời là sao?", "3 giờ sáng sao tớ chưa ngủ?", "nó có thích tớ không?", "giải thích tình yêu cho người mới", "tóm tắt chuyện tụi mình đi", "nhớ mà không dám nhắn thì sao?", "dịch giúp câu “tớ ổn mà”", "có nên nhắn trước không?", "viết giúp một câu thả thính", "sao cứ nghe bài này là buồn?", "người cũ thả tim là ý gì?"];
const THOUGHTS = ["Đã nghĩ suốt 3 năm", "Đã nghĩ 1000 đêm", "Đã đọc lại 99 tin nhắn cũ", "Đã nghĩ tới mất ngủ", "Đã hỏi cả trái tim"];

const BACK = `uniform sampler2D u_film; uniform vec2 u_size, u_fit; uniform vec3 u_hot, u_cool, u_mid, u_deep; uniform vec4 u_orb; uniform float u_time, u_kick, u_heat, u_has, u_dim, u_ring, u_open;
vec3 dye(float a) { a = fract(a) * 4.0; vec3 w = mix(u_hot, vec3(1.0, 0.86, 0.72), 0.55);
  return a < 1.0 ? mix(u_hot, w, a) : a < 2.0 ? mix(w, u_cool, a - 1.0) : a < 3.0 ? mix(u_cool, u_mid, a - 2.0) : mix(u_mid, u_hot, a - 3.0); }
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0); float T = u_time;
  vec3 c = u_deep * (1.0 - 0.5 * length(p * vec2(0.09, 0.07)));
  if (u_has > 0.5) c = c * 0.6 + textureLod(u_film, (v_uv - 0.5) * u_fit * 0.92 + 0.5, 3.4).rgb * (0.42 - 0.25 * u_dim);
  // Viền khung sáng chạy màu quanh mép máy
  vec2 b = abs(p) - vec2(4.5, 8.0) + 1.1; float edge = -(length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 1.1);
  float a = atan(p.y * 0.56, p.x) / 6.28318; float beat = 0.35 + 0.65 * u_kick * (0.35 + 0.65 * u_heat);
  float wob = 0.7 + 0.3 * sin(a * 18.85 + T * 1.9) * sin(a * 12.57 - T * 1.3);
  c += dye(a + T * 0.07) * (exp(-max(edge, 0.0) * 5.5) * 1.25 + exp(-max(edge, 0.0) * 1.35) * 0.30) * beat * wob;
  // Quả cầu: màu loang cuộn trong lòng kính
  vec2 q = (p - u_orb.xy) / u_orb.z; float th = atan(q.y, q.x), r = length(q);
  float rim = 1.0 + 0.030 * sin(th * 3.0 + T * 1.3) + 0.026 * sin(th * 5.0 - T * 1.9) + (0.020 + 0.055 * u_kick * u_heat) * sin(th * 7.0 + T * 4.0) + 0.05 * u_kick;
  float s = r / rim;
  vec3 halo = dye(th / 6.28318 + T * 0.10);
  c += halo * (exp(-max(s - 1.0, 0.0) * 5.0) * 0.40 + exp(-max(s - 1.0, 0.0) * 1.5) * 0.17) * (0.7 + 0.8 * u_kick);
  if (s < 1.02) {
    float z = sqrt(max(0.0, 1.0 - s * s)); vec3 n = vec3(q / rim, z);
    // Màu loang như mực trong nước: gập không gian vài lần bằng sóng tròn, nên mượt chứ không lợn cợn
    vec2 w = q / rim * (1.9 - 0.7 * z); float t2 = T * 0.4 + 0.8 * (1.0 - s); w = mat2(cos(t2), -sin(t2), sin(t2), cos(t2)) * w;
    for (float k = 1.0; k < 5.0; k++) w += (0.62 / k) * sin(k * w.yx * 1.45 + vec2(T * (0.5 + 0.13 * k), -T * (0.42 + 0.1 * k)) + k * 1.7);
    vec3 m = mix(u_hot, u_cool, smoothstep(-0.7, 0.7, sin(w.x * 1.5)));
    m = mix(m, u_mid, smoothstep(0.1, 1.0, sin(w.y * 1.7 + 1.0)) * 0.8);
    m += (mix(u_hot, vec3(1.0), 0.7)) * pow(0.5 + 0.5 * sin(w.x * 2.0 + w.y * 1.6), 9.0) * 0.85;
    m *= 0.45 + 0.75 * z;
    if (u_has > 0.5) { vec3 im = textureLod(u_film, clamp(q * (0.62 - 0.20 * z) * vec2(0.5, 0.28), -0.5, 0.5) * u_fit + 0.5, 0.0).rgb; m = mix(m, im * 1.25 + m * 0.18, smoothstep(1.0, 0.72, s) * 0.88); }
    m += halo * pow(1.0 - z, 2.5) * 1.1;
    m += vec3(1.0) * (pow(max(0.0, dot(n, normalize(vec3(-0.45, 0.62, 0.72)))), 46.0) * 1.0 + pow(max(0.0, dot(n, normalize(vec3(0.42, -0.66, 0.60)))), 12.0) * 0.16);
    c = mix(c, m * (0.92 + 0.5 * u_kick * u_heat), smoothstep(1.02, 0.985, s));
  }
  // Vòng sóng toả ra mỗi cú trống
  c += halo * exp(-abs(r - 1.0 - u_ring * 2.6) * 14.0) * exp(-u_ring * 4.5) * 0.7 * u_heat;
  o = vec4(c, 1.0);
}`;

export const ask = {
  id: "ask",
  name: "Hỏi AI",
  tags: ["code", "teen", "chill", "photo"],
  pace: [8, 8],
  fonts: ['900 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big, ui], shots, theme }) {
    const said = (text, width, size) => { const b = wrap(ui, text.split(" ").map((x) => ({ text: x })), { width, size, gap: 0.27, most: 2, lead: 1.3 }); return { ...b, half: Math.max(...b.words.map((w) => Math.abs(w.cx) + w.wide / 2)) }; };
    const scenes = shots.map((s, i) => {
      const body = wrap(big, s.words, { width: 7.5, size: 1.62, gap: 0.27, lead: 1.24, most: 5, tall: 5.7, align: -1 });
      const n = Math.floor(i / 2);
      return { ...s, i, ...body, n, question: said(s.kind === "title" ? "tối nay nghe bài gì cho hợp tâm trạng?" : QUESTIONS[(n * 5 + 2) % QUESTIONS.length], 5.6, 0.54), thought: ui.shape(THOUGHTS[(i * 3 + 1) % THOUGHTS.length]) };
    });
    const [hot, cool] = [vivid(light(theme.id), 1.9), vivid(light(theme.fn), 1.9)];
    return { scenes, big, ui, prog: gpu.backdrop(BACK), under: new Batch(256), live: new Batch(512), hot, cool, mid: mix3(mix3(hot, cool, 0.5), [0.28, 0.10, 0.95], 0.6), deep: light(theme.bgTop, 0.36), wait: ui.shape("Đang suy nghĩ…"), hint: ui.shape("Hỏi gì cũng được…") };
  },

  slide(s, t) { return t - s.scenes[shotAt(s.scenes, t)].at < 0.35 ? 0.05 : 0.008; },

  /** Quả cầu: lúc trả lời thì đứng trên lời, lúc nhạc dạo thì phình ra giữa khung. */
  orb(s, t, pulse) {
    const i = shotAt(s.scenes, t);
    const [now, was] = [s.scenes[i], s.scenes[i - 1]];
    const spot = (c) => (!c || c.kind === "beat" ? [0, 1.0, 2.9] : [0, 2.85, 1.85]);
    const go = ease.inOut(clamp((t - now.at + 0.1) / 0.5));
    const [a, b] = [spot(was ?? now), spot(now)];
    return [0.12 * sway(t * 0.7, 3), mix(a[1], b[1], go) + 0.12 * Math.sin(t * 1.4), mix(a[2], b[2], go) * (1 + 0.05 * pulse.kick(t, 6) + 0.5 * Math.exp(-pulse.bung(t) * 3)), 0];
  },

  slice(s, t, pulse) {
    const [out, words] = [s.under.clear(), s.live.clear()];
    const i = shotAt(s.scenes, s.now);
    const kick = pulse.kick(t, 8);
    const heat = pulse.heat(t);
    const white = [1.05, 1.05, 1.07];
    for (const c of [s.scenes[i - 1], s.scenes[i]]) {
      if (!c) continue;
      const now = c.i === i;
      const since = t - s.scenes[i].at;
      const gone = now ? 0 : ease.out(clamp((since + 0.02) / 0.24));
      if (gone >= 1) continue;
      const fresh = c.n !== s.scenes[c.i - 1]?.n; // câu hỏi mới hay vẫn câu hỏi cũ
      const leave = !now && s.scenes[i].n !== c.n;
      // Bong bóng câu hỏi bên phải
      if (now || leave) {
        const e = now && fresh ? ease.back(clamp((t - c.at + 0.14) / 0.3)) : 1;
        const { question: q } = c;
        const [w, h] = [q.half * 2 + 0.9, q.height + 0.62];
        const m = join2(turn2(1, 1, 0, 4.12, 6.35 + gone * 3), join2(turn2(Math.max(0.01, e), Math.max(0.01, e), (1 - e) * 0.15), turn2(1, 1, 0, -w / 2, 0)));
        const paper = mix3(s.deep, mix3([0.42, 0.42, 0.50], s.cool, 0.25), 0.34);
        shape2(out, m, w, h, { color: paper, alpha: 1 - gone, line: 0.5 });
        shape2(out, join2(m, turn2(1, 1, 0, w / 2 - 0.3, -h / 2 + 0.3)), 0.6, 0.6, { color: paper, alpha: 1 - gone, line: 0.12 });
        for (const word of q.words) stamp(out, word.shape, join2(m, turn2(word.size, word.size, 0, word.cx, word.cy)), { color: white, alpha: 1 - gone });
      }
      const left = -3.86;
      const mid = -2.45 + gone * 4;
      const top = mid + c.height / 2 + 0.52;
      if (c.kind !== "beat") {
        const on = clamp((t - c.at + 0.05) / 0.2) * (1 - gone);
        const m = turn2(0.40, 0.40, 0, left + 0.42 + c.thought.width * 0.2, top);
        shape2(out, turn2(1, 1, t * 1.5, left + 0.14, top), 0.24, 0.24, { color: mix3(s.hot, white, 0.2), alpha: on, line: 0.06 });
        stamp(out, c.thought, m, { color: mix3(s.cool, white, 0.55), alpha: on * 0.9 });
      }
      let tip = [left + 0.2, mid + c.words[0].cy, c.size];
      const from = Math.min(...c.words.map((w) => w.cx - w.wide / 2));
      for (const [k, w] of c.words.entries()) {
        const hit = t - w.t;
        if (hit < -0.04) continue;
        const e = ease.out((hit + 0.04) / 0.16);
        const flash = Math.exp(-Math.max(0, hit) * 4.2);
        const x = left + w.cx - from;
        const size = w.size * (1 + 0.05 * flash + kick * 0.012 * heat);
        const m = turn2(size, size, 0, x, mid + w.cy - (1 - e) * 0.35);
        const alpha = e * (1 - gone);
        stamp(words, w.shape, m, { color: [0, 0, 0], alpha: alpha * 0.55, soft: 0.13, grow: 0.05 });
        const n = w.shape.glyphs.length;
        if (flash > 0.03) stamp(words, w.shape, m, { color: s.hot, alpha: alpha * flash * 0.9, soft: 0.13, grow: 0.03, add: 1 }, (j) => ({ color: mix3(s.hot, s.cool, j / Math.max(1, n - 1)) }));
        stamp(words, w.shape, m, { color: white, alpha }, (j) => ({ color: mix3(white, mix3(mix3(s.hot, s.cool, j / Math.max(1, n - 1)), [1, 1, 1], 0.25), clamp(flash * 1.3)) }));
        tip = [x + w.wide / 2 + 0.42, mid + w.cy, w.size, k];
      }
      // Chấm tròn chạy theo chỗ đang gõ
      if (now && t < c.until - 0.05) {
        const big = tip[2] * 0.30 * (1 + 0.35 * kick);
        shape2(out, turn2(1, 1, 0, Math.min(4.1, tip[0]), tip[1] - 0.04), big * 4, big * 4, { color: s.cool, alpha: 0.7, kind: KIND.dot, add: 1 });
        shape2(out, turn2(1, 1, 0, Math.min(4.1, tip[0]), tip[1] - 0.04), big, big, { color: white, line: big / 2 });
      }
    }
    // Nhạc dạo: "Đang suy nghĩ…" có ánh sáng lướt qua chữ
    const scene = s.scenes[i];
    if (t < scene.words[0].t - 0.1 || scene.kind === "beat") {
      const on = clamp((t - scene.at) / 0.2) * clamp((scene.words[0].t - t) / 0.12 + (scene.kind === "beat" ? 9 : 0));
      const n = s.wait.glyphs.length;
      const y = scene.kind === "beat" ? -5.35 : 0.55;
      stamp(out, s.wait, turn2(0.56, 0.56, 0, 0, y), { color: white, alpha: on }, (j) => ({ alpha: on * (0.35 + 0.65 * Math.max(0, Math.cos((j / n - ((t * 0.9) % 1.6) + 0.3) * 4)) ** 2) }));
    }
    // Ô nhập ở đáy, sóng âm nảy theo nhạc
    const B = -7.0;
    shape2(out, turn2(1, 1, 0, 0, B), 8.3, 1.16, { color: mix3(s.cool, s.hot, 0.5 + 0.5 * Math.sin(t)), alpha: 0.55 + 0.4 * kick, line: 0.58 });
    shape2(out, turn2(1, 1, 0, 0, B), 8.22, 1.08, { color: scale3(s.deep, 0.9), alpha: 0.96, line: 0.54 });
    shape2(out, turn2(1, 1, 0, -3.58, B), 0.42, 0.06, { color: white, alpha: 0.8 });
    shape2(out, turn2(1, 1, 0, -3.58, B), 0.06, 0.42, { color: white, alpha: 0.8 });
    stamp(out, s.hint, turn2(0.42, 0.42, 0, -3.12 + s.hint.width * 0.21, B), { color: white, alpha: 0.5 });
    shape2(out, turn2(1, 1, 0, 3.56, B), 0.84, 0.84, { color: white, line: 0.42 });
    for (let k = 0; k < 5; k++) shape2(out, turn2(1, 1, 0, 3.56 + (k - 2) * 0.125, B), 0.062, 0.12 + (0.10 + 0.30 * kick) * (0.55 + 0.45 * Math.sin(t * 9 + k * 1.9 + spin(k, 1))) * (k === 2 ? 1.2 : 1), { color: [0.01, 0.01, 0.02], line: 0.03 });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.ui.texture }, { batch: words, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { image, dim }) {
    return { prog: s.prog, values: { u_time: t, u_kick: pulse.kick(t, 6), u_heat: pulse.heat(t), u_hot: s.hot, u_cool: s.cool, u_mid: s.mid, u_deep: s.deep, u_orb: ask.orb(s, t, pulse), u_ring: pulse.beat(t).age, u_dim: dim, u_has: image ? 1 : 0, ...(image && { u_film: image.tex, u_fit: image.fit }) } };
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 9);
    const bung = pulse.bung(t);
    return { tone: 0.4, cut: 0.85, glow: 0.34, sat: 1.1, vig: 0.12, grain: 0.02, light: 1.06 + 0.04 * kick + Math.exp(-bung * 5) * 0.5, split: Math.exp(-bung * 4) * 0.25 };
  },
};
