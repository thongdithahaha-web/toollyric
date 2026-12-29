// Món quà diễn mấy cảnh, mỗi cảnh dài bao lâu. Người gói và người nhận cùng tính bằng file này nên luôn khớp nhau.

const SECONDS = { box: 2.1, code: 6.6, name: 2.8, photo: 3.3, last: 6.4 };
const REACH = 0.35; // chuyển cảnh được dời chừng này giây để rơi đúng phách
export const OPENS = 0.98; // chạm xong chừng này giây thì nắp hộp bật ra
export const TYPING = 19; // chữ cái mỗi giây trong lá thư

/** Lá thư: gõ xong còn chờ cho người nhận đọc hết. */
const letterSeconds = (message) => {
  const n = Array.from(message).length;
  return 1.2 + n / TYPING + 1.6 + n * 0.02;
};

/**
 * @param {{ message: string, photos: number, beats?: { t: number }[] }} gift
 * @returns {{ acts: { kind: string, from: number, to: number, index?: number }[], total: number }}
 */
export function planGift({ message, photos, beats = [] }) {
  const acts = [];
  let at = 0;
  const onBeat = (t) => {
    let best = t;
    let gap = REACH;
    for (const beat of beats) {
      if (Math.abs(beat.t - t) < gap) {
        gap = Math.abs(beat.t - t);
        best = beat.t;
      }
      if (beat.t > t + REACH) break;
    }
    return best;
  };
  const add = (kind, seconds, more) => {
    const to = onBeat(at + seconds);
    acts.push({ kind, from: at, to, ...more });
    at = to;
  };
  add("box", SECONDS.box);
  add("code", SECONDS.code);
  add("name", SECONDS.name);
  for (let index = 0; index < photos; index++) add("photo", SECONDS.photo + (index ? 0 : 0.5), { index });
  if (message) add("letter", letterSeconds(message));
  acts.push({ kind: "last", from: at, to: at + SECONDS.last });
  return { acts, total: at + SECONDS.last };
}

/** Dài nhất có thể, để biết cần cắt bao nhiêu nhạc. */
export const longest = ({ message, photos }) => planGift({ message, photos }).total + REACH * (photos + 4);
