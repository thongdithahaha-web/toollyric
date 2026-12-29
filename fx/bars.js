// Cột sóng: tiếng trầm tới tiếng thanh to nhỏ ra sao ở một thời điểm. Không đụng DOM để chạy test được bằng Node.
// Tính tới đâu nhớ tới đó, và cùng một giây thì luôn ra cùng một dáng sóng, nên xuất ra y như xem trước.

export const BARS = 48;
const SIZE = 2048; // chừng 93 ms tiếng cho mỗi lần đo
const STEP = 1 / 60;
// Cột vọt lên tức thì rồi rơi xuống chừng này mỗi bước, như đồng hồ âm thanh. Cột rơi nhanh cột rơi chậm thì dáng sóng mới lô nhô.
const FALL = Array.from({ length: BARS }, (_, k) => 0.062 * (1 + 0.32 * Math.sin(k * 2.7)));
const HOLD = Math.ceil(1 / Math.min(...FALL));
const ROOM = 5; // chừa chừng này đề-xi-ben trên đỉnh, kẻo đoạn nhạc to thì cột nào cũng kịch trần
const [LOW, HIGH] = [42, 9500];
const RANGE = 23; // từ đáy tới đỉnh cột là chừng này đề-xi-ben
const PROBES = 90;

const clamp01 = (x) => Math.min(1, Math.max(0, x));

/**
 * @param {Float32Array} samples một kênh âm thanh
 * @returns {(t: number) => Float32Array} độ cao (0 tới 1) của từng cột tại giây t, cột đầu là tiếng trầm nhất
 */
export function createBars(samples, rate) {
  const skip = Math.max(1, Math.floor(rate / 22050));
  const sr = rate / skip;
  const half = SIZE / 2;
  const [cos, sin, shade, swap] = [new Float32Array(half), new Float32Array(half), new Float32Array(SIZE), new Uint16Array(SIZE)];
  for (let i = 0; i < half; i++) [cos[i], sin[i]] = [Math.cos((2 * Math.PI * i) / SIZE), Math.sin((2 * Math.PI * i) / SIZE)];
  const bits = Math.log2(SIZE);
  for (let i = 0; i < SIZE; i++) {
    shade[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (SIZE - 1));
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    swap[i] = r;
  }
  const edges = Array.from({ length: BARS + 1 }, (_, k) => (LOW * (HIGH / LOW) ** (k / BARS) * SIZE) / sr);
  const [re, im, power] = [new Float32Array(SIZE), new Float32Array(SIZE), new Float32Array(half)];

  /** Độ to (đề-xi-ben) từng dải quanh giây t. */
  function measure(t) {
    const from = Math.round(t * sr) - half;
    for (let i = 0; i < SIZE; i++) {
      let sum = 0;
      const at = (from + i) * skip;
      for (let j = 0; j < skip; j++) sum += samples[at + j] ?? 0;
      re[swap[i]] = (sum / skip) * shade[i];
    }
    im.fill(0);
    for (let len = 2; len <= SIZE; len *= 2) {
      const [h, hop] = [len / 2, SIZE / len];
      for (let i = 0; i < SIZE; i += len) {
        for (let j = 0, k = 0; j < h; j++, k += hop) {
          const [a, b] = [i + j, i + j + h];
          const x = re[b] * cos[k] + im[b] * sin[k];
          const y = im[b] * cos[k] - re[b] * sin[k];
          re[b] = re[a] - x;
          im[b] = im[a] - y;
          re[a] += x;
          im[a] += y;
        }
      }
    }
    for (let i = 0; i < half; i++) power[i] = re[i] * re[i] + im[i] * im[i];
    const out = new Float32Array(BARS);
    for (let k = 0; k < BARS; k++) {
      const [a, b] = [edges[k], Math.min(half - 2, edges[k + 1])];
      let top = 0;
      // Dải trầm hẹp hơn một ô đo thì lấy ở giữa hai ô, kẻo mấy cột đầu cao bằng nhau chằn chặn.
      for (const x of [a, (a + b) / 2, b]) {
        const i = Math.floor(x);
        top = Math.max(top, power[i] + (power[i + 1] - power[i]) * (x - i));
      }
      for (let i = Math.ceil(a); i < b; i++) top = Math.max(top, power[i]);
      out[k] = 10 * Math.log10(top + 1e-9);
    }
    return out;
  }

  // Tiếng thanh vốn nhỏ hơn tiếng trầm nhiều, nên mỗi cột so với chính nó lúc to nhất trong bài.
  const seconds = samples.length / rate;
  const probes = Array.from({ length: PROBES }, (_, i) => measure((seconds * (i + 0.5)) / PROBES));
  const tops = Array.from({ length: BARS }, (_, k) => probes.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(PROBES * 0.94)]);
  const loud = Math.max(...tops);
  const silent = loud < -40;
  const peak = tops.map((v, k) => {
    const near = [tops[Math.max(0, k - 1)], v, tops[Math.min(BARS - 1, k + 1)]];
    return Math.max(near.reduce((s, x) => s + x, 0) / 3, loud - 44);
  });

  /** Từ đề-xi-ben ra độ cao: dải nào nổi hơn mấy dải bên cạnh thì cho vọt hẳn lên. */
  function shape(loudness) {
    const v = loudness.map((x, k) => 1 + (x - peak[k] - ROOM) / RANGE);
    return v.map((x, k) => {
      let sum = 0;
      for (let j = -3; j <= 3; j++) sum += v[Math.min(BARS - 1, Math.max(0, k + j))];
      return clamp01(x + 0.9 * (x - sum / 7)) ** 1.5;
    });
  }

  const kept = new Map();
  function level(i) {
    if (i < 0 || silent) return null;
    if (!kept.has(i)) kept.set(i, shape(measure(i * STEP)));
    return kept.get(i);
  }

  return (t) => {
    const f = Math.max(0, t) / STEP;
    const i = Math.floor(f);
    const part = f - i;
    const [now, next] = [level(i), level(i + 1)];
    const out = new Float32Array(BARS);
    if (!now) return out;
    for (let k = 0; k < BARS; k++) out[k] = now[k] + (next[k] - now[k]) * part;
    for (let n = 1; n < HOLD; n++) {
      const old = level(i - n);
      if (!old) break;
      for (let k = 0; k < BARS; k++) out[k] = Math.max(out[k], old[k] - (n + part) * FALL[k]);
    }
    return out;
  };
}

/** Lấy độ cao ở chỗ bất kỳ (0 là trầm nhất, 1 là thanh nhất) khi cần số cột khác với số dải đã đo. */
export function barAt(bars, x) {
  const f = clamp01(x) * (BARS - 1);
  const i = Math.min(BARS - 2, Math.floor(f));
  return bars[i] + (bars[i + 1] - bars[i]) * (f - i);
}
