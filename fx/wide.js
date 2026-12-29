// Mẫu "0,5 quay mờ": chụp bằng ống kính góc rộng 0,5, vung máy theo phách, đèn chớp đứng hình còn ánh sáng kéo thành vệt.

import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, dice, ease, flat, light, mix, mix3, shape2, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";

const REEL = ["troi", "thanhpho", "phuong", "pho", "duong"];
const SWING = 0.34; // vung máy hết chừng này giây

const BACK = `uniform sampler2D u_a, u_b; uniform vec2 u_size, u_fitA, u_fitB; uniform vec4 u_now, u_was; uniform vec3 u_hot, u_cool; uniform float u_go, u_gain, u_flash, u_drag, u_low, u_time;
vec2 fold(vec2 p) { return abs(mod(p + 1.0, 2.0) - 1.0); }
vec3 film(bool old, vec2 p, vec4 cam, float lod) {
  float r = cam.y; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * p / cam.x + cam.zw;
  q = fold(q / vec2(1.125, 2.0) + 0.5) - 0.5;
  return old ? textureLod(u_b, q * u_fitB + 0.5, lod).rgb : textureLod(u_a, q * u_fitA + 0.5, lod).rgb;
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(1.125, 2.0);
  // Ống kính 0,5: giữa hình phồng to, càng ra mép càng bị kéo giãn
  float r2 = dot(p, p); p *= 0.74 + 0.30 * r2 - 0.05 * r2 * r2;
  vec3 still = film(false, p, u_now, 0.0), drag = vec3(0.0), top = vec3(0.0);
  float j = hash(gl_FragCoord.xy), n = u_drag > 0.12 ? 16.0 : 6.0; // máy đứng yên thì không cần lấy nhiều mẫu
  for (float i = 0.0; i < n; i++) {
    float k = (i + j) / n;
    vec3 c = film(u_go < 1.0 && k > u_go, p, mix(u_now, u_was, k), 0.6);
    drag += c * (1.25 - 0.5 * k); top = max(top, c * (1.0 - 0.35 * k));
  }
  drag /= n;
  // Hình rõ do đèn chớp, chồng lên vệt kéo do màn trập mở lâu
  vec3 blur = mix(drag, top, 0.42);
  vec3 c = mix(blur, still, clamp(0.62 - 0.55 * u_drag + u_flash * 0.5, 0.0, 1.0));
  float near = exp(-r2 * 1.5);
  float y = (v_uv.y - 0.5) * 16.0 - u_low;
  c *= u_gain * (0.86 + 0.30 * near) * (1.0 + u_flash * 1.3 * near) * (1.0 - 0.34 * exp(-y * y * 0.10));
  // Đèn màu hắt vào hai mép ống kính
  float side = smoothstep(0.10, 0.75, length((v_uv - 0.5) * vec2(1.0, 0.72)));
  vec3 leak = mix(u_hot, u_cool, smoothstep(0.25, 0.75, v_uv.y + 0.12 * sin(u_time * 0.8 + v_uv.x * 3.0)));
  c = mix(c, leak * (0.10 + 0.95 * dot(c, vec3(0.3, 0.59, 0.11))), 0.62 * side) + leak * side * (0.05 + 0.30 * u_flash);
  o = vec4(c, 1.0);
}`;

