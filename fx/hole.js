// Mẫu "Hố đen": vành đĩa quay quanh hố đen ghép bằng chính code của bài, ánh sáng cong theo trọng lực; hết câu thì chữ bị kéo dài ra rồi hút vào trong.

import { tokenize } from "../lyrics.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, dice, early, ease, flat, light, mix, mix3, scale3, shotAt, spin, stamp, sway, vivid, wrap } from "./kit.js";

const CORE = [0, 3.1]; // tâm hố đen trên khung 9 x 16
const ROWS = 18; // số vành chữ của đĩa
const TEXT_Y = -3.7;

const BACK = `uniform sampler2D u_code, u_film; uniform vec2 u_size, u_fit, u_core; uniform vec3 u_hot, u_cool; uniform vec4 u_cam;
uniform float u_time, u_kick, u_heat, u_spin, u_has, u_dim, u_pull;
vec3 sky(vec3 d) {
  vec3 c = vec3(0.0012, 0.0014, 0.0035);
  if (u_has > 0.5) c += textureLod(u_film, (abs(mod(d.xy * vec2(0.85, 0.48) / max(0.35, abs(d.z)) - 0.5, 2.0) - 1.0) - 0.5) * u_fit + 0.5, 1.5).rgb * (0.5 - 0.4 * u_dim); // ra khỏi mép ảnh thì soi gương ngược lại
  vec2 q = d.xy * 2.1 + d.z * vec2(1.3, -0.9);
  float neb = fbm(q + fbm(q * 1.7 + 4.0) * 1.3);
  float band = exp(-pow((d.y * 0.9 + d.x * 0.45 + 0.1) * 2.2, 2.0));
  c += (mix(u_cool, u_hot, smoothstep(0.35, 0.7, fbm(q * 0.8 + 9.0))) * 0.075 * band + u_cool * 0.008) * smoothstep(0.42, 0.95, neb) * 2.0;
  // Sao gieo trong khối chứ không theo kinh vĩ tuyến, khỏi bị dồn cục ở hai cực
  for (float i = 0.0; i < 3.0; i++) {
    vec3 g = d * (17.0 + i * 15.0), id = floor(g), f = fract(g) - 0.5;
    vec2 k = id.xy + id.z * 17.3 + i * 31.0; float h = hash(k);
    f -= (vec3(hash(k + 3.0), hash(k + 8.0), hash(k + 13.0)) - 0.5) * 0.55;
    float big = pow(hash(k + 12.0), 9.0);
    c += step(0.80 - 0.16 * band, h) * exp(-dot(f, f) * mix(340.0, 90.0, big)) * mix(vec3(0.6, 0.8, 1.4), vec3(1.4, 0.9, 0.55), hash(k + 5.0)) * (0.35 + 2.6 * big) * (0.8 + 0.3 * sin(u_time * 3.0 + h * 90.0));
  }
  return c;
}
/** Vật chất trên đĩa ở bán kính r, góc a: vệt lửa và các vành chữ code, càng gần tâm quay càng nhanh. */
vec4 disk(float r, float a, float side) {
  float k = (r - 2.35) / 5.6;
  if (k < 0.0 || k > 1.0) return vec4(0.0);
  float speed = u_spin * 2.6 / pow(r * 0.42, 1.5);
  float turn = a / 6.2832;
  float dusty = fbm(vec2(r * 2.6, (turn * 6.2832 + speed) * 1.1) * vec2(1.6, 1.0));
  float streak = fbm(vec2(r * 9.0, (turn * 6.2832 + speed) * 0.8 + 4.0));
  float gas = smoothstep(0.30, 0.85, dusty * 0.6 + streak * 0.6);
  float row = floor(k * ${ROWS.toFixed(1)}), v = fract(k * ${ROWS.toFixed(1)});
  float pace = u_spin * 2.6 / pow((2.35 + 5.6 * (row + 0.5) / ${ROWS.toFixed(1)}) * 0.42, 1.5) / 6.2832;
  float loops = 1.0 + floor(row / 6.0);
  float code = textureLod(u_code, vec2(fract((turn + pace) * loops + row * 0.37), (row + (side > 0.0 ? v : 1.0 - v)) / ${ROWS.toFixed(1)}), 1.0).r;
  float edge = smoothstep(0.0, 0.05, k) * smoothstep(1.0, 0.55, k);
  float hot = pow(1.0 - k, 2.2);
  vec3 c = mix(u_hot, vec3(1.0, 0.82, 0.62), hot) * mix(0.85, 1.7, hot);
  vec3 col = c * (gas * (0.30 + 0.5 * hot)) + mix(u_cool, vec3(1.0), 0.35 + 0.4 * hot) * code * (0.85 + 1.2 * hot);
  float wave = exp(-abs(k - fract(u_pull)) * 16.0) * u_kick * u_heat;
  return vec4(col * (1.0 + 2.0 * wave) * edge * (0.9 + 0.5 * u_kick * u_heat), clamp(edge * (gas * 0.85 + code * 0.8), 0.0, 0.96));
}
void main() {
  vec2 p = ((v_uv - 0.5) * vec2(9.0, 16.0) - u_core) / 9.0;
  float tilt = u_cam.x, yaw = u_cam.y, dist = u_cam.z;
  float cr = cos(u_cam.w), sr = sin(u_cam.w); p = mat2(cr, -sr, sr, cr) * p;
  vec3 eye = vec3(0.0, sin(tilt), cos(tilt)) * dist;
  vec3 back = normalize(eye), right = vec3(1.0, 0.0, 0.0), top = cross(back, right);
  vec3 d = normalize(right * p.x * 1.36 + top * p.y * 1.36 - back);
  // Bỏ qua đoạn đường còn xa, tia chưa cong mấy
  float b = dot(eye, d), far = b * b - dot(eye, eye) + 81.0;
  vec3 x = eye; vec3 c = vec3(0.0); float clear = 1.0; bool lost = false;
  if (far > 0.0) {
    x = eye + d * max(0.0, -b - sqrt(far));
    vec3 v = d; vec3 hv = cross(x, v); float h2 = dot(hv, hv);
    x += v * 0.12 * hash(gl_FragCoord.xy);
    for (int i = 0; i < 64; i++) {
      float r = length(x);
      if (r < 1.0) { lost = true; break; }
      if (r > 9.3 && dot(x, v) > 0.0) break;
      float dt = clamp(0.17 * (r - 0.75), 0.05, 0.62);
      vec3 a = -1.5 * h2 * x / (r * r * r * r * r);
      vec3 vn = v + a * dt; vec3 n = x + (v + vn) * 0.5 * dt;
      if (n.y * x.y < 0.0) {
        float f = x.y / (x.y - n.y); vec3 q = mix(x, n, f); float rr = length(q.xz);
        vec4 m = disk(rr, atan(q.z, q.x) + yaw, x.y);
        // Nửa đĩa lao về phía mình thì sáng và ngả xanh, nửa chạy ra xa thì tối đi
        vec3 flow = normalize(vec3(-q.z, 0.0, q.x));
        float beam = 1.0 + 0.62 * dot(flow, -normalize(vn)) / sqrt(max(1.0, rr * 0.5));
        c += clear * m.rgb * pow(max(beam, 0.05), 2.6); clear *= 1.0 - m.a;
      }
      // Quầng nóng sát vành sáng
      c += clear * mix(u_hot, vec3(1.0, 0.85, 0.7), 0.5) * exp(-abs(x.y) * 9.0) * exp(-abs(r - 2.9) * 2.4) * dt * 0.03;
      x = n; v = vn;
      if (clear < 0.02) break;
    }
    d = normalize(v);
  }
  if (!lost) c += clear * sky(d);
  o = vec4(c, 1.0);
}`;

