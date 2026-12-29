// Mẫu "Hai nhánh": anh và em là hai nhánh code sáng rực, tách ra ôm lấy từng câu hát rồi lại gộp về một điểm, câu sau lại tách ra.

import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, leaving, light, mix, mix3, scale3, shape2, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";

const LOOP = 11.6; // từ chỗ gộp này tới chỗ gộp sau
const REACH = 3.95; // hai nhánh dang ra xa chừng này
const SHARP = 0.42;
const SIDE = ["nhớ-em", "fix-giận-hờn", "xin-lỗi", "hẹn-hò", "hết-ghen", "kỷ-niệm", "nắm-tay", "thử-lại", "quên-đi", "về-nhà"];

const BACK = `uniform sampler2D u_film; uniform vec2 u_size, u_fit; uniform vec3 u_hot, u_cool, u_deep; uniform vec4 u_cam; uniform float u_time, u_kick, u_heat, u_has, u_dim, u_run, u_flash;
const float L = ${LOOP.toFixed(2)}, R = ${REACH.toFixed(2)}, S = ${SHARP.toFixed(2)};
float bend(float y) { float u = fract(y / L); return R * pow(max(0.0, sin(3.14159 * u)), S); }
/** Khoảng cách tới nhánh: đo theo cả chiều ngang lẫn chiều dọc, nên chỗ cong gắt ống vẫn to đều. */
float line(vec2 p, float side) {
  float x = p.x * side, a = abs(x - bend(p.y));
  if (x >= R) return a;
  if (x <= 0.0) { float v = fract(p.y / L); return length(vec2(x, min(v, 1.0 - v) * L)); }
  float y = asin(pow(x / R, 1.0 / S)) / 3.14159, u = fract(p.y / L);
  float b = abs(min(u, 1.0 - u) - y) * L;
  return a * b / max(1e-4, sqrt(a * a + b * b));
}
void main() {
  vec2 w = (v_uv - 0.5) * vec2(9.0, 16.0); float cr = cos(u_cam.w), sr = sin(u_cam.w);
  vec2 p = mat2(cr, -sr, sr, cr) * w / u_cam.z + u_cam.xy;
  vec3 c = u_deep * (1.15 - 0.6 * length((v_uv - 0.5) * vec2(0.8, 1.0)));
  if (u_has > 0.5) { vec3 im = textureLod(u_film, (v_uv - 0.5) * u_fit * 0.95 + 0.5, 1.0).rgb; c = c * 0.5 + im * (0.56 - 0.4 * u_dim); }
  // Lưới mờ và các nhánh phụ phía xa, mờ nét
  vec2 g = abs(fract(p * 0.5) - 0.5); c += u_cool * 0.016 * smoothstep(0.49, 0.5, max(g.x, g.y));
  for (float i = 0.0; i < 5.0; i++) {
    vec2 q = p * vec2(1.0, 1.0) * (0.55 + 0.09 * i) + vec2(i * 2.7 - 5.4, i * 9.0 + u_time * 0.12);
    float lane = floor(q.y / 5.0), f = smoothstep(0.55, 1.0, fract(q.y / 5.0));
    float x = mix(hash(vec2(lane, i)), hash(vec2(lane + 1.0, i)), f) * 3.0 - 1.5;
    float d = abs(q.x - x * 1.4); c += mix(u_hot, u_cool, hash(vec2(i, 2.0))) * (0.05 * smoothstep(0.16, 0.0, d) + 0.018 * exp(-d * 2.2));
  }
  // Ánh hai nhánh hắt vào trong vòng
  float inside = bend(p.y);
  c += mix(u_hot, u_cool, smoothstep(-R, R, p.x)) * 0.05 * smoothstep(1.2, -1.0, abs(p.x) - inside) * (0.6 + 0.8 * u_kick * u_heat);
  float turn = step(0.5, fract(floor(p.y / L) * 0.5)); // qua mỗi chỗ gộp hai nhánh đổi bên
  for (float k = 0.0; k < 2.0; k++) {
    float side = (k < 0.5 ? -1.0 : 1.0) * (turn > 0.5 ? -1.0 : 1.0);
    vec3 ink = k < 0.5 ? u_hot : u_cool;
    float d = line(p, side), thick = 0.125 + 0.03 * u_kick * u_heat;
    float run = p.y - u_run;
    // Gói tin chạy dọc nhánh, để lại đuôi sáng
    float m = fract(p.y / 2.9 - u_time * 0.62 - 0.37 * k); float pack = exp(-(1.0 - m) * 9.0) + 0.0;
    float done = smoothstep(0.6, -0.6, run);
    float power = mix(0.16, 1.0, done);
    c = mix(c, ink * (0.30 + 0.50 * smoothstep(thick, 0.0, d)) * power, smoothstep(thick + 0.02, thick - 0.02, d) * 0.96);
    c += mix(ink, vec3(1.0), 0.75) * smoothstep(thick * 0.42, 0.0, d) * power * (0.55 + 1.9 * pack);
    c += ink * (exp(-d * 5.5) * 0.34 + exp(-d * 1.6) * 0.075) * power * (0.8 + 0.8 * u_kick * u_heat + 1.2 * pack);
  }
  // Chỗ gộp: loé sáng
  float knot = (floor(p.y / L + 0.5)) * L; float r = length(p - vec2(0.0, knot));
  float near = exp(-abs(knot - u_run) * 0.6);
  c += mix(mix(u_hot, u_cool, 0.5), vec3(1.0), 0.5) * (exp(-r * 2.2) * 0.5 + exp(-abs(r - u_flash * 7.0) * 5.0) * exp(-u_flash * 3.0) * near * 1.5);
  o = vec4(c, 1.0);
}`;