export const wide = {
  id: "wide",
  name: "0,5 quay mờ",
  tags: ["teen", "remix", "photo"],
  pace: [4, 2],
  fonts: ['italic 900 {}px "Be Vietnam Pro", "JetBrainsMono"', '700 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big, ui], shots, theme, pulse }) {
    const scenes = biteShots(shots, 4, 15).map((s, i) => ({ ...s, i, ...wrap(big, s.words.map((w) => ({ ...w, text: w.text.toLocaleLowerCase("vi") })), { width: 6.7, size: 2.0, gap: 0.2, lead: 1.02, most: 3, tall: 6 }) })).map((s) => ({ ...s, star: s.words.length > 1 ? s.words.reduce((a, w, k) => (w.shape.glyphs.length >= s.words[a].shape.glyphs.length ? k : a), 0) : -1 }));
    // Mỗi cú vung: tới góc máy mới, cứ vài cú thì sang ảnh khác.
    const { beats, heat, hop } = pulse.music;
    const swings = [{ t: -9, pic: 0, cam: [1, 0, 0, 0] }];
    let wait = 0;
    for (const b of beats) {
      if (--wait > 0) continue;
      const hot = heat[Math.round(b.t / hop)] ?? 0.5;
      const step = hot > 0.6 ? 1 : 2;
      if (b.bar % step) { wait = 1; continue; }
      const n = swings.length;
      const d = n % 2 ? 1 : -1;
      const pic = swings[n - 1].pic + (b.bar === 0 ? 1 : 0);
      swings.push({ t: b.t, pic, cam: [n % 4 === 2 ? 1.34 : 1.02 + dice(n, 1) * 0.14, d * (0.07 + dice(n, 2) * 0.13), d * (0.02 + dice(n, 3) * 0.05), spin(n, 4) * 0.045] });
      wait = step;
    }
    for (const w of swings) w.at = w.t - 0.05;
    const hot = vivid(light(theme.id, 1.15), 2);
    return { scenes, swings, film, big, ui, prog: gpu.backdrop(BACK), live: new Batch(1024), tool: new Batch(128), hot, cool: vivid(light(theme.fn, 1.1), 2), tint: mix3([1, 1, 1], hot, 0.72), pills: [",5", "1×", "2", "3"].map((x) => ui.shape(x)), mode: ["VIDEO", "ẢNH", "CHÂN DUNG"].map((x) => ui.shape(x)) };
  },

  /** Góc máy lúc này: vọt quá đà một chút rồi mới đứng lại. */
  cam(s, t) {
    let i = shotAt(s.swings, t);
    const [to, from] = [s.swings[i], s.swings[Math.max(0, i - 1)]];
    const go = ease.back((t - to.at) / SWING);
    const cam = to.cam.map((v, k) => mix(from.cam[k], v, go));
    cam[0] *= 1 + 0.03 * sway(t * 0.8, 1);
    cam[1] += 0.02 * sway(t * 0.9, 2);
    cam[2] += 0.012 * sway(t * 1.1, 3);
    cam[3] += 0.012 * sway(t, 4);
    return { cam, i };
  },

  slide: () => 0.10,

  slice(s, t, pulse) {
    const [out, tool] = [s.live.clear(), s.tool.clear()];
    const kick = pulse.kick(t, 9);
    const { cam } = wide.cam(s, t);
    const low = s.film.count ? -2.7 : -1.2;
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const mine = scene === s.scenes[i];
      const gone = mine ? 0 : clamp((t - s.scenes[i].at) / 0.12);
      if (gone >= 1) continue;
      // Chữ dính trên hình nên cũng lắc theo máy, còn kéo lại vài bóng mờ phía sau.
      for (let g = 4; g >= 0; g--) {
        const past = g ? wide.cam(s, t - g * 0.028).cam : cam;
        const [tilt, zoom, dx, dy] = [-past[1] * 0.62, past[0] ** 0.5 * (1 + kick * 0.04) * (1 + gone * 0.5), -past[2] * 7, -past[3] * 14];
        const [c, r] = [Math.cos(tilt) * zoom, Math.sin(tilt) * zoom];
        for (const [k, w] of scene.words.entries()) {
          const hit = t - w.t - g * 0.012;
          if (hit < -0.06) continue;
          const e = ease.out((hit + 0.06) / 0.16);
          const from = (1 - e) * (scene.i % 2 ? 5 : -5);
          const [x, y] = [w.cx + from, w.cy];
          const m = turn2(w.size * zoom * mix(1.25, 1, e), w.size * zoom * mix(1.25, 1, e), tilt + (k % 2 ? 0.03 : -0.02), dx + x * c - y * r, low + dy + x * r + y * c);
          const alpha = clamp(e * 1.6) * (1 - gone);
          if (g) stamp(out, w.shape, m, { color: g % 2 ? s.hot : [1, 1, 1], alpha: alpha * 0.20 * (1 - g / 6), soft: 0.03 * g, add: 0.5 });
          else {
            stamp(out, w.shape, turn2(m[0] / Math.cos(tilt), m[0] / Math.cos(tilt), tilt, m[4] + 0.06, m[5] - 0.1), { color: [0, 0, 0], alpha: alpha * 0.7, soft: 0.12, grow: 0.03 });
            stamp(out, w.shape, m, { color: k === scene.star ? s.tint : [1, 1, 1], alpha });
          }
        }
      }
    }
    // Khung máy ảnh: nút phóng, chế độ quay
    const zoomed = cam[0] > 1.2 ? 1 : 0;
    shape2(tool, turn2(1, 1, 0, 0, -5.6), 4.5, 0.98, { color: [0, 0, 0], alpha: 0.34, line: 0.49 });
    s.pills.forEach((shape, k) => {
      const [on, x] = [k === zoomed, -1.65 + k * 1.1];
      shape2(tool, turn2(1, 1, 0, x, -5.6), on ? 0.86 : 0.7, on ? 0.86 : 0.7, { color: [0, 0, 0], alpha: 0.45, line: 0.43 });
      stamp(tool, shape, turn2(on ? 0.4 : 0.33, on ? 0.4 : 0.33, 0, x, -5.6), { color: on ? [1, 0.72, 0.02] : [1, 1, 1] });
    });
    s.mode.forEach((shape, k) => stamp(tool, shape, turn2(0.3, 0.3, 0, [-0.05, 1.55, 3.25][k], -6.45), { color: k ? [1, 1, 1] : [1, 0.72, 0.02], alpha: k ? 0.8 : 1 }));
    shape2(tool, turn2(1, 1, 0, -3.6, 6.9), 0.24, 0.24, { color: [1, 0.05, 0.05], alpha: Math.floor(t * 2) % 2 ? 0.25 : 1, line: 0.12 });
    const clock = s.ui.shape(`00:${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t) % 60).padStart(2, "0")}`);
    stamp(tool, clock, turn2(0.38, 0.38, 0, -3.3 + clock.width * 0.19, 6.9), { color: [1, 1, 1] });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.big.texture }, { batch: tool, atlas: s.ui.texture }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const { cam, i } = wide.cam(s, t);
    const [to, from] = [s.swings[i], s.swings[Math.max(0, i - 1)]];
    const since = t - to.at;
    const plate = (k) => s.film.plate(k, t, { slot: `wide${k % 2}`, reel: REEL, kick: pulse.kick(t, 7), small: 1.3 });
    const now = plate(to.pic);
    const turning = to.pic !== from.pic && since < SWING * 1.1;
    const was = turning ? plate(from.pic) : now;
    const past = wide.cam(s, t - 0.17).cam;
    const rush = Math.hypot((cam[0] - past[0]) * 0.8, cam[1] - past[1], (cam[2] - past[2]) * 3, (cam[3] - past[3]) * 3);
    return {
      prog: s.prog,
      values: {
        u_a: now.tex, u_b: was.tex, u_fitA: fitOf(now, aspect), u_fitB: fitOf(was, aspect), u_now: cam, u_was: past, u_go: turning ? clamp(since / 0.17) : 1,
        u_drag: clamp(rush * 7), u_flash: Math.exp(-Math.max(0, since - 0.05) * 9) * pulse.heat(t), u_gain: 1.22 - dim * 0.72, u_low: s.film.count ? -2.7 : -1.2, u_hot: s.hot, u_cool: s.cool, u_time: t,
      },
    };
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 11);
    const bung = pulse.bung(t);
    return { tone: 0.12, cut: 1.3, glow: 0.22, sat: 1.12, vig: 0.62, grain: 0.07, barrel: 0.10, split: 0.03 + kick * kick * 0.12, zoom: 1.05 + kick * 0.02 + Math.exp(-bung * 4) * 0.2, blur: Math.exp(-bung * 4) * 0.25, light: 1 + Math.exp(-bung * 7) * 0.8 };
  },
};
