// Mẫu "Đèn lồng phố Hội": mỗi chữ viết trên một chiếc đèn lồng, hát tới chữ nào đèn ấy sáng; hết câu cả chùm đèn bay lên.

import { fitOf } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, ease, flat, light, mix, scale3, shape2, shotAt, spin, stamp, sway, turn2, vivid } from "./kit.js";
import { createStickers } from "./stickers.js";

const BACK = `uniform sampler2D u_film; uniform vec2 u_size, u_fit, u_look; uniform float u_time, u_walk, u_kick, u_has, u_dim; uniform vec3 u_hot, u_cool, u_lit;
const float HALF = 3.4;
float sq(float x) { return x * x; }
vec3 dye(float h) { return h < 0.34 ? vec3(1.5, 0.16, 0.05) : h < 0.56 ? vec3(1.5, 0.62, 0.10) : h < 0.72 ? u_hot * 1.3 : h < 0.86 ? u_cool * 1.2 : vec3(1.4, 0.95, 0.30); }
/** Đèn lồng giăng ngang phố; soft là độ nhoè, soi dưới nước thì nhoè nhiều. */
vec3 lamps(vec3 eye, vec3 d, float soft) {
  vec3 c = vec3(0.0); float first = 5.2 - mod(u_walk, 1.9), base = floor(u_walk / 1.9);
  for (float i = 0.0; i < 12.0; i++) {
    float z = first + i * 1.9, row = base + i; vec2 q = eye.xy + d.xy * z;
    float slot = q.x / 1.15 + 0.5 * mod(row, 2.0), id = floor(slot), h = hash(vec2(id, row)), h2 = hash(vec2(id + 7.0, row));
    float rope = 3.75 + 0.5 * sin(row * 1.7) - 0.45 * (1.0 - sq(q.x / HALF));
    vec2 f = vec2((fract(slot) - 0.5) * 1.15 - 0.04 * sin(u_time * 1.2 + h * 20.0), q.y - rope + 0.42 + 0.28 * h2);
    float size = 0.26 + 0.10 * h2, r = length(f * vec2(1.0, 1.12 + 0.4 * step(0.6, h2))) / size;
    float near = exp(-abs(z - 13.0) * 0.02), blur = soft + 0.16 * smoothstep(8.0, 4.0, z);
    float body = smoothstep(1.0 + blur, 1.0 - blur - 0.06, r) * step(abs(q.x), HALF);
    float rib = 0.72 + 0.28 * abs(cos(asin(clamp(f.x / size, -1.0, 1.0)) * 5.0));
    vec3 tone = dye(h) * (0.80 + 0.20 * sin(u_time * (1.0 + h2 * 2.0) + h * 30.0) + 0.30 * u_kick * step(0.5, h2));
    c = mix(c, tone * (0.35 + 0.95 * sqrt(max(0.0, 1.0 - min(1.0, r * r)))) * mix(rib, 1.0, min(1.0, soft * 2.0)) * near, body);
    c += tone * 0.10 * exp(-r * 1.25) * near * step(abs(q.x), HALF + 0.5);
    c += vec3(0.015) * smoothstep(0.018, 0.006, abs(q.y - rope)) * step(soft, 0.2);
  }
  return c;
}
vec3 place(vec3 eye, vec3 d, float soft) {
  vec3 c = mix(vec3(0.060, 0.028, 0.030), vec3(0.006, 0.008, 0.022), smoothstep(-0.02, 0.55, d.y));
  float at = (sign(d.x) * HALF - eye.x) / d.x, y = eye.y + d.y * at;
  if (at > 0.0 && at < 34.0) {
    float z = at + u_walk, who = sign(d.x), house = floor(z / 4.4 + who * 0.3), roof = 4.7 + 1.0 * hash(vec2(house, who));
    if (y < roof) {
      vec2 g = vec2(fract(z / 2.2 + who * 0.3) - 0.5, y);
      float old = fbm(vec2(z * 0.9, y * 0.9 + who * 4.0));
      vec3 lime = mix(vec3(0.62, 0.34, 0.075), vec3(0.50, 0.38, 0.15), hash(vec2(house, 2.0))) * (0.45 + 0.8 * old);
      // Tầng trệt cửa gỗ bức bàn hắt đèn vàng, tầng trên cửa chớp nâu
      float shop = step(abs(g.x), 0.40) * smoothstep(2.35, 2.30, y), slat = 0.6 + 0.4 * step(0.18, fract(z * 3.2));
      float lit = step(0.42, hash(vec2(floor(z / 2.2 + who * 0.3), who + 8.0)));
      lime = mix(lime, mix(vec3(0.045, 0.018, 0.009) * slat, u_lit * (0.70 + 0.5 * vnoise(vec2(z * 4.0, y * 3.0))) * slat, lit), shop);
      float up = step(abs(g.x), 0.24) * step(3.0, y) * step(y, 4.15);
      lime = mix(lime, vec3(0.055, 0.022, 0.012) * (0.6 + 0.4 * step(0.3, fract(y * 9.0))), up);
      // Mái ngói che hiên
      lime = mix(lime, vec3(0.055, 0.022, 0.016) * (0.6 + 0.6 * abs(sin(z * 13.0))), smoothstep(0.24, 0.20, abs(y - 2.68)));
      float glow = 0.16 + 0.55 * exp(-sq((y - 3.2) * 0.55)) + 0.35 * exp(-y * 0.9);
      vec3 throwLight = mix(vec3(1.4, 0.62, 0.22), mix(u_hot, u_cool, 0.5 + 0.5 * sin(z * 0.7)), 0.25);
      c = mix(vec3(0.16, 0.070, 0.040), lime * throwLight * glow + lime * shop * lit * 0.8, exp(-max(0.0, at - 4.0) * 0.050));
    }
  }
  return c + lamps(eye, d, soft);
}
void main() {
  vec2 p = (v_uv - 0.5) * 2.0 * vec2(u_size.x / u_size.y, 1.0) * 0.70;
  vec3 eye = vec3(0.10 * sin(u_time * 0.3), 1.5, 0.0), d = vec3(p.x + u_look.x, p.y + u_look.y, 1.0);
  vec3 c;
  if (u_has > 0.5) {
    c = textureLod(u_film, (v_uv - 0.5) * u_fit + 0.5, 0.0).rgb * vec3(1.06, 0.96, 0.88) * (1.12 - 0.65 * u_dim);
    vec3 l = lamps(eye, d, 0.0); c = c * (1.0 - min(0.85, max(l.r, max(l.g, l.b)))) + l;
  } else {
    c = place(eye, d, 0.0);
    if (d.y < 0.0) {
      // Mặt đường lát đá vừa tạnh mưa
      float at = -eye.y / d.y; vec2 hit = vec2(eye.x + d.x * at, at + u_walk);
      if (abs(hit.x) < HALF) {
        vec2 cell = hit * vec2(1.5, 1.1), id = floor(cell), f = abs(fract(cell) - 0.5);
        float wet = smoothstep(0.35, 0.62, fbm(hit * 0.7 + 2.0));
        vec2 n = (vec2(vnoise(hit * 7.0), vnoise(hit * 7.0 + 21.0)) - 0.5) * mix(0.10, 0.02, wet) + (vec2(hash(id), hash(id + 3.0)) - 0.5) * 0.03;
        vec3 shine = vec3(0.0);
        for (float i = 0.0; i < 3.0; i++) { vec3 r = vec3(d.x + n.x, -d.y + n.y + (i - 1.0) * 0.045, 1.0); shine += place(vec3(hit.x, 0.02, at) * vec3(1.0, 1.0, 0.0), r / vec3(1.0, 1.0, 1.0), 0.55); }
        float seam = smoothstep(0.5, 0.46, max(f.x, f.y));
        c = vec3(0.020, 0.013, 0.012) * (0.5 + hash(id + 5.0)) + shine / 3.0 * mix(0.26, 0.62, wet) * mix(0.55, 1.0, seam);
        c = mix(c, vec3(0.16, 0.070, 0.040), 1.0 - exp(-max(0.0, at - 4.0) * 0.05));
      }
    }
  }
  o = vec4(c, 1.0);
}`;

