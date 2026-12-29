// AI nghe bản nhạc rồi web tự canh giờ: chữ AI nghe được sai nhiều, nhưng âm gần giống lời gốc nên đủ biết đang hát tới câu nào.

import { alike, follow, spoken } from "./alike.js";
import { LATE } from "./songs.js";
import { MAX_SECONDS, voiceTrack } from "./tiktok.js";

export const SLOW = 0.75; // remix hay bị kéo nhanh, cho nghe chậm lại thì AI nhận ra nhiều chữ hơn hẳn
const LISTENED = 120; // nghe từng phút trong hai phút đầu
const LONGEST = 180; // video dài hơn thì nghe thêm một lượt cho phần sau, tới đây là hết
const QUIET = 8; // im chừng này giây thì là nhạc không lời, hoặc AI bỏ sót
const FAR = 24; // nghe hai kiểu đều im thì lời chỉ chạy tiếp theo đà chừng này giây

const DOUBT = 0.6; // chữ nghe được khớp lời kém hơn chừng này điểm mỗi âm là đặt sai chỗ; đo trên video thật, 99% chỗ đúng được từ 0,6, 90% chỗ sai không tới

const SURE = 32; // đo trên video thật: đúng bài được từ 50, bài không liên quan nhiều nhất 22
const SHARE = 0.35; // phải ứng được chừng này phần chữ nghe thấy, kẻo bài khác mượn một câu cũng nhận

const STEP = 0.02;
const [K_FROM, K_TO] = [0.6, 1.6]; // giây trong bản remix = a + k × giây trong bài gốc; bản slowed kéo dài tới một lần rưỡi
const NEAR = 0.45; // lệch quá chừng này giây là đã sang đoạn khác
const CUT = 5; // nhạc bị cắt ghép thì đoạn mới phải có từ hai câu; một câu sáu tiếng được 3,6 điểm
const ON_TIME = 0.65; // kém hơn chừng này thì lời ghi giờ của bản khác, không dùng được giờ đó; đo trên video thật, đúng bản được từ 0,75
const NO_CLOCK = 0.6; // lời không giờ thì đứng sau mọi bản có giờ dùng được

/** Chữ AI nghe được thành từng âm kèm giờ thật trong bản nhạc. */
export function heardSyllables(words, speed = 1) {
  return words.flatMap(({ text, start, end }) => {
    const parts = spoken(text);
    return parts.map((word, i) => ({ word, at: (start + ((end - start) * i) / parts.length) * speed }));
  });
}

/** Chữ nghe được ứng với chữ nào trong lời, chia theo từng đoạn nhạc liền mạch. Không chắc là bài này thì null. */
function pairUp(heard, lines) {
  const sung = lines.flatMap(({ text }, line) => spoken(text).map((word, i, { length }) => ({ word, line, i, size: length })));
  const { score, parts } = follow(heard.map((s) => s.word), sung.map((s) => s.word));
  if (score < SURE || parts.flat().filter(([, , like]) => like > 0).length < heard.length * SHARE) return null;
  return { score, parts: parts.map((part) => lineStarts(part.map(([h, s, like]) => ({ ...sung[s], at: heard[h].at, like })))) };
}

/** Câu nào nghe ra được thì chữ đầu câu vang lên lúc nào. Nghe sót chữ đầu thì lùi lại theo nhịp hát của chính câu đó. */
export function lineStarts(pairs) {
  return [...new Set(pairs.map((p) => p.line))].map((line) => {
    const mine = pairs.filter((p) => p.line === line);
    const [first, last] = [mine[0], mine.at(-1)];
    const pace = last.i > first.i ? (last.at - first.at) / (last.i - first.i) : 0.3;
    return {
      line, at: first.at - first.i * pace, end: last.at,
      weight: mine.reduce((s, p) => s + 1 / (1 + 0.35 * p.i), 0),
      clear: mine.filter((p) => p.like > 0).length / first.size, // nghe ra được mấy phần của câu
    };
  });
}

/** Các câu chạy cùng một tốc độ, được nhiều điểm nhất. Nhảy sang đoạn khác thì mất điểm. */
function steadyRun(starts, k) {
  const shift = starts.map((p) => p.at - k * p.t);
  const score = [];
  const back = [];
  let top = 0;
  for (let i = 0; i < starts.length; i++) {
    [score[i], back[i]] = [starts[i].weight, -1];
    for (let j = 0; j < i; j++) {
      const gap = Math.abs(shift[i] - shift[j]);
      const s = score[j] + starts[i].weight - (gap > NEAR ? CUT : gap);
      if (s > score[i]) [score[i], back[i]] = [s, j];
    }
    if (score[i] > score[top]) top = i;
  }
  const parts = [];
  for (let i = top, next = null; i >= 0; next = i, i = back[i]) {
    if (next === null || Math.abs(shift[next] - shift[i]) > NEAR) parts.unshift([]);
    parts[0].unshift(starts[i]);
  }
  return { score: score[top], parts };
}

