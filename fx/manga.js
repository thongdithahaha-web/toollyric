// Mẫu "Truyện tranh": ảnh in chấm mực chia khung như trang manga, lời nằm trong bong bóng thoại, trống nện thì bật tiếng "BÙM".

import { photoAt } from "./deck.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, deepen, dice, ease, flat, light, mix, mix3, shotAt, spin, stamp, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, punch, recent, shared, writeCaption } from "./mv.js";

const REEL = ["phuong", "duong", "pho", "troi"];
const PAPER = [0.955, 0.94, 0.90];
const SOUNDS = ["BÙM!", "RẦM!", "ĐÙNG!", "BỤP!", "CHÁT!", "UỲNH!"];
// Mỗi trang chia ba khung: hai đường cắt ngang, mỗi đường có độ cao và độ nghiêng
const PAGES = [[2.7, 0.16, -2.3, -0.12], [3.6, -0.14, -1.7, 0.10], [1.9, 0.10, -3.4, 0.16], [4.2, 0.08, 0.2, -0.17]];

const BACK = `${HEAD}uniform vec4 u_cut, u_bub; uniform vec3 u_paper; uniform float u_seed, u_in, u_spike;
float ink(vec3 c) { return pow(luma(c), 0.45); }
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  vec3 paper = u_paper * (0.97 + 0.05 * vnoise(p * 14.0));
  float y1 = u_cut.x + u_cut.y * p.x, y2 = u_cut.z + u_cut.w * p.x;
  float d1 = (p.y - y1) / sqrt(1.0 + u_cut.y * u_cut.y), d2 = (p.y - y2) / sqrt(1.0 + u_cut.w * u_cut.w);
  float part = p.y > y1 ? 0.0 : p.y > y2 ? 1.0 : 2.0;
  float gap = part < 0.5 ? d1 : part < 1.5 ? min(-d1, d2) : -d2;
  gap = min(gap - 0.10, min(4.18 - abs(p.x), 7.72 - abs(p.y)));
  // Mỗi khung lấy một góc khác của ảnh
  float zoom = part < 0.5 ? 0.78 : part < 1.5 ? 0.55 : 0.42;
  vec2 mid = vec2(0.0, part < 0.5 ? 5.2 : part < 1.5 ? 0.3 : -5.0);
  vec2 aim = vec2(0.5) + (vec2(hash(vec2(u_seed, part)), hash(vec2(part, u_seed + 4.0))) - 0.5) * (1.0 - zoom) * 0.9 + 0.02 * vec2(sin(u_time * 0.5 + part), cos(u_time * 0.4 + part));
  vec2 uv = (p - mid) / vec2(9.0, 16.0) * zoom * (1.0 - 0.06 * u_kick * step(abs(part - 1.0), 0.1)) + aim;
  float px = zoom / u_size.y * 2.2;
  float tone = ink(photo(uv, 1.0));
  float ex = ink(photo(uv + vec2(px, 0.0), 1.0)) - ink(photo(uv - vec2(px, 0.0), 1.0)), ey = ink(photo(uv + vec2(0.0, px * 0.6), 1.0)) - ink(photo(uv - vec2(0.0, px * 0.6), 1.0));
  float edge = smoothstep(0.05, 0.16, length(vec2(ex, ey)));
  // Chấm mực: vùng tối chấm to, vùng sáng chấm nhỏ
  vec2 g = spin(0.6) * p * 9.5; float dot_ = length(fract(g) - 0.5), t = smoothstep(0.08, 0.92, tone);
  float mark = smoothstep(0.06, -0.06, dot_ - 0.72 * (1.0 - t));
  float black = max(max(mark * step(t, 0.93), smoothstep(0.22, 0.14, t)), edge);
  vec3 wash = part < 0.5 ? u_cool : part < 1.5 ? u_hot : u_gold;
  vec3 sheet = mix(paper, paper * mix(vec3(1.0), wash * 1.4 + 0.12, 0.6), smoothstep(0.30, 0.72, 1.0 - t) * 0.85);
  vec3 c = mix(sheet, vec3(0.015, 0.013, 0.02), black);
  // Nét tốc độ chụm vào giữa khung chính
  vec2 f = p - vec2(0.0, 0.4); float a = atan(f.y, f.x), n = floor(a * 28.0), h = hash(vec2(n, floor(u_time * 10.0) + u_seed));
  float far = length(f * vec2(1.0, 1.25)) - (2.5 + 1.5 * hash(vec2(n, 2.0)) - 0.9 * u_kick);
  float speed = step(0.50, h) * smoothstep(0.0, 0.8, far) * smoothstep(0.36 + 0.1 * far, 0.30, abs(fract(a * 28.0) - 0.5) * (1.6 - 0.12 * far));
  if (part > 0.5 && part < 1.5) c = mix(c, h > 0.76 ? vec3(0.985) : vec3(0.02), speed * (0.35 + 0.65 * u_heat));
  // Khung mực đậm, ngoài khung là giấy; trang mới thì mực loang dần vào
  float grow = u_in * 9.0 - abs(p.x) * 0.4 - part * 1.4;
  c = mix(paper, c, smoothstep(0.0, 0.5, grow));
  c = mix(c, vec3(0.02), smoothstep(0.055, 0.035, abs(gap - 0.045)));
  c = mix(paper, c, smoothstep(-0.02, 0.0, gap));
  // Bong bóng thoại, nhạc bốc thì mọc gai
  if (u_bub.z > 0.0) {
    vec2 b = p - u_bub.xy; float ba = atan(b.y / u_bub.w, b.x / u_bub.z);
    float r = length(b / u_bub.zw), prick = u_spike * abs(fract(ba * 2.8647890) - 0.5) * (0.30 + 0.12 * sin(ba * 5.0 + floor(u_time * 8.0)));
    float e = (r - 1.0 - prick) * min(u_bub.z, u_bub.w);
    vec2 q = b - vec2(-0.9, -u_bub.w * 0.86); float tail = max(max(-q.y - 1.25, q.y - 0.5), abs(q.x + 0.32 * (q.y + 0.2) * 1.4) - 0.34 * (q.y + 1.25) / 1.4);
    e = min(e, tail);
    c = mix(c, vec3(0.02), smoothstep(0.10, 0.075, e)); c = mix(c, vec3(1.0), smoothstep(0.015, -0.01, e));
  }
  o = vec4(c, 1.0);
}`;

