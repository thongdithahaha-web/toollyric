// So lời theo âm chứ không theo mặt chữ: AI nghe nhạc hay viết ra chữ khác mà âm gần giống,
// như "gieo mớ tương tư" thành "dèo bố thương tư". Vần thường còn đúng, âm đầu hay lệch.

/** Từng tiếng của một câu, giữ nguyên dấu. */
export const spoken = (text) => String(text).toLowerCase().normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) || [];

// Chữ khác mà đọc như nhau thì quy về một ký hiệu. Nhóm dài đứng trước để không bị cắt nhầm.
const HEADS = Object.entries({
  ngh: "ŋ", ng: "ŋ", nh: "ɲ", gh: "g", gi: "z", kh: "x", ph: "f", th: "θ", tr: "c", ch: "c", qu: "k",
  đ: "d", ð: "d", d: "z", r: "z", x: "s", c: "k", p: "b",
});
const TAILS = { ch: "k", c: "k", ng: "ŋ", nh: "ŋ" };
const TONES = "\u0300\u0301\u0309\u0303\u0323"; // huyền, sắc, hỏi, ngã, nặng
const VOWEL = "aăâeêioôơuưy";
const ROUND = /^(?:o(?=[aăe])|u(?=[âêơy]))/; // tròn môi như "hoa", "khuya" thì AI hay bỏ mất, nên không xét
const RHYME = new RegExp(`^([${VOWEL}]*)(.*)$`, "u");

const known = new Map();

/** Một tiếng tách ra âm đầu, nguyên âm, âm cuối và thanh. */
export function soundOf(word) {
  if (known.has(word)) return known.get(word);
  const marks = word.normalize("NFD");
  const tone = TONES.indexOf([...marks].find((c) => TONES.includes(c)) ?? "?");
  const bare = [...marks].filter((c) => !TONES.includes(c)).join("").normalize("NFC");
  const [spelt, sound] = HEADS.find(([h]) => bare.startsWith(h)) ?? (VOWEL.includes(bare[0]) ? ["", ""] : [bare[0], bare[0]]);
  let rest = bare.slice(spelt.length);
  if (spelt === "gi" && !VOWEL.includes(rest[0] || "?")) rest = `i${rest}`; // "gì", "gìn"
  let [, vowel, tail] = rest.replace(ROUND, "").match(RHYME);
  if (!tail && vowel.length > 1 && /[iyou]$/.test(vowel)) {
    // "ay" là ă + i, "au" là ă + u
    tail = /[iy]$/.test(vowel) ? "j" : "w";
    vowel = /^a[yu]$/.test(vowel) ? "ă" : vowel.slice(0, -1);
  }
  vowel = vowel.replace(/y/g, "i").replace("ia", "iê").replace("ưa", "ươ").replace("ua", "uô");
  const out = { head: sound, vowel, tail: TAILS[tail] ?? tail, tone };
  if (known.size > 20_000) known.clear();
  known.set(word, out);
  return out;
}

const groups = (text) => text.split(", ").map((g) => g.split(" "));
const NEAR_HEADS = groups("t θ d, b m v, c s z, k g x h, l n ɲ ŋ d, m n ŋ ɲ, f v h, c t");
const NEAR_VOWELS = groups("a ă â, o ô ơ, â ơ ư, u ô uô, ư ươ ơ, i ê iê, e ê a, ơ ươ, o a, ă e, u ư");
const NEAR_TAILS = groups("n m ŋ, t k p");
const level = (a, b, near) => (a === b ? 2 : near.some((g) => g.includes(a) && g.includes(b)) ? 1 : 0);

// Đo trên 701 cặp Whisper nghe nhầm trong 19 video thật: log(gặp ở cặp nghe nhầm ÷ gặp ở hai tiếng bất kỳ), từ khác hẳn, gần giống tới giống.
const HEAD = [-1.2, -0.2, 2.1];
const VOWELS = [-1.3, 0.4, 1.45];
const TAIL = [-1, 0.1, 1.2];
const TONE = [-0.25, -0.2, 0.4];
const RIGHT = 0.55; // bản remix khó thì AI viết trúng hẳn chừng này phần chữ, có khi chỉ 0,2
const COMMON = 0.0045; // hai tiếng bất kỳ trùng nhau
const TRUST = 0.75; // phần còn lại là AI bịa ra chữ chẳng dính gì tới lời

