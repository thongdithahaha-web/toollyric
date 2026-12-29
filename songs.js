// Tìm lời có sẵn kèm giờ của bài gốc, rồi kéo giãn cho khớp bản remix. Không đụng DOM để chạy test bằng Node.

import { tapTime } from "./lyrics.js";

const NOISE = /\b(?:speed ?up|sped ?up|speed|slowed|reverb|remix|lofi|lyrics?|official|music video|m\/?v|audio|short version|version|ver|full|hot tiktok|tiktok|karaoke|beat)\b\.?|lời bài hát/giu;

export const syllables = (text) =>
  String(text).toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) || [];

/** Tên bài để tra: bỏ ngoặc, phần sau gạch ngang và các chữ như "speed up", "remix". */
export function cleanName(text) {
  return String(text)
    .replace(/[([{][^)\]}]*[)\]}]/g, " ")
    .replace(/\s[-–—|]\s.*$/u, " ")
    .replace(/(?<=\s)(?:ft|feat|x|prod|by)\.?(?=\s)/giu, " ")
    .replace(NOISE, " ")
    .replace(/[^\p{L}\p{M}\p{N}'’]+/gu, " ")
    .trim()
    .slice(0, 80);
}

// ── Kho lời LRCLIB ──

/** Lời LRC thành danh sách { t, text } theo giờ hát; điệp khúc ghi nhiều mốc thì tách ra từng lần. */
function readLrc(lrc) {
  return String(lrc || "")
    .slice(0, 20000)
    .split(/\r?\n/)
    .flatMap((raw) => {
      const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
      const text = tidyLine(raw);
      return text ? stamps.map(([, m, s]) => ({ t: Number(m) * 60 + Number(s.replace(":", ".")), text })) : [];
    })
    .sort((a, b) => a.t - b.t);
}

/** Bỏ mốc, bỏ "[Chorus]" và "(x2)"; dòng không có chữ thì thành rỗng. */
function tidyLine(raw) {
  // Tiếng đệm như "(hey)" vẫn được hát nên giữ chữ, bỏ ngoặc vì lên video chữ to nhìn rất vướng.
  const text = raw.replace(/\[[^\]]*\]|<\d+:[\d.]+>|\((?:x\d+|\d+x)\)|[()]/gi, " ").replace(/\s+/g, " ").trim();
  return syllables(text).length ? text.slice(0, 160) : "";
}

const share = (part, whole) => (part.length ? part.filter((w) => whole.includes(w)).length / part.length : 0);

const QUOTE = 4; // chừng này tiếng liền nhau giống hệt thì không phải tình cờ

/** Người đăng hay chép một câu hát vào phần mô tả: đó là câu thứ mấy trong bài, -1 là không có. */
export function quotedLine(lines, caption) {
  const said = syllables(caption);
  const sung = lines.flatMap((l, line) => syllables(l.text).map((word) => ({ word, line })));
  let best = { size: QUOTE - 1, line: -1 };
  for (let i = 0; i < sung.length; i++) {
    for (let j = 0; j < said.length; j++) {
      let n = 0;
      while (j + n < said.length && sung[i + n]?.word === said[j + n]) n++;
      if (n > best.size) best = { size: n, line: sung[i].line };
    }
  }
  return best.line;
}

const rank = (s) => (s ? s.score + (s.timed ? 0.3 : 0) + (s.quote >= 0 ? 1 : 0) : 0);

