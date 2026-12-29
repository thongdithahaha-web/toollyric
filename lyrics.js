// Đọc lời, chia giờ, ngắt dòng. Không đụng DOM để chạy test được bằng Node (tests/lyrics.test.mjs).

import { readCode, writeCode } from "./codegen.js";

export const KEYWORDS = new Set([
  "async", "function", "await", "return", "const", "let", "var",
  "if", "else", "while", "for", "of", "in", "try", "catch", "export",
]);

// Từ khoá của các ngôn ngữ khác chỉ tô ở dòng code: lời tiếng Anh cũng hay có "go", "from", "new".
const CODE_KEYWORDS = new Set([
  ...KEYWORDS, "class", "new", "throw", "void", "int", "string", "String", "auto", "def", "yield", "fn", "mut",
  "func", "go", "defer", "echo", "git", "SELECT", "FROM", "UPDATE", "SET", "INSERT", "INTO", "VALUES", "BEGIN", "COMMIT",
]);

// Kích thước tính trên khung rộng 1080.
export const LAYOUT = { left: 132, indent: 54, right: 975, char: 33.6, rowH: 116, lineH: 90 };

const STAMP = String.raw`\[\d{1,3}:\d{1,2}(?:[.:,]\d{1,3})?\]`;
const STAMPED_LINE = new RegExp(`^\\s*(${STAMP}(?:\\s*${STAMP})*) ?(.*)$`); // một dấu cách ngăn; còn lại là thụt đầu dòng
const META_LINE = /^\s*\[(ti|ar|al|au|by|offset|re|ve|length|la|tool|id|#)\s*:(.*)\]\s*$/i;
const WORD_STAMP = /<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>\s?/g; // <00:12.30> là mốc từng chữ của LRC mở rộng
const CUE_TIME = /^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->/;

const round = (n) => Math.round(n * 1000) / 1000;

export function formatStamp(sec) {
  const cs = Math.max(0, Math.round(sec * 100));
  const pad = (n) => String(n).padStart(2, "0");
  return `[${pad(Math.floor(cs / 6000))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}]`;
}

function stampSeconds(stamp) {
  const [, m, s, frac] = stamp.match(/\[(\d+):(\d+)(?:[.:,](\d+))?\]/);
  return Number(m) * 60 + Number(s) + (frac ? Number(`0.${frac}`) : 0);
}

/** Đổi phụ đề SRT/VTT sang LRC; không phải phụ đề thì trả lại nguyên văn. */
export function subtitleToLrc(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (!lines.some((l) => CUE_TIME.test(l))) return text;
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(CUE_TIME);
    if (!m) continue;
    const start = Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(`0.${m[4]}`);
    const words = [];
    while (i + 1 < lines.length && lines[i + 1].trim() && !CUE_TIME.test(lines[i + 1])) {
      // File thiếu dòng trống: số thứ tự đứng ngay trước mốc giờ kế tiếp.
      if (/^\s*\d+\s*$/.test(lines[i + 1]) && CUE_TIME.test(lines[i + 2] || "")) break;
      words.push(lines[++i].replace(/<[^>]*>/g, "").trim());
    }
    const body = words.filter(Boolean).join(" ");
    if (body) out.push(`${formatStamp(start)} ${body}`);
  }
  return out.join("\n");
}

const lrcLines = (text) => subtitleToLrc(text).normalize("NFC").replace(/^\uFEFF/, "").split(/\r?\n/);

/** Mỗi câu một mục theo thứ tự trong ô soạn; điệp khúc nhiều mốc giữ cả danh sách mốc. */
function readEntries(text) {
  const entries = [];
  let offset = 0;
  for (const [line, raw] of lrcLines(text).entries()) {
    if (!raw.trim()) continue;
    const meta = raw.match(META_LINE);
    if (meta) {
      if (meta[1].toLowerCase() === "offset") offset = (Number(meta[2]) || 0) / 1000;
      continue;
    }
    const m = raw.match(STAMPED_LINE);
    const starts = m ? m[1].match(new RegExp(STAMP, "g")).map(stampSeconds) : [];
    const body = (m ? m[2] : raw).replace(WORD_STAMP, "").trimEnd();
    entries.push({ starts, body, line, frame: readCode(body).kind === "frame" });
  }
  // offset dương trong LRC nghĩa là lời hiện sớm hơn.
  for (const e of entries) {
    e.starts = e.starts.map((s) => Math.max(0, round(s - offset)));
    e.offset = offset;
  }
  return entries;
}

/** Dòng khung của code (mở hàm, đóng ngoặc) không ai hát, nên nép sát trước câu sau. */
const FRAME_SECONDS = 0.45;

function fillMissingStarts(entries, duration) {
  const sung = entries.filter((e) => !e.frame);
  if (sung.length) spreadStarts(sung, duration);
  spreadStarts(entries, duration);
}

/** Câu không có mốc được chia đều vào giữa hai mốc gần nhất, không vượt qua câu sau. */
function spreadStarts(entries, duration) {
  if (!entries.some((e) => e.starts.length)) {
    const step = (duration - 0.6) / entries.length;
    entries.forEach((e, i) => { e.starts = [round(0.2 + i * step)]; });
    return;
  }
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].starts.length) continue;
    let j = i;
    while (j < entries.length && !entries[j].starts.length) j++;
    const missing = j - i;
    const prev = i > 0 ? entries[i - 1].starts[0] : null;
    const next = j < entries.length ? entries[j].starts[0] : null;
    let from;
    let step;
    if (prev === null) {
      from = 0;
      step = next / missing;
    } else if (next !== null && next > prev) {
      step = (next - prev) / (missing + 1);
      if (entries[i].frame) step = Math.min(FRAME_SECONDS, ((next - prev) * 0.35) / missing);
      from = next - step * missing;
    } else {
      step = Math.min(3, Math.max(0.4, (duration - prev) / (missing + 1)));
      from = prev + step;
    }
    for (let k = i; k < j; k++) entries[k].starts = [round(from + (k - i) * step)];
    i = j;
  }
}