export const hole = {
  id: "hole",
  name: "Hố đen",
  tags: ["remix", "3d", "code"],
  reads: "code",
  pace: [4, 2],
  fonts: [{ css: '900 {}px "Unbounded", "JetBrainsMono"', fine: true }, '700 {}px "JetBrainsMono"'],

  setup({ gpu, film, fonts: [big, mono], shots, theme, rows }) {
    const scenes = biteShots(shots, 4, 13).map((s, i) => ({ ...s, i, words: wrap(big, s.words, { width: 8.1, size: 1.75, gap: 0.24, lead: 1.2, most: 3, tall: 5.4 }).words, tilt: 0.16 + dice(i, 1) * 0.42 }));
    // Mỗi vành là một dòng code của bài, nối đuôi thành vòng kín.
    const ring = new Batch(4096);
    const lines = rows.map((r) => tokenize(r.code).map(([txt]) => txt).join("")).filter((x) => x.trim());
    const [wide, high] = [150, ROWS];
    for (let k = 0; k < ROWS; k++) {
      let x = -wide / 2;
      for (let n = 0; x < wide / 2 - 0.6; n++) {
        const text = lines.length ? `${lines[Math.floor(dice(k, n, 3) * lines.length)]}  ` : "01{}[]</> ";
        for (const g of mono.shape(text).glyphs) if (x + g.x < wide / 2 - 0.7) ring.glyph(g.cell, [x + g.x, k - high / 2 + 0.22, 0], [1, 0, 0], [0, 0.86, 0], { color: scale3([1, 1, 1], 0.55 + 0.45 * dice(k, n)) });
        x += mono.shape(text).width;
      }
    }
    const code = gpu.sheet("hole-code", 4096, 576, { vp: new Float32Array([2 / wide, 0, 0, 0, 0, 2 / high, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]), lens: FLAT_LENS, wave: 0 }, [{ batch: ring, atlas: mono.texture }]);
    return { scenes, film, big, code, live: new Batch(512), backdrop: gpu.backdrop(BACK), hot: vivid(light(theme.id), 2.2), cool: vivid(light(theme.fn), 2.0), pale: light(theme.cursor) };
  },

  slide(s, t) { const c = s.scenes[shotAt(s.scenes, t)]; return c.until - t < 0.45 || c.words.some((w) => t > w.t - 0.2 && t < w.t + 0.12) ? 0.16 : 0.02; },

  slice(s, t, pulse) {
    const out = s.live.clear();
    const scene = s.scenes[shotAt(s.scenes, t)];
    const kick = pulse.kick(t, 8);
    const heat = pulse.heat(t);
    const letters = scene.words.reduce((n, w) => n + w.shape.glyphs.length, 0);
    const lead = early(scene, 0.42, 0.25);
    let n = 0;
    for (const [k, w] of scene.words.entries()) {
      const hit = t - w.t;
      for (const [j, g] of w.shape.glyphs.entries()) {
        n += 1;
        // Bay ra từ miệng hố, hết câu lại bị hút về, chữ đầu đi trước.
        const come = ease.out((hit + 0.2 - j * 0.012) / 0.34);
        const go = clamp((t - scene.until + lead * (1 - (0.38 * n) / letters)) / (lead * 0.62));
        const far = Math.max(1 - come, go ** 2.2);
        if (come <= 0 || far >= 0.995) continue;
        const size = w.size * (1 + kick * 0.04 * heat + (hit > 0 ? 0.07 * Math.exp(-hit * 9) * Math.cos(hit * 28) : 0));
        const home = [w.cx + (g.x + g.cell.adv / 2 - w.shape.width / 2) * size, TEXT_Y + w.cy];
        const [dx, dy] = [home[0] - CORE[0], home[1] - CORE[1]];
        const turn = far * far * (go > 0 ? 2.4 : -1.5);
        const [c, z] = [Math.cos(turn), Math.sin(turn)];
        const at = [CORE[0] + (dx * c - dy * z) * (1 - far), CORE[1] + (dx * z + dy * c) * (1 - far)];
        // Kéo dài về phía hố như sợi mì.
        const pull = Math.sin(far * Math.PI) * 2.2;
        const dir = Math.atan2(CORE[1] - at[1], CORE[0] - at[0]);
        const [ca, sa] = [Math.cos(dir), Math.sin(dir)];
        const bend = (x, y) => { const [u, v] = [(x * ca + y * sa) * (1 + pull), (-x * sa + y * ca) / (1 + pull * 0.45)]; return [u * ca - v * sa, u * sa + v * ca, 0]; };
        const k2 = size * (1 - far * 0.92);
        const right = bend(k2 * Math.cos(turn * 0.5), k2 * Math.sin(turn * 0.5));
        const up = bend(-k2 * Math.sin(turn * 0.5), k2 * Math.cos(turn * 0.5));
        const pos = [at[0] - (right[0] * g.cell.adv) / 2 - up[0] * 0.35, at[1] - (right[1] * g.cell.adv) / 2 - up[1] * 0.35, 0];
        const flash = hit > 0 ? Math.exp(-hit * 6) : 0;
        const hot = mix3(s.pale, scale3(s.hot, 1.6), clamp(far * 1.4));
        out.glyph(g.cell, [pos[0], pos[1] - 0.05, 0], right, up, { color: [0, 0, 0], alpha: 0.6 * (1 - far), soft: 0.13, grow: 0.05 });
        out.glyph(g.cell, pos, right, up, { color: scale3(mix3(s.hot, s.cool, k % 2), 0.42 + flash * 0.8 + kick * 0.3 * heat), alpha: 0.42 * (1 - far), soft: 0.13, grow: 0.03, add: 1 });
        out.glyph(g.cell, pos, right, up, { color: scale3(hot, 0.72 + flash * 0.7 + far * 0.9), alpha: clamp(come * 3) * (1 - far ** 6) });
      }
    }
    // Bụi bị hút xoáy vào hố.
    for (let i = 0; i < 90; i++) {
      const life = (t * (0.16 + 0.2 * dice(i, 1)) + dice(i, 2)) % 1;
      const r = 8.2 * (1 - life) ** 0.6 + 0.8;
      const a = dice(i, 3) * 6.283 + 5 * life * life + t * 0.1;
      const size = 0.02 + 0.05 * dice(i, 4) ** 3;
      out.push([CORE[0] + Math.cos(a) * r, CORE[1] + Math.sin(a) * r * 1.1, 0], [Math.sin(a), -Math.cos(a), 0], [Math.cos(a), Math.sin(a), 0], { box: [-size * (1 + 7 * life), -size, size * (1 + 7 * life), size], color: scale3(mix3(s.cool, s.hot, dice(i, 5)), 2.2), alpha: Math.sin(life * Math.PI) * 0.8, soft: size, kind: KIND.box, line: size, add: 1 });
    }
    return { view: { vp: flat(1 + kick * 0.012 * heat, sway(t, 3) * 0.01), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: out, atlas: s.big.texture }] };
  },

  backdrop(s, t, pulse, { image, dim }) {
    const i = shotAt(s.scenes, t);
    const scene = s.scenes[i];
    const kick = pulse.kick(t, 6);
    const heat = pulse.heat(t);
    const bung = pulse.bung(t);
    const go = ease.inOut(clamp((t - scene.at) / 1.1));
    const tilt = mix(s.scenes[i - 1]?.tilt ?? 0.12, scene.tilt, go) + sway(t, 1) * 0.03;
    return {
      prog: s.backdrop, small: 1.5,
      values: {
        u_code: s.code, u_core: CORE, u_time: t, u_kick: kick, u_heat: heat, u_hot: s.hot, u_cool: s.cool, u_spin: t * 0.55, u_pull: 1 - pulse.beat(t).phase,
        u_cam: [tilt, t * 0.05, 15.5 - kick * 0.5 * heat - Math.exp(-bung * 1.8) * 4, -0.16 + sway(t, 2) * 0.05 + spin(3) * 0.02], u_dim: dim, u_has: image ? 1 : 0, ...(image && { u_film: image.tex, u_fit: image.fit }),
      },
    };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 10);
    const bung = pulse.bung(t);
    return {
      tone: 0.85, cut: 0.95, glow: 0.30 + kick * 0.16 * heat, sat: 1.1, vig: 0.5, grain: 0.045, light: 1.3 + Math.exp(-bung * 6) * 1.0, contrast: 1.06,
      split: 0.04 + kick * kick * 0.12 * heat + Math.exp(-bung * 3) * 0.5, blur: Math.exp(-bung * 4) * 0.4 + kick * kick * 0.04 * heat,
    };
  },
};
