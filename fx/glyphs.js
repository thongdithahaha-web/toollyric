// Bộ chữ cho card đồ hoạ: mỗi chữ cái là một ô "khoảng cách tới mép chữ", nên phóng to bao nhiêu cũng nét,
// và viền, nhoè, phát sáng đều tính được ngay trong shader.

const EM = 96; // cỡ chữ lúc vẽ vào ô
const PAD = 18;
export const SDF_REACH = 28 / EM; // toàn thang 0..1 trong ô ứng với chừng này em
export const SDF_EDGE = 0.6; // giá trị ngay tại mép chữ
const SHEET = 2048;
const FAR = 1e20;
const REACH = 20 ** 2; // xa mép hơn chừng này điểm thì ô nào cũng ghi 0 hay 1 như nhau
const clamp01 = (x) => Math.max(0, Math.min(1, x));

/** Khoảng cách (bình phương) dọc một hàng. Điểm quá xa mép và điểm 0 nằm lọt giữa hai điểm 0 không bao giờ là chỗ gần nhất, nên bỏ qua cho nhanh. */
function edt1d(grid, offset, stride, length, f, v, z) {
  let k = -1;
  for (let q = 0; q < length; q++) f[q] = grid[offset + q * stride];
  for (let q = 0; q < length; q++) {
    if (f[q] > REACH || (f[q] === 0 && q > 0 && q < length - 1 && f[q - 1] === 0 && f[q + 1] === 0)) continue;
    let s = -FAR;
    while (k >= 0) {
      const r = v[k];
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
      if (s > z[k]) break;
      k--;
    }
    if (k < 0) s = -FAR;
    k++;
    v[k] = q;
    z[k] = s;
  }
  if (k < 0) return;
  z[k + 1] = FAR;
  for (let q = 0, i = 0; q < length; q++) {
    while (z[i + 1] < q) i++;
    if (f[q] === 0) continue;
    const r = v[i];
    grid[offset + q * stride] = f[r] + (q - r) * (q - r);
  }
}

function edt(grid, w, h, f, v, z) {
  for (let x = 0; x < w; x++) edt1d(grid, x, w, h, f, v, z);
  for (let y = 0; y < h; y++) edt1d(grid, y * w, 1, w, f, v, z);
}

/**
 * @param {string} css kiểu chữ, ví dụ `700 {}px "JetBrainsMono"`
 * @param {{ fine?: boolean, dots?: number }} [o] `fine`: giữ khoảng cách thật mịn, cho chữ kim loại cần tính độ nghiêng của mép;
 *   `dots`: rải sẵn chừng này điểm trong lòng mỗi chữ, cho chữ ghép bằng hạt
 * @param {(job: () => void) => void} [later] nhận việc vẽ một chữ vào ô: làm liền, hoặc xếp hàng làm dần miễn xong trước khi chữ hiện ra
 */
