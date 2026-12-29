// Đồ nghề chung của các mẫu video: màu, đường cong chuyển động, nhịp, xếp chữ thành khối, chia cảnh.

import { BARS } from "./bars.js";
import { lastBefore } from "./beats.js";
import { sungLines } from "./words.js";

export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const mix = (a, b, k) => a + (b - a) * k;
export const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
export const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export const ease = {
  out: (x) => 1 - 2 ** (-10 * clamp(x)) * (1 - clamp(x)),
  inOut: (x) => { x = clamp(x); return x < 0.5 ? 16 * x ** 5 : 1 - (2 - 2 * x) ** 5 / 2; },
  back: (x) => { x = clamp(x) - 1; return 1 + x * x * (2.9 * x + 1.9); },
};

/** Số ngẫu nhiên cố định theo hạt giống: xem trước và xuất ra giống hệt nhau. */
export function dice(...seeds) {
  let h = 2166136261;
  for (const s of seeds) h = Math.imul(h ^ (s + 0x9e37), 16777619) ^ (h >>> 13);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const spin = (...seeds) => dice(...seeds) * 2 - 1;
/** Rung nhẹ như cầm tay: vài sóng chậm chồng lên nhau. */
export const sway = (t, seed) => Math.sin(t * 0.83 + seed * 7.1) * 0.5 + Math.sin(t * 1.71 + seed * 3.7) * 0.3 + Math.sin(t * 2.93 + seed * 1.3) * 0.2;

/** Màu #rrggbb sang ánh sáng thật để cộng trừ được. */
export function light(hex, k = 1) {
  const n = parseInt(hex.slice(1, 7), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2 * k);
}

/** Màu nhuộm cho phim: chỗ tối theo nền của bảng màu, chỗ sáng theo màu nhấn. */
export function dyeOf(theme) {
  const rgb = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const full = (c) => c.map((v) => v / Math.max(...c));
  return { dyeLow: full(rgb(theme.bgTop)), dyeHigh: vivid(full(rgb(theme.id)), 1.5) };
}

/** Màu của bảng màu vốn nhạt để đọc trên nền tối; đèn neon thì phải đậm hơn. */
export function vivid(c, k = 1.7) {
  const top = Math.max(...c) || 1;
  return c.map((v) => (v / top) ** k * top);
}

/** Độ sáng mắt nhìn thấy của một màu, 0 tới 1. */
export const luma = (c) => Math.min(1, c[0]) * 0.2126 + Math.min(1, c[1]) * 0.7152 + Math.min(1, c[2]) * 0.0722;

/** Màu dùng làm mực trên giấy sáng, hoặc làm nền cho chữ trắng: sáng quá thì hạ xuống, vẫn đúng màu đó. */
export function deepen(c, most = 0.17) {
  const flat = c.map((v) => Math.min(1, v));
  return scale3(flat, Math.min(1, most / Math.max(0.001, luma(flat))));
}

/** Chữ đặt trên một ô màu: ô đủ sậm thì chữ trắng, ô sáng thì chữ gần đen. */
export const inkOn = (c, dark = [0.022, 0.018, 0.035]) => (luma(c) > 0.24 ? dark : [1, 1, 1]);

const RISE = 0.025;

/** Hỏi nhịp tại một thời điểm. */
export function createPulse(music) {
  const { beats, kicks, drops, heat, hop } = music;
  const still = new Float32Array(BARS);
  return {
    music,
    /** Độ cao từng cột sóng (0 tới 1), xem bars.js. */
    bars: (t) => music.bars?.(t) ?? still,
    kick(t, fall = 8) {
      // Vọt lên trong 50 ms quanh cú trống chứ không nhảy cóc, để nhoè chuyển động ra liền nét.
      let best = 0;
      for (let i = lastBefore(kicks, t + RISE), n = 0; i >= 0 && n < 3; i--, n++) {
        const age = t - kicks[i].t;
        const up = clamp((age + RISE) / (RISE * 2));
        best = Math.max(best, kicks[i].power * up * up * (3 - 2 * up) * Math.exp(-Math.max(0, age) * fall));
      }
      return best;
    },
    beat(t) {
      const i = lastBefore(beats, t);
      const b = beats[i];
      if (!b) return { i: -1, bar: 0, age: 9, phase: 0, power: 0 };
      const len = (beats[i + 1]?.t ?? b.t + 0.5) - b.t;
      return { i, bar: b.bar, age: t - b.t, phase: clamp((t - b.t) / len), power: b.power };
    },
    heat: (t) => heat[Math.round(clamp(t / hop, 0, heat.length - 1))] ?? 0.5,
    /** Giây kể từ lần nhạc bung gần nhất. */
    bung(t) {
      let age = 99;
      for (const d of drops) if (d <= t) age = t - d;
      return age;
    },
  };
}

/**
 * Xếp các chữ thành khối vuông vức: mỗi hàng giãn ra cho bằng bề ngang, chữ ít thì to, chữ nhiều thì nhỏ.
 * @returns {{ words: object[], width: number, height: number }} chỗ đứng tính từ tâm khối
 */
export function block(font, words, { width = 6, most = 2.3, least = 0.78, gap = 0.3, lead = 1.16, tall = 9 } = {}) {
  const shapes = words.map((w) => ({ ...w, shape: font.shape(w.text) }));
  const sizeOf = (row) => Math.min(most, width / (row.reduce((s, w) => s + w.shape.width, 0) + gap * (row.length - 1)));
  // Thử mọi số hàng, lấy cách chia mà khối lấp khung đầy nhất và các hàng không chênh nhau quá.
  let best = null;
  for (let rows = 1; rows <= Math.min(6, shapes.length); rows++) {
    const total = shapes.reduce((s, w) => s + w.shape.width + gap, 0);
    const list = [[]];
    let used = 0;
    for (const w of shapes) {
      const aim = (total * list.length) / rows;
      if (list.at(-1).length && list.length < rows && used + (w.shape.width + gap) / 2 > aim) list.push([]);
      list.at(-1).push(w);
      used += w.shape.width + gap;
    }
    const sizes = list.map(sizeOf);
    const height = sizes.reduce((s, x) => s + x * lead, 0);
    const small = Math.min(...sizes);
    const cost = Math.abs(height - tall * 0.72) + (small < least ? (least - small) * 12 : 0) + Math.max(0, height - tall) * 4;
    if (!best || cost < best.cost) best = { cost, list, sizes, height };
  }
  let y = best.height / 2;
  const placed = [];
  best.list.forEach((row, r) => {
    const size = best.sizes[r];
    y -= size * lead;
    let x = -width / 2;
    const wide = row.reduce((s, w) => s + w.shape.width, 0) + gap * (row.length - 1);
    if (wide * size < width - 0.01) x = (-wide * size) / 2;
    for (const w of row) {
      placed.push({ ...w, x, y: y + size * 0.24, size, row: r });
      x += (w.shape.width + gap) * size;
    }
  });
  return { words: placed, width, height: best.height };
}

const LOUD = 3; // chữ ngắn quá thì đứng một mình không đẹp

/**
 * Chia cả bài thành cảnh: tên bài, từng câu hát, và các đoạn chỉ có nhạc.
 * @param {number[]} pace đoạn chỉ có nhạc thì mấy phách bật một chữ: lúc êm, lúc bốc
 * @returns {{ kind: "title" | "line" | "beat", at: number, until: number, words: { text: string, t: number, end: number }[], line?: object }[]}
 */
export function planShots({ rows, title, sub, music, heard, voice, speed, seconds }, pace = [4, 2]) {
  // Dấu phẩy, dấu chấm cuối chữ để trong lời thì được, phóng to lên hình thì thừa.
  const bare = (text) => text.replace(/[,.;:…]+$/u, "") || text;
  const lines = sungLines(rows, { heard, voice, beats: music.beats, speed })
    .map((line) => ({ ...line, words: line.words.map((w) => ({ ...w, text: bare(w.text) })) }));
  const shots = [];
  const spell = (text) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).slice(0, 8);
  const strong = (line) => line.words.map((w) => w.text.replace(/[^\p{L}\p{N}]/gu, "")).filter((w) => Array.from(w).length >= LOUD).slice(-3);
  const name = spell(title || "");
  /** Lấp khoảng nhạc không lời: cứ vài phách bật lên một chữ, nhạc êm thì thưa, nhạc bốc thì dồn. */
  const fill = (from, to, pool) => {
    if (!pool.length) return;
    const { beats, heat, hop } = music;
    let n = 0;
    for (let i = Math.max(0, lastBefore(beats, from) + 1); i < beats.length && beats[i].t < to - 0.7;) {
      const calm = (heat[Math.round(beats[i].t / hop)] ?? 0.5) < 0.45;
      const step = calm ? pace[0] : pace[1];
      if (beats[i].bar % step) { i++; continue; }
      const t = beats[i].t;
      const until = Math.min(to, beats[i + step]?.t ?? to);
      const text = pool[n++ % pool.length];
      shots.push({ kind: "beat", at: t, until, words: [{ text, t, end: until }] });
      i += step;
    }
  };
  const first = lines[0]?.start ?? seconds;
  if (first >= 0.9 && name.length) {
    // Tên bài đứng chừng hai giây rồi nhường chỗ ở đầu ô nhịp; dạo đầu ngắn thì đứng tới câu hát.
    const turn = music.beats.find((b) => b.t >= 2 && b.bar % 2 === 0)?.t ?? 2.4;
    const until = first - turn > 1.4 ? turn : first;
    const step = Math.min(0.24, (until * 0.5) / name.length);
    shots.push({ kind: "title", at: 0, until, sub, words: name.map((text, i) => ({ text, t: 0.12 + i * step, end: until })) });
    if (until < first) fill(until - 0.05, first, name);
  } else if (first > 1 && lines.length) fill(0, first, strong(lines[0]));
  lines.forEach((line, i) => {
    const last = line.words.at(-1);
    const quiet = line.end - last.t > 2.8;
    const until = quiet ? last.t + 1.3 : line.end;
    shots.push({ kind: "line", at: line.start, until, words: line.words, line, n: i });
    if (quiet) {
      const pool = strong(line);
      fill(until, line.end, pool.length ? pool : name);
    }
  });
  if (!shots.length) shots.push({ kind: "beat", at: 0, until: seconds, words: [{ text: "♪", t: 0, end: seconds }] });
  shots.sort((a, b) => a.at - b.at);
  shots.forEach((s, i) => { s.until = Math.max(s.at + 0.2, shots[i + 1]?.at ?? seconds); });
  return shots;
}