/**
 * Bản nhạc này hát đoạn nào của bài gốc, nhanh chậm bao nhiêu.
 * @param {{ at: number, t: number, weight: number }[]} starts giờ nghe được và giờ trong bài gốc của từng câu
 * @returns {{ onTime: number, k: number, parts: { a: number, from: number, to: number }[] }} `onTime`: từ 0 tới 1, giờ gốc hợp tai nghe tới đâu
 */
function timing(starts) {
  let best = { score: 0 };
  for (let k = K_FROM; k <= K_TO; k += STEP) {
    const run = steadyRun(starts, k);
    if (run.score > best.score) best = { ...run, k };
  }
  // Tính lại tốc độ từ mọi câu: các đoạn chung một tốc độ, mỗi đoạn một chỗ bắt đầu.
  const mean = (part, of) => part.reduce((s, p) => s + p.weight * of(p), 0) / part.reduce((s, p) => s + p.weight, 0);
  let [xx, xy] = [0, 0];
  const middles = best.parts.map((part) => {
    const [t, at] = [mean(part, (p) => p.t), mean(part, (p) => p.at)];
    for (const p of part) {
      xx += p.weight * (p.t - t) ** 2;
      xy += p.weight * (p.t - t) * (p.at - at);
    }
    return { t, at };
  });
  const k = xx > 4 ? Math.min(K_TO, Math.max(K_FROM, xy / xx)) : best.k;
  const parts = best.parts.map((part, i) => ({ a: middles[i].at - k * middles[i].t, from: part[0].at, to: part.at(-1).end }));
  const off = (p) => Math.min(...parts.map(({ a }) => Math.abs(p.at - a - k * p.t)));
  const cuts = (CUT * (parts.length - 1)) / starts.reduce((s, p) => s + p.weight, 0);
  return { k, parts, onTime: mean(starts, (p) => Math.max(0, 1 - (off(p) / NEAR) ** 2)) - cuts };
}

/** Quanh câu này AI nghe ra chữ, mà chữ đó chẳng giống lời đáng ra đang hát. Nghe được ít chữ quá thì không đủ cớ để nghi. */
function clashes(near, sung, a, k) {
  if (near.length < 8) return false;
  const fit = near.map((s) => Math.max(0, ...sung.filter((w) => Math.abs(a + k * w.t - s.at) < 0.6).map((w) => alike(s.word, w.word))));
  return fit.reduce((x, y) => x + y) / near.length < DOUBT;
}

/**
 * Lời có giờ: đặt mọi câu theo giờ của bài gốc, kể cả câu AI nghe không ra. AI im không có nghĩa là không ai hát, nên sau
 * phần nghe được thì lời chạy tiếp theo đà một đoạn nữa, các câu đó có `guess`. Trước phần nghe được thì là nhạc dạo.
 * @param {{ still: [number, number][], end: number }} music đoạn nghe hai kiểu đều im, và độ dài bản nhạc
 */
function tapsByClock({ k, parts }, heard, lines, { still, end }) {
  const sung = lines.flatMap(({ t, text }, i) => {
    const words = spoken(text);
    const pace = Math.min(0.4, ((lines[i + 1]?.t ?? t + 4) - t) / words.length);
    return words.map((word, j) => ({ word, t: t + j * pace }));
  });
  return parts.flatMap(({ a, from, to }, i) => {
    const next = parts[i + 1]?.from ?? Infinity;
    const start = Math.max(i ? from - LATE : -LATE, ...still.filter((s) => s[1] <= from + 1).map((s) => s[1] - LATE));
    // Câu vào sát lúc hết nhạc thì không ai kịp đọc.
    const stop = Math.min(next - 0.8, end - 1, ...still.filter((s) => s[0] >= to - 1).map((s) => s[0] + FAR));
    const before = heard.filter((s) => s.at < from - 0.3);
    const after = heard.filter((s) => s.at > to + 0.3 && s.at < next - 0.3);
    const spots = lines.map(({ t }, line) => ({ at: a + k * t, line, auto: i + 1 }))
      .filter(({ at }) => at >= start && at <= Math.max(stop, to))
      .map((p) => (p.at >= from - LATE && p.at <= to + 0.5 ? p : { ...p, guess: true }));
    const wrong = (p) => p.guess && clashes((p.at < from ? before : after).filter((s) => s.at > p.at - 3 && s.at < p.at + 6), sung, a, k);
    // Đoán lan dần từ chỗ nghe được, gặp câu trái tai thì dừng hẳn: để lọt một câu xa hơn là mọi câu ở giữa cũng bị lấp vào.
    const head = spots.findLastIndex((p) => p.at < from && wrong(p)) + 1;
    const tail = spots.findIndex((p) => p.at > to && wrong(p));
    return spots.slice(head, tail < 0 ? spots.length : tail);
  });
}