/** Kết quả của LRCLIB thành danh sách bài khác nhau, bài giống tên cần tìm nhất và có giờ thì đứng trước. */
export function readSongs(records, query, caption = "") {
  const asked = syllables(query);
  const songs = [];
  for (const { trackName, artistName, duration, syncedLyrics, plainLyrics } of Array.isArray(records) ? records : []) {
    const timedLines = readLrc(syncedLyrics);
    const timed = timedLines.length > 3;
    const lines = timed ? timedLines : String(plainLyrics || "").slice(0, 20000).split(/\r?\n/).map(tidyLine).filter(Boolean).map((text) => ({ t: null, text }));
    if (lines.length < 4) continue;
    const name = syllables(cleanName(trackName) || trackName);
    songs.push({
      title: String(trackName || "").slice(0, 100),
      artist: String(artistName || "").slice(0, 100),
      seconds: Number(duration) || 0,
      timed,
      lines: lines.slice(0, 200),
      // Tên bài phải nằm trong câu hỏi; câu hỏi có thêm tên ca sĩ thì cũng tính.
      quote: quotedLine(lines, caption),
      score: share(name, asked) * 0.6 + share(asked, syllables(`${trackName} ${artistName}`)) * 0.4,
    });
  }
  return bestSongs(songs);
}

/** Bài hợp nhất đứng trước; nhiều bản chép cùng một lời thì giữ một. */
function bestSongs(songs) {
  const seen = new Set();
  return songs.toSorted((a, b) => rank(b) - rank(a)).filter((s) => {
    const key = s.lines.slice(0, 12).map((l) => syllables(l.text).join("")).join("");
    return !seen.has(key) && seen.add(key);
  }).slice(0, 12);
}

const pause = (ms, signal) =>
  new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", stop); resolve(); }, ms);
    signal?.addEventListener("abort", stop, { once: true });
  });

/** Dừng khi khách bỏ ngang hoặc quá 12 giây. Không dùng AbortSignal.any vì iPhone đời iOS 17.3 trở xuống chưa có. */
async function fetchInTime(url, signal, fetcher) {
  const job = new AbortController();
  const stop = () => job.abort(signal?.reason);
  const timer = setTimeout(stop, 12000);
  signal?.addEventListener("abort", stop, { once: true });
  try {
    const res = await fetcher(url, { signal: job.signal });
    return res.ok ? { songs: await res.json() } : { status: res.status, wait: Number(res.headers.get("retry-after")) };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

async function ask(query, signal, fetcher) {
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;
  for (let go = 0; ; go++) {
    const { songs, status, wait } = await fetchInTime(url, signal, fetcher);
    if (songs) return songs;
    if (go || status !== 429) throw new Error(`LRCLIB ${status}`);
    await pause(Math.min(4, wait || 1.5) * 1000, signal);
  }
}

/** Các câu để hỏi: từng tên nguyên văn rồi bỏ chữ thừa (`full`), không thấy thì rút ngắn dần từ cuối (`short`). */
export function askNames(names) {
  const seen = new Set();
  const fresh = (list, most) => list.filter((q) => {
    const key = syllables(q).join(" ");
    return key && !seen.has(key) && seen.add(key);
  }).slice(0, most);
  const full = fresh(names.flatMap((n) => [String(n).replace(/\s+/g, " ").trim().slice(0, 100), cleanName(n)]), 4);
  const words = cleanName(names[0] || "").split(" ");
  return { full, short: fresh([5, 4, 3, 2].filter((n) => n < words.length).map((n) => words.slice(0, n).join(" ")), 4) };
}

/**
 * Hỏi lần lượt từng tên, dừng khi chắc là đúng bài. LRCLIB chặn nếu hỏi dồn, nên không hỏi song song.
 * @param {{ caption?: string, signal?: AbortSignal, fetcher?: typeof fetch }} [opts] caption: mô tả của video TikTok
 * @returns danh sách bài; rỗng là không tìm được
 */
export async function searchSongs(names, { caption = "", signal, fetcher = fetch } = {}) {
  const { full, short } = askNames(names);
  // Có mô tả thì hỏi hết các tên đoán được, vì bài có câu hát trong mô tả mới là bài đúng.
  const sure = syllables(caption).length >= QUOTE && full.length > 1 ? 2 : 1;
  let songs = [];
  for (const [i, query] of [...full, ...short].entries()) {
    if (i >= full.length && rank(songs[0]) >= 1) break;
    songs = bestSongs([...songs, ...readSongs(await ask(query, signal, fetcher), query, caption)]);
    if (rank(songs[0]) >= sure) break;
  }
  return songs;
}

/** Chỗ bắt đầu của mỗi lần điệp khúc: đoạn dài nhất được hát lại. Không có thì trả danh sách rỗng. */
export function choruses(lines) {
  const keys = lines.map((l) => syllables(l.text).join(""));
  let best = { from: 0, size: 1 };
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      let n = 0;
      while (i + n < j && j + n < keys.length && keys[i + n] === keys[j + n]) n++;
      if (n > best.size) best = { from: i, size: n };
    }
  }
  if (best.size < 2) return [];
  const block = keys.slice(best.from, best.from + Math.min(best.size, 4)).join("|");
  return keys.flatMap((_, i) => (keys.slice(i, i + Math.min(best.size, 4)).join("|") === block ? [i] : []));
}

