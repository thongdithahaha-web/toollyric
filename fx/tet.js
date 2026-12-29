// Mẫu "Đón Tết": giao thừa bên hồ, pháo hoa nổ theo nhịp, hoa đào hoa mai rủ xuống, lời hát là câu đối viết trên giấy đỏ.

import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, dice, early, ease, flat, light, mix, planCuts, shape2, shotAt, spin, stamp, sway, turn2, vivid } from "./kit.js";
import { createStickers } from "./stickers.js";

const LAKE = -4.6; // mép nước
const [LIFE, LIFT] = [2.3, 0.6]; // pháo sáng bao lâu, bay lên mất bao lâu

const BACK = `uniform sampler2D u_film; uniform vec2 u_size, u_fit; uniform float u_time, u_kick, u_has, u_dim; uniform vec4 u_burst, u_f0, u_f1, u_f2, u_f3, u_c0, u_c1, u_c2, u_c3; uniform vec3 u_burstColor, u_tone;
float sq(float x) { return x * x; }
float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return max(d.x, d.y); }
/** Vòm cửa: chân vuông, đầu tròn. */
float arch(vec2 p, float w, float h) { return p.y > h ? length(p - vec2(0.0, h)) - w : max(abs(p.x) - w, -p.y); }
/** Tháp Rùa ba tầng giữa hồ; chân tháp ở gốc. Trả về khoảng cách thân và khoảng cách các vòm. */
vec2 tower(vec2 p) {
  float body = min(box(p - vec2(0.0, 0.42), vec2(1.02, 0.42)), min(box(p - vec2(0.0, 1.22), vec2(0.72, 0.32)), box(p - vec2(0.0, 1.88), vec2(0.42, 0.25))));
  float eave = 0.05 * sq(p.x);
  body = min(body, min(box(p - vec2(0.0, 0.88 + eave * 0.7), vec2(1.14, 0.045)), min(box(p - vec2(0.0, 1.58 + eave), vec2(0.84, 0.045)), box(p - vec2(0.0, 2.17 + 0.22 * sq(p.x)), vec2(0.55, 0.045)))));
  body = min(body, max(abs(p.x) * 0.75 + p.y - 2.50, 2.18 - p.y));
  float hole = min(arch(vec2(abs(p.x) - 0.62, p.y - 0.10), 0.17, 0.30), arch(p - vec2(0.0, 0.10), 0.20, 0.34));
  hole = min(hole, min(arch(vec2(abs(p.x) - 0.44, p.y - 1.00), 0.12, 0.20), arch(p - vec2(0.0, 1.00), 0.14, 0.22)));
  return vec2(body, min(hole, length(p - vec2(0.0, 1.88)) - 0.13));
}
/** Một quả pháo: ba lớp tia, đầu tia sáng, đuôi tàn dần, cả chùm rủ xuống. f = chỗ nổ, tuổi, cỡ; k = màu, kiểu. */
vec3 burst(vec2 p, vec4 f, vec4 k) {
  float age = f.z; vec2 q = p - f.xy;
  if (age > ${LIFE.toFixed(1)}) return vec3(0.0);
  if (age < 0.0) {
    float u = 1.0 + age / ${LIFT.toFixed(1)}; if (u < 0.0) return vec3(0.0);
    float y = mix(${LAKE.toFixed(2)}, f.y, 1.0 - (1.0 - u) * (1.0 - u)); vec2 w = p - vec2(f.x + 0.06 * sin(p.y * 5.0), y);
    return vec3(1.6, 1.0, 0.5) * (exp(-w.x * w.x * 900.0) * smoothstep(-1.5, 0.0, w.y) * step(w.y, 0.0) * 0.9 + exp(-dot(w, w) * 260.0) * 2.0);
  }
  float R = f.w * (1.0 - exp(-age * 3.2)); if (length(q) > f.w * 1.6 + 1.0) return vec3(0.0);
  q.y += (0.30 + 0.75 * step(1.5, k.w)) * age * age * min(1.4, length(q) / R);
  float l = length(q), a = atan(q.y, q.x) / 6.2832, fade = smoothstep(${LIFE.toFixed(1)}, 0.8, age); vec3 c = vec3(0.0);
  for (float s = 0.0; s < 3.0; s++) {
    float n = 38.0 - s * 11.0, u = (a + 0.5) * n + s * 0.37 + f.x, id = floor(u), h = hash(vec2(mod(id, n), s + floor(f.x * 90.0)));
    float off = (fract(u) - 0.5 - (h - 0.5) * 0.45) * 6.2832 / n * l;
    float head = R * (1.0 - s * 0.29) * (0.84 + 0.20 * h), tail = head * mix(0.10, 0.62, smoothstep(0.0, 1.1, age)) * (1.0 - 0.5 * step(1.5, k.w));
    float along = smoothstep(tail, head, l) * step(l, head), spark = 0.45 + 0.55 * step(0.35, hash(vec2(id, floor(u_time * 18.0) + s)));
    vec3 tone = mix(k.rgb, s == 1.0 ? vec3(1.6, 1.2, 0.7) : k.rgb, 0.7);
    c += tone * along * along * exp(-off * off * 1500.0) * 1.5 + mix(tone, vec3(1.8), 0.55) * exp(-(off * off + (l - head) * (l - head)) * 420.0) * 2.2 * mix(1.0, spark, smoothstep(0.5, 1.0, age));
  }
  return c * fade + k.rgb * exp(-dot(q, q) * 1.1) * exp(-age * 8.0) * 2.5;
}
vec3 fires(vec2 p) { return burst(p, u_f0, u_c0) + burst(p, u_f1, u_c1) + burst(p, u_f2, u_c2) + burst(p, u_f3, u_c3); }
vec3 view(vec2 p) {
  float y = p.y - (${LAKE.toFixed(2)});
  vec3 c = mix(vec3(0.095, 0.030, 0.070), vec3(0.008, 0.012, 0.050), smoothstep(0.0, 8.0, y));
  c += u_tone * 0.055 * exp(-y * 0.16) + vec3(0.45, 0.16, 0.05) * 0.30 * exp(-y * 0.75);
  // Khói pháo hoa bắt màu quả vừa nổ
  float smoke = fbm(vec2(p.x * 0.35 + u_time * 0.05, p.y * 0.42));
  float l = length(p - u_burst.xy);
  c += u_burstColor * u_burst.z * (0.16 * exp(-l * 0.26) + 0.30 * smoothstep(0.38, 0.8, smoke) * exp(-l * 0.32));
  c += fires(p);
  // Phố bên kia hồ
  float x = p.x * 1.5, id = floor(x), h = 0.25 + 0.95 * hash(vec2(id, 4.0));
  float block = smoothstep(0.03, -0.03, y - h);
  vec2 g = vec2(fract(x) * 4.0, y * 5.5); float on = step(0.45, hash(floor(g) + id * 3.0)) * step(0.25, fract(g.x)) * step(0.35, fract(g.y));
  c = mix(c, vec3(0.012, 0.009, 0.018) + on * vec3(0.95, 0.55, 0.20) * 0.50 * (0.6 + 0.4 * hash(floor(g))), block);
  // Hàng cây ven hồ treo đèn nháy
  float tree = y - 0.32 - 0.30 * fbm(vec2(p.x * 1.3, 2.0)) - 0.08 * vnoise(vec2(p.x * 9.0, 1.0));
  c = mix(c, vec3(0.006, 0.010, 0.008), smoothstep(0.03, -0.03, tree));
  vec2 b = vec2(p.x * 5.0, y * 5.0); float bulb = hash(floor(b) + 2.0);
  c += (bulb > 0.8 ? vec3(1.2, 0.25, 0.10) : vec3(1.2, 0.75, 0.25)) * step(0.62, bulb) * smoothstep(0.22, 0.05, length(fract(b) - 0.5)) * step(tree, -0.06) * (0.5 + 0.5 * sin(u_time * 3.0 + bulb * 60.0));
  vec2 t = tower(vec2(p.x, y - 0.10) / 1.05);
  vec3 stone = vec3(1.0, 0.62, 0.24) * (0.30 + 0.55 * exp(-abs(fract(y * 0.9) - 0.2) * 2.0)) * (0.75 + 0.4 * vnoise(p * 7.0));
  c = mix(c, stone, smoothstep(0.02, -0.02, t.x));
  c = mix(c, vec3(1.3, 0.55, 0.12) * (0.55 + 0.3 * u_kick), smoothstep(0.02, -0.02, max(t.x, t.y)));
  float isle = max(y - 0.16 + 0.05 * sq(p.x) - 0.05 * vnoise(vec2(p.x * 8.0, 0.0)), 0.0);
  return mix(c, vec3(0.010, 0.016, 0.008), step(isle, 0.0) * step(abs(p.x), 1.75));
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  vec3 c;
  if (u_has > 0.5) {
    c = textureLod(u_film, (v_uv - 0.5) * u_fit + 0.5, 0.0).rgb * (0.98 - 0.7 * u_dim);
    c += u_burstColor * u_burst.z * 0.10 * exp(-length(p - u_burst.xy) * 0.3) + fires(p) * 0.85;
  } else if (p.y > ${LAKE.toFixed(2)}) c = view(p);
  else {
    float far = ${LAKE.toFixed(2)} - p.y;
    float wave = vnoise(vec2(p.x * 1.4 + u_time * 0.3, far * 7.0 / (0.4 + far) * 3.0 + u_time * 0.9)) + 0.5 * vnoise(vec2(p.x * 3.8 - u_time * 0.4, far * 14.0 + u_time * 1.3));
    vec2 m = vec2(p.x + (wave - 0.75) * (0.10 + 0.34 * far), ${LAKE.toFixed(2)} + far * 1.25 + (wave - 0.75) * 0.5 * far);
    c = view(m) * mix(0.72, 0.42, smoothstep(0.0, 3.4, far)) + vec3(0.002, 0.004, 0.012);
    c += u_burstColor * u_burst.z * 0.22 * smoothstep(0.85, 1.25, wave) * exp(-abs(p.x - u_burst.x) * 0.55);
  }
  o = vec4(c, 1.0);
}`;