const flat = (tone) => tone < 1; // thanh ngang, thanh huyền

/** Hai tiếng này là một tới đâu: trên 0 là giống, dưới 0 là khác. `rarity`: tiếng này chiếm mấy phần trong lời, càng hiếm thì trùng càng đáng tin. */
export function alike(a, b, rarity = COMMON) {
  if (a === b) return Math.log((TRUST * RIGHT) / rarity + 1 - TRUST);
  const [p, q] = [soundOf(a), soundOf(b)];
  const head = p.head && q.head ? level(p.head, q.head, NEAR_HEADS) : p.head === q.head ? 2 : 1;
  const tone = p.tone === q.tone ? 2 : flat(p.tone) === flat(q.tone) ? 1 : 0;
  const sum = HEAD[head] + VOWELS[level(p.vowel, q.vowel, NEAR_VOWELS)] + TAIL[level(p.tail, q.tail, NEAR_TAILS)] + TONE[tone];
  return Math.log(TRUST * (1 - RIGHT) * Math.exp(sum) + 1 - TRUST);
}

const SKIP = 1.1; // nghe sót hoặc nghe thừa một tiếng
const JUMP = 15; // nhạc cắt sang đoạn khác: đoạn mới phải tự ghi được hơn chừng này điểm, vì tình cờ cũng được tới cỡ đó

/**
 * Dò chuỗi tiếng nghe được chạy theo lời ở chỗ nào.
 * @param {string[]} heard các tiếng AI nghe được, theo thứ tự
 * @param {string[]} sung mọi tiếng trong lời
 * @returns {{ score: number, parts: [number, number, number][][] }} mỗi đoạn liền mạch là các cặp (tiếng nghe thứ mấy, tiếng trong lời thứ mấy, giống tới đâu)
 */
export function follow(heard, sung) {
  const [rows, wide] = [heard.length, sung.length + 1];
  const count = new Map();
  for (const w of sung) count.set(w, (count.get(w) || 0) + 1);
  const rarity = (w) => ((count.get(w) || 0) + 1) / (sung.length + 50);
  const likeness = new Map();
  const like = (w) => {
    if (!likeness.has(w)) {
      const each = new Map([...count.keys()].map((s) => [s, alike(w, s, rarity(s))]));
      likeness.set(w, Float32Array.from(sung, (s) => each.get(s)));
    }
    return likeness.get(w);
  };

  // score[i][j]: điểm của chuỗi kết thúc ở tiếng nghe thứ i và tiếng lời thứ j. from: 1 ghép đôi, 2 bỏ tiếng nghe, 3 bỏ tiếng lời, 4 mở đoạn.
  const score = new Float32Array((rows + 1) * wide);
  const from = new Uint8Array((rows + 1) * wide);
  const top = new Float32Array(rows + 1); // chuỗi hay nhất trong i tiếng nghe đầu
  const topAt = new Int32Array(rows + 1);
  for (let i = 1; i <= rows; i++) {
    const likes = like(heard[i - 1]);
    const start = Math.max(0, top[i - 1] - JUMP);
    [top[i], topAt[i]] = [top[i - 1], topAt[i - 1]];
    for (let j = 1; j < wide; j++) {
      const at = i * wide + j;
      const s = likes[j - 1];
      let [best, way] = s > 0 ? [start + s, 4] : [0, 0];
      const [both, up, left] = [score[at - wide - 1], score[at - wide], score[at - 1]];
      if (both > 0 && both + s > best) [best, way] = [both + s, 1];
      if (up - SKIP > best) [best, way] = [up - SKIP, 2];
      if (left - SKIP > best) [best, way] = [left - SKIP, 3];
      score[at] = best;
      from[at] = way;
      if (best > top[i]) [top[i], topAt[i]] = [best, at];
    }
  }

  const parts = [];
  for (let at = topAt[rows]; at > 0;) {
    const part = [];
    for (let way = 0; way !== 4;) {
      way = from[at];
      if (way === 1 || way === 4) {
        const [h, s] = [Math.floor(at / wide) - 1, (at % wide) - 1];
        part.unshift([h, s, like(heard[h])[s]]);
      }
      at -= way === 1 ? wide + 1 : way === 2 ? wide : way === 3 ? 1 : 0;
    }
    parts.unshift(part);
    const before = part[0][0];
    at = top[before] > JUMP ? topAt[before] : 0;
  }
  return { score: top[rows], parts };
}