// ── Kéo giãn cho khớp bản remix ──
// Giây trong bản remix = a + k × giây trong bài gốc. Chạm hai câu là đủ biết a và k.

const K_MIN = 0.5; // remix nhanh gấp đôi
const K_MAX = 1.7;
const K_GUESS = 0.9; // chưa đủ hai câu thì đoán nhanh hơn gốc một chút, như phần lớn bản trên TikTok
const K_SURE = 0.25;
const HAND = 0.2; // tay chạm lệch chừng này giây là thường
const CUT = 3; // coi như nhạc bị cắt ghép thì phải đỡ lệch hơn hẳn mới đáng

const sums = (taps) => {
  const n = taps.length;
  const s = taps.reduce((x, p) => x + p.s, 0) / n;
  const at = taps.reduce((x, p) => x + p.at, 0) / n;
  return {
    s, at,
    xx: taps.reduce((x, p) => x + (p.s - s) ** 2, 0),
    xy: taps.reduce((x, p) => x + (p.s - s) * (p.at - at), 0),
  };
};

/** Các lần chạm này lệch bao nhiêu nếu nằm chung một đoạn nhạc liền mạch. */
function strain(taps) {
  if (taps.length < 2) return 0;
  const m = sums(taps);
  const k = m.xy / m.xx;
  if (!(k >= K_MIN && k <= K_MAX)) return Infinity;
  return taps.reduce((x, p) => x + ((p.at - m.at - k * (p.s - m.s)) / HAND) ** 2, 0);
}

/** Câu hát lại nhiều lần thì chọn lần nào hợp với câu vừa chạm trước đó. */
function settle(taps, lines) {
  const out = [];
  for (const { at, line, auto } of taps) {
    const before = out.at(-1);
    const speed = (i) => (at - before.at) / (lines[i].t - before.s);
    const fits = (i) => speed(i) >= K_MIN && speed(i) <= K_MAX;
    let pick = line;
    if (before && !fits(line)) {
      const key = syllables(lines[line].text).join("");
      const same = lines.flatMap((l, i) => (syllables(l.text).join("") === key && fits(i) ? [i] : []));
      if (same.length) pick = same.sort((a, b) => Math.abs(Math.log(speed(a) / K_GUESS)) - Math.abs(Math.log(speed(b) / K_GUESS)))[0];
    }
    out.push({ at, line: pick, s: lines[pick].t, auto });
  }
  return out;
}

/**
 * Tìm tốc độ và chỗ bắt đầu từ các lần chạm `{ at, line }`: `at` là giây trong bản remix, `line` là câu thứ mấy.
 * Các lần chạm không nằm trên một đường thẳng nghĩa là nhạc bị cắt ghép, khi đó mỗi đoạn có chỗ bắt đầu riêng.
 */