/** @param {{ timedOnly?: boolean }} [opts] timedOnly: đang gõ nhịp, câu chưa gõ thì chưa hiện. */
export function parseLyrics(text, duration, { timedOnly = false } = {}) {
  const total = Math.max(duration || 15, 5);
  const entries = readEntries(text);
  for (const e of entries) e.timed = e.starts.length > 0; // không thì mốc là do tự chia đều
  if (!timedOnly && entries.length) fillMissingStarts(entries, total);

  const rows = entries.flatMap(({ starts, body, frame, timed }) => {
    const code = body.trim();
    const level = Math.min(3, Math.floor(body.match(/^\s*/)[0].length / 2));
    const { head = 0, tail = 0 } = readCode(code);
    return starts.map((sung) => ({ start: sung, sung, code, level, frame, timed, head, tail }));
  });
  rows.sort((a, b) => a.sung - b.sung);
  // Phần code đứng trước lời gõ xong trước khi hát, để chữ đầu của lời ra đúng lúc hát.
  rows.forEach((r, i) => {
    const room = r.sung - (i ? rows[i - 1].sung : 0);
    r.start = round(r.sung - Math.min(r.head * 0.04, room * 0.35));
  });
  rows.forEach((r, i) => {
    const next = i < rows.length - 1 ? rows[i + 1].start : total;
    r.end = Math.max(r.sung + 0.25, next - 0.04);
    r.fullLen = Array.from(r.code).length;
    r.lines = wrapTokens(tokenize(r.code), r.level);
  });
  return rows;
}

