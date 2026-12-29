// Mẫu "Laptop đêm": quay lại màn laptop đang gõ lời bài hát thành code trong phòng tối. Câu sắp hát hiện mờ như
// máy gợi ý, hát tới chữ nào thì chữ ấy được gõ ra và lên màu, phím vừa gõ sáng lên. Ánh màu trên màn theo bảng màu.

import { LANGUAGES, codeNames, readCode } from "../codegen.js";
import { LAYOUT, formatStamp, lyricsToCode, parseLyrics } from "../lyrics.js";
import { crop, fitOf } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { camera, clamp, dice, light, mix, place2, shape2, short, shotAt, stamp, sway, turn2, vivid } from "./kit.js";
import { typedRows } from "./words.js";

// Đơn vị: khung hình rộng 9, cao 16 ngay tại bản lề. Toạ độ trên màn tính từ bản lề đi lên, trên thân máy từ bản lề đi về phía người xem.
const HINGE = [0, -3.05, 0];
const LEAN = 0.13; // màn ngả ra bao nhiêu
const DECK = 0.9; // thân máy chúc xuống bao nhiêu
const FAR = 17;
const LID = [-8.95, 0.42, 4.2, 8.75]; // trái, dưới, phải, trên của màn hình
const PAN = 5.1; // nhạc dạo thì máy quay lia sang bìa bài hát, xa chừng này
const SPLIT = -4.42; // vạch ngăn: bên trái là ảnh bìa, bên phải là code
const COVER = { x: (LID[0] + SPLIT) / 2, y: 5, size: 3.7 };
const TABS = 7.86; // chân hàng thẻ mở file
const FOOT = 0.98; // đỉnh thanh trạng thái
const CODE = { x: -3.42, top: 5.45, size: 0.49, lead: 0.74, gap: 0.12 };
const PX = (CODE.size * 0.6) / LAYOUT.char; // khung chữ của mẫu gõ code tính bằng điểm ảnh, ở đây tính bằng đơn vị màn
const ENDING = { js: "js", py: "py", java: "java", sql: "sql", cpp: "cpp", html: "html", go: "go", rust: "rs", bash: "sh", php: "php" };
const REEL = ["lua", "trang", "bien"];