export function createFont(gl, css, { fine = false, dots = 0 } = {}, later = (job) => job()) {
  const canvas = document.createElement("canvas");
  canvas.width = 420;
  canvas.height = EM * 2;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const setFont = () => { ctx.font = css.replace("{}", EM); };
  setFont();
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, fine ? gl.R16F : gl.R8, SHEET, SHEET);
  for (const [k, v] of [["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"], ["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"]]) {
    gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}`], gl[v]);
  }
  const cells = new Map();
  let [px, py, shelf] = [0, 0, 0];

  /** Điểm rải ngẫu nhiên nhưng cố định trong lòng chữ, dày hơn ở mép cho nét chữ rõ. Trả về từng cặp x, y tính bằng em. */
  function scatter(field, w, h, top, cell) {
    const [edge, core] = [[], []];
    for (let i = 0; i < field.length; i++) {
      const v = field[i] / top - SDF_EDGE;
      if (v > 0.012) (v < 0.10 ? edge : core).push(i);
    }
    if (!edge.length) return new Float32Array(0);
    const out = new Float32Array(dots * 2);
    let seed = 40503;
    const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < dots; k++) {
      const pool = core.length && roll() > 0.55 ? core : edge;
      const i = pool[Math.floor(roll() * pool.length)];
      out[k * 2] = cell.x0 + ((i % w) + roll()) / EM;
      out[k * 2 + 1] = cell.y1 - (Math.floor(i / w) + roll()) / EM;
    }
    return out;
  }

  /** Đo chữ và giữ chỗ trong tấm; phần vẽ nặng để vào `job`. */
  function make(ch) {
    setFont();
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#fff";
    const m = ctx.measureText(ch);
    const left = Math.ceil(m.actualBoundingBoxLeft) + PAD;
    const up = Math.ceil(m.actualBoundingBoxAscent) + PAD;
    const w = Math.min(canvas.width, left + Math.ceil(m.actualBoundingBoxRight) + PAD);
    const h = Math.min(canvas.height, up + Math.ceil(m.actualBoundingBoxDescent) + PAD);
    const cell = { adv: m.width / EM, x0: -left / EM, x1: (w - left) / EM, y0: (up - h) / EM, y1: up / EM, u0: 0, v0: 0, u1: 0, v1: 0 };
    if (!(w > PAD * 2 && h > PAD * 2)) return { ...cell, blank: true };
    if (px + w > SHEET) [px, py, shelf] = [0, py + shelf, 0];
    if (py + h > SHEET) return { ...cell, blank: true };
    const [x, y] = [px, py];
    Object.assign(cell, { u0: x / SHEET, u1: (x + w) / SHEET, v0: (y + h) / SHEET, v1: y / SHEET });
    px += w;
    shelf = Math.max(shelf, h);
    cell.job = () => {
      if (!cell.job) return;
      cell.job = null;
      fill(ch, cell, { x, y, w, h, left, up });
    };
    if (dots) cell.job(); // nơi dùng cần ngay chỗ đứng của từng hạt
    return cell;
  }

  function fill(ch, cell, { x, y, w, h, left, up }) {
    setFont();
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#fff";
    ctx.clearRect(0, 0, w, h);
    ctx.fillText(ch, left, up);
    const { data } = ctx.getImageData(0, 0, w, h);
    const n = w * h;
    const [outer, inner] = [new Float64Array(n), new Float64Array(n)];
    for (let i = 0; i < n; i++) {
      const a = data[i * 4 + 3] / 255;
      outer[i] = a === 1 ? 0 : a === 0 ? FAR : Math.max(0, 0.5 - a) ** 2;
      inner[i] = a === 1 ? FAR : a === 0 ? 0 : Math.max(0, a - 0.5) ** 2;
    }
    const size = Math.max(w, h);
    const [f, v, z] = [new Float64Array(size), new Uint16Array(size), new Float64Array(size + 1)];
    edt(outer, w, h, f, v, z);
    edt(inner, w, h, f, v, z);
    const out = fine ? new Float32Array(n) : new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt(outer[i]) - Math.sqrt(inner[i]);
      const v = clamp01(SDF_EDGE - d / (SDF_REACH * EM));
      out[i] = fine ? v : Math.round(255 * v);
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RED, fine ? gl.FLOAT : gl.UNSIGNED_BYTE, out);
    if (dots) cell.dots = scatter(out, w, h, fine ? 1 : 255, cell);
  }

  const get = (ch) => {
    if (!cells.has(ch)) cells.set(ch, make(ch));
    const cell = cells.get(ch);
    if (cell.job) later(cell.job);
    return cell;
  };
  return {
    texture,
    get,
    /** Từng chữ cái của một chuỗi kèm chỗ đứng, tính bằng em. */
    shape(text) {
      const glyphs = [];
      let x = 0;
      for (const ch of Array.from(text)) {
        const cell = get(ch);
        if (!cell.blank) glyphs.push({ ch, cell, x });
        x += cell.adv;
      }
      return { glyphs, width: x };
    },
  };
}
