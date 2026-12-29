// Mẫu "Màn hình khóa": điện thoại nửa đêm, hình nền là ảnh của khách, khung đang phát nhảy sóng theo nhạc,
// thỉnh thoảng một tin nhắn rơi xuống đúng phách. Không cần lời.

import { barAt } from "./bars.js";
import { clock, label, photoAt, planPhotos, progress, transport } from "./deck.js";
import { crop } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, ease, flat, light, mix, mix3, scale3, shape2, short, sway, turn2, vivid } from "./kit.js";
import { createScreen } from "./screen.js";

const REEL = ["cotden", "trang", "troi", "bien", "pho"];
// Một câu chuyện nho nhỏ kể bằng thông báo: ai cũng từng nhận mấy tin này lúc hai giờ sáng.
const NOTES = [
  ["Mẹ", "Khuya rồi, tắt máy ngủ đi con"], ["Crush", "ngủ chưa"], ["Crush", "đã thu hồi một tin nhắn"], ["Đứa bạn thân", "mày ơi nghe bài này đi"],
  ["Nhóm lớp", "mai kiểm tra 15 phút nha"], ["Crush", "đang nhập..."], ["Pin yếu", "Còn 5%, cắm sạc đi bạn"], ["Đứa bạn thân", "lại thức nghe nhạc à"],
];
const DYES = ["#ff9f43", "#ff5c8a", "#ff5c8a", "#4d8dff", "#22c1a4", "#ff5c8a", "#ff4d4d", "#4d8dff"];
const BOX = { y: -3.55, w: 8.1, h: 4.3 };

