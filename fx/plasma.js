// Mẫu "Cầu điện": quả cầu thủy tinh, tia sét phóng từ ảnh ra mặt kính, bass nện là sét giật mạnh.

import { photoAt } from "./deck.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, ease, flat, mix, mix3, scale3, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, photoLayers, punch, shared, shove, writeCaption } from "./mv.js";

const REEL = ["trang", "troi", "thanhpho", "bien"];
const [BIG, CORE, MID] = [3.35, 1.2, 2.3];

const BACK = `${HEAD}uniform float u_jump, u_core;
const float R = ${BIG.toFixed(2)};
vec3 room(vec2 p) {
  // Phòng tối, mặt bàn phía dưới hắt lại ánh điện
  vec3 c = mix(u_deep * 0.5, u_cool * 0.05, smoothstep(9.0, -4.0, length(p)));
  float desk = smoothstep(-3.9, -4.1, p.y);
  float shine = exp(-abs(p.x) * 0.33) * exp((p.y + 4.0) * 0.32);
  return mix(c, mix(u_hot, u_cool, 0.4) * shine * (0.16 + 0.35 * u_kick) * (0.75 + 0.5 * vnoise(vec2(p.x * 0.7, p.y * 11.0))), desk);
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0) - vec2(0.0, ${MID.toFixed(2)});
  float r = length(p), a = atan(p.y, p.x);
  vec3 c = room(p);
  // Đế nhựa đen có vành kim loại
  float base = slab(p - vec2(0.0, -4.35), vec2(1.55 - 0.12 * (p.y + 4.35), 1.05), 0.25);
  vec3 plastic = vec3(0.012) + mix(u_hot, u_cool, 0.5) * 0.09 * smoothstep(-5.0, -3.4, p.y) * (0.5 + u_kick) + vec3(0.35) * smoothstep(0.10, 0.0, abs(p.y + 3.42)) * exp(-abs(p.x - 0.4) * 1.2);
  c = mix(plastic, c, smoothstep(-0.02, 0.03, base));
  if (r < R) {
    vec3 in_ = mix(u_cool, u_hot, 0.35) * 0.05 * (1.0 + 1.5 * u_kick) + u_deep * 0.2;
    vec3 bolt = vec3(0.0);
    float along = clamp((r - u_core) / (R - u_core), 0.0, 1.0);
    for (float i = 0.0; i < 9.0; i++) {
      float power = 0.25 + 1.25 * bar(i / 9.0) + 0.7 * u_kick * step(0.35, hash(vec2(i, u_jump)));
      float at = i * 0.6981 + 1.5 * (vnoise(vec2(u_time * 0.35, i * 9.1)) - 0.5) + 0.5 * (hash(vec2(i, u_jump + 3.0)) - 0.5);
      float bend = (vnoise(vec2(r * 1.6 - u_time * 2.2, i * 7.0 + u_time * 0.9)) - 0.5) * 1.15 * along + (vnoise(vec2(r * 7.0 + u_time * 9.0, i * 3.0)) - 0.5) * 0.16;
      float off = abs(mod(a - at - bend + PI, 2.0 * PI) - PI) * r;
      float thin = 0.016 + 0.01 * along;
      float glow = thin / (off + 0.012) + 0.05 / (off * off * 9.0 + 0.25) * 0.55;
      vec3 tint = mix(vec3(1.0, 0.92, 1.0), mix(u_hot, u_cool, along), clamp(off * 7.0, 0.0, 1.0));
      bolt += tint * glow * power * smoothstep(0.0, 0.06, along);
      // Sét chạm kính thì toè ra một đốm
      bolt += mix(u_hot, u_cool, 0.3) * power * 0.16 * exp(-off * off * 3.0) * smoothstep(0.80, 1.0, along);
    }
    c = in_ + bolt * 0.62;
    c += mix(u_hot, vec3(1.0), 0.3) * exp(-abs(r - u_core) * 3.5) * (0.35 + 0.8 * u_kick);
    // Mặt kính: mép cong sáng, hai vệt cửa sổ
    float rim = pow(r / R, 9.0);
    c = mix(c, room(p * 1.5), rim * 0.4) + mix(u_cool, vec3(1.0), 0.4) * rim * 0.20;
    vec2 w = spin(0.45) * (p - vec2(-1.45, 1.75));
    c += vec3(0.75, 0.85, 1.0) * 0.17 * smoothstep(0.06, -0.06, slab(w, vec2(0.36, 0.72), 0.2)) * (0.7 + 0.3 * step(0.05, abs(w.y)));
    c += vec3(0.6, 0.7, 1.0) * 0.07 * smoothstep(0.3, 0.0, length(p - vec2(1.6, -1.9)));
  } else c += mix(u_hot, u_cool, 0.5) * 0.35 * exp(-(r - R) * 1.5) * (0.35 + 0.9 * u_kick) + vec3(0.5, 0.6, 0.8) * 0.3 * smoothstep(0.06, 0.0, r - R);
  o = vec4(c, 1.0);
}`;

export const plasma = {
  id: "plasma",
  name: "Cầu điện",
  tags: ["quiet", "remix", "3d", "photo"],
  pace: [8, 4],
  fonts: ['800 {}px "Saira Condensed", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return { ...basics(song), bold, back: gpu.backdrop(BACK), say: createCaption(bold, song, { upper: true, width: 7.9, size: 1.3, gap: 0.24, lead: 1.24, most: 2, tall: 3 }), rim: new Batch(8), text: new Batch(512) };
  },

  slide: (s, t, open, pulse) => shove(t, open, pulse),
  core: (s, t, pulse) => CORE * mix(0.3, 1, ease.back((t - s.from) / 0.8)) * (1 + 0.12 * pulse.kick(t, 9)),

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 9);
    const r = this.core(s, t, pulse);
    const white = [1, 1, 1];
    const [rim, text] = [s.rim, s.text].map((b) => b.clear());
    rim.push([0, MID, 0], [1, 0, 0], [0, 1, 0], { box: [-r - 0.09, -r - 0.09, r + 0.09, r + 0.09], color: scale3(mix3(s.hot, white, 0.6), 1.5 + kick * 2), line: 0.1, kind: KIND.ring });
    const jolt = kick > 0.5 ? (Math.sin(t * 190) * 0.05 * kick) : 0;
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, jolt, -4.55), {
      color: white, hot: scale3(mix3(s.cool, white, 0.35), 1.7), pop: 0.25, core: 0.5,
      shades: [{ color: mix3(s.hot, s.cool, 0.5), alpha: 0.5 + 0.5 * kick, soft: 0.13, grow: 0.05 }],
    });
    const B = s.bold.texture;
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [...photoLayers(s, s.photo, B, turn2(1, 1, 0.05 * sway(t, 6), 0, MID), r * 2, r * 2, { line: r }), { batch: rim, atlas: B }, { batch: text, atlas: B }] };
  },

  backdrop(s, t, pulse) {
    s.photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "plasma" });
    return { prog: s.back, values: { ...shared(s, t, pulse, { fall: 9 }), u_jump: pulse.beat(t).i % 64, u_core: this.core(s, t, pulse) } };
  },

  post: (s, t, pulse) => punch(pulse, t, { tone: 0.45, glow: 0.75, cut: 0.95 }),
};