// Giấy điều: đỏ thắm, rắc nhũ vàng, viền kỷ hà, hai đầu trục gỗ
const PAPER = `uniform float u_wide, u_tall;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(u_wide, u_tall), h = vec2(u_wide, u_tall) * 0.5;
  float fiber = 0.5 * vnoise(p * vec2(3.0, 40.0)) + 0.5 * fbm(p * 2.2);
  vec3 c = vec3(0.62, 0.012, 0.018) * (0.74 + 0.42 * fiber) * (0.86 + 0.20 * smoothstep(-h.x, h.x, p.x));
  float fleck = vnoise(p * 9.0 + 3.0) * vnoise(p * 23.0);
  vec3 gold = vec3(1.0, 0.62, 0.16) * (0.65 + 0.7 * vnoise(p * vec2(6.0, 2.0)));
  c = mix(c, gold, smoothstep(0.66, 0.74, fleck) * 0.6);
  float e = min(h.x - abs(p.x), h.y - 0.42 - abs(p.y));
  c = mix(c, gold, smoothstep(0.022, 0.0, abs(e - 0.13)) + 0.7 * smoothstep(0.016, 0.0, abs(e - 0.21)));
  // Hoa văn góc
  vec2 k = h - vec2(0.0, 0.42) - abs(p); float key = max(abs(k.x - 0.42), abs(k.y - 0.42));
  c = mix(c, gold, smoothstep(0.022, 0.0, abs(key - 0.14)) * step(k.x, 0.6) * step(k.y, 0.6));
  if (abs(p.y) > h.y - 0.36) { float r = (abs(p.y) - h.y + 0.18) / 0.18; c = mix(vec3(0.16, 0.050, 0.016), vec3(0.62, 0.27, 0.08), sqrt(max(0.0, 1.0 - r * r))) * (0.8 + 0.3 * vnoise(p * vec2(2.0, 30.0))); }
  o = vec4(c, 1.0);
}`;

