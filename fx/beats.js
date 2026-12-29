// Nghe nhịp: trống nằm ở giây nào, mạnh nhẹ ra sao, chỗ nào nhạc bung. Không đụng DOM để chạy test được bằng Node.

const HOP = 0.01; // mỗi 10 ms đo độ to một lần
const BANDS = [[0, 140], [200, 2500], [5000, 0]]; // trống trầm, giọng và nhạc cụ, chũm chọe

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Độ to từng 10 ms của ba dải tần. */
function envelopes(samples, rate) {
  const skip = Math.max(1, Math.floor(rate / 22050));
  const sr = rate / skip;
  const hop = Math.round(sr * HOP);
  const n = Math.floor(samples.length / skip / hop);
  const ease = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / sr);
  return BANDS.map(([low, high]) => {
    const [al, ah] = [ease(low), high ? ease(high) : 1];
    const out = new Float32Array(n);
    // Lọc hai tầng cho dải trầm sạch tiếng bass kéo dài và giọng hát.
    let [l1, l2, h1, h2] = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < hop; j++) {
        const x = samples[(i * hop + j) * skip];
        h1 += ah * (x - h1);
        h2 += ah * (h1 - h2);
        const top = high ? h2 : x;
        l1 += al * (top - l1);
        l2 += al * (l1 - l2);
        const y = low ? top - l2 : top;
        sum += y * y;
      }
      out[i] = Math.sqrt(sum / hop);
    }
    return out;
  });
}

const quantile = (list, q) => Float32Array.from(list).sort()[Math.floor((list.length - 1) * q)] || 0;

/** Chỗ tiếng vọt lên: so với 40 ms trước, tính theo thang to nhỏ của tai. */
function onsets(env) {
  const floor = quantile(env, 0.95) * 0.08 + 1e-5;
  const out = new Float32Array(env.length);
  for (let i = 4; i < env.length; i++) out[i] = Math.max(0, Math.log((env[i] + floor) / (Math.min(env[i - 3], env[i - 4]) + floor)));
  const top = quantile(out, 0.985) || 1;
  return out.map((x) => Math.min(1.5, x / top));
}

/** Một phách dài mấy khung: thử từng tốc độ, chọn tốc độ mà các cú trống rơi đều nhất. */
function findPeriod(flux) {
  let best = { score: 0, lag: 0 };
  const sums = new Map();
  const at = (lag) => {
    if (!sums.has(lag)) {
      let s = 0;
      for (let i = lag; i < flux.length; i++) s += flux[i] * flux[i - lag];
      sums.set(lag, s / (flux.length - lag));
    }
    return sums.get(lag);
  };
  for (let lag = 33; lag <= 86; lag++) {
    const bpm = 60 / (lag * HOP);
    // Nghe theo 125 nhịp mỗi phút là thuận tai nhất, nên khi phân vân giữa nửa và gấp đôi thì nghiêng về đó.
    const taste = Math.exp(-0.5 * (Math.log2(bpm / 125) / 0.45) ** 2);
    const score = (at(lag) + 0.5 * at(lag * 2) + 0.25 * at(lag * 4)) * taste;
    if (score > best.score) best = { score, lag };
  }
  if (!best.lag) return 0;
  // Tính lẻ hơn 10 ms bằng khoảng cách tám phách.
  let far = { score: 0, lag: best.lag * 8 };
  for (let lag = best.lag * 8 - 5; lag <= best.lag * 8 + 5; lag++) if (at(lag) > far.score) far = { score: at(lag), lag };
  return far.lag / 8;
}

/** Dò từng phách: vừa rơi đúng cú trống, vừa cách phách trước đều đặn. */
function trackBeats(flux, period) {
  const score = new Float32Array(flux.length);
  const back = new Int32Array(flux.length).fill(-1);
  for (let i = 0; i < flux.length; i++) {
    let best = 0;
    for (let j = Math.max(0, Math.round(i - period * 1.6)); j <= i - period * 0.6; j++) {
      const s = score[j] - 60 * Math.log((i - j) / period) ** 2;
      if (s > best) [best, back[i]] = [s, j];
    }
    score[i] = flux[i] + best * 0.995;
  }
  let end = flux.length - 1;
  for (let i = Math.max(0, Math.floor(flux.length - period * 1.5)); i < flux.length; i++) if (score[i] > score[end]) end = i;
  const beats = [];
  for (let i = end; i >= 0; i = back[i]) beats.unshift(i);
  return beats;
}

