// Mẫu "Game pixel": trò chơi điện tử tám bit, nhân vật nhảy qua vật cản đúng phách, ảnh hoá pixel, lời nằm trong khung thoại.

import { photoAt } from "./deck.js";
import { Batch } from "./gpu.js";
import { lastBefore } from "./beats.js";
import { FLAT_LENS, flat, mix3, scale3, shape2, short, stamp, turn2 } from "./kit.js";
import { HEAD, basics, createCaption, punch, shared, writeCaption } from "./mv.js";

const REEL = ["phuong", "troi", "bien", "thanhpho"];
const PX = 0.1; // một điểm ảnh của trò chơi
const [RUNX, GROUND] = [-2.2, -2.5];
const SPEED = 5.2;

const BACK = `${HEAD}uniform float u_run;
const float PX = ${PX.toFixed(2)}, GROUND = ${GROUND.toFixed(2)};
float bayer(vec2 i) { i = mod(i, 4.0); float x = i.x, y = i.y; float a = mod(x, 2.0), b = mod(y, 2.0), c = floor(x / 2.0), d = floor(y / 2.0); return (mod(a + b, 2.0) * 2.0 + b) / 4.0 + (mod(c + d, 2.0) * 2.0 + d) / 16.0 + 0.03; }
vec3 crush(vec3 c, float th, float n) { c = pow(max(c, 0.0), vec3(0.4545)); c = floor(c * n + th) / n; return pow(c, vec3(2.2)); }
void main() {
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0), id = floor(p / PX), q = (id + 0.5) * PX;
  float th = bayer(id), jump = floor(u_kick * 3.0) * PX;
  vec3 c;
  vec2 m = q - vec2(0.0, 4.15); float frame = max(abs(m.x) - 3.85, abs(m.y) - 3.05);
  if (frame < 0.0) {
    c = crush(photo(m / vec2(7.7, 6.1) * (1.0 - 0.04 * u_kick) + 0.5, 3.2) * 1.12, th, 5.0);
    if (mod(id.y, 2.0) < 1.0) c *= 0.88;
  } else if (frame < 0.15) c = vec3(0.93);
  else if (frame < 0.25) c = u_hot * 0.7;
  else {
    // Bầu trời, trăng, ba lớp đồi trôi nhanh chậm khác nhau
    float sky = clamp((q.y - GROUND) / 6.0, 0.0, 1.0);
    c = crush(mix(mix(u_hot, u_gold, 0.25) * 0.42, u_deep * 0.55 + u_cool * 0.03, sky), th, 9.0);
    vec2 st = floor(q / 0.4); if (hash(st) > 0.965 && fract(u_time * 0.7 + hash(st + 3.0)) > 0.3 && all(lessThan(abs(fract(q / 0.4) - 0.5), vec2(0.14)))) c = vec3(0.9);
    for (float k = 0.0; k < 3.0; k++) {
      float x = q.x + u_run * (0.10 + 0.17 * k) + 7.0 * k, n = floor(x / 0.5);
      float tall = GROUND + 1.95 - 0.55 * k + 0.75 * vnoise(vec2(n * 0.33, k * 5.0)) + 1.5 * bar(fract(n * 0.071)) * (0.35 + 0.2 * k);
      tall = floor(tall / 0.2) * 0.2;
      if (q.y < tall) { c = crush(mix(u_cool, u_hot, k * 0.35) * mix(0.10, 0.30, k / 2.0) + u_deep * 0.25, 0.5, 14.0); if (tall - q.y < 0.21) c *= 1.7; if (k > 0.5 && hash(vec2(n * 3.0, floor(q.y / 0.3))) > 0.72 && fract(q.y / 0.3) > 0.4 && fract(x / 0.25) > 0.4) c += u_gold * 0.32; }
    }
  }
  // Mặt đất gạch
  if (q.y < GROUND) {
    vec2 b = vec2(q.x + u_run, GROUND - q.y); float row = floor(b.y / 0.5); vec2 e = fract(vec2(b.x / 1.0 + 0.5 * mod(row, 2.0), b.y / 0.5));
    c = b.y < 0.2 ? mix(u_cool, vec3(0.2, 1.0, 0.3), 0.35) * (b.y < 0.1 ? 0.95 : 0.55) : mix(u_hot, vec3(0.9, 0.4, 0.15), 0.4) * (e.x < 0.12 || e.y < 0.24 ? 0.10 : 0.34 + 0.10 * hash(vec2(floor(b.x + 0.5 * mod(row, 2.0)), row)));
    if (b.y > 1.0) c *= 0.35;
  }
  // Khung thoại
  float box = max(abs(q.x) - 4.15, abs(q.y + 5.75) - 1.95); vec2 k = vec2(4.15, 1.95) - abs(q - vec2(0.0, -5.75));
  if (box < 0.0 && !(k.x < 0.2 && k.y < 0.2)) { c = vec3(0.004, 0.005, 0.02); if (min(k.x, k.y) < 0.12 || (k.x < 0.3 && k.y < 0.3)) c = vec3(0.93); else if (min(k.x, k.y) > 0.21 && min(k.x, k.y) < 0.3) c = u_cool * 0.45; }
  o = vec4(c, 1.0);
}`;

