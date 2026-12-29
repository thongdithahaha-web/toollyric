// Mẫu "Khối nhảy": ảnh ghép từ hàng trăm khối vuông, khối nào cao thấp theo sóng nhạc lan từ giữa ra.

import { photoAt } from "./deck.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, ease, flat, mix, scale3, sway, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, punch, recent, shared, writeCaption } from "./mv.js";

const REEL = ["phuong", "troi", "cotden", "bien"];
const WAVES = 4;

const BACK = `${HEAD}uniform vec3 u_eye, u_wave[${WAVES}]; uniform float u_open, u_roll;
const vec2 GRID = vec2(18.0, 27.0);
vec3 tint(vec2 i) { return photo((i + 0.5) / GRID + 0.5, 4.6); }
float high(vec2 i) {
  if (abs(i.x + 0.5) > GRID.x * 0.5 || abs(i.y + 0.5) > GRID.y * 0.5) return -1.0;
  float d = length((i + 0.5) * vec2(1.0, 0.8));
  float h = 0.10 + 0.9 * pow(luma(tint(i)), 0.5) + 2.7 * pow(bar(d / 13.0), 1.4) * (0.55 + 0.6 * hash(i));
  for (int k = 0; k < ${WAVES}; k++) { float w = d - u_wave[k].x * 17.0; h += 2.4 * u_wave[k].y * exp(-w * w * 0.35) * exp(-u_wave[k].x * 2.0); }
  return h * u_open;
}
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0) / 16.0;
  vec3 look = normalize(vec3(0.0, 0.3, 0.6) - u_eye), side = normalize(cross(look, vec3(sin(u_roll), cos(u_roll), 0.0))), up = cross(side, look);
  vec3 dir = normalize(look + side * p.x * 0.98 + up * p.y * 0.98);
  vec3 c = mix(u_deep * 0.10, u_deep * 0.5 + u_hot * 0.05, exp(-length(p) * 3.0));
  float top = 5.6, t = (top - u_eye.z) / dir.z;
  vec3 at = u_eye + dir * t;
  vec2 cell = floor(at.xy), way = sign(dir.xy), inv = 1.0 / max(abs(dir.xy), 1e-4);
  vec2 next = ((cell + max(way, 0.0)) - at.xy) * way * inv;
  float from = t; int face = 0;
  for (int k = 0; k < 52; k++) {
    float h = high(cell), leave = t + min(next.x, next.y);
    if (h >= 0.0) {
      float z = u_eye.z + dir.z * from, hit = (h - u_eye.z) / dir.z;
      bool wall = z <= h;
      if (wall || hit <= leave) {
        vec3 q = u_eye + dir * (wall ? from : hit);
        vec2 f = q.xy - cell; vec3 ink = pow(tint(cell), vec3(0.85)) * 1.25 + 0.012;
        float lift = clamp((h - 0.7) / 3.0, 0.0, 1.0);
        if (wall) {
          float down = h - q.z, u = face == 0 ? f.y : f.x;
          vec3 body = ink * mix(0.32, 0.18, float(face)) * mix(1.0, 0.25, clamp(down / 1.8, 0.0, 1.0));
          body += mix(u_hot, u_cool, hash(cell)) * smoothstep(0.10, 0.03, down) * (0.25 + 1.6 * lift);
          c = body * smoothstep(0.0, 0.06, min(u, 1.0 - u));
        } else {
          float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
          c = ink * (0.55 + 0.85 * lift) * (0.88 + 0.12 * smoothstep(0.02, 0.10, e));
          c += mix(u_gold, vec3(1.0), 0.5) * smoothstep(0.075, 0.03, e) * (0.10 + 0.9 * lift);
        }
        c *= smoothstep(-0.2, 1.6, h - (1.0 - q.z) * 0.0 + 0.4);
        break;
      }
    }
    from = leave;
    if (u_eye.z + dir.z * from < 0.0) {
      vec3 q = u_eye - dir * (u_eye.z / dir.z);
      c = u_deep * 0.12 + u_hot * 0.05 * exp(-length(q.xy) * 0.09);
      break;
    }
    if (next.x < next.y) { next.x += inv.x; next.y -= 0.0; cell.x += way.x; face = 0; } else { next.y += inv.y; cell.y += way.y; face = 1; }
  }
  c *= 1.0 - 0.75 * smoothstep(0.40, 0.14, v_uv.y);
  c *= 1.0 - 0.35 * smoothstep(0.75, 1.0, v_uv.y);
  o = vec4(c, 1.0);
}`;

export const cubes = {
  id: "cubes",
  name: "Khối nhảy",
  tags: ["quiet", "3d", "remix", "photo"],
  wash: 1,
  pace: [8, 4],
  fonts: ['{}px "Dela Gothic One", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [bold] } = song;
    return { ...basics(song), bold, back: gpu.backdrop(BACK), waves: new Float32Array(WAVES * 3), say: createCaption(bold, song, { width: 7.9, size: 0.95, gap: 0.27, lead: 1.32, most: 3, tall: 3.8 }), text: new Batch(512) };
  },

  slide: () => 0,

  slice(s, t) {
    const text = s.text.clear();
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -4.7), { color: [1, 1, 1], hot: scale3(s.gold, 1.15), shades: [{ color: s.hot.map((v) => v * 0.10), y: -0.05, x: 0.02, grow: 0.06 }, { color: [0, 0, 0], alpha: 0.7, soft: 0.13, grow: 0.06, y: -0.05 }], pop: 0.25 });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: text, atlas: s.bold.texture }] };
  },

  backdrop(s, t, pulse) {
    const photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "cubes" });
    s.waves.fill(0);
    let k = 0;
    recent(s.hits, t, 1.2, (age, power) => { if (k < WAVES) s.waves.set([age, power * mix(0.5, 1, pulse.heat(t)), 0], k++ * 3); });
    const eye = [5.5 * sway(t * 0.45, 1), -16 + 3 * sway(t * 0.4, 6), 22.5 - 1.4 * pulse.kick(t, 6)];
    return { prog: s.back, small: 1.25, values: { ...shared(s, t, pulse, { photo, aspect: 2 / 3 }), u_eye: eye, u_wave: s.waves, u_open: mix(0.05, 1, ease.back((t - s.from) / 0.9)), u_roll: 0.09 * sway(t * 0.4, 9) } };
  },

  post: (s, t, pulse) => punch(pulse, t, { glow: 0.4, vig: 0.4 }),
};