/**
 * @param {Float32Array} samples một kênh âm thanh
 * @returns {{ bpm: number, beats: { t: number, power: number, bar: number }[], kicks: { t: number, power: number }[],
 *   drops: number[], heat: Float32Array, hop: number }} `bar` là 0 ở đầu ô nhịp; `heat` là độ bốc (0 tới 1) từng 10 ms
 */
export function hearBeats(samples, rate) {
  const [low, mid, high] = envelopes(samples, rate);
  const n = low.length;
  const flux = onsets(low);
  const [fm, fh] = [onsets(mid), onsets(high)];
  const all = flux.map((x, i) => x + 0.35 * fm[i] + 0.25 * fh[i]);

  const kicks = [];
  for (let i = 2; i < n - 2; i++) {
    if (flux[i] < 0.45 || flux[i] < flux[i - 1] || flux[i] < flux[i + 1]) continue;
    const last = kicks.at(-1);
    if (last && i - last.i < 14) {
      if (flux[i] > last.power) kicks.splice(-1, 1, { i, t: i * HOP, power: flux[i] });
    } else kicks.push({ i, t: i * HOP, power: flux[i] });
  }

  // Độ bốc: tiếng trầm và chũm chọe trung bình trong hai giây quanh đó.
  const span = 100;
  const loud = (env) => {
    const top = quantile(env, 0.95) || 1;
    const sum = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + Math.min(1, env[i] / top);
    return (i) => (sum[Math.min(n, i + span)] - sum[Math.max(0, i - span)]) / (Math.min(n, i + span) - Math.max(0, i - span));
  };
  const [bass, voice, hats] = [low, mid, high].map(loud);
  const raw = Float32Array.from({ length: n }, (_, i) => 0.55 * bass(i) + 0.2 * voice(i) + 0.25 * hats(i));
  const [cold, hot] = [quantile(raw, 0.05), quantile(raw, 0.92)];
  // Bài nào cũng đều đều thì đừng giả vờ có cao trào: coi như bốc vừa phải suốt.
  const swing = Math.max(hot - cold, 0.22);
  const heat = raw.map((x) => clamp(1 - (hot - x) / swing, 0, 1));

  const period = findPeriod(all);
  const spots = period ? trackBeats(all, period) : [];
  const near = (i) => {
    let p = 0;
    for (let j = Math.max(0, i - 4); j <= Math.min(n - 1, i + 4); j++) p = Math.max(p, flux[j]);
    return p;
  };

  // Chỗ nhạc bung: bốn phách sau trầm hơn hẳn bốn phách trước.
  const drops = [];
  const mean = (env, a, b) => {
    let s = 0;
    for (let i = Math.max(0, a); i < Math.min(n, b); i++) s += env[i];
    return s / Math.max(1, Math.min(n, b) - Math.max(0, a));
  };
  const loudBass = mean(low, 0, n);
  const jumps = spots.map((i) => {
    const four = Math.round(period * 4);
    if (i < four * 0.8 || i > n - four) return 0;
    const [before, after] = [mean(low, i - four, i - 3), mean(low, i, i + four)];
    return after > loudBass * 0.8 ? after / (before + loudBass * 0.12) : 0;
  });
  for (const k of [...jumps.keys()].sort((a, b) => jumps[b] - jumps[a])) {
    if (jumps[k] < 1.9) break;
    if (drops.every((d) => Math.abs(d - spots[k]) > 700)) drops.push(spots[k]);
  }
  drops.sort((a, b) => a - b);

  // Đầu ô nhịp: chỗ nhạc bung chắc chắn là đầu ô; không có thì lấy phách nào trống nện mạnh nhất.
  const phase = [0, 1, 2, 3].map((p) => spots.reduce((s, i, k) => s + (k % 4 === p ? near(i) + (drops.includes(i) ? 20 : 0) + 0.6 * Math.max(0, jumps[k] - 1.2) : 0), 0));
  const first = phase.indexOf(Math.max(...phase));
  return {
    bpm: period ? Math.round(60 / (period * HOP)) : 0,
    beats: spots.map((i, k) => ({ t: i * HOP, power: clamp(near(i), 0, 1), bar: (k - first + 4) % 4 })),
    kicks: kicks.map(({ t, power }) => ({ t, power: clamp(power, 0, 1) })),
    drops: drops.map((i) => i * HOP),
    heat,
    hop: HOP,
  };
}

/** Phần tử cuối cùng có `t` không quá `now`, hoặc -1. */
export function lastBefore(list, now) {
  let [lo, hi] = [0, list.length];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t <= now) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}
