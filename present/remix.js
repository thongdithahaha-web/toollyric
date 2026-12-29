// Bộ remix có sẵn cho quà tặng, dựng bằng scripts/make-remix.mjs. Bài nào cũng 140 nhịp/phút và bung đúng lúc nắp hộp bật ra.
import { OPENS } from "./plan.js";

export const BPM = 140;
const GAP = 60 / BPM;

export const remixUrl = (id) => `/assets/qua/nhac/${id}.m4a?v=1`;

/** Phách của mọi bài: đếm từ lúc nhạc bung, hai phách trước đó là lấy đà. */
export function remixBeats(seconds) {
  const before = Math.floor(OPENS / GAP);
  const first = OPENS - before * GAP;
  return Array.from({ length: Math.floor((seconds - first) / GAP) + 1 }, (_, i) => ({ t: +(first + i * GAP).toFixed(3), bar: (((i - before) % 4) + 4) % 4 }));
}
