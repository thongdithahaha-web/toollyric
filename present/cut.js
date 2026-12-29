// Cắt đoạn nhạc khách chọn cho dài đúng bằng món quà. Chỉ là số học trên mảng nên thử được trong Node.

import { bestPart } from "../pick.js";
import { OPENS } from "./plan.js";

const FADE_IN = 0.05;
const FADE_OUT = 1.6;
const JOINT = 0.015; // chỗ nối nhỏ dần rồi to lại, khỏi bụp

/**
 * Vào nhạc ở đâu để nắp hộp bật ra đúng lúc nhạc bung. Bài không có chỗ bung thì lấy đoạn hay nhất, dời một chút cho nắp bật đúng đầu ô nhịp.
 * @param {ReturnType<import("../fx/beats.js").hearBeats>} music
 * @param {number} length món quà dài chừng nào
 * @returns {{ start: number, drop: boolean }}
 */
export function startOf(music, seconds, length) {
  const heat = (from) => {
    const part = music.heat.subarray(Math.floor(from / music.hop), Math.floor((from + 8) / music.hop));
    return part.reduce((sum, x) => sum + x, 0) / Math.max(1, part.length);
  };
  const enough = seconds > length ? length : Math.min(8, seconds / 2); // bài ngắn thì đằng nào cũng phải hát lại
  const drops = music.drops.map((t) => ({ start: t - OPENS, heat: heat(t) })).filter(({ start }) => start >= 0 && seconds - start >= enough);
  if (drops.length) return { start: drops.reduce((a, b) => (b.heat > a.heat + 0.05 ? b : a)).start, drop: true };
  const { start } = bestPart({ music, lines: [], seconds, length });
  const bars = music.beats.filter((b) => b.bar === 0 && b.t >= OPENS && seconds - b.t + OPENS >= enough);
  const near = bars.reduce((a, b) => (Math.abs(b.t - OPENS - start) < Math.abs((a?.t ?? Infinity) - OPENS - start) ? b : a), null);
  return { start: near && Math.abs(near.t - OPENS - start) < 2.5 ? near.t - OPENS : start, drop: false };
}

/** Bài ngắn hơn món quà thì hết bài lại quay về đầu. */
export function piecesOf(duration, start, seconds) {
  if (!(duration > 0.5)) throw new Error("Đoạn nhạc này ngắn quá. Bạn chọn bài khác nhé.");
  const pieces = [];
  let from = Math.min(start, duration - 0.5);
  for (let at = 0; seconds - at > 0.01; from = 0) {
    const length = Math.min(duration - from, seconds - at);
    pieces.push({ at, from, length });
    at += length;
  }
  return pieces;
}

/** Phách của cả bài, dời sang đoạn đã cắt. */
export const beatsOf = (beats, pieces) =>
  pieces.flatMap(({ at, from, length }) => beats.filter(({ t }) => t >= from && t < from + length).map(({ t }) => ({ t: at + t - from })));

/** @param {Float32Array[]} channels */
export function cutSong(channels, rate, pieces) {
  const last = pieces.at(-1);
  const size = Math.round((last.at + last.length) * rate);
  return channels.map((list) => {
    const out = new Float32Array(size);
    for (const { at, from, length } of pieces) {
      const to = Math.round(at * rate);
      const part = list.subarray(Math.round(from * rate), Math.round((from + length) * rate)).subarray(0, size - to);
      out.set(part, to);
      const soft = Math.round((at ? JOINT : from ? FADE_IN : 0) * rate);
      for (let i = 0; i < soft && to + i < size; i++) out[to + i] *= i / soft;
      const end = to + part.length;
      const joint = end < size ? Math.round(JOINT * rate) : 0;
      for (let i = 1; i <= joint; i++) out[end - i] *= i / joint;
    }
    const tail = Math.min(size, Math.round(FADE_OUT * rate));
    for (let i = 1; i <= tail; i++) out[size - i] *= i / tail;
    return out;
  });
}
