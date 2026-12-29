// Chọn giúp khách: bài êm hay bốc, kiểu nào lên trước, đoạn nào hay nhất.
// Không đụng DOM, và cùng một bài thì luôn chọn ra như nhau.

const CALM_WORDS = /lofi|lo-fi|chill|slowed|acoustic|piano|guitar|ballad|nhe nhang/;
const SAD_WORDS = /tam ?trang|\bsuy\b|\bbuon\b|nhacbuon|nhacsuy/;
const LOUD_WORDS = /remix|vinahouse|nonstop|\bedm\b|\bdj\b|\bhouse\b|mixtape|sped ?up|speed ?up/;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const plain = (text) => String(text || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

/**
 * Bài êm (0) hay bốc (1): trống nện mạnh và đều thì bốc, rồi nhích theo tên bài và hashtag.
 * @param {ReturnType<import("./fx/beats.js").hearBeats> | null} music
 */
export function moodOf(music, seconds, words = "") {
  const strong = music ? music.kicks.filter((k) => k.power > 0.6).length / Math.max(1, seconds) : 0;
  const steady = music?.beats.length ? music.beats.filter((b) => b.power > 0.5).length / music.beats.length : 0;
  const said = plain(words);
  const nudge = (CALM_WORDS.test(said) ? -0.6 : SAD_WORDS.test(said) ? -0.15 : 0) + (LOUD_WORDS.test(said) ? 0.35 : 0);
  return clamp((strong * steady - 0.5) / 1.7 + nudge, 0, 1);
}

// Màu hợp bài êm và màu hợp bài bốc, màu nào cũng có mặt đủ hai bên.
const CALM_COLORS = ["red-night", "ocean", "sunset", "water-luxury", "gold", "mono", "sakura", "candy", "terminal", "neon"];
const LOUD_COLORS = ["neon", "candy", "red-night", "water-luxury", "gold", "sakura", "ocean", "sunset", "mono", "terminal"];

const seedOf = (text) => [...String(text || "")].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) >>> 0, 7);

/**
 * Xếp các kiểu thành một bộ thẻ để vuốt: hợp bài thì lên trước, cứ hai thẻ hợp lại chen một thẻ trái ý cho đỡ nhàm.
 * Bài khác nhau thì thẻ đầu khác nhau. Kiểu có `about` là kiểu theo dịp (Tết, lễ): bài nhắc tới dịp đó thì đứng đầu, không thì xếp cuối.
 * Mẫu không bao giờ hiện lời (nhãn `bare`) lâu lâu mới chen một thẻ; `silent` là video không lời thì chỉ chia mẫu không cần lời vẫn đẹp (nhãn `quiet`).
 * @param {{ id: string, tags: string[], about?: RegExp }[]} all đã xếp kiểu đẹp lên trước
 * @returns {{ look: string, theme: string }[]}
 */
export function dealCards(all, { mood, seed, words = "", silent = false }) {
  const n = seedOf(seed);
  const bare = all.filter((s) => s.tags.includes("bare"));
  const styles = all.filter((s) => !bare.includes(s));
  const said = plain(words);
  const due = styles.filter((s) => s.about?.test(said));
  const late = styles.filter((s) => s.about && !due.includes(s));
  const loud = mood >= 0.5;
  const fits = (s) => s.tags.includes("remix") === loud && (loud || s.tags.includes("chill"));
  const daily = styles.filter((s) => !s.about);
  const good = daily.filter(fits);
  const rest = daily.filter((s) => !fits(s) && (s.tags.includes("remix") || s.tags.includes("chill")));
  const last = daily.filter((s) => !good.includes(s) && !rest.includes(s));
  if (good.length) good.unshift(...good.splice(n % Math.min(4, good.length), 1));

  let order = [...due];
  while (good.length || rest.length) order.push(...good.splice(0, 2), ...rest.splice(0, 1));
  order.push(...last, ...late);
  bare.sort((a, b) => fits(b) - fits(a));
  if (silent) {
    const quiet = all.filter((s) => s.tags.includes("quiet"));
    const [fit, other] = [quiet.filter(fits), quiet.filter((s) => !fits(s))];
    order = [...fit.slice(n % fit.length), ...fit.slice(0, n % fit.length), ...other]; // bài khác nhau thì thẻ đầu khác nhau
  }
  else bare.forEach((s, i) => order.splice(5 + i * 7, 0, s));

  const colors = loud ? LOUD_COLORS : CALM_COLORS;
  const start = n % 5; // năm màu đầu là hợp nhất
  const themeAt = (i) => colors[(start + i) % colors.length];
  return order.map((s, i) => {
    // Hai đầu bộ thẻ nối vòng vào nhau, nên thẻ cuối cũng phải khác màu thẻ đầu.
    const clash = i > 0 && i === order.length - 1 && themeAt(i) === themeAt(0);
    return { look: s.id, theme: themeAt(clash ? i + 1 : i) };
  });
}

const LINE_MAX = 5; // câu hát dài nhất tính chừng này giây, phần sau là nhạc dạo