export const lock = {
  id: "lock",
  name: "Màn hình khóa",
  tags: ["bare", "quiet", "teen", "chill", "photo"],
  wash: 0.9,
  pace: [8, 4],
  fonts: ['700 {}px "Be Vietnam Pro", "JetBrainsMono"', '500 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [bold, plain], shots, theme, title, sub, seconds, pulse }) {
    // Cứ hai ô nhịp thả một tin, nhưng không dày hơn ba giây một tin
    const drops = [];
    for (const b of pulse.music.beats) if (b.bar === 0 && b.t - (drops.at(-1)?.t ?? -2) > 3.2) drops.push({ t: b.t, n: drops.length });
    return {
      scenes: shots, film, bold, plain, seconds, screen: createScreen(gpu), cuts: planPhotos(pulse.music), hot: vivid(light(theme.id), 1.6), cool: vivid(light(theme.fn), 1.4),
      drops, notes: NOTES.map(([who, say], i) => ({ who: bold.shape(who), say: plain.shape(say), mark: bold.shape(Array.from(who)[0]), dye: light(DYES[i]) })),
      time: bold.shape("02:07"), day: plain.shape("Thứ Bảy, đêm không ngủ"), when: plain.shape("bây giờ"), name: bold.shape(short(title || "Đang phát", 24)), by: plain.shape(short(sub, 28)), end: plain.shape(clock(seconds)),
      glass: new Batch(256), arts: new Batch(4), text: new Batch(512), small: new Batch(512),
    };
  },

  slide: () => 0.015,

  slice(s, t, pulse) {
    const kick = pulse.kick(t, 8);
    const bars = pulse.bars(t);
    const white = [1, 1, 1];
    const [glass, arts, text, small] = [s.glass, s.arts, s.text, s.small].map((b) => b.clear());
    const m = turn2(1, 1);
    const wake = ease.out((t - s.from) / 0.8);
    const pane = (x, y, w, h, alpha, r = 0.6) => {
      shape2(glass, turn2(1, 1, 0, x, y - 0.06), w + 0.1, h + 0.1, { color: [0, 0, 0], alpha: 0.22 * alpha, line: r + 0.05, soft: 0.18 });
      shape2(glass, turn2(1, 1, 0, x, y), w, h, { color: [0.16, 0.16, 0.19], alpha: 0.62 * alpha, line: r });
      shape2(glass, turn2(1, 1, 0, x, y + h / 2 - 0.02), w - r * 1.6, 0.02, { color: white, alpha: 0.22 * alpha, line: 0.01 });
    };

    // Đảo đen trên đỉnh: bìa bài hát bên trái, sóng bên phải
    const pop = 1 + kick * 0.03;
    shape2(glass, turn2(pop, pop, 0, 0, 7.12), 4.3 * wake, 0.92, { color: [0, 0, 0], line: 0.46 });
    arts.photo(turn2(1, 1, 0, -1.66 * wake, 7.12), 0.6, 0.6, crop(s.now.now, 1), { line: 0.16, alpha: wake });
    for (let k = 0; k < 6; k++) {
      const high = 0.1 + 0.5 * barAt(bars, k / 6 + 0.04);
      shape2(glass, turn2(1, 1, 0, 1.24 + k * 0.125, 7.12), 0.07, high, { color: scale3(mix3(s.hot, s.cool, k / 5), 1.3), alpha: wake, line: 0.035, core: 0.2 });
    }
    // Ngày và giờ
    label(small, s.day, m, { x: 0, y: 5.72, size: 0.46, side: 0.5, color: white, alpha: 0.92 * wake });
    label(text, s.time, turn2(1 + kick * 0.012, 1 + kick * 0.012, 0, 0, 4.15), { x: 0, y: 0, size: 2.55, side: 0.5, color: white, alpha: 0.96 * wake });

    // Tin nhắn: tin mới đẩy tin cũ xuống, giữ nhiều nhất ba tin
    const last = s.drops.findLastIndex((d) => d.t <= t && d.t >= s.from - 0.01);
    const come = last < 0 ? 1 : ease.back((t - s.drops[last].t) / 0.38);
    for (let k = 0; k < 3; k++) {
      const drop = s.drops[last - k];
      if (!drop || drop.t < s.from - 0.01) break;
      const note = s.notes[drop.n % s.notes.length];
      const seat = k - 1 + come;
      const y = 2.05 - Math.max(0, seat) * 1.42 + (k ? 0 : (1 - come) * 1.2);
      const alpha = (k ? 1 : clamp(come * 1.6)) * clamp(2 - seat);
      const size = (k ? 1 : mix(0.8, 1, come)) * (1 - 0.035 * Math.max(0, seat));
      const at = turn2(size, size, 0, 0, y);
      shape2(glass, at, BOX.w + 0.06, 1.3, { color: [0, 0, 0], alpha: 0.25 * alpha, line: 0.5, soft: 0.15 });
      shape2(glass, at, BOX.w, 1.24, { color: mix3([0.2, 0.2, 0.23], white, k ? 0 : Math.exp(-(t - drop.t) * 6) * 0.5), alpha: 0.72 * alpha, line: 0.48 });
      shape2(glass, turn2(size, size, 0, -3.42 * size, y), 0.78, 0.78, { color: note.dye, alpha, line: 0.22 });
      label(text, note.mark, at, { x: -3.42, y: 0, size: 0.44, side: 0.5, color: white, alpha });
      label(text, note.who, at, { x: -2.8, y: 0.24, size: 0.4, wide: 5, color: white, alpha });
      label(small, note.say, at, { x: -2.8, y: -0.26, size: 0.39, wide: 6.5, color: white, alpha: 0.88 * alpha });
      label(small, s.when, at, { x: 3.75, y: 0.24, size: 0.29, side: 1, color: white, alpha: 0.55 * alpha });
    }

    // Khung đang phát
    const rise = (1 - ease.out((t - s.from - 0.1) / 0.7)) * -3;
    const y0 = BOX.y + rise;
    pane(0, y0, BOX.w, BOX.h, 1, 0.72);
    const art = 1.55 * (1 + kick * 0.04);
    arts.photo(turn2(1, 1, 0, -2.98, y0 + 1.06), art, art, crop(s.now.now, 1, { zoom: 1.05 }), { line: 0.26 });
    label(text, s.name, m, { x: -1.92, y: y0 + 1.34, size: 0.52, wide: 4.2, color: white });
    label(small, s.by, m, { x: -1.92, y: y0 + 0.78, size: 0.4, wide: 4.2, color: white, alpha: 0.7 });
    for (let k = 0; k < 7; k++) {
      const high = 0.1 + 0.85 * barAt(bars, k / 7 + 0.03);
      shape2(glass, turn2(1, 1, 0, 2.62 + k * 0.17, y0 + 1.06), 0.09, high, { color: scale3(mix3(s.hot, s.cool, k / 6), 1.4), line: 0.045, core: 0.25 });
    }
    progress(glass, m, { x: -3.6, y: y0 - 0.22, wide: 7.2, high: 0.13, run: t / s.seconds });
    label(small, s.plain.shape(clock(t)), m, { x: -3.6, y: y0 - 0.6, size: 0.3, color: white, alpha: 0.65 });
    label(small, s.end, m, { x: 3.6, y: y0 - 0.6, size: 0.3, side: 1, color: white, alpha: 0.65 });
    transport(glass, m, { x: 0, y: y0 - 1.36, gap: 1.75, size: 1.35 });
    shape2(glass, turn2(1, 1, 0, 0, -7.8), 3, 0.1, { color: white, alpha: 0.85, line: 0.055 });
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: glass, atlas: s.bold.texture }, { batch: arts, atlas: s.bold.texture, fill: s.now.now.tex }, { batch: text, atlas: s.bold.texture }, { batch: small, atlas: s.plain.texture }],
    };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 6);
    const heat = pulse.heat(t);
    s.now = photoAt(s.cuts, s.film, t, { reel: REEL, kick, slot: "lock" });
    const cam = [1.1 + kick * 0.05 * heat + 0.03 * sway(t * 0.4, 2), 0.006 * sway(t, 3), 0.012 * sway(t * 0.6, 4), 0.01 * sway(t * 0.5, 6)];
    const dark = clamp(1 - (t - s.from) / 0.5) * 0.8;
    return s.screen({ plate: s.now.now, cam }, s.now.old && { plate: s.now.old, cam }, { go: s.now.go, way: 8, sat: 1.05, gain: (1.02 - dim * 0.7) * (1 + kick * 0.16) * (1 - dark), tame: 0.35, aspect });
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 10) * pulse.heat(t);
    const bung = Math.exp(-pulse.bung(t) * 5);
    return { tone: 0, cut: 1.4, glow: 0.22, sat: 1.06, vig: 0.32, grain: 0.03, split: kick * kick * 0.05 + bung * 0.2, light: 1 + bung * 0.5, zoom: 1 + bung * 0.04 };
  },
};