export function tokenize(code) {
  if (/^<[!/a-z][^]*>$/i.test(code)) return tokenizeTags(code);
  const keywords = readCode(code).kind === "plain" ? KEYWORDS : CODE_KEYWORDS;
  const re = /^(?:#[ !]|-- ).*|\/\/.*|"[^"]*"|[\p{L}\p{M}\p{N}_]+(?:['’][\p{L}\p{M}]+)*|'[^']*'|./gu;
  const out = [];
  for (const { 0: tok, index } of code.matchAll(re)) {
    let kind = "op";
    if (/^(\/\/|# |#!|-- )/.test(tok)) kind = "cm";
    else if (tok.startsWith('"') || (tok.startsWith("'") && tok.length > 1)) kind = "str";
    else if (keywords.has(tok)) kind = "kw";
    else if (tok === "{" || tok === "}") kind = "br";
    else if (tok === "(" || tok === ")") kind = "par";
    else if (/^[\p{L}\p{N}_]/u.test(tok)) kind = /^!?\(/.test(code.slice(index + tok.length)) ? "fn" : "id";
    out.push([tok, kind]);
  }
  return out;
}

/** Một dòng trong ô soạn, tách như trong video để tô cùng màu; "stamp" là phần không hiện trong video. */
export function tokenizeLine(raw) {
  if (META_LINE.test(raw)) return [[raw, "stamp"]];
  const code = (raw.match(STAMPED_LINE)?.[2] ?? raw).trim();
  const at = raw.lastIndexOf(code);
  return [[raw.slice(0, at), "stamp"], ...tokenize(code), [raw.slice(at + code.length), "stamp"]].filter(([txt]) => txt);
}

function tokenizeTags(code) {
  let inTag = false;
  return (code.match(/<!--[^]*?-->|<\/?\w+|\/?>|"[^"]*"|[^<>"]+|./gu) || []).map((tok) => {
    if (tok.startsWith("<!--")) return [tok, "cm"];
    if (/^<\/?\w/.test(tok)) { inTag = true; return [tok, "kw"]; }
    if (inTag && /^\/?>$/.test(tok)) { inTag = false; return [tok, "kw"]; }
    if (inTag) return [tok, tok.startsWith('"') ? "str" : "fn"];
    return [tok, "str"];
  });
}

const charWidth = (ch) => {
  if (/\p{M}|\u200d|\ufe0f/u.test(ch)) return 0;
  return /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]|\p{Extended_Pictographic}/u.test(ch)
    ? LAYOUT.char * 2
    : LAYOUT.char;
};

/** Ngắt theo bề rộng cho trước. Dấu cách ở chỗ ngắt vẫn thuộc dòng trên, nên tổng số ký tự không đổi. */
function breakChars(chars, level, right) {
  const lines = [];
  let from = 0;
  do {
    const x = LAYOUT.left + (level + (lines.length ? 1 : 0)) * LAYOUT.indent;
    let end = from;
    let width = 0;
    let lastSpace = -1;
    while (end < chars.length) {
      const isSpace = chars[end].ch === " ";
      width += charWidth(chars[end].ch);
      if (x + width > right && !isSpace) break;
      if (isSpace) lastSpace = end;
      end++;
    }
    let splitsWord = false;
    if (end < chars.length) {
      if (lastSpace > from) end = lastSpace + 1;
      else splitsWord = true;
    }
    end = Math.max(end, Math.min(from + 1, chars.length));
    lines.push({ x, from, end, splitsWord });
    from = end;
  } while (from < chars.length);
  return lines;
}

/**
 * Chia câu dài thành các dòng vừa khung, kể cả lúc máy quay lại gần nhất. Dòng nối thụt thêm một bậc.
 * Số dòng ít nhất có thể, rồi thu hẹp lề phải để các dòng dài gần bằng nhau, không còn dòng lẻ một từ.
 */
export function wrapTokens(tokens, level) {
  const chars = tokens.flatMap(([txt, kind]) => Array.from(txt, (ch) => ({ ch, kind })));
  let lines = breakChars(chars, level, LAYOUT.right);
  if (lines.length > 1) {
    const splits = (ls) => ls.filter((l) => l.splitsWord).length;
    for (let right = LAYOUT.right - LAYOUT.char; right > LAYOUT.left; right -= LAYOUT.char) {
      const tighter = breakChars(chars, level, right);
      if (tighter.length > lines.length || splits(tighter) > splits(lines)) break;
      lines = tighter;
    }
  }
  return lines.map(({ x, from, end }) => {
    const merged = [];
    for (const { ch, kind } of chars.slice(from, end)) {
      const last = merged[merged.length - 1];
      if (last && last[1] === kind) last[0] += ch;
      else merged.push([ch, kind]);
    }
    return { tokens: merged, x, from, len: end - from };
  });
}

/** Gõ xong phần lời của một câu mất bao lâu: theo khoảng trống tới câu sau, nhưng không chậm hơn tay người gõ. */
export function typingSeconds(row, speed) {
  const byGap = (row.end - row.sung) * speed;
  const byHand = (row.fullLen - row.head - row.tail) * 0.08 * (speed / 0.55);
  return Math.max(0.15, Math.min(byGap, byHand));
}

/** Lúc ký tự thứ n (đếm từ 1) hiện ra: phần code phía trước, rồi tới lời, rồi phần đóng ngoặc gõ nhanh. `row.times` là giờ theo giọng hát, xem fx/words.js. */
function charTime(row, n, speed) {
  if (row.times) return row.times[n - 1];
  if (n <= row.head) return row.start + ((n - 1) / row.head) * (row.sung - row.start);
  const lyric = row.fullLen - row.head - row.tail;
  const typing = typingSeconds(row, speed);
  const k = n - row.head;
  if (k === 1) return row.sung;
  if (k <= lyric) return row.sung + (typing * k) / lyric;
  const rest = Math.max(0, Math.min(row.tail * 0.03, row.end - row.sung - typing));
  return row.sung + typing + (rest * (k - lyric)) / row.tail;
}

/** Lúc ký tự đầu của một dòng nối hiện ra, để máy quay cuộn xuống đúng lúc. */
export function lineStart(row, line, speed) {
  return line.from ? charTime(row, line.from + 1, speed) : row.start;
}

export function typedChars(row, t, speed) {
  if (t < row.start || !row.fullLen) return 0;
  let lo = 1;
  let hi = row.fullLen;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (charTime(row, mid, speed) <= t + 1e-6) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Số ký tự đã gõ dạng số thực liên tục để camera con trỏ lướt mượt không giật từng nấc chữ. */
export function typedProgress(row, t, speed) {
  const n = typedChars(row, t, speed);
  if (n <= 0 || n >= row.fullLen) return n;
  const t0 = charTime(row, n, speed);
  const t1 = charTime(row, n + 1, speed);
  const span = t1 - t0;
  if (span <= 1e-5) return n;
  return n + Math.max(0, Math.min(1, (t - t0) / span));
}

/** Ô soạn đang là lời thường hay đã viết thành code. */
export const isCode = (text) => readEntries(text).some((e) => readCode(e.body).kind !== "plain");

/**
 * Viết lời thành code. Đang là code sẵn thì lấy lời ra trước rồi viết lại, nên đổi ngôn ngữ qua lại được.
 * @param {string} lang khoá trong LANGUAGES, "mix" là trộn, "none" là trả về lời thường
 */
export function lyricsToCode(text, lang = "mix", title = "") {
  const metas = [];
  const sung = []; // dòng chỉ có mốc (đoạn không hát) và code tự viết thì giữ nguyên
  for (const raw of lrcLines(text)) {
    if (!raw.trim()) continue;
    if (META_LINE.test(raw)) { metas.push(raw); continue; }
    const m = raw.match(STAMPED_LINE);
    const stamps = m ? m[1] : "";
    const body = (m ? m[2] : raw).replace(WORD_STAMP, "").trimEnd();
    const read = readCode(body);
    if (body && read.kind === "frame") continue;
    sung.push({ stamps, raw: body, lyric: read.kind === "lyric" ? read.lyric : read.kind === "plain" ? body.trim() : "" });
  }
  const line = (stamps, body) => (stamps ? `${stamps} ${body}`.trimEnd() : body);
  const wrap = sung.filter((l) => l.lyric);
  const written = lang === "none"
    ? wrap.map((l, from) => ({ body: l.lyric, from }))
    : writeCode(wrap.map((l) => l.lyric), lang, title);

  const out = [...metas];
  let next = 0; // dòng giữ nguyên chen lại đúng chỗ cũ
  const flushKept = () => {
    while (next < sung.length && !sung[next].lyric) out.push(line(sung[next].stamps, sung[next++].raw));
  };
  for (const { body, from } of written) {
    if (from === null) { out.push(body); continue; }
    flushKept();
    out.push(line(wrap[from].stamps, body));
    next++;
  }
  flushKept();
  return out.join("\n");
}

/**
 * Lời thường vừa gõ thì viết thành code theo mẫu, kể cả câu gõ thêm vào giữa phần đã là code.
 * Phần code trong ô không còn đúng như trang viết ra (người dùng tự sửa) thì để yên cả bài.
 */
export function finishCode(text, lang, title = "") {
  if (lang === "none") return text;
  const kindOf = (raw) => {
    if (!raw.trim() || META_LINE.test(raw)) return "none";
    const body = (raw.match(STAMPED_LINE)?.[2] ?? raw).trim();
    return body ? readCode(body).kind : "none";
  };
  const lines = lrcLines(text);
  if (!lines.some((l) => kindOf(l) === "plain")) return text;
  // Dòng khung mang tên bài, đổi tên bài thì nó khác đi, nên không đem ra so.
  const sung = (ls) => ls.filter((l) => !["frame", "none"].includes(kindOf(l))).map((l) => l.trim()).join("\n");
  const code = lines.filter((l) => kindOf(l) !== "plain");
  const same = sung(code) === sung(lyricsToCode(code.join("\n"), lang, title).split("\n"));
  return same ? lyricsToCode(text, lang, title) : text;
}

// ── Gõ nhịp ──

/** Danh sách câu để gõ lại từ đầu; nhớ mốc cũ phòng khi dừng giữa chừng. Dòng khung của code tự có giờ, không phải gõ. */
export function tapStart(text) {
  const lines = readEntries(text)
    .filter((e) => e.body.trim())
    .flatMap(({ starts, body, frame }) =>
      (starts.length && !frame ? starts : [null]).map((old) => ({ body, old, start: null, frame })));
  // Điệp khúc nhiều mốc đã tách ra từng câu, xếp lại theo giờ thì mới đúng thứ tự hát.
  const sung = lines.filter((l) => !l.frame);
  if (!sung.length || sung.some((l) => l.old === null)) return lines;
  const inOrder = sung.toSorted((a, b) => a.old - b.old);
  return lines.map((l) => (l.frame ? l : inOrder.shift()));
}

/** Vị trí câu hát kế tiếp cần gõ, tính từ `from`. */
export function tapNext(lines, from) {
  const i = lines.findIndex((l, k) => k >= from && !l.frame);
  return i < 0 ? lines.length : i;
}

const lineText = (l, start) => (start === null ? l.body : `${formatStamp(start)} ${l.body}`);

export const tapText = (lines) => lines.map((l) => lineText(l, l.start)).join("\n");

/** Dừng gõ: câu chưa gõ giữ mốc cũ nếu mốc đó vẫn nằm sau câu vừa gõ, không thì để trống cho tự chia đều. */
export function tapFinish(lines) {
  const last = lines.reduce((max, l) => (l.start === null ? max : Math.max(max, l.start)), -1);
  return lines
    .map((l) => lineText(l, l.start ?? (l.old !== null && l.old > last ? l.old : null)))
    .join("\n");
}

/**
 * Mốc của một lần chạm. Tay chạm sau tai một chút nên lùi mốc lại; không lùi quá câu vừa gõ.
 * Không trừ độ trễ của loa hay tai nghe: `currentTime` của thẻ audio đã là chỗ đang nghe thấy.
 */
const TAP_REACTION = 0.1;
export function tapTime(now, previous) {
  return Math.max(previous === null ? 0 : previous + 0.05, now - TAP_REACTION);
}

// ── Chỉnh lệch ──

/** Bỏ một câu khỏi bài: `sung` là mốc của câu đó. Điệp khúc ghi nhiều mốc thì chỉ bỏ đúng lần hát ấy. */
export function dropLyric(text, duration, sung) {
  const all = readEntries(text);
  spreadStarts(all.filter((e) => !e.frame), Math.max(duration || 15, 5));
  const gone = all.find((e) => !e.frame && e.starts.includes(sung));
  if (!gone) return text;
  const lines = lrcLines(text);
  if (gone.starts.length > 1) {
    lines[gone.line] = `${gone.starts.filter((s) => s !== sung).map((s) => formatStamp(s + gone.offset)).join("")} ${gone.body}`;
  } else {
    lines.splice(gone.line, 1);
  }
  return lines.join("\n");
}

/**
 * Dời mốc của một câu (`only` là mốc đang có của câu đó) hoặc của cả bài. Câu chưa có mốc được ghi luôn
 * mốc tự chia, để dời một câu không làm các câu khác chạy theo.
 * @returns {{ text: string, start: number | null }} start: mốc mới của câu được dời
 */
export function nudgeLyrics(text, duration, delta, only = null) {
  const all = readEntries(text);
  // Dòng khung của code luôn chạy theo câu hát bên cạnh, nên bỏ mốc riêng của nó.
  for (const e of all) if (e.frame) e.starts = [];
  if (all.some((e) => !e.frame)) spreadStarts(all.filter((e) => !e.frame), Math.max(duration || 15, 5));
  const starts = all.flatMap((e) => e.starts).sort((a, b) => a - b);
  let step = delta;
  if (only === null) {
    step = Math.max(delta, -(starts[0] ?? 0)); // dời cả bài thì giữ nguyên khoảng cách giữa các câu
  } else {
    // Không vượt qua câu trước và câu sau.
    const prev = starts.filter((s) => s < only).pop();
    const next = starts.find((s) => s > only);
    const to = Math.min(next === undefined ? Infinity : next - 0.05, Math.max(prev === undefined ? 0 : prev + 0.05, only + delta));
    step = delta < 0 ? Math.min(0, to - only) : Math.max(0, to - only);
  }
  const lines = lrcLines(text);
  let start = null;
  for (const e of all) {
    const stamps = e.starts.map((s) => {
      const hit = only === null || (start === null && s === only);
      const stamp = formatStamp(s + (hit ? step : 0) + e.offset);
      if (hit) start ??= round(stampSeconds(stamp) - e.offset); // mốc ghi ra chỉ có hai số lẻ
      return stamp;
    });
    lines[e.line] = e.frame ? e.body : `${stamps.join("")} ${e.body}`;
  }
  return { text: lines.join("\n"), start };
}