/**
 * Đoạn hay nhất của bài: nhiều câu hát, có điệp khúc, nhạc bốc hoặc sắp bung, mở đầu ngay chỗ vào câu và không cắt ngang câu.
 * @param {{ music: object | null, lines: { t: number, text: string }[], seconds: number, length?: number }} song
 * @returns {{ start: number, end: number }}
 */
export function bestPart({ music, lines, seconds, length = 30 }) {
  if (seconds <= length) return { start: 0, end: seconds };
  const sung = lines.map(({ t, text }, i) => ({ t, end: Math.min(t + LINE_MAX, lines[i + 1]?.t ?? seconds, seconds), key: plain(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim() }));
  const times = new Map();
  for (const { key } of sung) times.set(key, (times.get(key) || 0) + 1);

  /** Lùi về đầu ô nhịp ngay trước câu hát, để vào nhạc cho tròn. */
  const intoLine = (t) => {
    const bar = music?.beats.findLast((b) => b.bar === 0 && b.t <= t - 0.1 && b.t > t - 2.2);
    return Math.max(0, bar ? bar.t : t - 0.4);
  };
  const heatOf = (a, b) => {
    if (!music?.heat.length) return 0.5;
    let sum = 0;
    const [i, j] = [Math.floor(a / music.hop), Math.min(music.heat.length, Math.floor(b / music.hop))];
    for (let k = i; k < j; k++) sum += music.heat[k];
    return sum / Math.max(1, j - i);
  };

  const last = seconds - length;
  const bars = sung.length ? [] : (music?.beats ?? []).filter((b) => b.bar === 0).map((b) => b.t); // không có lời thì dò theo ô nhịp
  const starts = [0, last, ...sung.map((l) => intoLine(l.t)), ...bars].filter((s) => s <= last);
  let best = { start: 0, score: -Infinity };
  for (const start of starts) {
    const end = start + length;
    const inside = sung.filter((l) => l.t >= start - 0.05 && l.t < end);
    const singing = sung.reduce((sum, l) => sum + Math.max(0, Math.min(end, l.end) - Math.max(start, l.t)), 0) / length;
    const chorus = inside.filter((l) => times.get(l.key) > 1).length / Math.max(1, inside.length);
    const drop = music?.drops.some((d) => d > start + 2 && d < start + (sung.length ? 14 : 8)) ? 1 : 0;
    const wait = Math.min(8, Math.max(0, (inside[0]?.t ?? end) - start - 2.2)) / 8; // mở đầu mà chưa hát thì khách lướt qua mất
    const score = 1.2 * singing + 0.9 * heatOf(start, end) + 0.7 * chorus + 0.4 * drop - 0.6 * wait - 0.1 * (start / seconds) + (start ? 0 : 0.12); // người đăng clip thường đã cắt sẵn ở chỗ hay
    if (score > best.score + 1e-6) best = { start, score };
  }

  // Đang hát dở mà cắt thì hụt: lùi điểm dừng về trước câu đó, miễn là đoạn còn đủ dài.
  const { start } = best;
  const cut = sung.find((l) => l.t < start + length && l.end > start + length + 0.3);
  const end = cut && cut.t - start > length * 0.66 ? cut.t - 0.05 : start + length;
  return { start: +start.toFixed(2), end: +end.toFixed(2) };
}

const FREE_SECONDS = 30; // bản 720p miễn phí dài tối đa chừng này
const sameSpan = (a, b) => Math.abs(a.start - b.start) < 0.3 && Math.abs(a.end - b.end) < 0.3;

/**
 * Các độ dài cho khách chọn, cả bài luôn đứng cuối. Bài ngắn thì chỉ có cả bài.
 * @param {{ music: object | null, lines: { t: number, text: string }[], seconds: number, most: number, sungTo?: number }} song `most` là video dài nhất web cho xuất, `sungTo` là chỗ lời dừng lại khi AI chỉ nghe phần đầu
 * @returns {{ id: "best" | "minute" | "all", start: number, end: number }[]}
 */
export function clipLengths({ music, lines, seconds, most, sungTo = 0 }) {
  const all = { id: "all", start: 0, end: Math.floor(Math.min(seconds, most) * 10) / 10 };
  const part = (id, length) => ({ id, ...bestPart({ music, lines, seconds: Math.min(all.end, sungTo || all.end), length }) });
  return [all.end > FREE_SECONDS + 0.5 && part("best", FREE_SECONDS), all.end > 75 && part("minute", 60), all].filter(Boolean);
}

/** Phần mà bản miễn phí lấy được: đoạn khách tự kéo thì lấy từ đầu đoạn, còn chọn sẵn thì lấy đoạn hay nhất. */
export function freePart({ start, end }, lengths) {
  if (end - start <= FREE_SECONDS + 0.5) return { start, end };
  const best = lengths.find((l) => l.id === "best");
  return best && lengths.some((l) => sameSpan(l, { start, end })) ? { start: best.start, end: best.end } : { start, end: start + FREE_SECONDS };
}

/** Thời gian chờ, nói tròn cho dễ nghe: "40 giây", "3 phút". */
export const sayWait = (seconds) => (seconds < 50 ? `${Math.max(10, Math.ceil(seconds / 10) * 10)} giây` : `${Math.max(1, Math.round(seconds / 60))} phút`);