/** Lời không giờ: câu nào nghe ra thì đặt ở chỗ nghe. Đoạn nhạc dạo AI hay bịa vài chữ, nên trùng chưa được nửa câu thì chưa tin. */
const tapsByEar = (parts) =>
  parts.flatMap((part, i) => part.filter((p) => p.clear >= 0.5).map((p) => ({ at: Math.max(0, p.at), line: p.line, auto: i + 1 })));

/**
 * Thay khách chạm các câu AI nghe ra; `auto` là số thứ tự đoạn nhạc. Không chắc là bài này thì null, để khách tự chạm.
 * @returns {{ song: object, taps: { at: number, line: number, auto: number, guess?: true }[], score: number } | null} `score`: đúng lời và đúng giờ tới đâu
 */
export function placeSong(heard, song, { still = [], end = Infinity } = {}) {
  const found = pairUp(heard, song.lines);
  if (!found) return null;
  const done = (taps, onTime) => (taps.length > 1 ? { song, taps, score: found.score * onTime } : null);
  if (song.lines[0].t !== null) {
    const fit = timing(found.parts.flat().map((p) => ({ ...p, t: song.lines[p.line].t })));
    if (fit.onTime >= ON_TIME) return done(tapsByClock(fit, heard, song.lines, { still, end }), fit.onTime);
    song = { ...song, timed: false, lines: song.lines.map(({ text }) => ({ t: null, text })) };
  }
  return done(tapsByEar(found.parts), NO_CLOCK);
}

// Máy nghe báo chữ sớm hơn lúc giọng cất lên chừng này giây; đo trên 17 video thật, máy nào cũng sớm rất đều.
const EARLY = { groq: 0.1, openrouter: 0.05 };

const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
export const isVietnamese = (text) => VIETNAMESE.test(text);