/** Cảnh đang chiếu tại giây t. */
export function shotAt(shots, t) {
  let [lo, hi] = [0, shots.length];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (shots[mid].at <= t) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}

/** Câu cũ tan được bao nhiêu phần: tan hơi sớm để nhường chỗ, câu mới hiện lên không đè chữ. */
export function leaving(shot, t, span = 0.24) {
  const early = Math.min(0.2, Math.max(0, shot.until - shot.words.at(-1).t) * 0.35);
  return clamp((t - shot.until + early) / span);
}

/** Hết cảnh thì rút đi sớm nhiều nhất `want` giây, nhưng chữ cuối phải đứng đủ `stay` giây cho người ta kịp đọc. */
export const early = (shot, want, stay = 0.35) => clamp(shot.until - shot.words.at(-1).t - stay, 0.08, want);

/** Tên bài dài thì bỏ phần trong ngoặc hay sau dấu gạch trước, vẫn dài mới cắt ở chỗ hết chữ. */
export function short(text = "", most = 24) {
  const long = (s) => Array.from(s).length > most;
  let s = text.trim();
  if (long(s)) s = s.split(/\s+[-–—|·•(\[]/)[0].trim() || s;
  if (!long(s)) return s;
  const words = s.split(/\s+/);
  while (words.length > 1 && long(`${words.join(" ")}…`)) words.pop();
  return `${Array.from(words.join(" ")).slice(0, most - 1).join("")}…`;
}

/** Chia câu thành từng miếng vừa miệng: mỗi miếng vài chữ, để chữ nào hiện lên cũng to. */
export function bites(words, most = 3, letters = 12) {
  const out = [];
  let size = 0;
  for (const w of words) {
    const n = Array.from(w.text).length;
    if (!out.length || out.at(-1).length >= most || size + n > letters) {
      out.push([]);
      size = 0;
    }
    out.at(-1).push(w);
    size += n;
  }
  return out;
}

/** Chẻ mỗi cảnh thành các miếng, miếng sau nối ngay miếng trước. */
export const biteShots = (shots, most, letters) => shots.flatMap((s) => bites(s.words, most, letters).map((words, k, all) => ({
  ...s, words, part: k, at: k ? words[0].t - 0.02 : s.at, until: all[k + 1] ? all[k + 1][0].t - 0.02 : s.until,
})));

/** Chia chữ ra đúng n dòng sao cho dòng dài nhất ngắn nhất có thể. */
function evenRows(items, n, wide) {
  // best[k][i]: chia i chữ đầu ra k dòng thì dòng dài nhất dài bao nhiêu, và dòng cuối bắt đầu từ đâu.
  const best = [[{ long: 0, from: 0 }, ...items.map(() => ({ long: Infinity, from: 0 }))]];
  for (let k = 1; k <= n; k++) {
    best[k] = best[0].map(() => ({ long: Infinity, from: 0 }));
    for (let i = k; i <= items.length; i++) {
      for (let j = k - 1; j < i; j++) {
        const long = Math.max(best[k - 1][j].long, wide(items.slice(j, i)));
        if (long < best[k][i].long) best[k][i] = { long, from: j };
      }
    }
  }
  const rows = [];
  for (let k = n, i = items.length; k > 0; k--) {
    const { from } = best[k][i];
    rows.unshift(items.slice(from, i));
    i = from;
  }
  return rows;
}

/**
 * Xuống dòng như viết văn: cỡ chữ đều nhau, nhiều chữ quá thì nhỏ lại cho vừa số dòng.
 * @returns {{ words: object[], height: number, rows: number }} tâm từng chữ (`cx`, `cy`) tính từ tâm khối, và chữ ấy ở dòng nào
 */
export function wrap(font, words, { width = 7, size = 1.3, gap = 0.27, lead = 1.3, most = 4, tall = 12, align = 0, spread = false } = {}) {
  const shapes = words.map((w) => ({ ...w, shape: font.shape(w.text) }));
  const wide = (row) => row.reduce((s, w) => s + w.shape.width, 0) + gap * (row.length - 1);
  // Thử từng số dòng, lấy cách mà chữ ra to nhất; to ngang nhau thì ít dòng hơn.
  let rows = [shapes];
  let best = 0;
  for (let n = 1; n <= Math.min(most, shapes.length); n++) {
    const split = evenRows(shapes, n, wide);
    const fit = Math.min(size, width / Math.max(...split.map(wide)), tall / (n * lead));
    if (fit > best * 1.04) [best, rows] = [fit, split];
  }
  size = best;
  const height = rows.length * size * lead;
  const placed = rows.flatMap((row, r) => {
    const free = spread && row.length > 1 ? (width - row.reduce((s, w) => s + w.shape.width, 0) * size) / (row.length - 1) : gap * size;
    const long = row.reduce((s, w) => s + w.shape.width, 0) * size + free * (row.length - 1);
    let x = align < 0 ? -width / 2 : align > 0 ? width / 2 - long : -long / 2;
    return row.map((w) => {
      const at = { ...w, row: r, size, wide: w.shape.width * size, cx: x + (w.shape.width * size) / 2, cy: height / 2 - (r + 0.5) * size * lead };
      x += w.shape.width * size + free;
      return at;
    });
  });
  return { words: placed, height, rows: rows.length, size };
}

/**
 * Chia chữ thành hàng, mỗi hàng kéo giãn cả ngang lẫn dọc cho kín khung.
 * @param {number} room chỗ chừa cho mỗi hàng so với cỡ chữ: phông nào chữ hoa cao thì chừa nhiều cho dấu
 */
export function fillRows(font, words, wide, tall, most = 1.5, room = 1.06) {
  const shapes = words.map((w) => ({ ...w, shape: font.shape(w.text.toLocaleUpperCase("vi")) }));
  const total = shapes.reduce((s, w) => s + w.shape.width + 0.22, 0);
  // Chữ càng dài thì càng nhiều hàng, để mỗi hàng chừng một tới ba chữ.
  const count = clamp(Math.round(Math.sqrt(total * 1.5)), 1, Math.min(6, shapes.length));
  const rows = [[]];
  let used = 0;
  for (const w of shapes) {
    if (rows.at(-1).length && rows.length < count && used + (w.shape.width + 0.22) / 2 > (total * rows.length) / count) rows.push([]);
    rows.at(-1).push(w);
    used += w.shape.width + 0.22;
  }
  const widths = rows.map((r) => r.reduce((s, w) => s + w.shape.width, 0) + 0.22 * (r.length - 1));
  // Hàng ít chữ thì cao hơn, rồi co lại cho vừa chiều cao.
  const ideal = widths.map((w) => clamp((wide / w) * 1.05, 1.5, 5.4));
  const k = Math.min(most, tall / ideal.reduce((s, h) => s + h, 0));
  let y = (ideal.reduce((s, h) => s + h, 0) * k) / 2;
  return rows.flatMap((row, r) => {
    const high = ideal[r] * k;
    const sx = Math.min(wide / widths[r], high * 1.5);
    const sy = high / room;
    y -= high;
    let x = -(widths[r] * sx) / 2;
    return row.map((w) => {
      const at = { ...w, row: r, sx, sy, cx: x + (w.shape.width * sx) / 2, cy: y + high * 0.46, wide: w.shape.width * sx, high };
      x += (w.shape.width + 0.22) * sx;
      return at;
    });
  });
}

/**
 * Các lần cắt hình, luôn rơi đúng phách.
 * @param {(heat: number, beat: object) => number} every nhạc bốc cỡ này thì mấy phách cắt một lần
 * @returns {{ t: number, k: number }[]} cắt lúc nào, sang hình thứ mấy
 */
export function planCuts({ beats, heat, hop }, every) {
  const cuts = [{ t: 0, k: 0 }];
  let wait = 0;
  for (const b of beats) {
    if (--wait > 0 || b.t < 0.2) continue;
    const step = every(heat[Math.round(b.t / hop)] ?? 0.5, b);
    if (b.bar % Math.min(4, step)) { wait = 1; continue; }
    cuts.push({ t: b.t, k: cuts.length });
    wait = step;
  }
  return cuts;
}

// ── Không gian ba chiều ──

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => scale3(a, 1 / (Math.hypot(...a) || 1));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Ba trục của một tấm chữ xoay trong không gian. */
export function axes(yaw, pitch, roll) {
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  return {
    right: [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz],
    up: [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz],
    out: [sy * cx, -sx, cy * cx],
  };
}
export const place = (origin, a, x, y, z = 0) => [
  origin[0] + a.right[0] * x + a.up[0] * y + a.out[0] * z,
  origin[1] + a.right[1] * x + a.up[1] * y + a.out[1] * z,
  origin[2] + a.right[2] * x + a.up[2] * y + a.out[2] * z,
];

/** Máy quay đặt ở `eye` nhìn về `target`: ma trận chiếu gộp sẵn. */
export function camera(eye, target, up, fov, aspect) {
  const back = unit([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  const right = unit(cross(up, back));
  const top = cross(back, right);
  const f = 1 / Math.tan(fov / 2);
  const [near, far] = [0.1, 400];
  const [a, b] = [(far + near) / (near - far), (2 * far * near) / (near - far)];
  const [ex, ey, ez] = [-dot(right, eye), -dot(top, eye), -dot(back, eye)];
  const [fx, fy] = [f / aspect, f];
  return new Float32Array([
    right[0] * fx, top[0] * fy, back[0] * a, -back[0],
    right[1] * fx, top[1] * fy, back[1] * a, -back[1],
    right[2] * fx, top[2] * fy, back[2] * a, -back[2],
    ex * fx, ey * fy, ez * a + b, -ez,
  ]);
}

/** Vẽ phẳng lên một tấm đặt trong không gian: ghép máy quay với chỗ đặt và hai cạnh của tấm. */
export function place2(vp, origin, right, up) {
  const col = ([x, y, z], w) => [0, 1, 2, 3].map((r) => vp[r] * x + vp[4 + r] * y + vp[8 + r] * z + vp[12 + r] * w);
  return new Float32Array([...col(right, 0), ...col(up, 0), 0, 0, 0, 0, ...col(origin, 1)]);
}

/** Khung phẳng: 9 đơn vị ngang, 16 đơn vị dọc, tâm ở giữa. */
export function flat(zoom = 1, rot = 0, x = 0, y = 0) {
  const [c, s] = [Math.cos(rot) * zoom, Math.sin(rot) * zoom];
  return new Float32Array([c / 4.5, s / 8, 0, 0, -s / 4.5, c / 8, 0, 0, 0, 0, 0, 0, (x * c - y * s) / 4.5, (x * s + y * c) / 8, 0, 1]);
}

// ── Mặt phẳng: khung rộng 9, cao 16, tâm ở giữa ──

export const FLAT_LENS = [1, 0, 0, 0];

/** Phép dời, xoay, phóng trên mặt phẳng: [a, b, c, d, x, y]. */
export const turn2 = (sx, sy, rot = 0, x = 0, y = 0) => {
  const [c, s] = [Math.cos(rot), Math.sin(rot)];
  return [c * sx, s * sx, -s * sy, c * sy, x, y];
};
export const join2 = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
/** Đặt một chuỗi chữ: `m` đưa em sang khung hình, gốc là tâm chuỗi ở nửa chiều cao chữ hoa. */
export function stamp(out, shape, m, q, each) {
  const right = [m[0], m[1], 0];
  const up = [m[2], m[3], 0];
  for (const [j, g] of shape.glyphs.entries()) {
    const more = each?.(j, g);
    if (more === null) continue;
    const dx = g.x - shape.width / 2 + (more?.x ?? 0);
    const dy = (more?.y ?? 0) - 0.35;
    out.glyph(more?.cell ?? g.cell, [m[4] + right[0] * dx + up[0] * dy, m[5] + right[1] * dx + up[1] * dy, 0], right, up, more ? { ...q, ...more.q } : q);
  }
}
/** Trái tim đặc, tâm ở `m`, cỡ một đơn vị. */
export function heart(out, m, q) {
  shape2(out, join2(m, turn2(1, 1, Math.PI / 4, 0, -0.04)), 0.5, 0.5, { ...q, line: 0.04 });
  for (const x of [-0.177, 0.177]) shape2(out, join2(m, turn2(1, 1, 0, x, 0.137)), 0.5, 0.5, { ...q, line: 0.25 });
}
/** Một hình (ô, khung, vòng) theo phép đặt `m`, cỡ tính từ tâm. */
export const shape2 = (out, m, w, h, q) => out.push([m[4], m[5], 0], [m[0], m[1], 0], [m[2], m[3], 0], { ...q, box: [-w / 2, -h / 2, w / 2, h / 2] });
/** Bóng đổ mềm của một ô bo góc `r`: nhiều lớp mỏng lớn dần, nên mép tan hẳn chứ không thấy viền. */
export function shadow2(out, m, w, h, r, { color = [0, 0, 0], alpha = 0.4, spread = 0.8, steps = 9 }) {
  for (let k = 0; k < steps; k++) {
    const grow = spread * (k / (steps - 1) - 0.35);
    shape2(out, m, w + grow * 2, h + grow * 2, { color, alpha: 1 - (1 - alpha) ** (1 / steps), line: Math.max(0.02, r + grow), soft: spread / steps });
  }
}
