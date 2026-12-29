// Mẫu "Ảnh nhiệt": ảnh qua máy ảnh nhiệt, chỗ sáng là chỗ nóng, trống nện thì sóng nóng lan ra và số độ nhảy lên.

import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, flat, mix, scale3, shape2, stamp, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, punch, recent, shared, writeCaption } from "./mv.js";

const REEL = ["cotden", "phuong", "trang", "thanhpho"];
const WAVES = 4;

const RAMP = `vec3 ramp(float x) {
  x = clamp(x, 0.0, 1.0);
  vec3 c = mix(vec3(0.004, 0.004, 0.02), u_cool * vec3(0.05, 0.06, 0.30) + vec3(0.03, 0.0, 0.10), smoothstep(0.0, 0.22, x));
  c = mix(c, mix(u_hot, u_cool, 0.45) * 0.55 + vec3(0.12, 0.0, 0.10), smoothstep(0.2, 0.42, x));
  c = mix(c, u_hot * 1.1 + vec3(0.12, 0.02, 0.0), smoothstep(0.4, 0.62, x));
  c = mix(c, u_gold * vec3(1.15, 0.82, 0.35), smoothstep(0.6, 0.82, x));
  return mix(c, vec3(1.1, 1.08, 0.95), smoothstep(0.82, 1.0, x));
}`;
const BACK = `${HEAD}uniform vec3 u_wave[${WAVES}]; ${RAMP}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  // Hơi nóng làm hình rung nhẹ
  vec2 uv = v_uv + 0.004 * vec2(vnoise(p * 1.6 + vec2(0.0, -u_time * 3.0)) - 0.5, vnoise(p * 1.6 + vec2(5.0, -u_time * 3.4)) - 0.5) * (1.0 + 3.0 * u_kick);
  uv = (uv - 0.5) * (0.94 - 0.03 * u_kick) + 0.5;
  float soft = luma(photo(uv, 4.2)), body = luma(photo(uv, 1.6)), fine = luma(photo(uv, 0.0));
  float x = smoothstep(0.02, 0.98, pow(mix(soft, body, 0.68), 0.46));
  float push = 0.0;
  for (int i = 0; i < ${WAVES}; i++) {
    float age = u_wave[i].x, d = length(p - vec2(0.0, 1.4)) - age * 11.0;
    push += u_wave[i].y * exp(-d * d * 0.55) * exp(-age * 2.6);
  }
  x = 0.03 + 0.80 * x + 0.30 * push + 0.09 * u_kick + 0.05 * (vnoise(p * 0.5 + u_time * 0.25) - 0.5);
  vec3 c = ramp(x);
  // Đường đồng mức mảnh và nét ảnh thật còn ẩn bên trong
  float iso = abs(fract(x * 9.0) - 0.5) / max(fwidth(x * 9.0), 0.001);
  c *= 1.0 - 0.22 * smoothstep(1.3, 0.3, abs(iso - 0.0));
  c *= clamp(0.72 + 2.2 * (sqrt(fine) - sqrt(body)) + 0.28, 0.55, 1.5);
  // Thang màu bên phải
  float s = slab(p - vec2(3.95, 1.4), vec2(0.13, 3.2), 0.05);
  c = mix(c, ramp((p.y - 1.4) / 6.4 + 0.5), smoothstep(0.01, -0.01, s));
  c = mix(c, vec3(1.0), smoothstep(0.035, 0.02, abs(s - 0.02)) * 0.85);
  c *= 1.0 - 0.45 * smoothstep(0.36, 0.10, v_uv.y);
  o = vec4(c, 1.0);
}`;