/** Cho AI nghe một đoạn nhạc ở tốc độ `speed`. `way`: `{ careful: 1 }` bản nghe kỹ, `{ job }` bản trả tiền theo vé, để trống là bản nghe nhanh. */
async function hearOnce(buffer, [from, to], speed, vietnamese, way) {
  const job = new AbortController();
  const timer = setTimeout(() => job.abort(), 30_000);
  try {
    // Khai tần số thấp hơn thật thì máy nghe thấy bản chậm mà file không nặng thêm.
    const audio = await voiceTrack(buffer, to - from, speed, from);
    const ask = new URLSearchParams({ ...(vietnamese && { lang: "vi" }), ...way });
    const res = await fetch(`/api/listen?${ask}`, {
      method: "POST", headers: { "Content-Type": "audio/wav" }, body: audio, signal: job.signal,
    });
    if (!res.ok) throw Object.assign(new Error(`AI chưa nghe được: ${res.status}`), { refused: true });
    const { words, lines } = await res.json();
    const paid = res.headers.get("X-Heard-By") === "openrouter";
    const zero = from + EARLY[paid ? "openrouter" : "groq"];
    return {
      paid,
      syllables: heardSyllables(words, speed).map((s) => ({ ...s, at: zero + s.at })),
      lines: lines.map(({ text, start }) => ({ text, t: Math.round((zero + start * speed) * 100) / 100 })),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Nghe bài dài chừng này giây tốn mấy phút tiền: mỗi phút một lượt, nghe lại chỗ sót thêm nhiều nhất một lượt nữa. */
export const minutesOf = (seconds) => (seconds - MAX_SECONDS < QUIET ? 1 : seconds - LISTENED < QUIET ? 2 : 3);

/** Bản nghe kỹ hết lượt thì nhờ bản nghe nhanh. Mạng chậm thì thôi, đừng bắt khách chờ thêm lượt nữa. */
const hearSpan = (buffer, span, speed, vietnamese, own) =>
  hearOnce(buffer, span, speed, vietnamese, { careful: "1", ...own }).catch((err) => {
    if (!err.refused) throw err;
    return hearOnce(buffer, span, speed, vietnamese, own);
  });

/** Những đoạn dài không nghe thấy tiếng hát, trong khoảng từ `from` tới `to`. */
export function quiet(syllables, from, to) {
  const at = [from, ...syllables.map((s) => s.at).filter((t) => t > from && t < to), to];
  return at.slice(1).flatMap((t, i) => (t - at[i] >= QUIET ? [[at[i], t]] : []));
}

/**
 * Các lượt nghe lại: phút nào có chỗ im thì nghe lại trọn phút đó, vì cắt đúng chỗ im cho AI nghe thì nó hay im tiếp.
 * @returns {{ span: [number, number], holes: [number, number][] }[]} `holes`: chỗ im mà lượt đó lấp
 */
function secondLook(syllables, minutes, end) {
  // Sát mép là âm lượt đầu đã nghe rồi.
  const holes = quiet(syllables, 0, end).map(([a, b]) => [a ? a + 0.4 : 0, b < end ? b - 0.1 : end]);
  // Sau phút thứ hai thì chưa nghe lần nào, một lượt cuối lo phần đó. Chỗ im bắt đầu sớm hơn nữa thì phút thứ hai lấp phần trước.
  const tail = [];
  if (end - LISTENED >= QUIET) {
    const [a, b] = holes.pop();
    const from = Math.max(a, end - MAX_SECONDS);
    if (from > a) holes.push([a, from]);
    tail.push({ span: [from, end], holes: [[from, b]] });
  }
  return [
    ...minutes.map((span) => ({
      span,
      holes: holes.map(([a, b]) => [Math.max(a, span[0]), Math.min(b, span[1])]).filter(([a, b]) => b - a >= QUIET / 2),
    })),
    ...tail,
  ].filter((look) => look.holes.length);
}

/**
 * Cho AI nghe bản nhạc. Có bài kéo chậm mới nghe ra chữ, có bài kéo chậm lại điếc hẳn, nên chỗ nào im thì nghe lại ở tốc độ thật.
 * @param {{ vietnamese?: boolean, job?: string, own?: boolean }} how `job`: vé của khách trả Xu, nghe thẳng bằng bản trả tiền; `own`: nghe cho lời khách tự dán, có phần lượt riêng
 * @returns các âm kèm giờ, lời ghép tạm từ chữ nghe được, `still`: những đoạn nghe cả hai kiểu đều im, `paid`: mọi lượt đều đã là bản trả tiền
 */
export async function hear(buffer, { vietnamese, job, own } = {}) {
  const listen = job ? (...ask) => hearOnce(...ask, { job }) : (...ask) => hearSpan(...ask, own && { own: "1" });
  const minutes = [];
  for (let from = 0; !from || (from < LISTENED && buffer.duration - from >= QUIET); from += MAX_SECONDS) {
    minutes.push([from, Math.min(buffer.duration, from + MAX_SECONDS)]);
  }
  const first = await Promise.all(minutes.map((span, i) => listen(buffer, span, SLOW, vietnamese).catch((err) => {
    if (i) return null; // phút sau hỏng thì vẫn dùng được phút đầu
    throw err;
  })));
  const heard = first.filter(Boolean);
  const looks = secondLook(heard.flatMap((p) => p.syllables), minutes, Math.min(LONGEST, buffer.duration));
  const second = await Promise.all(looks.map(async ({ span, holes }) => {
    const got = await listen(buffer, span, 1, vietnamese).catch(() => null);
    if (!got) return null;
    const fills = (at) => holes.some(([a, b]) => at >= a && at < b);
    const syllables = got.syllables.filter((s) => fills(s.at));
    return { ...got, syllables, lines: got.lines.filter((l) => fills(l.t)), still: holes.flatMap((hole) => quiet(syllables, ...hole)) };
  }));
  const all = [...heard, ...second.filter(Boolean)];
  return {
    syllables: all.flatMap((p) => p.syllables).sort((a, b) => a.at - b.at),
    lines: all.flatMap((p) => p.lines).sort((a, b) => a.t - b.t),
    still: all.flatMap((p) => p.still ?? []),
    end: buffer.duration,
    paid: all.every((p) => p.paid),
  };
}

/** Trong các bài tìm được, bài nào đúng là bài AI vừa nghe. Ngang ngửa thì theo thứ tự tìm được, vì bản gốc hay đứng trước. Không chắc thì null. */
export function matchSong(heard, songs, music) {
  const sure = songs.map((song) => placeSong(heard, song, music)).filter(Boolean);
  const top = Math.max(...sure.map((m) => m.score));
  return sure.find((m) => m.score >= top * 0.9) ?? null;
}
