// Mẫu "Vòng lửa": ảnh tròn nằm giữa vành lửa thật, lửa cao thấp theo sóng nhạc, tàn lửa bay lên. Màu lửa theo bảng màu.

import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, dice, ease, flat, mix, mix3, scale3, shape2, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, photoLayers, punch, recent, shared, writeCaption } from "./mv.js";

const REEL = ["cotden", "trang", "thanhpho", "troi"];
const R = 2.4;
const MID = 1.75;

const BACK = `${HEAD}uniform float u_r;
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0) - vec2(0.0, ${MID.toFixed(2)});
  float r = length(p), d = r - u_r;
  vec2 dir = p / max(r, 0.01);
  float v = bar(0.92 * abs(atan(p.x, -p.y)) / PI * 0.8);
  vec2 q = vec2(p.x * 0.95, p.y * 0.62 - u_time * 3.1);
  q.x += 0.9 * (vnoise(vec2(p.y * 0.8 - u_time * 2.0, 3.0)) - 0.5);
  float n = fbm(q), n2 = fbm(q * 2.4 + vec2(9.0, -u_time * 1.6));
  // Lửa liếm lên trên: phía đỉnh cao, dưới đáy thấp
  float tall = (0.55 + 3.0 * v + 0.9 * u_kick) * (0.72 + 0.5 * dir.y);
  float f = d > 0.0 ? 1.0 - d / (tall * (0.18 + 1.75 * n * n2 * 1.6)) : 1.0 + d * 2.6;
  f = clamp(f, 0.0, 1.0);
  f = pow(f, 1.25) * (0.55 + 0.9 * n2);
  vec3 ember = u_hot * u_hot * 0.9 + u_hot * 0.12;
  vec3 c = ember * smoothstep(0.02, 0.45, f) * 1.1;
  c += u_hot * 1.25 * smoothstep(0.25, 0.8, f);
  c += mix(u_hot, u_gold, 0.55) * 1.5 * smoothstep(0.62, 1.15, f);
  // Khói tối và ánh lửa hắt ra xung quanh
  float smoke = fbm(vec2(p.x * 0.35, p.y * 0.3 - u_time * 0.35) + 0.6 * fbm(p * 0.4));
  c += u_hot * (0.035 + 0.16 * exp(-max(d, 0.0) * 0.55) * (0.7 + 0.8 * u_kick)) * smoothstep(0.25, 0.85, smoke);
  c += u_hot * 0.12 * exp(-abs(p.y + 9.6) * 0.75) * (0.6 + 0.8 * u_kick);
  o = vec4(c, 1.0);
}`;

export const fire = {
  id: "fire",
  name: "Vòng lửa",
  tags: ["quiet", "remix", "photo"],
  pace: [8, 4],
  fonts: ['{}px "Anton", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return {
      ...basics(song), bold, back: gpu.backdrop(BACK), say: createCaption(bold, song, { upper: true, width: 7.9, size: 1.35, gap: 0.26, lead: 1.34, most: 3, tall: 4.2 }),
      sparks: new Batch(512), rim: new Batch(16), text: new Batch(512),
    };
  },

  slide: (s, t, open, pulse) => 0.012 + Math.abs(pulse.kick(t + open, 8) - pulse.kick(t, 8)) * 0.02,
  size: (s, t, pulse) => R * mix(0.4, 1, ease.back((t - s.from) / 0.8)) * (1 + pulse.kick(t, 8) * mix(0.03, 0.1, pulse.heat(t))),

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 8);
    const r = this.size(s, t, pulse);
    const white = [1, 1, 1];
    const [sparks, rim, text] = [s.sparks, s.rim, s.text].map((b) => b.clear());
    // Tàn lửa: vệt dài theo hướng bay
    for (let i = 0; i < 90; i++) {
      const life = (dice(i, 1) + t * (0.16 + 0.22 * dice(i, 2))) % 1;
      const a = dice(i, 3) * 6.283;
      const x = Math.cos(a) * r + 1.1 * Math.sin(t * 0.9 + i) * life + (dice(i, 5) - 0.5) * 2 * life;
      const y = MID + Math.sin(a) * r + life ** 0.9 * mix(3, 9, dice(i, 4));
      const size = mix(0.04, 0.1, dice(i, 6)) * (1 - life * 0.6);
      shape2(sparks, turn2(1, 1, 0.3 * Math.sin(t * 2 + i), x, y), size, size * mix(1.5, 4, dice(i, 7)), { color: scale3(mix3(s.gold, s.hot, life), 3), alpha: (1 - life) ** 0.6 * clamp(life * 8), line: size / 2, soft: 0.02 });
    }
    recent(s.hits, t, 0.7, (age, power, i) => {
      for (let k = 0; k < 14; k++) {
        const a = dice(i, k) * 6.283;
        const far = r + 5 * ease.out(age * 0.7) * mix(0.4, 1, dice(i, k, 2));
        shape2(sparks, turn2(1, 1, a, Math.cos(a) * far, MID + Math.sin(a) * far + age * 1.4), 0.4 * (1 - age), 0.06, { color: scale3(s.gold, 3), alpha: power * (1 - age / 0.7), line: 0.03 });
      }
    });
    rim.push([0, MID, 0], [1, 0, 0], [0, 1, 0], { box: [-r - 0.1, -r - 0.1, r + 0.1, r + 0.1], color: scale3(mix3(s.gold, white, 0.4), 1.1 + kick * 0.9), line: 0.08, kind: KIND.ring });
    const now = s.say.at(t, s.from);
    writeCaption(text, now, t, turn2(1, 1, 0, 0, -3.45), {
      color: white, hot: scale3(mix3(s.gold, white, 0.2), 1.35), pop: 0.3,
      shades: [{ color: scale3(s.hot, 1.2), alpha: 0.55 + 0.3 * kick, soft: 0.16, grow: 0.05 }, { color: [0, 0, 0], alpha: 0.75, soft: 0.05, grow: 0.045, y: -0.05 }],
    });
    const B = s.bold.texture;
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [...photoLayers(s, s.photo, B, turn2(1, 1, 0.04 * sway(t, 6), 0, MID), r * 2, r * 2, { line: r, zoom: 1.05 + kick * 0.07 }), { batch: rim, atlas: B }, { batch: sparks, atlas: B }, { batch: text, atlas: B }],
    };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "fire" });
    return { prog: s.back, small: 1.5, values: { ...shared(s, t, pulse), u_r: this.size(s, t, pulse) } };
  },

  post: (s, t, pulse) => punch(pulse, t, { tone: 0.5, glow: 0.45, cut: 1.2 }),
};