// Nhân vật: t tóc, d da, a áo, q quần, g giày, m mắt, x tai nghe
const HERO = {
  top: ["..tttttt..", ".tttttttt.", "xxttttttxx", "xxdddddtxx", "xxdmddmdxx", "..dddddd..", "..ddmmdd..", "...dddd..."],
  run: [["..aaaaaa..", ".daaaaaad.", "d.aaaaaa.d", "..aaaaaa..", "..qqqqqq..", ".qqq..qqq.", "gg......gg"], ["..aaaaaa..", "..aaaaaad.", "..daaaad..", "..aaaaaa..", "..qqqqqq..", "...qqqq...", "...gggg..."]],
  air: ["d.aaaaaa.d", "ddaaaaaadd", "..aaaaaa..", "..aaaaaa..", ".qqqqqqqq.", "qqq....qqq", "gg......gg"],
};
const COIN = [".yyyy.", "yywwyy", "ywyyyy", "ywyyyy", "yyyyyy", ".yyyy."];
const HEART = [".hh.hh.", "hwhhhhh", "hhhhhhh", ".hhhhh.", "..hhh..", "...h..."];
const LUMP = ["..kkkkkk..", ".krrrrrrk.", "krwwrrwwrk", "krwkrrkwrk", "krrrrrrrrk", "krrkkkkrrk", "krrrrrrrrk", ".kkkkkkkk."];

