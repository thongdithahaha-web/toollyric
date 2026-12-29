// Canh từng chữ vào lúc giọng hát bật lên. Tiếng Việt mỗi chữ một âm, nên mỗi chữ ứng với một lần giọng bật.
// Dò ngay trên bản nhạc còn nguyên nhạc nền, chạy trên máy khách, không tốn AI. Không đụng DOM để chạy test bằng Node.

import { alike, spoken } from "./alike.js";

const HOP = 0.01; // mỗi 10 ms đo một lần
const SIZE = 1024;
const EDGES = [200, 300, 430, 600, 820, 1100, 1450, 1900, 2500, 3300, 4400]; // mười dải của giọng hát; trống trầm và chũm chọe nằm ngoài
const SIDE = 7; // so 70 ms sau với 70 ms trước: tiếng trống tắt ngay nên không qua được, giọng hát ngân thì qua
const LATE = 2; // phép đo này thấy tiếng bật trễ hai khung so với lúc nó bật thật
const FLOOR = 10 ** -4.5; // nhỏ hơn lúc to nhất 45 dB thì coi như im

const COS = Float64Array.from({ length: SIZE / 2 }, (_, k) => Math.cos((2 * Math.PI * k) / SIZE));
const SIN = Float64Array.from({ length: SIZE / 2 }, (_, k) => -Math.sin((2 * Math.PI * k) / SIZE));
const HANN = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
const BITS = Math.log2(SIZE);
const TURNED = Uint16Array.from({ length: SIZE }, (_, i) => {
  let out = 0;
  for (let b = 0; b < BITS; b++) if (i & (1 << b)) out |= 1 << (BITS - 1 - b);
  return out;
});