const FIRE = [[1.6, 0.95, 0.35], [1.7, 0.22, 0.12], [1.5, 0.35, 0.95], [0.35, 1.3, 0.6], [0.35, 0.8, 1.8]];

export const tet = {
  id: "tet",
  name: "Đón Tết",
  tags: ["remix", "photo"],
  about: /\b(tet|(?<!thanh )xuan|giao thua|nam moi|happy new year)\b/,
  pace: [4, 2],
  fonts: ['400 {}px "Protest Revolution", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [brush], shots, theme, pulse }) {
    // Có ảnh của khách thì hai tấm câu đối nép sát mép cho hở mặt người.
    const own = film.count > 0;
    const scenes = biteShots(shots, 10, 90).map((s, i) => {
      const n = s.words.length;
      const two = own || n > 4;
      const cut = two ? Math.ceil(n / 2) : n;
      const sheets = (two ? [s.words.slice(0, cut), s.words.slice(cut)] : [s.words]).filter((x) => x.length).map((words, k, all) => {
        const wide = !two ? 4.7 : own ? 2.55 : 3.55;
        const tall = own ? 9.4 : 9;
        const x = !two ? 0 : (all.length === 1 ? -1 : k ? 1 : -1) * (own ? 3.08 : 2.28);
        const room = (tall - 1.7) / Math.max(words.length, two ? 3 : 2);
        const spots = words.map((w, r) => {
          const shape = brush.shape(w.text);
          return { ...w, shape, size: Math.min(room * 0.86, 2.7, (wide - 0.85) / Math.max(0.4, shape.width)), y: ((words.length - 1) / 2 - r) * room };
        });
        return { words: spots, wide, tall, x, y: own ? 1.0 : 2.35, k };
      });
      return { ...s, i, sheets };
    });
    const tone = vivid(light(theme.id), 1.8);
    const shows = planCuts(pulse.music, (heat) => (heat > 0.55 ? 2 : 4)).slice(1).map((c, n) => ({
      t: c.t, n, x: (n % 2 ? 1 : -1) * (0.4 + dice(n, 1) * 3.4), y: 3.0 + dice(n, 2) * 3.4, size: 2.8 + dice(n, 3) * 1.7, kind: Math.floor(dice(n, 4) * 3), color: n % 2 ? tone.map((v) => v * 1.6) : FIRE[Math.floor(dice(n, 5) * FIRE.length)],
    }));
    return { scenes, shows, tone, film, brush, gpu, own, stickers: createStickers(gpu, ["daoBranch", "maiBranch", "petal", "dao", "mai"]), sheets: new Batch(8), limbs: new Batch(8), flowers: new Batch(64), text: new Batch(256), shade: new Batch(8), prog: gpu.backdrop(BACK), paper: gpu.backdrop(PAPER) };
  },

  slide: (s, t) => (t - s.scenes[shotAt(s.scenes, t)].at < 0.35 ? 0.05 : 0.03),

  slice(s, t, pulse) {
    const [sheets, limbs, flowers, text, shade] = [s.sheets, s.limbs, s.flowers, s.text, s.shade].map((b) => b.clear());
    const { cells } = s.stickers;
    const kick = pulse.kick(t, 6);
    // Câu đối thả xuống, viết xong từng chữ, hết câu thì cuộn lên
    const i = shotAt(s.scenes, t);
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const out = early(scene, 0.22);
      for (const p of scene.sheets) {
        const down = ease.out((t - scene.at + 0.10 - p.k * 0.05) / 0.34);
        const up = ease.inOut((t - scene.until + out) / (out + 0.05));
        const open = down * (1 - up);
        if (open <= 0.02 || t < scene.at - 0.1) continue;
        const rot = 0.008 * sway(t * 0.9, p.k + 2) + kick * 0.004 * (p.k ? 1 : -1);
        const mid = p.y + (p.tall / 2) * (1 - open);
        const high = p.tall * open;
        shape2(shade, turn2(1, 1, rot, p.x + 0.12, mid - 0.16), p.wide + 0.2, high + 0.2, { color: [0, 0, 0], alpha: 0.5, soft: 0.3 });
        sheets.photo(turn2(1, 1, rot, p.x, mid), p.wide, high, [0, 1 - open, 1, 1], {});
        // Trục gỗ dưới luôn thấy, lăn theo tấm giấy
        sheets.photo(turn2(1, 1, rot, p.x, mid - high / 2 + 0.18), p.wide + 0.34, 0.36, [0, 0, 1, 0.36 / p.tall], {});
        for (const w of p.words) {
          const e = clamp((t - w.t + 0.05) / 0.22);
          if (e <= 0 || p.y + w.y < mid - high / 2 + 0.5) continue;
          const [c, r] = [Math.cos(rot), Math.sin(rot)];
          const size = w.size * (1 + 0.16 * Math.exp(-Math.max(0, t - w.t) * 8));
          const m = turn2(size, size, rot, p.x - w.y * r, p.y + w.y * c);
          const many = w.shape.glyphs.length;
          const each = (j) => ({ q: { alpha: clamp(e * (many + 1.5) - j) } });
          stamp(text, w.shape, [...m.slice(0, 4), m[4] + 0.035, m[5] - 0.05], { color: [0.16, 0, 0.002], alpha: e, soft: 0.05, grow: 0.03 }, each);
          stamp(text, w.shape, m, { color: [1.15, 0.72, 0.16].map((v) => v * (1 + 1.2 * Math.exp(-Math.max(0, t - w.t) * 6))), alpha: e }, each);
        }
      }
    }
    // Cành đào góc trái, cành mai góc phải, cánh hoa bay
    const breeze = 0.02 * Math.sin(t * 0.9) + 0.012 * Math.sin(t * 2.3);
    const limb = (cell, x, y, size, rot, flip = 1) => {
      const [c, r] = [Math.cos(rot), Math.sin(rot)];
      limbs.sticker([c * flip, r * flip, -r, c, x, y], size, size, cell, {});
    };
    limb(cells.daoBranch, -3.45, 7.05, 4.7, breeze);
    limb(cells.maiBranch, 2.75, -5.55, 5.4, Math.PI + 0.55 - breeze, -1);
    limb(cells.maiBranch, 3.6, 6.95, 3.7, -0.05 + breeze, -1);
    for (let k = 0; k < 18; k++) {
      const y = 9 - ((t * (0.8 + dice(k, 1) * 0.7) + dice(k, 2) * 18) % 18);
      flowers.sticker(turn2(1, 0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 + k)), t * spin(k, 3) * 1.6 + k, -5 + dice(k, 4) * 10 + Math.sin(t * 0.9 + k) * 0.9 + (9 - y) * 0.08, y), 0.42, 0.42, cells.petal, k % 4 === 3 ? { color: [1, 0.85, 0.2] } : {});
    }
    const atlas = s.brush.texture;
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: shade, atlas }, { batch: sheets, atlas, fill: s.sheet.tex }, { batch: limbs, atlas, fill: s.stickers.tex }, { batch: text, atlas }, { batch: flowers, atlas, fill: s.stickers.tex }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const wide = s.scenes[shotAt(s.scenes, t)].sheets[0];
    s.sheet = s.gpu.plate("giay", s.paper, { u_wide: wide.wide, u_tall: wide.tall }, 384, 1024);
    const last = s.shows.findLast((f) => f.t <= t);
    const up = s.shows.filter((f) => t > f.t - LIFT && t < f.t + LIFE).slice(-4);
    const fires = Object.fromEntries([0, 1, 2, 3].flatMap((k) => {
      const f = up[k];
      return [[`u_f${k}`, f ? [f.x, f.y, t - f.t, f.size] : [0, 0, 99, 1]], [`u_c${k}`, f ? [...f.color, f.kind] : [0, 0, 0, 0]]];
    }));
    const age = last ? t - last.t : 9;
    const plate = s.film.count ? s.film.plate(Math.floor(shotAt(s.scenes, t) / 2), t) : null;
    return {
      prog: s.prog,
      values: {
        ...(plate ? { u_film: plate.tex, u_fit: fitOf(plate, aspect) } : { u_fit: [1, 1] }), u_has: plate ? 1 : 0, u_dim: dim, u_time: t, u_kick: pulse.kick(t, 5), ...fires, u_tone: s.tone,
        u_burst: [last?.x ?? 0, last?.y ?? 0, Math.exp(-age * 1.9) * clamp(age / 0.05), 0], u_burstColor: last?.color ?? [0, 0, 0],
      },
    };
  },

  post(s, t, pulse) {
    const bung = pulse.bung(t);
    return {
      tone: 0.55, cut: 0.95, glow: 0.6, sat: 1.12, vig: 0.4, grain: 0.04, zoom: 1.01 + pulse.kick(t, 8) * 0.014 + Math.exp(-bung * 4) * 0.08, blur: Math.exp(-bung * 5) * 0.14,
    };
  },
};