export const heat = {
  id: "heat",
  name: "Ảnh nhiệt",
  tags: ["quiet", "remix", "teen", "photo"],
  pace: [8, 4],
  fonts: ['800 {}px "Saira Condensed", "Be Vietnam Pro"', '700 {}px "JetBrains Mono", "JetBrainsMono"'],

  setup(song) {
    const { gpu, fonts: [bold, mono] } = song;
    return { ...basics(song), bold, mono, back: gpu.backdrop(BACK), waves: new Float32Array(WAVES * 3), say: createCaption(bold, song, { upper: true, width: 7.9, size: 1.5, gap: 0.22, lead: 1.14, most: 3, tall: 4.4 }), hud: new Batch(256), text: new Batch(512) };
  },

  slide: () => 0,

  slice(s, t, pulse) {
    const [hud, text] = [s.hud, s.text].map((b) => b.clear());
    const { heat, kick } = s; // số đo giữ nguyên trong một khung hình cho khỏi nhoè
    const white = [1, 1, 1];
    const num = (x) => `${x.toFixed(1).replace(".", ",")}°C`;
    const write = (str, x, y, size, side, q) => { const shape = s.mono.shape(str); stamp(hud, shape, turn2(size, size, 0, x + ((1 - side) * shape.width * size) / 2, y), { color: white, ...q }); };
    // Khung ngắm ở giữa, số độ chạy theo tiếng trống
    const [cx, cy] = [0, 1.4];
    for (const [x, y, w, h] of [[0.55, 0, 0.5, 0.04], [-0.55, 0, 0.5, 0.04], [0, 0.55, 0.04, 0.5], [0, -0.55, 0.04, 0.5]]) shape2(hud, turn2(1, 1, 0, cx + x, cy + y), w, h, { color: white, alpha: 0.95 });
    const open = 1.55 - 0.22 * kick;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      shape2(hud, turn2(1, 1, 0, cx + x * (open - 0.18), cy + y * open), 0.4, 0.05, { color: white });
      shape2(hud, turn2(1, 1, 0, cx + x * open, cy + y * (open - 0.18)), 0.05, 0.4, { color: white });
    }
    const now = 36.4 + 4.9 * heat;
    const plate = s.mono.shape(num(now));
    shape2(hud, turn2(1, 1, 0, cx, cy - 2.15), plate.width * 0.56 + 0.4, 0.72, { color: [0, 0, 0], alpha: 0.6, line: 0.12 });
    write(num(now), cx, cy - 2.15, 0.56, 1, { color: heat > 0.72 ? scale3(s.gold, 1.4) : white });
    write("41,5°C", 4.1, 4.85, 0.3, 2, {});
    write("36,0°C", 4.1, -2.35, 0.3, 2, {});
    const y = 1.4 + mix(-3.2, 3.2, heat);
    hud.push([3.62, y, 0], [1, 0, 0], [0, 1, 0], { box: [-0.17, -0.14, 0.1, 0.14], color: white, kind: KIND.tri });
    shape2(hud, turn2(1, 1, 0, 3.6, y), 0.3, 0.06, { color: white });
    if (Math.sin(t * 6) > -0.4) shape2(hud, turn2(1, 1, 0, -3.95, 6.75), 0.24, 0.24, { color: [1, 0.05, 0.03], line: 0.12 });
    write("REC", -3.72, 6.75, 0.34, 0, {});
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -4.9), { color: white, hot: scale3(s.gold, 1.15), shades: [{ color: [0, 0, 0], alpha: 0.7, soft: 0.1, grow: 0.05, y: -0.04 }], pop: 0.22 });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: hud, atlas: s.mono.texture }, { batch: text, atlas: s.bold.texture }] };
  },

  backdrop(s, t, pulse, { aspect }) {
    const photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "heat" });
    s.heat = clamp(0.55 * pulse.heat(t) + 0.45 * pulse.kick(t, 5));
    s.kick = pulse.kick(t, 8);
    s.waves.fill(0);
    let k = 0;
    recent(s.hits, t, 1.4, (age, power) => { if (k < WAVES) s.waves.set([age, power, 0], k++ * 3); });
    return { prog: s.back, values: { ...shared(s, t, pulse, { photo, aspect }), u_wave: s.waves } };
  },

  post: (s, t, pulse) => punch(pulse, t, { glow: 0.3, vig: 0.3, sat: 1.05 }),
};
