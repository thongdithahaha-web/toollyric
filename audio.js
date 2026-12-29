// Đo đỉnh âm thanh để video xuất ra không bị vỡ tiếng. Không đụng DOM để chạy test được bằng Node.

/** Chừa 2 dB: nén AAC thường đẩy đỉnh lên thêm một chút so với bản gốc. */
export const CEILING = 10 ** (-2 / 20);

// Bộ lọc nội suy tại 1/4, 1/2 và 3/4 giữa hai mẫu.
const TAPS = 8;
const FILTERS = [0.25, 0.5, 0.75].map((frac) => {
  const taps = Array.from({ length: TAPS * 2 }, (_, i) => {
    const x = i - TAPS + 1 - frac;
    return (Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * x) / TAPS));
  });
  const sum = taps.reduce((a, b) => a + b, 0);
  return taps.map((v) => v / sum);
});

/** Đỉnh thật, tính cả phần sóng nhô lên giữa hai mẫu. */
export function truePeak(channels, from = 0, to = channels[0].length) {
  let peak = 0;
  for (const data of channels) {
    for (let i = from; i < to; i++) {
      const v = Math.abs(data[i]);
      if (v > peak) peak = v;
    }
  }
  // Chỉ chỗ gần đỉnh mới có thể vượt đỉnh, nên bài dài vẫn đo nhanh.
  const near = peak * 0.7;
  let top = peak;
  for (const data of channels) {
    for (let i = Math.max(from, TAPS); i < to - TAPS; i++) {
      if (Math.abs(data[i]) < near) continue;
      for (const taps of FILTERS) {
        let v = 0;
        for (let k = 0; k < taps.length; k++) v += taps[k] * data[i - TAPS + 1 + k];
        v = Math.abs(v);
        if (v > top) top = v;
      }
    }
  }
  return top;
}

/** Nhạc quá to thì hạ đều cả bài xuống; nhạc vừa tai thì giữ nguyên, không bao giờ tăng. */
export function safeGain(channels, from, to) {
  const peak = truePeak(channels, from, to);
  return peak > CEILING ? CEILING / peak : 1;
}

export const FADE_OUT = 0.6; // giây
const FADE_IN = 0.03;

/**
 * Đoạn cắt ra giữa bài thì vào êm và nhỏ dần lúc hết, khỏi bụp ở hai đầu. Sửa thẳng vào khối mẫu.
 * @param {Float32Array} planar các kênh nối đuôi nhau
 * @param {{ offset: number, total: number, rate: number, channels: number, cutIn: boolean, cutOut: boolean }} place khối này nằm đâu trong cả đoạn
 */
export function fadeEnds(planar, { offset, total, rate, channels, cutIn, cutOut }) {
  const frames = planar.length / channels;
  const head = cutIn ? FADE_IN * rate : 0;
  const tail = cutOut ? FADE_OUT * rate : 0;
  if (offset >= head && offset + frames <= total - tail) return;
  for (let i = 0; i < frames; i++) {
    const at = offset + i;
    const level = Math.min(1, head ? at / head : 1, tail ? (total - at) / tail : 1);
    if (level < 1) for (let c = 0; c < channels; c++) planar[c * frames + i] *= level;
  }
}