export function fitTaps(taps, lines) {
  const all = settle(taps.toSorted((a, b) => a.at - b.at), lines);
  if (!all.length) return null;
  // cost[n]: cách chia tốt nhất cho n lần chạm đầu. Bằng nhau thì để đoạn cuối dài nhất.
  const cost = [0];
  const from = [0];
  for (let n = 1; n <= all.length; n++) {
    cost[n] = Infinity;
    for (let i = 0; i < n; i++) {
      const c = cost[i] + strain(all.slice(i, n)) + (i ? CUT : 0);
      if (c < cost[n] - 1e-9) [cost[n], from[n]] = [c, i];
    }
  }
  const groups = [];
  for (let n = all.length; n > 0; n = from[n]) groups.unshift(all.slice(from[n], n));

  // Cả bản remix chạy cùng một tốc độ, nên các đoạn góp chung để tính.
  const means = groups.map(sums);
  const total = (key) => means.reduce((x, m) => x + m[key], 0);
  const k = (total("xy") / HAND ** 2 + K_GUESS / K_SURE ** 2) / (total("xx") / HAND ** 2 + 1 / K_SURE ** 2);
  return {
    k: Math.min(K_MAX, Math.max(K_MIN, k)),
    // Khách chạm thì lời chạy tiếp ra hai đầu. Máy đặt thì đã đặt đủ câu, không chạy thêm vào chỗ không nghe thấy hát.
    parts: groups.map((g, i) => ({
      from: i || g[0].auto ? Math.max(0, g[0].at - 0.05) : 0,
      to: g.at(-1).auto ? g.at(-1).at + 0.3 : Infinity,
      a: means[i].at - k * means[i].s,
    })),
  };
}

export const LATE = 1.5; // nhạc vào giữa câu, mất chừng này giây đầu mà còn hơn nửa câu thì vẫn hiện câu đó

/** Các câu nằm trong bản remix và giờ của chúng: `[{ line, text, start }]` theo thứ tự hát. */
export function stretch(taps, lines, seconds) {
  if (!taps.length) return [];
  if (lines[0].t === null) return betweenTaps(taps, lines);
  const { k, parts } = fitTaps(taps, lines);
  return parts.flatMap(({ from, to, a }, p) => {
    // Câu vừa vào đã bị cắt sang đoạn khác thì coi như không hát.
    const until = Math.min(to, p + 1 < parts.length ? parts[p + 1].from - 0.8 : seconds - 0.3);
    return lines.flatMap(({ t, text }, line) => {
      const start = a + k * t;
      const half = start + (k * ((lines[line + 1]?.t ?? t + 4) - t)) / 2;
      return start >= from - (!p && half > from ? LATE : 0.3) && start < until ? [{ line, text, start: Math.round(Math.max(from, start) * 100) / 100 }] : [];
    });
  });
}

/** Khách chạm một câu AI đặt sai chỗ: bỏ hết câu AI đặt trong đoạn nhạc đang phát, giữ những đoạn khác. Ở chỗ AI chỉ đặt theo đà thì bỏ câu theo đà thôi. */
export function dropAuto(taps, now) {
  const auto = taps.filter((p) => p.auto);
  const around = (list) => new Set(list.map((p) => p.auto).filter((part) => {
    const at = list.filter((p) => p.auto === part).map((p) => p.at);
    return now > Math.min(...at) - 1 && now < Math.max(...at) + 3;
  }));
  const [heard, any] = [around(auto.filter((p) => !p.guess)), around(auto)];
  return taps.filter((p) => !heard.has(p.auto) && !(p.guess && any.has(p.auto)));
}

/** Lời không có giờ: chỉ lấy từ câu chạm đầu tới câu chạm cuối, câu bỏ sót ở giữa thì chia đều. */
function betweenTaps(taps, lines) {
  const all = taps.toSorted((a, b) => a.at - b.at);
  return all.flatMap(({ at, line, auto }, i) => {
    const next = all[i + 1];
    // AI thấy nhạc nhảy sang đoạn khác thì các câu ở giữa không được hát.
    const n = next && next.line > line && next.auto === auto ? next.line - line : 1;
    return lines.slice(line, line + n).map(({ text }, j) => ({
      line: line + j, text, start: Math.round((j ? at + ((next.at - at) * j) / n : at) * 100) / 100,
    }));
  });
}