const KEY = 0.86;
const KEYS = { x: (LID[0] + LID[2]) / 2 - 7.25 * KEY, z: 0.95 };
const ROWS = [
  [1.5, ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12"]],
  [0, [..."`1234567890-="]],
  [1.5, [..."QWERTYUIOP[]\\"]],
  [1.75, [..."ASDFGHJKL;'"]],
  [2.25, [..."ZXCVBNM,./"]],
];
const SIDES = [["esc", 0, 0.75], ["tab", 2, 0.75], ["caps", 3, 0.875], ["shift", 4, 1.125], ["fn", 5, 0.5], ["ctrl", 5, 1.5], ["alt", 5, 2.5], ["alt", 5, 11]];
const keyAt = (row, u) => [KEYS.x + u * KEY, -(KEYS.z + (row + 0.5) * KEY)];
const SPOTS = new Map(ROWS.flatMap(([from, names], row) => names.map((name, i) => [name, keyAt(row, from + i + 0.5)])));

const FS = `uniform sampler2D u_new, u_old; uniform vec4 u_fit; uniform vec2 u_size;
uniform mat4 u_lidM, u_deckM; uniform vec4 u_lid; uniform vec3 u_edge; uniform vec3 u_keys, u_a, u_b, u_base;
uniform float u_time, u_go, u_gain, u_kick, u_own;
/** Điểm ảnh này rơi vào đâu trên mặt phẳng ấy; z âm là không chạm tới. */
vec3 hit(mat4 m, vec2 p) { vec3 q = inverse(mat3(m[0].xyw, m[1].xyw, m[3].xyw)) * vec3(p, 1.0); return vec3(q.xy / q.z, q.z); }
float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
/** Màu đèn: theo bảng màu, khách có ảnh thì pha thêm màu quanh một chỗ trong ảnh bìa. */
vec3 dye(vec3 lamp, vec2 at) {
  vec3 a = textureLod(u_new, (at - 0.5) * u_fit.xy + 0.5, log2(float(textureSize(u_new, 0).x)) - 2.0).rgb;
  vec3 b = textureLod(u_old, (at - 0.5) * u_fit.zw + 0.5, log2(float(textureSize(u_old, 0).x)) - 2.0).rgb;
  vec3 c = mix(b, a, u_go);
  float top = max(max(c.r, c.g), max(c.b, 0.002));
  float rich = (top - min(min(c.r, c.g), c.b)) / top * smoothstep(0.0, 0.06, top);
  return mix(lamp, pow(c / top, vec3(2.3)) * smoothstep(-0.05, 0.22, top), smoothstep(0.12, 0.45, rich) * u_own);
}
vec3 c0, c1, c2, c3;
float blob(vec2 q, vec2 at, vec2 size, float turn) { vec2 d = q - at; d = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d / size; return exp(-dot(d, d)); }
/** Ánh màu loang chậm trên màn; p chạy 0..1 theo hai chiều màn hình. */
vec3 aurora(vec2 p) {
  float T = u_time;
  vec2 q = vec2(p.x * 1.58, p.y);
  q += 0.42 * (vec2(vnoise(q * 1.5 + vec2(T * 0.13, 3.0)), vnoise(q * 1.5 + vec2(7.0, T * 0.11))) - 0.5);
  vec3 c = c0 * blob(q, vec2(1.32 + 0.20 * sin(T * 0.21), 0.72 + 0.30 * cos(T * 0.17)), vec2(0.24, 0.42), 0.5 * sin(T * 0.13));
  c += c2 * blob(q, vec2(0.92 + 0.26 * sin(T * 0.16 + 2.0), 0.66 + 0.30 * sin(T * 0.23 + 1.0)), vec2(0.26, 0.40), 0.7 * sin(T * 0.11 + 1.0));
  c += c1 * blob(q, vec2(1.10 + 0.40 * cos(T * 0.19 + 0.7), 0.08 + 0.16 * sin(T * 0.27)), vec2(0.42, 0.20), 0.3 * sin(T * 0.2)) * 0.9;
  c += c3 * blob(q, vec2(0.35 + 0.25 * cos(T * 0.14), 0.5 + 0.35 * sin(T * 0.18 + 4.0)), vec2(0.36, 0.44), 0.0) * 0.6;
  // Có chỗ tối hẳn thì chỗ sáng mới ra màu.
  return c * smoothstep(0.22, 0.86, vnoise(q * 1.5 + vec2(-T * 0.10, 20.0)) + 0.12);
}
/** Phím nằm ở đâu: mép trái và mép phải, tính bằng số phím. */
vec2 cap(float row, float u) {
  if (row > 4.5) {
    float e[11] = float[11](0.0, 1.0, 2.0, 3.0, 4.25, 9.25, 10.5, 11.5, 12.5, 13.5, 14.5);
    for (int i = 0; i < 10; i++) if (u < e[i + 1]) return vec2(e[i], e[i + 1]);
  }
  float from = row < 0.5 ? 1.5 : row < 1.5 ? 0.0 : row < 2.5 ? 1.5 : row < 3.5 ? 1.75 : 2.25;
  float n = row < 0.5 ? 12.0 : row < 2.5 ? 13.0 : row < 3.5 ? 11.0 : 10.0;
  if (u < from) return vec2(0.0, from);
  if (u >= from + n) return vec2(from + n, 14.5);
  float k = floor(u - from) + from;
  return vec2(k, k + 1.0);
}
void main() {
  c0 = dye(u_a, vec2(0.32, 0.62)); c1 = dye(u_a, vec2(0.70, 0.30)); c3 = dye(u_b, vec2(0.5, 0.86)); c2 = u_b;
  vec2 ndc = v_uv * 2.0 - 1.0;
  vec3 a = hit(u_lidM, ndc), d = hit(u_deckM, ndc);
  vec2 span = u_lid.zw - u_lid.xy, mid = (u_lid.xy + u_lid.zw) * 0.5;
  vec2 p = (a.xy - u_lid.xy) / span;
  float power = u_gain * (1.0 + 0.22 * u_kick);
  vec3 around = (aurora(vec2(0.62, 0.55)) + aurora(vec2(0.86, 0.75)) + aurora(vec2(0.80, 0.25))) / 3.0 * power + 0.004;
  vec3 c;
  if (a.y >= 0.0) {
    float glass = box(a.xy - mid, span * 0.5, 0.16);
    float lid = box(a.xy - mid - vec2(0.0, -0.03), span * 0.5 + vec2(0.20, 0.23), 0.36);
    // Bức tường phía sau hắt lại chút ánh màn hình.
    c = around * 0.075 * exp(-max(0.0, lid) * 0.42) * (0.7 + 0.5 * vnoise(a.xy * 0.5)) + 0.0006;
    c = mix(vec3(0.0010) + around * 0.004, c, smoothstep(-0.015, 0.015, lid));
    c += around * 0.55 * smoothstep(0.035, 0.0, abs(lid + 0.02)) * (0.25 + 0.75 * smoothstep(0.3, 1.0, p.y));
    // Khung soạn code: nền tối ngả theo màu, ánh đèn loang phía sau, giữa màn dịu lại cho chữ nổi.
    vec3 code = u_base + aurora(p) * power * (0.30 + 0.70 * smoothstep(0.16, 0.62, length((p - vec2(0.66, 0.50)) * vec2(1.25, 0.95))));
    float tabs = smoothstep(-0.012, 0.012, a.y - u_edge.y), foot = smoothstep(0.012, -0.012, a.y - u_edge.z);
    code *= 1.0 - 0.45 * tabs;
    code = mix(code, u_b * (0.030 + 0.02 * u_kick) + u_base, foot * 0.85);
    code += u_a * 0.035 * smoothstep(0.022, 0.0, abs(a.x - u_edge.x)) * (1.0 - foot);
    c = mix(code, c, smoothstep(-0.012, 0.012, glass));
  } else {
    float z = -d.y, x = d.x;
    float px = (x - u_lid.x) / span.x;
    vec3 fall = (aurora(vec2(px, 0.12)) * 1.3 + aurora(vec2(px - 0.14, 0.4)) + aurora(vec2(px + 0.14, 0.4)) + aurora(vec2(px, 0.75)) * 0.7) * 0.25 * power + around * 0.25 + 0.0022;
    fall *= exp(-z * 0.20) * (1.0 + 0.8 * exp(-z * 1.8));
    float soft = 0.012 + 0.006 * z + 1.5 / u_size.y * 16.0 * 0.5;
    c = fall * 0.34; // vỏ nhôm tối màu
    float u = (x - u_keys.x) / u_keys.z, row = floor((z - u_keys.y) / u_keys.z);
    float well = box(vec2(u - 7.25, (z - u_keys.y) / u_keys.z - 3.0), vec2(7.3, 3.06), 0.14) * u_keys.z;
    c = mix(fall * 0.07, c, smoothstep(-soft, soft, well));
    if (row >= 0.0 && row < 6.0 && u > 0.0 && u < 14.5) {
      vec2 e = cap(row, u);
      vec2 q = vec2(u - (e.x + e.y) * 0.5, (z - u_keys.y) / u_keys.z - row - 0.5) * u_keys.z;
      vec2 h = vec2((e.y - e.x) * 0.5, 0.5) * u_keys.z - 0.055;
      float s = box(q, h, 0.10);
      float on = smoothstep(soft, -soft, s);
      float edge = smoothstep(-0.075 - soft, -0.01, s) * on;
      vec3 k = fall * (0.13 + 0.10 * smoothstep(h.y, -h.y, q.y)) + fall * edge * (0.30 + 1.25 * smoothstep(0.1, -h.y, q.y));
      c = mix(c, k, on);
    }
    // Khe bản lề tối, rồi mép thân máy bắt sáng.
    c *= smoothstep(0.0, 0.30, z);
    c += around * 0.30 * smoothstep(0.05, 0.0, abs(z - 0.32)) * smoothstep(-9.2, -8.6, x) * smoothstep(4.5, 3.9, x);
    c = mix(c, vec3(0.0005), smoothstep(4.42, 4.46, x) + smoothstep(-9.16, -9.2, x));
  }
  o = vec4(c, 1.0);
}`;

const rise = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const settle = (x) => (x <= 0 ? 0 : 1 - (1 + 10 * x) * Math.exp(-10 * x)); // lò xo vừa đủ hãm, không nảy
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Bài viết thành code để gõ: lời thường thì tự viết thành code, chưa có lời thì gõ tên bài. */
function codeRows({ rows, title, seconds }) {
  if (!rows.some((r) => !r.frame)) return parseLyrics(`[00:00.60] // ${title || "Bài hát"}`, seconds);
  if (rows.some((r) => readCode(r.code).kind !== "plain")) return rows;
  return parseLyrics(lyricsToCode(rows.map((r) => `${formatStamp(r.sung)} ${r.code}`).join("\n"), "mix", title), seconds);
}

/** Khối code đang viết bằng ngôn ngữ nào: ngôn ngữ mà nhiều câu trong khối đúng mẫu nhất. */
function languageOf(rows) {
  const lyric = (r) => Array.from(r.code).slice(r.head, r.fullLen - r.tail).join("");
  const hits = Object.entries(LANGUAGES).map(([id, { lines }]) => [id, rows.filter((r) => !r.frame && lines.some((f) => f(lyric(r)) === r.code)).length]);
  const [id, n] = hits.reduce((a, b) => (b[1] > a[1] ? b : a));
  return n ? id : "js";
}

/**
 * Từng dòng code kèm giờ gõ của từng ký tự: phần lời gõ đúng lúc hát, phần code trước đó gõ xong ngay trước khi hát.
 * @returns {{ row: object, sung: number, lang: string, chars: { ch: string, kind: string, at: number, x: number, line: number, lyric: boolean }[] }[]}
 */
export function codeLines(song) {
  const rows = typedRows(codeRows(song), { heard: song.heard, voice: song.voice, beats: song.music?.beats, speed: song.speed });
  let block = [];
  const langs = new Map();
  const close = () => { const lang = languageOf(block); for (const r of block) langs.set(r, lang); block = []; };
  rows.forEach((r, i) => {
    // Dòng mở khối đứng sau một câu hát là bắt đầu khối mới; dòng đóng khối vẫn thuộc khối cũ.
    if (r.frame && block.some((b) => !b.frame) && !/^(?:[}\])]+[;,)]*|COMMIT;|<\/\w+>)$/.test(r.code)) close();
    block.push(r);
    if (i === rows.length - 1) close();
  });
  return rows.map((row, i) => {
    const chars = [];
    const last = row.fullLen - row.tail;
    const quick = Math.min(0.028, ((rows[i + 1]?.start ?? row.sung + 1) - row.start) * 0.9 / Math.max(1, row.fullLen));
    let n = 0;
    for (const [line, { tokens, x }] of row.lines.entries()) {
      let col = 0;
      for (const [text, kind] of tokens) {
        for (const ch of Array.from(text)) {
          const lyric = Boolean(row.times) && n >= row.head && n < last;
          const at = row.times?.[n] ?? row.start + n * quick;
          chars.push({ ch, kind, at, x: x + col * LAYOUT.char, line, lyric });
          n += 1;
          col += 1;
        }
      }
    }
    return { row, sung: row.sung, lang: langs.get(row), chars };
  });
}