const bend = (u) => REACH * Math.max(0, Math.sin(Math.PI * u)) ** SHARP;

export const git = {
  id: "git",
  name: "Hai nhánh",
  tags: ["code", "chill", "photo"],
  pace: [8, 4],
  fonts: ['800 {}px "JetBrains Mono", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [mono], shots, theme }) {
    const scenes = shots.map((s, i) => ({
      ...s, i, ...wrap(mono, s.words, { width: 6.35, size: 1.5, gap: 0.42, lead: 1.24, most: 5, tall: 6.4 }),
      hash: mono.shape(`${Math.floor(dice(i, 1) * 0xfffffff).toString(16).padStart(7, "0")} (HEAD → ${SIDE[Math.floor(dice(i, 4) * SIDE.length)]})`), merge: mono.shape(["merge em → anh", "merge anh → em", "gộp: hết giận", "merge: về bên nhau"][i % 4]),
    }));
    return { scenes, film, mono, prog: gpu.backdrop(BACK), live: new Batch(900), hot: vivid(light(theme.id), 2.2), cool: vivid(light(theme.fn), 2.2), deep: light(theme.bgTop, 0.42), pale: light(theme.cursor), names: ["anh", "em"].map((x) => mono.shape(x)) };
  },

  slide(s, t) { return t - s.scenes[shotAt(s.scenes, t)].at < 0.5 ? 0.09 : 0.01; },

  /** Máy trượt từ vòng trước lên vòng sau, đứng ở giữa vòng của câu đang hát. */
  cam(s, t, pulse) {
    const i = shotAt(s.scenes, t);
    const go = ease.inOut(clamp((t - s.scenes[i].at + 0.16) / 0.62));
    const run = clamp((t - s.scenes[i].at) / Math.max(1, s.scenes[i].until - s.scenes[i].at));
    const y = (i - 0.5 + go) * LOOP + (run - 0.5) * 0.5;
    const kick = pulse.kick(t, 7) * pulse.heat(t);
    return [0.10 * sway(t * 0.5, 2), i === 0 ? 0.5 * LOOP - (1 - go) * 3 + (run - 0.5) * 0.5 : y, 1.0 - 0.10 * Math.sin(Math.PI * go) + kick * 0.02, 0.022 * sway(t * 0.4, 5) + 0.05 * Math.sin(Math.PI * go) * (i % 2 ? 1 : -1)];
  },

  slice(s, t, pulse) {
    const out = s.live.clear();
    const [cx, cy, zoom, rot] = git.cam(s, t, pulse);
    const [c, r] = [Math.cos(rot) * zoom, Math.sin(rot) * zoom];
    // Toạ độ của sơ đồ nhánh đổi ra khung hình
    const at = (x, y, g = 1) => { const [dx, dy] = [x - cx, y - cy]; return turn2(g * zoom, g * zoom, rot, dx * c - dy * r, dx * r + dy * c); };
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const i = shotAt(s.scenes, t);
    for (let k = Math.max(0, i - 1); k <= Math.min(s.scenes.length - 1, i + 1); k++) {
      const scene = s.scenes[k];
      const mid = (k + 0.5) * LOOP;
      const swap = k % 2 ? -1 : 1;
      const past = k < i ? 0.4 : 1;
      const born = k > i ? 0 : clamp((t - scene.at + 0.1) / 0.3);
      // Chỗ gộp phía dưới vòng
      {
        const base = k * LOOP;
        const pop = k > i ? 0.7 : 1 + 0.8 * Math.exp(-Math.max(0, t - scene.at) * 5);
        shape2(out, at(0, base), 1.0 * pop, 1.0 * pop, { color: [0.01, 0.01, 0.02], line: 0.5 * pop });
        shape2(out, at(0, base), 1.0 * pop, 1.0 * pop, { color: scale3(s.pale, 1.4), kind: KIND.ring, line: 0.13 });
        shape2(out, at(0, base), 0.42 * pop, 0.42 * pop, { color: scale3(mix3(s.hot, s.cool, 0.5), 1.6), line: 0.21 * pop });
        if (k > 0 && scene.kind !== "beat") {
          const w = scene.merge.width * 0.34 + 0.5;
          shape2(out, at(0, base - 0.98), w, 0.62, { color: [0.02, 0.02, 0.035], alpha: 0.82 * born, line: 0.31 });
          stamp(out, scene.merge, at(0, base - 0.98, 0.34), { color: scale3(s.pale, 0.95), alpha: born });
        }
      }
      // Tên nhánh gắn trên hai ống
      [0, 1].forEach((n) => {
        const side = (n ? 1 : -1) * swap;
        const u = 0.115;
        const spot = [side * bend(u), (k + u) * LOOP];
        const ink = n ? s.cool : s.hot;
        const w = s.names[n].width * 0.46 + 0.5;
        shape2(out, at(spot[0], spot[1]), w, 0.72, { color: scale3(ink, 0.55), alpha: born * past, line: 0.2 });
        stamp(out, s.names[n], at(spot[0], spot[1], 0.46), { color: [1, 1, 1], alpha: born * past });
      });
      const gone = k < i ? leaving(scene, t, 0.3) : 0;
      if (gone >= 1 || k > i) continue;
      stamp(out, scene.hash, at(0, mid + scene.height / 2 + 0.55, 0.33), { color: mix3(s.hot, s.cool, 0.5), alpha: born * (1 - gone) * 0.95 });
      for (const [n, w] of scene.words.entries()) {
        const hit = t - w.t;
        if (hit < -0.05) continue;
        const e = ease.back((hit + 0.05) / 0.2);
        const flash = Math.exp(-Math.max(0, hit) * 5);
        const size = w.size * mix(0.5, 1, e) * (1 + kick * 0.03 * heat);
        const m = at(w.cx, mid + w.cy, size);
        const alpha = clamp(e * 2) * (1 - gone);
        const side = n % 2 ? 1 : -1;
        const ink = side * swap < 0 ? s.hot : s.cool;
        // Mỗi chữ là một commit: nút sáng lên trên nhánh bên trái hoặc bên phải
        const u = 0.5 + w.cy / LOOP;
        const knot = at(side * bend(u), mid + w.cy);
        const big = 0.52 * ease.back(clamp((hit + 0.05) / 0.18)) * (1 + 0.6 * flash);
        shape2(out, knot, 1.5 * big + 0.6, 1.5 * big + 0.6, { color: ink, alpha: 0.6 * flash, kind: KIND.dot, add: 1 });
        shape2(out, knot, big, big, { color: [0.01, 0.01, 0.02], line: big / 2 });
        shape2(out, knot, big, big, { color: mix3(scale3(ink, 1.4), [1.4, 1.4, 1.4], 0.4 + 0.6 * flash), kind: KIND.ring, line: 0.09 });
        stamp(out, w.shape, m, { color: [0, 0, 0], alpha: alpha * 0.7, soft: 0.13, grow: 0.06 });
        stamp(out, w.shape, m, { color: ink, alpha: alpha * (0.28 + 0.7 * flash), soft: 0.13, grow: 0.02, add: 1 });
        stamp(out, w.shape, m, { color: mix3([1.12, 1.1, 1.12], ink, 0.45 * flash), alpha });
      }
    }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.mono.texture }] };
  },

  backdrop(s, t, pulse, { image, dim }) {
    const i = shotAt(s.scenes, t);
    const scene = s.scenes[i];
    const cam = git.cam(s, t, pulse);
    const done = clamp((t - scene.at) / Math.max(0.6, scene.until - scene.at));
    return { prog: s.prog, values: { u_time: t, u_kick: pulse.kick(t, 6), u_heat: pulse.heat(t), u_hot: s.hot, u_cool: s.cool, u_deep: s.deep, u_cam: cam, u_run: (i + mix(0.15, 1.0, ease.inOut(clamp(done * 1.15)))) * LOOP, u_flash: Math.min(6, t - scene.at), u_dim: dim, u_has: image ? 1 : 0, ...(image && { u_film: image.tex, u_fit: image.fit }) } };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 9);
    const bung = pulse.bung(t);
    return { tone: 0.55, cut: 0.72, glow: 0.46, sat: 1.12, vig: 0.4, grain: 0.03, light: 1.1 + Math.exp(-bung * 5) * 0.6, split: kick * kick * 0.05 * heat + Math.exp(-bung * 4) * 0.3 };
  },
};
