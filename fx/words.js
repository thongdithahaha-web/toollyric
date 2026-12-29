// Câu hát tách thành từng chữ, mỗi chữ biết lúc nào vang lên. Không đụng DOM để chạy test được bằng Node.

import { spoken } from "../alike.js";
import { typingSeconds } from "../lyrics.js";
import { heardWords, wordTimes } from "../voice.js";
import { lastBefore } from "./beats.js";

const QUICK = 0.07; // hai chữ sát nhau nhất

/** Phần lời của một dòng code, bỏ khung code và dấu ngoặc. */
export const sungText = (row) => Array.from(row.code).slice(row.head, row.fullLen - row.tail).join("").replace(/["“”]/g, "").trim();

/** Không có tai nghe thì rải đều rồi nắn nhẹ về nửa phách gần nhất, để chữ nện đúng nhịp. */
function onBeat(t, beats) {
  const i = lastBefore(beats, t);
  const [a, b] = [beats[i], beats[i + 1]];
  if (!a || !b) return t;
  const half = (b.t - a.t) / 2;
  const spot = a.t + Math.round((t - a.t) / half) * half;
  return Math.abs(spot - t) < 0.09 ? spot : t;
}

/**
 * @param {ReturnType<import("../lyrics.js").parseLyrics>} rows
 * @param {{ heard?: { word: string, at: number }[], voice?: object, beats?: { t: number }[], speed?: number }} [music] `voice`: chỗ giọng bật, xem voice.js; chưa có thì chữ rải theo tai nghe và nhịp trống
 * @returns {{ row: number, start: number, end: number, words: { text: string, t: number, end: number }[], head: string, tail: string }[]}
 */
export function sungLines(rows, { heard, voice, beats = [], speed = 0.55 } = {}) {
  const sung = rows.map((row, i) => ({ row, i, text: row.frame ? "" : sungText(row) })).filter((l) => l.text);
  return sung.map(({ row, i, text }, n) => {
    const start = row.sung;
    const next = sung[n + 1]?.row.sung ?? row.end + 0.04;
    const words = text.split(/\s+/);
    // Chữ đầu câu luôn vào đúng mốc đã khớp; chữ nghe không ra thì nằm đều giữa hai chữ nghe được.
    const sure = voice && row.timed ? wordTimes(words, { voice, heard, start, next }) : null;
    const times = sure ? [...sure] : heardWords(words, start, next, heard ?? []);
    const known = times.filter((t) => t !== null).length;
    times[0] = start;
    const pace = Math.min(0.42, Math.max(0.12, typingSeconds(row, speed) / Math.max(1, words.length - 1)));
    for (let k = 1; k < words.length; k++) {
      if (times[k] !== null) { times[k] = Math.max(times[k], times[k - 1] + QUICK); continue; }
      let to = k;
      while (to < words.length && times[to] === null) to++;
      const step = to < words.length ? (times[to] - times[k - 1]) / (to - k + 1) : Math.min(pace, (next - 0.1 - times[k - 1]) / (to - k + 1));
      times[k] = times[k - 1] + Math.max(QUICK, step);
      if (known < 2) times[k] = Math.max(times[k - 1] + QUICK, onBeat(times[k], beats));
    }
    const chars = Array.from(row.code);
    return {
      row: i, start, end: next,
      words: words.map((w, k) => ({ text: w, t: times[k], end: times[k + 1] ?? Math.max(times[k] + 0.3, Math.min(next, times[k] + 1.2)) })),
      head: chars.slice(0, row.head).join("").trim(),
      tail: chars.slice(row.fullLen - row.tail).join("").trim(),
    };
  });
}

/** Từng ký tự của dòng hiện ra lúc nào: code phía trước xong ngay trước khi hát, chữ nào gõ đúng lúc chữ đó vang lên. */
function charTimes(row, words, speed) {
  const chars = Array.from(row.code);
  const last = row.fullLen - row.tail;
  let [word, inside, left] = [-1, false, 0];
  const out = [];
  chars.forEach((ch, n) => {
    let at = row.start + (n / row.head) * (row.sung - row.start);
    if (n >= last) at = (out.at(-1) ?? row.sung) + 0.03;
    else if (n >= row.head) {
      if (/\s/.test(ch)) inside = false;
      else if (!inside) { inside = true; word = Math.min(word + 1, words.length - 1); left = 0; }
      const w = words[Math.max(0, word)];
      const size = Array.from(w.text).length;
      at = w.t + (Math.min(left++, size) / size) * Math.min((0.24 * speed) / 0.55, (w.end - w.t) * 0.8);
    }
    out.push(Math.max(at, out.at(-1) ?? 0));
  });
  return out;
}

/**
 * Các dòng code để gõ theo nhạc: dòng có lời thêm `times` là lúc từng ký tự hiện ra.
 * Dòng sau chờ câu trước hát hết chữ cuối mới bắt đầu gõ, miễn là vẫn kịp câu của nó.
 */
export function typedRows(rows, music = {}) {
  const lines = new Map(sungLines(rows, music).map((l) => [l.row, l.words]));
  const out = rows.map((r) => ({ ...r }));
  let free = 0; // câu trước gõ xong lúc này
  let first = 0; // dòng đầu tiên chưa có ai hát sau câu trước
  out.forEach((row, i) => {
    if (!lines.has(i)) return;
    row.start = Math.max(row.start, Math.min(free, row.sung - Math.min(0.1, row.head * 0.01)));
    const waiting = out.slice(first, i);
    if (waiting[0]?.start < free) {
      const from = Math.min(free, row.start - 0.05 * waiting.length);
      waiting.forEach((r, k) => { r.start = r.sung = from + ((row.start - from) * k) / waiting.length; });
    }
    row.times = charTimes(row, lines.get(i), music.speed ?? 0.55);
    free = row.times.at(-1);
    first = i + 1;
  });
  const wait = free - (out[first]?.start ?? free);
  if (wait > 0) out.slice(first).forEach((r) => { r.start += wait; r.sung += wait; });
  out.forEach((row, i) => {
    const next = out[i + 1]?.start;
    if (next === undefined) return;
    row.end = Math.max(row.sung + 0.05, next - 0.04);
    row.times = row.times?.map((t) => Math.min(t, Math.max(row.sung, next - 0.02)));
  });
  return out;
}

/** Chữ trong lời kèm giờ, cho lời đã biết giờ từng chữ (`w`: chữ thứ hai trở đi vang lên sau đầu câu bao nhiêu phần trăm giây). */
export const heardIn = (lines) =>
  lines.flatMap(({ start, text, w }) => (w ? text.split(" ").map((word, i) => ({ word: spoken(word)[0] ?? "", at: start + (i ? w[i - 1] / 100 : 0) })) : []));

/** Ngược lại: `w` của từng câu hát, để cất cùng lời. */
export const wordGaps = (rows, music) =>
  new Map(sungLines(rows, music).map(({ row, words }) => [row, words.slice(1).map((w) => Math.round((w.t - words[0].t) * 100))]));