export const pixel = {
  id: "pixel",
  name: "Game pixel",
  tags: ["quiet", "teen", "remix", "code", "photo"],
  pace: [8, 4],
  fonts: ['{}px "VT323", "JetBrainsMono"', '700 {}px "Handjet", "JetBrainsMono"'],

  setup(song) {
    const { gpu, fonts: [term, chunk], pulse, title, seconds } = song;
    // Mỗi vật cản đứng đúng một phách, cách nhau ít nhất nửa giây cho kịp nhảy
    const jumps = [];
    for (const b of pulse.music.beats) if (b.t - (jumps.at(-1)?.t ?? -9) > 0.62) jumps.push(b);
    if (!jumps.length) for (let t = 0.5; t < seconds; t += 0.8) jumps.push({ t });
    return { ...basics(song), term, chunk, jumps, back: gpu.backdrop(BACK), name: chunk.shape(short(title || "MÀN 1", 18).toLocaleUpperCase("vi")), say: createCaption(term, song, { width: 7.3, size: 1.45, gap: 0.42, lead: 0.92, most: 3, tall: 3.2, align: -1 }), play: new Batch(4096), hud: new Batch(256), text: new Batch(512) };
  },

  slide: () => 0,

  slice(s) {
    const [play, hud, text] = [s.play, s.hud, s.text].map((b) => b.clear());
    const { t, kick } = s.now; // cả trò chơi đứng yên trong một khung hình, như màn hình thật
    const snap = (v) => Math.round(v / PX) * PX;
    const ink = { t: [0.05, 0.03, 0.06], d: [0.95, 0.62, 0.42], a: s.hot, q: scale3(s.cool, 0.45), g: [0.95, 0.95, 0.95], m: [0.02, 0.01, 0.02], x: scale3(s.gold, 1.1), y: [1, 0.68, 0.06], w: [1, 1, 1], h: [1, 0.06, 0.12], k: [0.012, 0.01, 0.02], r: mix3(s.cool, [0.3, 1, 0.3], 0.25) };
    const draw = (rows, x, y, size = PX) => {
      const [x0, y0] = [snap(x), snap(y)];
      rows.forEach((row, j) => {
        // Các ô liền nhau cùng màu gộp thành một thanh
        for (let i = 0; i < row.length; ) {
          let n = i + 1;
          while (row[n] === row[i]) n++;
          if (row[i] !== ".") shape2(play, turn2(1, 1, 0, x0 + ((i + n) / 2) * size, y0 + (rows.length - j - 0.5) * size), (n - i) * size + 0.008, size + 0.008, { color: ink[row[i]] });
          i = n;
        }
      });
    };
    const near = lastBefore(s.jumps, t);
    let high = 0;
    for (let k = Math.max(0, near - 1); k < Math.min(s.jumps.length, near + 5); k++) {
      const wait = s.jumps[k].t - t;
      const x = RUNX + wait * SPEED;
      if (x < -5 || x > 5) continue;
      const lump = k % 3 !== 2;
      if (lump) draw(LUMP, x - 0.5, GROUND + (wait < 0 ? 0 : 0.1 * (Math.floor(t * 8 + k) % 2)));
      else for (const i of [0, 1]) { shape2(play, turn2(1, 1, 0, snap(x), snap(GROUND + 0.25 + i * 0.5)), 0.8, 0.5, { color: ink.k }); shape2(play, turn2(1, 1, 0, snap(x), snap(GROUND + 0.25 + i * 0.5)), 0.6, 0.3, { color: scale3(s.gold, 0.75) }); }
      // Đồng xu treo trên đầu vật cản, nhảy trúng thì vọt lên thành điểm
      if (wait > 0) draw(COIN, x - 0.3, GROUND + 2.75 + 0.1 * (Math.floor(t * 6 + k) % 2));
      else if (wait > -0.45) { const up = -wait / 0.45; draw(COIN, RUNX - 0.3, GROUND + 2.75 + up * 1.4); stamp(hud, s.chunk.shape("+100"), turn2(0.62, 0.62, 0, RUNX + 1.15, snap(GROUND + 2.9 + up * 1.5)), { color: [1, 1, 1], alpha: up < 0.8 ? 1 : 0 }); }
      const u = (0.29 - wait) / 0.58;
      if (u > 0 && u < 1) high = Math.max(high, 4 * u * (1 - u) * 1.75);
    }
    draw([...HERO.top, ...(high > 0.12 ? HERO.air : HERO.run[Math.floor(t * 9) % 2])], RUNX - 0.5, GROUND + high);
    if (high < 0.12) for (let k = 0; k < 3; k++) { const go = (t * 5 + k / 3) % 1; shape2(play, turn2(1, 1, 0, snap(RUNX - 0.6 - go * 1.1), snap(GROUND + 0.1 + go * 0.3)), PX * (go < 0.5 ? 2 : 1), PX * (go < 0.5 ? 2 : 1), { color: [0.9, 0.9, 0.9], alpha: 0.75 }); }
    // Thanh trên cùng: mạng, tên bài, điểm
    for (let k = 0; k < 3; k++) draw(HEART, -3.95 + k * 0.85, 7.3 + (kick > 0.45 ? PX : 0));
    const score = String((near + 1) * 100 + Math.floor(Math.max(0, t) * 10)).padStart(6, "0");
    const board = s.chunk.shape(score);
    stamp(hud, board, turn2(0.72, 0.72, 0, 3.95 - (board.width * 0.72) / 2, 7.6), { color: scale3(s.gold, 1.05) });
    const size = Math.min(0.56, 5.4 / Math.max(1, s.name.width));
    stamp(hud, s.name, turn2(size, size, 0, -3.95 + (s.name.width * size) / 2, -3.45), { color: scale3(s.gold, 1.05) });
    writeCaption(text, s.say.at(t, s.from), t, turn2(1, 1, 0, 0, -5.85), { color: [1, 1, 1], hot: scale3(mix3(s.cool, [1, 1, 1], 0.2), 1.05), rise: 0, pop: 0, soft: 0 });
    if (Math.floor(t * 3) % 2) shape2(text, turn2(1, 1, 0, 3.55, -7.2), 0.3, 0.2, { color: [1, 1, 1] });
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers: [{ batch: play, atlas: s.chunk.texture }, { batch: hud, atlas: s.chunk.texture }, { batch: text, atlas: s.term.texture }] };
  },

  backdrop(s, t, pulse) {
    s.now = { t, kick: pulse.kick(t, 8) };
    const photo = photoAt(s.cuts, s.film, t, { reel: REEL, kick: pulse.kick(t, 7), slot: "pixel", span: 0.25 });
    return { prog: s.back, values: { ...shared(s, t, pulse, { photo, aspect: 7.7 / 6.1 }), u_run: (t * SPEED) % 1000 } };
  },

  post: (s, t, pulse) => punch(pulse, t, { tone: 0, glow: 0.16, cut: 1.1, vig: 0.25, scan: 0.12, barrel: 0.03, grain: 0, blur: 0, split: pulse.kick(t, 12) * 0.05, light: 1 + Math.exp(-pulse.bung(t) * 4) * 0.4 }),
};