/** Thêm một lần chạm. Chạm lại đúng câu đó trong chốc lát là sửa, không phải câu mới. */
export function addTap(taps, line, now) {
  const at = tapTime(now, null);
  return [...taps.filter((p) => Math.abs(p.at - at) > (p.line === line ? 2 : 0.25)), { at, line }];
}

// ── Dấu tiếng: độ to từng khoảng 50 ms, để biết hai video có cùng đoạn nhạc không và lệch nhau mấy giây ──

const PRINT_HOP = 0.05;
const PRINT_SECONDS = 90;
const BANDS = [[0, 200], [300, 2000], [3000, 0]]; // trống trầm, giọng hát, chũm chọe
const SAME_SOUND = 0.6; // đo thật: cùng bản nhạc được từ 0,67, khác đoạn nhiều nhất 0,53, khác bài 0,43
const SAME_VOICE = 0.5; // nhạc lofi hay dùng chung một bộ trống: cùng bài thì dải giọng hát được từ 0,60, chung trống mà khác bài chỉ 0,41
const SAME_LOUDNESS = 0.8;
const CODE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Độ to (dB) từng khoảng 50 ms của một dải tần, đo trên mẫu đã thưa bớt. */
function loudness(samples, hop, rate, [low, high]) {
  const ease = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const [al, ah] = [ease(low), ease(high)];
  const out = new Float32Array(Math.min(Math.floor(samples.length / hop), PRINT_SECONDS / PRINT_HOP));
  let [l1, l2, h1, h2] = [0, 0, 0, 0];
  for (let i = 0, j = 0; i < out.length; i++) {
    const from = j;
    let sum = 0;
    for (const to = Math.floor((i + 1) * hop); j < to; j++) {
      let v = samples[j];
      if (high) { h1 += ah * (v - h1); h2 += ah * (h1 - h2); v = h2; }
      if (low) { l1 += al * (v - l1); v -= l1; l2 += al * (v - l2); v -= l2; }
      sum += v * v;
    }
    out[i] = Math.max(-60, 10 * Math.log10(sum / (j - from) + 1e-9));
  }
  return out;
}

/** Mỗi khoảng 50 ms là ba ký tự, mỗi dải tần một: to hay nhỏ hơn mức chung của một giây quanh đó mấy dB. */
export function soundPrint(samples, rate) {
  const step = Math.max(1, Math.round(rate / 22050));
  const thin = new Float32Array(Math.min(Math.floor(samples.length / step), Math.ceil((PRINT_SECONDS * rate) / step)));
  for (let i = 0; i < thin.length; i++) {
    for (let j = 0; j < step; j++) thin[i] += samples[i * step + j] / step;
  }
  const bands = BANDS.map((band) => {
    const db = loudness(thin, (rate / step) * PRINT_HOP, rate / step, band);
    return db.map((v, i) => {
      const near = db.subarray(Math.max(0, i - 10), i + 11);
      const mean = near.reduce((x, y) => x + y, 0) / near.length;
      return Math.min(63, Math.max(0, Math.round(v - mean) + 32));
    });
  });
  let out = "3.";
  for (let i = 0; i < bands[0].length; i++) for (const band of bands) out += CODE[band[i]];
  return out;
}

/** Dấu tiếng kiểu đầu, chỉ có độ to chung. Kho còn vài bản cất kiểu này. */
export function firstPrint(samples, rate) {
  const db = loudness(samples, Math.round(rate * PRINT_HOP), rate, [0, 0]);
  return btoa(Array.from(db, (v) => String.fromCharCode(Math.round(Math.min(1, (v + 60) / 60) * 255))).join(""));
}

