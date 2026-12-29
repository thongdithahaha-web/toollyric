// Món quà gói thành một cục byte: đầu là JSON (tên, lời nhắn, kiểu quà), sau đó ảnh và nhạc nối đuôi nhau.
// Trình duyệt và máy chủ dùng chung file này, nên không đụng DOM.

const MAGIC = "LCQ1";

export const LOOKS = ["love", "birthday", "tet", "friend"];
export const REMIXES = ["pachelbel", "party", "lion", "moth", "jasmine", "night"]; // bốn bài đầu theo đúng thứ tự dịp ở trên
export const TUNES = ["canon", "birthday", "tet", "friend"]; // nhạc hộp
export const remixFor = (look) => REMIXES[LOOKS.indexOf(look)];
export const OWN_SONG = "own";
export const LIMITS = { name: 24, message: 300, photos: 6, photoBytes: 450_000, songBytes: 1_300_000, beats: 260, seconds: 90, bytes: 4_200_000 };

/** @param {{ kind: "photo" | "song", type: string, bytes: Uint8Array }[]} files */
export function packGift(head, files) {
  const text = new TextEncoder().encode(JSON.stringify({ ...head, files: files.map(({ kind, type, bytes }) => ({ kind, type, size: bytes.length })) }));
  const out = new Uint8Array(8 + text.length + files.reduce((sum, f) => sum + f.bytes.length, 0));
  out.set(new TextEncoder().encode(MAGIC));
  new DataView(out.buffer).setUint32(4, text.length);
  out.set(text, 8);
  let at = 8 + text.length;
  for (const { bytes } of files) {
    out.set(bytes, at);
    at += bytes.length;
  }
  return out;
}

/** @returns {{ head: object, files: { kind: string, type: string, bytes: Uint8Array }[] }} gói hỏng thì báo lỗi */
export function openPack(bytes) {
  const broken = () => new Error("Món quà gửi lên bị thiếu. Bạn thử lại nhé.");
  if (bytes.length < 9 || new TextDecoder().decode(bytes.subarray(0, 4)) !== MAGIC) throw broken();
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4);
  if (8 + size > bytes.length) throw broken();
  let head;
  try {
    head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + size)));
  } catch {
    throw broken();
  }
  if (!Array.isArray(head?.files)) throw broken();
  let at = 8 + size;
  const files = head.files.map(({ kind, type, size: n } = {}) => {
    if (!(Number.isInteger(n) && n > 0 && at + n <= bytes.length)) throw broken();
    const part = { kind, type, bytes: bytes.subarray(at, at + n) };
    at += n;
    return part;
  });
  if (at !== bytes.length) throw broken();
  const { files: _, ...rest } = head;
  return { head: rest, files };
}

/** Bỏ ký tự điều khiển và ký tự đảo chiều chữ, giữ lại ký tự nối của emoji. `lines`: cho xuống dòng. */
export function tidyText(raw, max, lines = false) {
  const text = String(raw ?? "").normalize("NFC").replace(/\r\n?/g, "\n").replace(/[\p{Cc}\p{Cf}]/gu, (ch) => (ch === "\u200d" || (lines && ch === "\n") ? ch : " "));
  const clean = lines ? text.replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n") : text.replace(/\s+/g, " ");
  return Array.from(clean.trim()).slice(0, max).join("").trim();
}

/** Phách của bài khách chọn, gọn lại để hai bên tính giờ chuyển cảnh y như nhau. */
export function tidyBeats(raw) {
  let last = -1;
  const beats = [];
  for (const t of Array.isArray(raw) ? raw.slice(0, LIMITS.beats) : []) {
    if (!(Number.isFinite(t) && t > last && t <= LIMITS.seconds)) continue;
    last = Math.round(t * 100) / 100;
    beats.push(last);
  }
  return beats;
}

// ── Nén nhạc cho máy không có bộ nén AAC (iPhone đời cũ): IMA ADPCM, một kênh, 4 bit mỗi mẫu ──
const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const SHIFT = [-1, -1, -1, -1, 2, 4, 6, 8];
export const ADPCM = "audio/x-lc-adpcm";
const ADPCM_HEAD = 8;

/** Một bước giải nén; lúc nén cũng chạy bước này để hai bên không lệch nhau. */
function step(at, code) {
  const size = STEPS[at.index];
  let diff = size >> 3;
  if (code & 4) diff += size;
  if (code & 2) diff += size >> 1;
  if (code & 1) diff += size >> 2;
  at.value = Math.max(-32768, Math.min(32767, at.value + (code & 8 ? -diff : diff)));
  at.index = Math.max(0, Math.min(88, at.index + SHIFT[code & 7]));
  return at.value;
}

export function toAdpcm(samples, rate) {
  const out = new Uint8Array(ADPCM_HEAD + Math.ceil(samples.length / 2));
  const view = new DataView(out.buffer);
  view.setUint32(0, rate);
  view.setUint32(4, samples.length);
  const at = { value: 0, index: 0 };
  for (let i = 0; i < samples.length; i++) {
    let gap = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767) - at.value;
    let code = gap < 0 ? 8 : 0;
    gap = Math.abs(gap);
    const size = STEPS[at.index];
    if (gap >= size) { code |= 4; gap -= size; }
    if (gap >= size >> 1) { code |= 2; gap -= size >> 1; }
    if (gap >= size >> 2) code |= 1;
    step(at, code);
    out[ADPCM_HEAD + (i >> 1)] |= i & 1 ? code << 4 : code;
  }
  return out;
}

/** @returns {{ samples: Float32Array, rate: number }} */
export function fromAdpcm(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const samples = new Float32Array(Math.min(view.getUint32(4), (bytes.length - ADPCM_HEAD) * 2));
  const at = { value: 0, index: 0 };
  for (let i = 0; i < samples.length; i++) {
    const byte = bytes[ADPCM_HEAD + (i >> 1)];
    samples[i] = step(at, i & 1 ? byte >> 4 : byte & 15) / 32768;
  }
  return { samples, rate: view.getUint32(0) };
}