/** Những đoạn chỉ có nhạc, đủ dài để lia máy sang bìa rồi quay lại kịp câu hát. */
function restsOf(lines, seconds) {
  const out = [];
  if (lines[0].at > 2.4) out.push([-9, lines[0].at - 1.5]);
  lines.forEach((line, i) => {
    const from = line.done + 1.8;
    const next = lines[i + 1]?.at;
    if (next === undefined ? seconds - from > 3 : next - from > 5) out.push([from, next === undefined ? seconds + 9 : next - 1.5]);
  });
  return out;
}

const plainKey = (ch) => ch.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toUpperCase();

export const laptop = {
  id: "laptop",
  name: "Laptop đêm",
  tags: ["code", "chill", "photo"],
  reads: "code",
  pace: [8, 4],
  fonts: ['700 {}px "JetBrainsMono"', '400 {}px "JetBrainsMono"'],

  setup({ gpu, film, fonts: [bold, plain], shots, rows, music, heard, voice, speed, theme, title, sub, seconds }) {
    const ink = Object.fromEntries(["kw", "fn", "str", "cm", "br", "par", "id", "op"].map((k) => [k, vivid(light(theme[k]), 1.45)]));
    let y = 0;
    const doc = codeLines({ rows, music, heard, voice, speed, title, seconds }).map((d, n) => {
      const cells = d.chars.map((c) => ({ ...c, cell: bold.get(c.ch), x: (c.x - LAYOUT.left) * PX, y: -c.line * CODE.lead, ink: ink[c.kind] ?? ink.op, spot: SPOTS.get(plainKey(c.ch)), name: plainKey(c.ch) }));
      const made = { ...d, n, cells, y, at: d.sung, start: d.row.start, done: cells.at(-1)?.at ?? d.sung, height: d.row.lines.length * CODE.lead, number: plain.shape(String(n + 1)) };
      y -= made.height + CODE.gap;
      return made;
    });
    const lines = doc.filter((d) => !d.row.frame);
    const legends = new Batch(128);
    for (const [name, at] of SPOTS) {
      const size = name.length > 1 ? 0.17 : 0.27;
      stamp(legends, plain.shape(name), turn2(size, size, 0, at[0], at[1]), { color: [0.75, 0.8, 0.9], alpha: 0.045 + 0.04 * dice(name.charCodeAt(0), 5) });
    }
    for (const [name, row, u] of SIDES) stamp(legends, plain.shape(name), turn2(0.17, 0.17, 0, ...keyAt(row, u)), { color: [0.75, 0.8, 0.9], alpha: 0.05 });
    const keys = gpu.still(legends);
    const base = codeNames(title || "bai hat").camel;
    const files = Object.fromEntries(Object.keys(LANGUAGES).map((id) => [id, { tab: plain.shape(`${base}.${ENDING[id] ?? id}`), label: plain.shape(LANGUAGES[id].label) }]));
    return {
      scenes: shots, doc, lines, seconds, film, bold, plain, keys, free: keys.free, files, rests: restsOf(lines, seconds),
      prog: gpu.backdrop(FS), live: new Batch(1024), notes: new Batch(256), taps: new Batch(64), under: new Batch(16), covers: [new Batch(1), new Batch(1)],
      a: vivid(light(theme.lamp ?? theme.fn), 4.5), b: vivid(light(theme.kw), 4.5), base: light(theme.bgTop, 0.30), ghost: light(theme.op),
      accent: vivid(light(theme.kw), 2), cursor: light(theme.cursor),
      name: plain.shape(short(title, 26) || "Bài hát"), sub: plain.shape(short(sub, 30)), cover: plain.shape("bia.jpg"),
    };
  },

  slide(s, t) {
    const since = t - s.lines[shotAt(s.lines, t + 0.22)].at + 0.22;
    const panning = s.rests.some(([a, b]) => Math.abs(t - a - 0.85) < 0.9 || Math.abs(t - b - 0.85) < 0.9);
    return since < 0.45 ? 0.06 : panning ? 0.04 : 0.008; // chữ nhỏ mà cuộn nhanh thì phải nhiều lát mới liền nét
  },

  /** Máy quay cầm tay ở giây t, kèm hai mặt phẳng màn hình và thân máy. */
  shoot(s, t, pulse, aspect) {
    const over = Math.max(0, ...s.rests.map(([a, b]) => rise((t - a) / 1.7) * (1 - rise((t - b) / 1.7))));
    const x = -PAN * over - 0.30;
    const push = 1 - 0.04 * rise(t / s.seconds) - 0.02 * pulse.heat(t) + 0.02 * over;
    const eye = [x * 0.9 + 0.34 + 0.32 * sway(t * 0.8, 1), 0.35 + 0.30 * sway(t * 0.8, 2), FAR * push];
    const to = [x + 0.035 * sway(t * 1.6, 3), 0.03 * sway(t * 1.6, 4), 0];
    const vp = camera(eye, to, [0.006 + 0.007 * sway(t * 0.7, 5), 1, 0], 2 * Math.atan((8 / FAR) * Math.max(1, 0.5625 / aspect)), aspect);
    const [cl, sl, cd, sd] = [Math.cos(LEAN), Math.sin(LEAN), Math.cos(DECK), Math.sin(DECK)];
    return { lid: place2(vp, HINGE, [1, 0, 0], [0, cl, sl]), deck: place2(vp, HINGE, [1, 0, 0], [0, sd, -cd]), far: Math.hypot(eye[0] - x, eye[1], eye[2]) };
  },

  slice(s, t, pulse, aspect) {
    const cam = this.shoot(s, t, pulse, aspect);
    const [out, notes, taps, under] = [s.live.clear(), s.notes.clear(), s.taps.clear(), s.under.clear()];
    const kick = pulse.kick(t, 6);
    const { lines, doc } = s;
    const i = shotAt(lines, t + 0.12);
    // Trang code cuộn cho câu đang hát luôn nằm ngang tầm mắt.
    let scroll = lines[Math.max(0, i - 3)].y;
    let tall = lines[Math.max(0, i - 3)].height;
    for (let k = Math.max(1, i - 2); k <= i + 1 && k < lines.length; k++) {
      const go = settle(t - lines[k].at + 0.22);
      scroll += (lines[k].y - lines[k - 1].y) * go;
      tall += (lines[k].height - lines[k - 1].height) * go;
    }
    const wide = LID[2] - SPLIT;
    const row = (y, h, q) => shape2(under, turn2(1, 1, 0, SPLIT + wide / 2, y - h / 2), wide, h, q);
    row(CODE.top + CODE.lead * 0.5, tall, { color: s.accent, alpha: 0.022 + 0.022 * kick });
    shape2(under, turn2(1, 1, 0, SPLIT + 0.05, CODE.top + (CODE.lead - tall) / 2), 0.07, tall, { color: s.accent, alpha: 0.95 });

    let head = null; // chỗ con trỏ đứng: ngay sau ký tự vừa gõ
    for (let n = i < 4 ? 0 : lines[i - 4].n + 1; n < doc.length; n++) {
      const d = doc[n];
      const y0 = CODE.top + d.y - scroll;
      if (y0 < FOOT - 0.5) break;
      const now = lines[i] === d;
      const gone = n < lines[i].n;
      const typed = t >= d.start;
      const seen = (y) => clamp((y - FOOT - 0.02) / 0.9) * clamp((TABS - 0.30 - y) / 0.9);
      const num = seen(y0);
      if (num > 0) stamp(notes, d.number, turn2(0.3, 0.3, 0, CODE.x - 0.26 - (d.number.width * 0.3) / 2, y0), { color: now ? s.cursor : s.ghost, alpha: (now ? 0.85 : 0.26) * num });
      for (const c of d.cells) {
        const y = y0 + c.y;
        const edge = seen(y);
        const x = CODE.x + c.x;
        const age = t - c.at;
        if (typed && age >= 0) head = { x: x + CODE.size * 0.6, y, age, ink: c.ink, step: head?.y === y ? CODE.size * 0.6 : 0 };
        if (edge <= 0 || c.cell.blank) continue;
        const on = clamp((age + 0.02) / 0.05);
        const pop = age >= 0 ? Math.exp(-age * 7) : 0;
        const power = (c.lyric ? 1.12 : 0.86) * (gone ? 0.62 : 1) + 1.5 * pop + (now ? 0.16 * kick : 0);
        const color = on > 0 ? [0, 1, 2].map((k) => mix(s.ghost[k] * 0.8, mix(c.ink[k], 1, pop * 0.7) * power, on)) : s.ghost;
        const size = CODE.size * (1 + 0.10 * pop);
        out.glyph(c.cell, [x, y - 0.35 * size, 0], [size, 0, 0], [0, size, 0], { color, alpha: mix(0.27, gone ? 0.62 : 1, on) * edge });
        if (!c.spot || age < 0 || age > 0.8) continue;
        const lit = Math.min(1, age / 0.03) * Math.exp(-age * 5);
        shape2(taps, turn2(1, 1, 0, ...c.spot), KEY - 0.1, KEY - 0.1, { color: c.ink, alpha: 0.16 * lit, line: 0.12, soft: 0.05 });
        stamp(taps, s.plain.shape(c.name), turn2(0.27, 0.27, 0, ...c.spot), { color: c.ink.map((v) => 0.35 + v), alpha: 0.8 * lit });
      }
    }
    // Con trỏ lướt qua từng ký tự chứ không nhảy cóc.
    if (head) head.x -= head.step * (1 - rise(head.age / 0.05));
    head ??= { x: CODE.x, y: CODE.top, age: t, ink: s.accent };
    const blink = head.age < 0.45 ? 1 : 0.5 + 0.5 * Math.tanh(4 * Math.cos((head.age - 0.45) * 5.6));
    if (head.y > FOOT && head.y < TABS) {
      shape2(under, turn2(1, 1, 0, head.x + 0.05, head.y), 1.3, 1.3, { color: head.ink, alpha: 0.42 * blink, kind: KIND.dot });
      shape2(under, turn2(1, 1, 0, head.x + 0.05, head.y), 0.07, 0.56, { color: s.cursor.map((v) => v * (1.3 + 0.8 * kick)), alpha: blink });
    }

    // Bìa, thẻ mở file, thanh trạng thái.
    const covers = s.now.shown.map(({ plate, alpha }, j) => {
      const card = s.covers[j].clear();
      card.photo(turn2(1, 1, 0, COVER.x, COVER.y), COVER.size, COVER.size, crop(plate, 1), { color: [0.62, 0.62, 0.62], line: 0.10, alpha });
      return { batch: card, atlas: s.plain.texture, fill: plate.tex };
    });
    const text = (shape, size, x, y, alpha, side, color = [0.85, 0.85, 0.85]) => stamp(notes, shape, turn2(size, size, 0, x + (0.5 - side) * shape.width * size, y), { color, alpha });
    const [left, right, run] = [COVER.x - COVER.size / 2, COVER.x + COVER.size / 2, clamp(t / s.seconds)];
    text(s.name, Math.min(0.34, COVER.size / Math.max(1, s.name.width)), COVER.x, 2.62, 0.9, 0.5);
    text(s.sub, Math.min(0.24, COVER.size / Math.max(1, s.sub.width)), COVER.x, 2.14, 0.5, 0.5);
    text(s.plain.shape(clock(t)), 0.22, left, 1.62, 0.5, 0);
    text(s.plain.shape(`-${clock(Math.max(0, s.seconds - t))}`), 0.22, right, 1.62, 0.5, 1);
    const bar = (TABS + LID[3]) / 2 - 0.06;
    const file = s.files[lines[i].lang];
    const tab = file.tab.width * 0.29 + 0.62;
    shape2(notes, turn2(1, 1, 0, SPLIT + tab / 2, bar), tab, 0.76, { color: s.accent, alpha: 0.035 });
    shape2(notes, turn2(1, 1, 0, SPLIT + tab / 2, bar + 0.40), tab, 0.05, { color: s.accent, alpha: 0.95 });
    text(file.tab, 0.29, SPLIT + 0.31, bar, 0.9, 0, s.cursor);
    text(s.cover, 0.26, LID[0] + 0.4, bar, 0.45, 0);
    // Tiến độ bài hát chạy ngay trên thanh trạng thái.
    const long = LID[2] - LID[0];
    shape2(notes, turn2(1, 1, 0, LID[0] + (long * run) / 2, FOOT), long * run, 0.05, { color: s.accent, alpha: 0.95 });
    const foot = (FOOT + LID[1]) / 2 - 0.01;
    text(s.plain.shape(`${clock(t)} / ${clock(s.seconds)}`), 0.26, SPLIT + 0.31, foot, 0.8, 0);
    text(file.label, 0.26, LID[2] - 0.4, foot, 0.8, 1);
    const lens = [cam.far, 0.011, 0, 0];
    const [lid, deck] = [{ vp: cam.lid, lens, wave: 0 }, { vp: cam.deck, lens, wave: 0 }];
    return {
      view: lid,
      layers: [
        { still: s.keys, atlas: s.plain.texture, view: deck }, { batch: taps, atlas: s.plain.texture, view: deck },
        ...covers, { batch: under, atlas: s.plain.texture }, { batch: notes, atlas: s.plain.texture }, { batch: out, atlas: s.bold.texture },
      ],
    };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const cam = this.shoot(s, t, pulse, aspect);
    const kick = pulse.kick(t, 4);
    // Nhiều ảnh thì cứ ba câu đổi một bìa, bìa mới hiện dần trên bìa cũ.
    const i = shotAt(s.lines, t);
    const k = s.film.count > 1 ? Math.floor(i / 3) : 0;
    const go = k ? rise((t - s.lines[k * 3].at) / 0.8) : 1;
    const plate = (n) => s.film.plate(n, t * 0.4, { slot: `bia${n % 2}`, reel: REEL, kick: kick * 0.4 });
    const now = plate(k);
    const old = go < 1 ? plate(k - 1) : now;
    s.now = { shown: go < 1 ? [{ plate: old, alpha: 1 }, { plate: now, alpha: go }] : [{ plate: now, alpha: 1 }] };
    return {
      prog: s.prog,
      values: {
        u_new: now.tex, u_old: old.tex, u_fit: [...fitOf(now, 1), ...fitOf(old, 1)], u_lidM: cam.lid, u_deckM: cam.deck, u_edge: [SPLIT, TABS, FOOT],
        u_lid: LID, u_keys: [KEYS.x, KEYS.z, KEY], u_a: s.a, u_b: s.b, u_base: s.base, u_own: s.film.count ? 0.45 : 0,
        u_time: t + 11, u_go: go, u_kick: kick, u_gain: (0.19 + 0.07 * pulse.heat(t)) * (1.4 - dim * 0.8),
      },
    };
  },

  post(s, t, pulse) {
    const bung = Math.exp(-pulse.bung(t) * 3);
    return { tone: 0.12, cut: 0.7, glow: 0.62, sat: 1.12, vig: 0.22, grain: 0.05, light: 1 + 0.05 * sway(t * 0.6, 8) + 0.4 * bung };
  },
};