export const isFirstPrint = (print) => !print.startsWith("3.");

function readPrint(print) {
  if (isFirstPrint(print)) return [Float64Array.from(atob(print), (c) => c.charCodeAt(0))];
  const n = BANDS.length;
  return BANDS.map((_, k) => Float64Array.from({ length: Math.floor((print.length - 2) / n) }, (_, i) => CODE.indexOf(print[2 + n * i + k])));
}

/** Tổng dồn, để tính trung bình của đoạn nào cũng nhanh. */
function running(values, of) {
  const out = new Float64Array(values.length + 1);
  values.forEach((v, i) => { out[i + 1] = out[i] + of(v); });
  return out;
}

const withSums = (bands) => bands.map((v) => ({ v, sum: running(v, (x) => x), squares: running(v, (x) => x * x) }));

/**
 * Đoạn nhạc `mine` lệch so với `theirs` bao nhiêu giây: giờ của mình = giờ của họ + shift.
 * @returns {{ shift: number, score: number } | null} null là không phải cùng đoạn nhạc
 */
export function matchPrint(mine, theirs) {
  if (isFirstPrint(mine) !== isFirstPrint(theirs)) return null;
  const [a, b] = [mine, theirs].map((p) => withSums(readPrint(p)));
  const [na, nb] = [a[0].v.length, b[0].v.length];
  const least = Math.max(8 / PRINT_HOP, Math.min(na, nb) * 0.5);
  const bandScores = (lag) => {
    const from = Math.max(0, lag);
    const to = Math.min(na, nb + lag);
    const n = to - from;
    if (n < least) return null;
    const each = [];
    for (let k = 0; k < a.length; k++) {
      const [p, q] = [a[k], b[k]];
      let xy = 0;
      for (let i = from; i < to; i++) xy += p.v[i] * q.v[i - lag];
      const x = p.sum[to] - p.sum[from];
      const y = q.sum[to - lag] - q.sum[from - lag];
      const xx = p.squares[to] - p.squares[from];
      const yy = q.squares[to - lag] - q.squares[from - lag];
      each.push((n * xy - x * y) / Math.sqrt((n * xx - x * x) * (n * yy - y * y) || Infinity));
    }
    return each;
  };
  const score = (lag) => {
    const each = bandScores(lag);
    return each ? each.reduce((x, y) => x + y, 0) / each.length : -1;
  };
  let best = { lag: 0, score: -1 };
  for (let lag = -nb; lag <= na; lag++) {
    const s = score(lag);
    if (s > best.score) best = { lag, score: s };
  }
  if (best.score < (isFirstPrint(mine) ? SAME_LOUDNESS : SAME_SOUND)) return null;
  if (a.length > 1 && bandScores(best.lag)[1] < SAME_VOICE) return null;
  // Đỉnh nằm giữa hai ô thì đoán bằng đường cong qua ba điểm.
  const [l, m, r] = [score(best.lag - 1), best.score, score(best.lag + 1)];
  const off = l > 0 && r > 0 && l + r < 2 * m ? (0.5 * (l - r)) / (l - 2 * m + r) : 0;
  return { shift: (best.lag + off) * PRINT_HOP, score: best.score };
}

/** Trong các âm thanh ở kho, cái nào là cùng bản nhạc này. Không có thì null. */
export async function findPrint(mine, sounds, signal) {
  let best = null;
  let rested = performance.now();
  for (const { sound, print } of sounds) {
    const at = matchPrint(mine, print);
    if (at && at.score > (best?.score ?? 0)) best = { sound, ...at };
    if (performance.now() - rested < 30) continue;
    await new Promise((r) => setTimeout(r)); // nhường cho màn hình chạy tiếp
    signal?.throwIfAborted();
    rested = performance.now();
  }
  return best;
}