/** Biến đổi Fourier tại chỗ; mẫu đưa vào đã xếp theo TURNED. */
function fourier(re, im) {
  for (let len = 2; len <= SIZE; len <<= 1) {
    const half = len >> 1;
    const step = SIZE / len;
    for (let i = 0; i < SIZE; i += len) {
      for (let k = 0; k < half; k++) {
        const [a, b, c, s] = [i + k, i + k + half, COS[k * step], SIN[k * step]];
        const x = re[b] * c - im[b] * s;
        const y = re[b] * s + im[b] * c;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
}

/** Giọng bật mạnh nhẹ ra sao ở từng khoảng 10 ms, từ độ to của mười dải tần. */
function risesOf(bands) {
  const n = bands[0].length;
  const up = new Float32Array(n);
  for (const band of bands) {
    const loud = Float32Array.from(band).sort()[Math.floor(n * 0.98)] || 1;
    const sum = new Float64Array(n + 1);
    band.forEach((v, i) => { sum[i + 1] = sum[i] + 10 * Math.log10(v + loud * FLOOR); });
    for (let i = SIDE + 1; i < n - SIDE; i++) {
      up[Math.max(0, i - LATE)] += Math.max(0, sum[i + SIDE] - sum[i] - sum[i - 1] + sum[i - 1 - SIDE]) / SIDE / bands.length;
    }
  }
  return up;
}

const CAP = 1.5; // bật mạnh hơn nữa cũng chỉ tính tới đây, kẻo một cú to kéo lệch cả câu

/** @returns {{ up: Float32Array, between: (a: number, b: number) => number }} `up`: 1 là bật mạnh; `between`: tổng các lần bật từ khung a tới trước khung b */
export function voiceFrom(bands) {
  const raw = risesOf(bands);
  const strong = Float32Array.from(raw).sort()[Math.floor(raw.length * 0.95)] || 1;
  const up = raw.map((v) => Math.min(CAP, v / strong));
  const sum = new Float64Array(up.length + 1);
  for (let i = 0; i < up.length; i++) {
    let peak = up[i] > 0.3;
    for (let k = Math.max(0, i - SIDE); peak && k <= Math.min(up.length - 1, i + SIDE); k++) peak = up[k] < up[i] || (up[k] === up[i] && k >= i);
    sum[i + 1] = sum[i] + (peak ? up[i] : 0);
  }
  const at = (f) => sum[Math.min(up.length, Math.max(0, f))];
  return { up, between: (a, b) => (b > a ? at(b) - at(a) : 0) };
}

/**
 * Nghe chỗ giọng bật của cả bản nhạc; một phút nhạc mất chừng 0,1 giây trên máy tính.
 * @param {Float32Array[]} channels
 * @param {() => Promise<void> | void} [rest] được gọi đều đều để nhường cho màn hình chạy tiếp
 */
export async function hearVoice([left, right = left], rate, rest) {
  const skip = Math.max(1, Math.round(rate / 22050));
  const sr = rate / skip;
  const n = Math.floor(left.length / skip / (sr * HOP));
  const bins = EDGES.map((hz) => Math.round((hz * SIZE) / sr));
  const bands = Array.from({ length: EDGES.length - 1 }, () => new Float32Array(n));
  const [re, im] = [new Float64Array(SIZE), new Float64Array(SIZE)];
  const load = (into, t) => {
    const from = Math.round(t * sr * HOP) - SIZE / 2;
    for (let i = 0; i < SIZE; i++) {
      const j = (from + i) * skip;
      let v = 0;
      if (j >= 0 && j + skip <= left.length) for (let k = j; k < j + skip; k++) v += left[k] + right[k];
      into[TURNED[i]] = (v * HANN[i]) / skip;
    }
  };
  // Hai khung đi chung một lượt Fourier, một khung ở phần thực, một khung ở phần ảo.
  for (let t = 0; t < n; t += 2) {
    load(re, t);
    load(im, t + 1);
    fourier(re, im);
    bands.forEach((band, b) => {
      let [one, two] = [0, 0];
      for (let k = bins[b]; k < bins[b + 1]; k++) {
        const m = SIZE - k;
        one += (re[k] + re[m]) ** 2 + (im[k] - im[m]) ** 2;
        two += (im[k] + im[m]) ** 2 + (re[m] - re[k]) ** 2;
      }
      band[t] = one;
      if (t + 1 < n) band[t + 1] = two;
    });
    if (rest && t % 400 === 0) await rest();
  }
  return voiceFrom(bands);
}

// ── Xếp chữ vào chỗ giọng bật ──

const SURE_WORD = 0.12; // giờ AI ghi cho từng chữ hay xê dịch chừng này giây
const SURE_LINE = 0.15; // giờ đầu câu lấy từ lời có sẵn cũng vậy
const REACH = 0.4; // tìm quanh chỗ đoán chừng này giây
const CLOSE = 0.06; // hai chữ sát nhau nhất
const PULL = 3.5; // rơi đúng chỗ giọng bật đáng giá chừng này
const SKIPPED = 1.5; // bỏ qua một lần bật nằm giữa hai chữ
const EVEN = 0.5; // nhịp giữa các chữ được phép xê dịch chừng này (theo thang log) khi đã nghe ra tốc độ câu
const EVENER = 0.35; // chưa nghe ra thì phải đều hơn
const IDLE = 0.5; // đoán tốc độ mà hát xong sớm rồi để trống mỗi giây
const PACES = Array.from({ length: 13 }, (_, i) => 0.13 * 1.11 ** i); // mỗi chữ từ 0,13 tới 0,45 giây

/** Ghép chữ trong lời với chữ AI nghe được theo thứ tự, âm giống nhau được nhiều nhất. Trả về giờ của từng chữ, chưa rõ thì null. */
export function matchWords(words, heard) {
  const like = words.map((w) => heard.map((s) => (w ? Math.max(0, alike(w, s.word)) : 0)));
  const best = Array.from({ length: words.length + 1 }, () => new Float64Array(heard.length + 1));
  for (let i = words.length - 1; i >= 0; i--) {
    for (let j = heard.length - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], like[i][j] && best[i + 1][j + 1] + like[i][j]);
  }
  const times = words.map(() => null);
  for (let i = 0, j = 0; i < words.length && j < heard.length;) {
    if (like[i][j] && best[i][j] === best[i + 1][j + 1] + like[i][j]) times[i++] = heard[j++].at;
    else if (best[i + 1][j] >= best[i][j + 1]) i++;
    else j++;
  }
  return times;
}

export const BY_HAND = 0.08; // giờ đầu câu do tay khách chạm: chỉ nắn nhẹ, tay chạm chuẩn thì không được làm lệch đi
const EARLY = 0.45; // chữ AI nghe được sớm hơn mốc câu chừng này giây vẫn là của câu đó

/** Từng chữ của câu được nghe thấy lúc nào; nghe ra chưa tới hai chữ thì coi như không nghe được gì. */
export function heardWords(words, start, next, heard) {
  const times = matchWords(words.map((w) => spoken(w)[0] ?? ""), heard.filter((s) => s.at > start - EARLY && s.at < next - 0.02));
  return times.filter((t) => t !== null).length < 2 ? times.fill(null) : times;
}

/** Tốc độ câu này theo chữ nghe được, null nếu nghe được ít quá. */
function paceOf(times) {
  const known = times.flatMap((t, i) => (t === null ? [] : [[i, t]]));
  if (known.length < 3) return null;
  const gaps = known.slice(1).map(([i, t], k) => (t - known[k][1]) / (i - known[k][0])).sort((a, b) => a - b);
  return Math.min(0.6, Math.max(0.1, gaps[gaps.length >> 1]));
}

const LOG = Float64Array.from({ length: 1000 }, (_, g) => Math.log(g || 1));

/** Đường rẻ nhất qua mọi chữ của câu với tốc độ `pace`. `step`: xét cách mấy khung một chỗ. */
function walk({ up, between }, times, { start, next, loose, pace, even, step = 1 }) {
  const n = times.length;
  const spots = times.map((t, i) => {
    if (i) return t;
    return loose ? (t === null ? start : (t / SURE_WORD ** 2 + start / loose ** 2) / (1 / SURE_WORD ** 2 + 1 / loose ** 2)) : start;
  });
  for (let i = 1; i < n; i++) {
    if (spots[i] !== null) { spots[i] = Math.max(spots[i], spots[i - 1] + CLOSE); continue; }
    const to = spots.findIndex((t, k) => k > i && t !== null);
    spots[i] = spots[i - 1] + (to < 0 ? pace : Math.max(CLOSE, (spots[to] - spots[i - 1]) / (to - i + 1)));
  }
  const reach = Math.round(REACH / HOP / step);
  const wide = (i) => (i || loose ? 2 * reach + 1 : 1);
  const base = spots.map((t, i) => Math.round(t / HOP) - (i || loose ? reach * step : 0));
  const usual = Math.log(pace / HOP);
  const back = [];
  let cost = null;
  for (let i = 0; i < n; i++) {
    const now = new Float64Array(wide(i)).fill(Infinity);
    const from = new Int16Array(wide(i));
    for (let s = 0; s < now.length; s++) {
      const f = base[i] + s * step;
      if (f < 0) continue;
      const t = f * HOP;
      let c = -PULL * (up[f] ?? 0);
      if (times[i] !== null) c += Math.min(6, ((t - times[i]) / SURE_WORD) ** 2 / 2);
      if (!i && loose) c += ((t - start) / loose) ** 2 / 2;
      c += 40 * Math.max(0, t - next + 0.05); // đừng lấn sang câu sau
      if (!i) { now[s] = c; continue; }
      let best = Infinity;
      for (let r = 0; r < cost.length; r++) {
        const before = base[i - 1] + r * step;
        const gap = f - before;
        if (gap < CLOSE / HOP) break;
        const uneven = ((LOG[Math.min(gap, LOG.length - 1)] - usual) / even) ** 2 / 2;
        if (cost[r] + uneven >= best) continue;
        const d = cost[r] + uneven + SKIPPED * between(before + SIDE, f - SIDE + 1);
        if (d < best) [best, from[s]] = [d, r];
      }
      now[s] = best + c;
    }
    cost = now;
    back.push(from);
  }
  const low = Math.min(...cost);
  if (!(low < Infinity)) return null;
  const out = Array(n);
  for (let i = n - 1, s = cost.indexOf(low); i >= 0; i--) {
    out[i] = (base[i] + s * step) / 100;
    s = back[i][s];
  }
  return { times: out, cost: low };
}

/**
 * Từng chữ của một câu vang lên lúc nào. Không xếp được thì null.
 * @param {ReturnType<typeof voiceFrom>} voice
 * @param {(number | null)[]} times giờ từng chữ theo AI, chưa rõ thì null
 * @param {{ start: number, next: number, loose?: number }} at `loose`: giờ đầu câu cũng được xê dịch quanh chừng này giây; 0 là giữ nguyên
 */
export function settleWords(voice, times, { start, next, loose = 0 }) {
  if (!times.length) return null;
  const at = { start, next, loose };
  const pace = paceOf(times);
  if (pace) return walk(voice, times, { ...at, pace, even: EVEN })?.times ?? null;
  // Không nghe ra câu này: thử từng tốc độ, giữ tốc độ trúng nhiều chỗ bật nhất mà vẫn hát kịp.
  let best = null;
  const room = next - start;
  for (const p of PACES) {
    if (best && p * (times.length - 1) > room - 0.05) break;
    const got = walk(voice, times, { ...at, pace: p, even: EVENER, step: 2 });
    if (!got) continue;
    const cost = got.cost + IDLE * Math.min(3, Math.max(0, room - p * times.length));
    if (!best || cost < best.cost) best = { cost, pace: p };
  }
  return best && (walk(voice, times, { ...at, pace: best.pace, even: EVENER })?.times ?? null);
}

/** Câu cuối, hoặc câu trước đoạn nhạc dạo, thì hát xong trong chừng này giây. */
const sungBy = (start, next, words) => Math.min(next, start + Math.max(5, words.length));

const DEAF = [];
const settled = new WeakMap(); // mỗi bản nhạc nhớ các câu đã xếp: gõ thêm một chữ trong ô lời thì chỉ câu đó phải xếp lại

/** Giờ từng chữ của một câu mà giờ đầu câu đã chốt. Không xếp được thì null. */
export function wordTimes(words, { voice, heard = DEAF, start, next }) {
  let seen = settled.get(voice);
  if (seen?.heard !== heard) settled.set(voice, (seen = { heard, lines: new Map() }));
  const key = `${start}|${next}|${words.join(" ")}`;
  if (!seen.lines.has(key)) {
    if (seen.lines.size > 500) seen.lines.clear();
    const until = sungBy(start, next, words);
    seen.lines.set(key, settleWords(voice, heardWords(words, start, until, heard), { start, next: until }));
  }
  return seen.lines.get(key);
}

/** Dời đầu từng câu về đúng lúc giọng cất lên. `lines` là các câu theo thứ tự hát, có `start` và `text`. */
export function settleLines(lines, { voice, heard = [], end = Infinity, loose = SURE_LINE }) {
  let last = -Infinity;
  return lines.map((line, i) => {
    const words = line.text.split(/\s+/).filter(Boolean);
    const next = sungBy(line.start, lines[i + 1]?.start ?? end, words);
    const times = settleWords(voice, heardWords(words, line.start, next, heard), { start: line.start, next: next + 0.15, loose });
    last = Math.max(last + 0.05, times?.[0] ?? line.start);
    return { ...line, start: Math.round(last * 100) / 100 };
  });
}