// Mỗi câu có mấy chữ thì chia hàng thế nào
const ROWS = { 1: [1], 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 1, 2], 6: [2, 2, 2] };

export const lantern = {
  id: "lantern",
  name: "Đèn lồng phố Hội",
  tags: ["3d", "chill", "photo"],
  about: /\b(hoi an|trung thu|den long|pho co|chu cuoi|hang nga|ong trang)\b/,
  pace: [4, 2],
  fonts: ['700 {}px "Charm", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [ink], shots, theme }) {
    const dyes = [[1, 0.07, 0.03], [1, 0.40, 0.04], vivid(light(theme.id), 2.4), [1, 0.68, 0.10], vivid(light(theme.fn), 2.2), [1, 0.10, 0.22]];
    const own = film.count > 0;
    const scenes = biteShots(shots, 6, 40).map((s, i) => {
      // Có ảnh của khách thì đèn nhỏ lại, treo nửa dưới cho hở mặt người
      const many3 = s.words.length;
      const rows = own ? [[1], [2], [3], [2, 2], [3, 2], [3, 3]][many3 - 1] ?? [3, 3] : ROWS[many3] ?? [2, 2, 2];
      const box = own ? (rows[0] === 3 ? 3.15 : 4) : rows.length === 1 ? 6.6 : rows.length === 2 ? 4.7 : 4.35;
      const step = box * 0.80;
      let n = 0;
      const lights = rows.flatMap((many, r) => Array.from({ length: many }, (_, c) => {
        const w = s.words[n];
        const shape = ink.shape(w.text);
        const x = many === 1 ? spin(i, n) * 0.35 : (c - (many - 1) / 2) * (many === 3 ? 2.92 : 4.25);
        const y = (own ? -3.2 : 0.75) + ((rows.length - 1) / 2 - r) * step + (many === 2 ? (c ? -0.28 : 0.28) : many === 3 ? (c === 1 ? -0.3 : 0.15) : 0);
        const one = { ...w, shape, x, y, box, size: Math.min(box * 0.34, (box * 0.66) / Math.max(0.5, shape.width)), dye: dyes[(i * 2 + n * 5) % dyes.length], k: n };
        n += 1;
        return one;
      }));
      return { ...s, i, lights };
    });
    return { scenes, film, ink, gpu, stickers: createStickers(gpu, ["lantern", "trim"]), glow: new Batch(64), body: new Batch(64), text: new Batch(256), prog: gpu.backdrop(BACK), hot: vivid(light(theme.id), 1.9), cool: vivid(light(theme.fn), 1.9) };
  },

  slide: (s, t) => (s.scenes.some((x) => Math.abs(t - x.at + 0.06) < 0.24) ? 0.09 : 0.03),

  slice(s, t, pulse) {
    const [glow, body, text] = [s.glow, s.body, s.text].map((b) => b.clear());
    const { cells } = s.stickers;
    const kick = pulse.kick(t, 5);
    const i = shotAt(s.scenes, t);
    const rise = (at, k) => ease.inOut((t - at + 0.24 - k * 0.012) / 0.36);
    for (const scene of [s.scenes[i - 1], s.scenes[i], s.scenes[i + 1]]) {
      if (!scene) continue;
      const next = s.scenes[scene.i + 1];
      const leave = next && next.at - scene.until < 1.2 ? next.at : scene.until + 0.35;
      for (const l of scene.lights) {
        // Chùm mới kéo từ dưới lên đẩy chùm cũ đi, chưa hát tới thì đèn còn tối
        const come = rise(scene.at, l.k);
        const go = rise(leave, l.k);
        if (come <= 0 || go >= 1) continue;
        const lit = clamp((t - l.t + 0.05) / 0.12);
        const flare = lit ? Math.exp(-Math.max(0, t - l.t) * 5) : 0;
        const swing = 0.035 * sway(t * 0.9, l.k + scene.i) + 0.05 * Math.exp(-Math.max(0, t - scene.at) * 1.6) * Math.sin((t - scene.at) * 5 + l.k) + kick * 0.012 * (l.k % 2 ? 1 : -1);
        const y = l.y - (1 - come) * 13 + go * 13;
        const seen = clamp(come * 3) * clamp((1 - go) * 3);
        // Treo từ trên cao nên lắc như con lắc
        const hang = 9.5;
        const x = l.x + Math.sin(swing) * (hang - y);
        const m = turn2(1 + flare * 0.08, 1 + flare * 0.08, swing, x, y);
        const power = mix(0.13, 1.05 + 0.10 * Math.sin(t * 7 + l.k * 2) * 0.5 + 0.35 * kick + 1.1 * flare, lit);
        shape2(glow, turn2(1, 1, swing, x - Math.sin(swing) * 3, y + l.box * 0.5 + 3), 0.025, 6, { color: [0.35, 0.22, 0.10], alpha: 0.8 * seen });
        glow.push([x, y, 0], [1, 0, 0], [0, 1, 0], { box: [-l.box * 0.95, -l.box * 0.95, l.box * 0.95, l.box * 0.95], color: l.dye, alpha: seen * lit * (0.30 + 0.45 * flare + 0.12 * kick), kind: 4, add: 1 });
        body.sticker(m, l.box, l.box, cells.lantern, { color: scale3(l.dye, power * 1.1).map((v, c) => v + lit * [0.20, 0.12, 0.03][c] * power), alpha: seen });
        body.sticker(m, l.box, l.box, cells.trim, { color: scale3([1, 0.9, 0.75], mix(0.35, 0.95, lit)), alpha: seen });
        const word = [m[0] * l.size, m[1] * l.size, m[2] * l.size, m[3] * l.size, m[4], m[5] + 0.02 * l.box];
        // Đèn sáng thì chữ mực đen, đèn tối thì chữ nhũ vàng mờ
        stamp(text, l.shape, word, { color: [1, 0.85, 0.55], alpha: seen * lit * 0.75, soft: 0.10, grow: 0.05 });
        stamp(text, l.shape, word, { color: [mix(0.75, 0.020, lit), mix(0.42, 0.004, lit), mix(0.16, 0.004, lit)], alpha: seen * mix(0.75, 1, lit), grow: 0.014 });
      }
    }
    const atlas = s.ink.texture;
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: glow, atlas }, { batch: body, atlas, fill: s.stickers.tex }, { batch: text, atlas }] };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const plate = s.film.count ? s.film.plate(Math.floor(shotAt(s.scenes, t) / 3), t) : null;
    return {
      prog: s.prog, small: 1.35,
      values: {
        ...(plate ? { u_film: plate.tex, u_fit: fitOf(plate, aspect) } : { u_fit: [1, 1] }), u_has: plate ? 1 : 0, u_dim: dim, u_time: t, u_walk: t * 0.55, u_kick: pulse.kick(t, 4), u_hot: s.hot, u_cool: s.cool, u_lit: [1.25, 0.62, 0.20],
        u_look: [0.02 * sway(t * 0.4, 1), 0.10 + 0.01 * sway(t * 0.5, 4)],
      },
    };
  },

  post(s, t, pulse) {
    const bung = pulse.bung(t);
    return {
      tone: 0.7, cut: 1.0, glow: 0.45, sat: 1.12, vig: 0.5, grain: 0.045, light: 1.05, zoom: 1.01 + pulse.kick(t, 7) * 0.012 + Math.exp(-bung * 4) * 0.07,
      blur: Math.exp(-bung * 5) * 0.12, leak: 0.06, leakColor: [1.4, 0.55, 0.2], time: t, rot: 0.004 * sway(t, 5),
    };
  },
};
