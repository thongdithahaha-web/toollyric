// Đồ nghề của các mẫu không lời: tên bài, nút phát nhạc, lịch đổi ảnh. Mẫu loại này chỉ cần nhạc và một tấm ảnh.

import { lastBefore } from "./beats.js";
import { KIND } from "./gpu.js";
import { clamp, join2, planCuts, shape2, short, stamp, turn2, wrap } from "./kit.js";

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Mỗi tấm ảnh đứng bốn ô nhịp, nhạc bốc thì hai, và không tấm nào vụt qua khi người ta chưa kịp nhìn. */
export function planPhotos(music) {
  const cuts = [];
  for (const { t } of planCuts(music, (heat) => (heat > 0.6 ? 8 : 16))) if (!cuts.length || t - cuts.at(-1).t > 3) cuts.push({ t, k: cuts.length });
  return cuts;
}

/** Tấm ảnh đang chiếu, và tấm vừa qua nếu còn đang chuyển (`go` chạy từ 0 tới 1). */
export function photoAt(cuts, film, t, { reel, kick = 0, span = 0.35, slot = "deck" }) {
  const { t: since, k } = cuts[Math.max(0, lastBefore(cuts, t))];
  const plate = (n) => film.plate(n, t, { slot: `${slot}${n % 2}`, reel, kick });
  const go = clamp((t - since) / span);
  const now = plate(k);
  return { k, now, go, old: k && go < 1 && film.count !== 1 ? plate(k - 1) : null };
}

/** Tên bài xếp thành vài dòng, hoặc null nếu khách tắt tên bài. */
export function heading(font, text, { long = 46, upper = false, ...how } = {}) {
  const words = short(text, long).split(/\s+/).filter(Boolean).map((w) => ({ text: upper ? w.toLocaleUpperCase("vi") : w }));
  return words.length ? wrap(font, words, how) : null;
}
export function stampWords(out, body, m, q) {
  for (const w of body?.words ?? []) stamp(out, w.shape, join2(m, turn2(w.size, w.size, 0, w.cx, w.cy)), q);
}

/** Một chuỗi chữ một dòng; `side` 0 là x ở mép trái, 0,5 ở giữa, 1 ở mép phải. Dài quá `wide` thì nhỏ lại. */
export function label(out, shape, m, { x, y, size, side = 0, wide = 99, ...q }) {
  const s = Math.min(size, wide / Math.max(0.01, shape.width));
  stamp(out, shape, join2(m, turn2(s, s, 0, x + (0.5 - side) * shape.width * s, y)), q);
}

const tri = (out, m, w, h, q) => out.push([m[4], m[5], 0], [m[0], m[1], 0], [m[2], m[3], 0], { ...q, box: [-w / 2, -h / 2, w / 2, h / 2], kind: KIND.tri });

/** Lùi bài, tạm dừng, sang bài. `gap` là khoảng cách giữa các nút. */
export function transport(out, m, { x = 0, y = 0, gap = 1.2, size = 1, color = [1, 1, 1], alpha = 1 }) {
  const q = { color, alpha };
  for (const side of [-1, 1]) {
    for (const k of [0, 1]) tri(out, join2(m, turn2(side * size, size, 0, x + side * (gap - 0.13 * size + k * 0.27 * size), y)), 0.28, 0.42, q);
  }
  for (const k of [-1, 1]) shape2(out, join2(m, turn2(size, size, 0, x + k * 0.15 * size, y)), 0.17, 0.62, { ...q, line: 0.05 });
}

/** Thanh thời gian: rãnh mờ, phần đã phát sáng. */
export function progress(out, m, { x, y, wide, high = 0.09, run, color = [1, 1, 1], knob = 0, alpha = 1 }) {
  shape2(out, join2(m, turn2(1, 1, 0, x + wide / 2, y)), wide, high, { color, alpha: 0.26 * alpha, line: high / 2 });
  const done = Math.max(high, wide * clamp(run));
  shape2(out, join2(m, turn2(1, 1, 0, x + done / 2, y)), done, high, { color, alpha, line: high / 2 });
  if (knob) shape2(out, join2(m, turn2(1, 1, 0, x + wide * clamp(run), y)), knob, knob, { color, alpha, line: knob / 2 });
}
