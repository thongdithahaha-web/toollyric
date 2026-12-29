// Lời khách tự dán: AI nghe nhạc rồi canh giờ thay khách. Không đụng DOM để chạy test bằng Node.

import { matchSong } from "./hear.js";
import { stretch } from "./songs.js";

const USUAL = 3.5; // chưa đủ câu để biết bài này mỗi câu mấy giây thì đoán chừng này
const SQUEEZE = 0.7; // hát dồn lắm thì mỗi câu cũng chiếm chừng này phần của một câu thường
const AGREE = 0.3; // giờ khách dán lệch dưới chừng này giây thì coi như đúng, để nguyên

/**
 * Chỗ khách không dán lời thì AI hay khớp nhầm vào một câu nghe na ná đã hát rồi. Hát lại điệp khúc thì phải nghe ra từ hai câu liền,
 * nên một câu lẻ nhảy ngược về trước là nhầm. Lặp ngay câu vừa hát thì vẫn thường gặp.
 */
const sungAgain = (placed) =>
  placed.filter(({ line }, i) => !(line < placed[i - 1]?.line && placed.findIndex((p) => p.line === line) < i && placed[i + 1]?.line !== line + 1));

const middle = (list) => list.toSorted((a, b) => a - b)[list.length >> 1];

/**
 * Canh giờ cho lời khách dán, theo những gì AI nghe được.
 * Câu AI không nghe ra mà chỗ đó còn đủ dài để hát thì giữ lại, `start` là null để khách tự gõ; không còn chỗ thì câu đó
 * không nằm trong đoạn nhạc này, bỏ đi và đếm vào `gone`.
 * @param {{ syllables: object[], still?: [number, number][], end: number }} ear
 * @param {{ start: number | null, text: string }[]} lines `start`: giờ khách dán kèm, không có thì null
 * @returns {{ lines: { line: number, text: string, start: number | null }[], gone: number, kept: boolean } | null}
 *   null: không chắc nhạc này hát lời này. `kept`: giờ khách dán đã đúng sẵn
 */
export function timeOwn(ear, lines) {
  if (lines.length < 2) return null;
  const timed = lines.every((l) => l.start !== null);
  const match = matchSong(ear.syllables, [{ title: "", artist: "", timed, lines: lines.map(({ start, text }) => ({ t: timed ? start : null, text })) }], ear);
  const heard = match ? stretch(match.taps, match.song.lines, ear.end) : [];
  const placed = match?.song.timed ? heard : sungAgain(heard);
  if (placed.length < 2) return null;
  if (timed) {
    const off = placed.map((p) => Math.abs(p.start - lines[p.line].start));
    if (middle(off) < AGREE) return { lines: lines.map((l, line) => ({ ...l, line })), gone: 0, kept: true };
  }
  if (match.song.timed) return { lines: placed, gone: lines.length - new Set(placed.map((p) => p.line)).size, kept: false };

  // Lời không giờ: xem chỗ trống trước, giữa và sau các câu đã nghe ra còn đủ cho những câu nào.
  const steps = placed.slice(1).flatMap((p, i) => (p.line === placed[i].line + 1 ? [p.start - placed[i].start] : []));
  const each = SQUEEZE * (steps.length > 1 ? Math.min(6, middle(steps)) : USUAL);
  const out = [];
  let gone = 0;
  const done = new Set(placed.map((p) => p.line));
  const fill = (from, to, room) => {
    const missing = lines.flatMap(({ text }, line) => (line >= from && line < to && !done.has(line) ? [{ line, text, start: null }] : []));
    for (const { line } of missing) done.add(line);
    if (missing.length * each <= room) out.push(...missing);
    else gone += missing.length;
  };
  fill(0, placed[0].line, placed[0].start);
  placed.forEach((p, i) => {
    const next = placed[i + 1];
    out.push(p);
    // Câu đang hát cũng cần chỗ của nó.
    fill(p.line + 1, next ? next.line : lines.length, (next ? next.start : ear.end) - p.start - each);
  });
  return { lines: out, gone, kept: false };
}

/** Bỏ hoa thường, dấu cách, dấu câu, để cùng một câu viết kiểu nào cũng nhận ra. */
export const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Bản khớp này là của AI khi từ nửa số câu trở lên còn giữ giờ AI canh. `kept` là chữ của những câu đó, đã qua `letters`. */
export function madeByAi(lines, kept) {
  const timed = lines.filter((l) => l.start !== null && kept.has(letters(l.text))).length;
  return timed > 1 && timed * 2 >= lines.length;
}