export const manga = {
  id: "manga",
  name: "Truyện tranh",
  tags: ["quiet", "teen", "remix", "photo"],
  wash: 0.8,
  pace: [8, 4],
  fonts: ['700 {}px "Mali", "Be Vietnam Pro"', '900 {}px "Phudu", "Be Vietnam Pro"'],

  setup(song) {
    const { gpu, fonts: [hand, bold] } = song;
    return { ...basics(song), paper: song.theme.own ? PAPER : mix3(PAPER, light(song.theme.id), 0.4), hand, bold, back: gpu.backdrop(BACK), say: createCaption(hand, song, { upper: true, width: 5.7, size: 0.72, gap: 0.3, lead: 1.24, most: 3, tall: 2.8 }), text: new Batch(512), loud: new Batch(256) };
  },

  slide: () => 0,

  slice(s, t, pulse) {
    const [text, loud] = [s.text, s.loud].map((b) => b.clear());
    const now = s.now;
    if (now) writeCaption(text, now.say, t, turn2(now.big, now.big, 0, now.x, now.y), { color: [0.012, 0.012, 0.018], hot: deepen(s.hot.map((v) => v ** 1.6 * 0.75)), ghost: 1, pop: 0.2 });
    const heat = pulse.heat(t);
    recent(s.hits, t, 0.5, (age, power, i) => {
      if (i % 2 || power < 0.62 || dice(i, 5) > 0.35 + heat * 0.6) return;
      const shape = s.bold.shape(SOUNDS[Math.floor(dice(i, 1) * SOUNDS.length)]);
      const size = mix(1.25, 1.9, dice(i, 2)) * (0.55 + 0.45 * ease.back(age / 0.16)) * (1 + age * 0.3);
      const low = i % 4 === 0;
      const m = turn2(size, size, spin(i, 3) * 0.28 + (low ? 0.12 : -0.12), low ? 1.55 : -1.35, (low ? -5.1 : 5.4) + spin(i, 4) * 0.9);
      const alpha = clamp((0.5 - age) / 0.05);
      for (const q of [{ color: [0.012, 0.012, 0.018], grow: 0.11, soft: 0.004 }, { color: [1, 1, 1], grow: 0.055, soft: 0.004 }, { color: (low ? s.hot : s.cool).map((v) => v ** 1.7), soft: 0.004 }]) stamp(loud, shape, m, { ...q, alpha });
    });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: text, atlas: s.hand.texture }, { batch: loud, atlas: s.bold.texture }] };
  },

  backdrop(s, t, pulse, { aspect }) {
    const photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "manga", span: 0.01 });
    const cut = Math.max(0, s.cuts.findLastIndex((c) => (c.t ?? c) <= t));
    const age = t - Math.max(s.from ?? 0, s.cuts[cut]?.t ?? s.cuts[cut] ?? 0);
    const page = PAGES[cut % PAGES.length];
    // Bong bóng nằm vắt qua mép dưới khung giữa, to vừa đủ câu
    const say = s.say.at(t, s.from);
    const words = say?.body.words;
    s.now = null;
    let bubble = [0, 0, 0, 0];
    if (words?.length) {
      const wide = Math.max(...words.map((w) => Math.abs(w.cx) + (w.shape.width * w.size) / 2));
      const high = Math.max(...words.map((w) => Math.abs(w.cy) + w.size * 0.5));
      const since = t - words[0].t - say.start;
      const big = ease.back(clamp((since + 0.12) / 0.22)) * (1 - say.out) * (1 + 0.03 * pulse.kick(t, 9));
      const i = shotAt(s.scenes, t);
      const [x, y] = [0.35 * (i % 2 ? 1 : -1), page[2] + 0.35];
      if (since > -0.12 && big > 0.02) {
        s.now = { say, big, x, y };
        bubble = [x, y, Math.min(4.25, wide * 1.18 + 0.55) * big, (high * 1.32 + 0.5) * big];
      }
    }
    return { prog: s.back, values: { ...shared(s, t, pulse, { photo, aspect }), u_paper: s.paper, u_cut: page, u_bub: bubble, u_seed: cut % 50, u_in: clamp(age / 0.28 + 0.2), u_spike: clamp(pulse.heat(t) * 2 - 0.9) } };
  },

  post: (s, t, pulse) => punch(pulse, t, { tone: 0, glow: 0.05, cut: 2, vig: 0.12, split: 0, sat: 1.12, grain: 0.02, light: 1 + Math.exp(-pulse.bung(t) * 4) * 0.3 }),
};
