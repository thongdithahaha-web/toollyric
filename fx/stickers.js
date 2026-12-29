// Hình dán vẽ tay bằng canvas: nơ, cherry, mặt mèo, sao phồng, hoa hồng, cành đào, cành mai, đèn lồng...
// Vẽ một lần ra một tấm nền trong suốt rồi đưa lên card, mẫu nào cần hình gì thì gọi tên hình đó.

import { dice, mix, spin } from "./kit.js";

const TURN = Math.PI * 2;
const GOLDEN = 2.39996;

/** Vẽ trong một khung tạm: dời, xoay, phóng. */
function at(c, x, y, rot, size, draw) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(size, size);
  draw();
  c.restore();
}
function shade(c, [x0, y0, r0, x1, y1, r1], stops) {
  const g = r1 === undefined ? c.createLinearGradient(x0, y0, r0, x1) : c.createRadialGradient(x0, y0, r0, x1, y1, r1);
  stops.forEach(([k, color]) => g.addColorStop(k, color));
  return g;
}
const shadow = (c, color, blur, y = 0) => { c.shadowColor = color; c.shadowBlur = blur; c.shadowOffsetY = y; };

/** Một cánh hoa: gốc ở (0, 0), chỉ lên trên, cao 1; `wide` bề ngang, `tip` độ nhọn, `notch` khía ở đầu cánh. */
function petal(c, wide, tip = 0, notch = 0) {
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-wide * 0.9, -0.25, -wide, -mix(0.95, 0.7, tip), -mix(wide * 0.45, 0.02, tip), -1);
  if (notch) c.quadraticCurveTo(-0.05, -1 + 0.02, 0, -1 + notch);
  if (notch) c.quadraticCurveTo(0.05, -1 + 0.02, mix(wide * 0.45, 0.02, tip), -1);
  else c.quadraticCurveTo(0, -mix(1.06, 1.02, tip), mix(wide * 0.45, 0.02, tip), -1);
  c.bezierCurveTo(wide, -mix(0.95, 0.7, tip), wide * 0.9, -0.25, 0, 0);
  c.closePath();
}

function leaf(c, x, y, rot, size, [dark, light] = ["#1c5a1e", "#6dbb45"]) {
  at(c, x, y, rot, size, () => {
    petal(c, 0.34, 0.9);
    c.fillStyle = shade(c, [-0.3, 0, 0.3, 0], [[0, dark], [0.5, light], [0.52, dark], [1, light]]);
    c.fill();
    c.strokeStyle = "rgba(230,255,190,.35)";
    c.lineWidth = 0.02;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -0.92);
    for (let k = 1; k < 6; k++) for (const s of [-1, 1]) { c.moveTo(0, -k * 0.14); c.lineTo(s * 0.18, -k * 0.14 - 0.13); }
    c.stroke();
  });
}

function rose(c, [deep, mid, rim]) {
  for (const a of [0.4, 2.6, 4.6]) leaf(c, Math.cos(a) * 0.38, Math.sin(a) * 0.38, a + Math.PI / 2, 0.6);
  shadow(c, "rgba(40,0,8,.55)", 14, 3);
  for (let i = 0; i < 34; i++) {
    const k = i / 33;
    const a = i * GOLDEN;
    const far = 0.34 * (1 - k) ** 0.75;
    at(c, Math.cos(a) * far * 0.55, Math.sin(a) * far * 0.55, a + Math.PI / 2 + spin(i, 3) * 0.2, mix(0.66, 0.13, k ** 0.8), () => {
      petal(c, mix(0.74, 0.62, k), 0, 0);
      c.fillStyle = shade(c, [0, -0.1, 0, -1.02], [[0, deep], [0.55, mid], [0.9, rim], [1, mid]]);
      c.fill();
    });
  }
  // Lòng hoa cuộn xoáy
  shadow(c, "transparent", 0);
  c.strokeStyle = deep;
  c.lineWidth = 0.022;
  c.beginPath();
  for (let i = 0; i < 60; i++) { const r = 0.012 + i * 0.0019; c.lineTo(Math.cos(i * 0.33) * r, Math.sin(i * 0.33) * r); }
  c.stroke();
}

/** Hoa năm cánh: đào hồng hoặc mai vàng. */
function blossom(c, [heart, body, rim, dust], layers = 1) {
  shadow(c, "rgba(60,10,20,.35)", 7, 2);
  for (let l = 0; l < layers; l++) for (let i = 0; i < 5; i++) at(c, 0, 0, ((i + l * 0.5) / 5) * TURN, 0.94 - l * 0.22, () => {
    petal(c, 0.55, 0, 0.09);
    c.fillStyle = shade(c, [0, 0, 0, 0, 0, 1.05], [[0, heart], [0.35, body], [1, rim]]);
    c.fill();
  });
  shadow(c, "transparent", 0);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TURN + spin(i, 5) * 0.12;
    const r = 0.3 + dice(i, 6) * 0.14;
    c.strokeStyle = heart; c.lineWidth = 0.02;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); c.stroke();
    c.fillStyle = dust;
    c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, 0.045, 0, TURN); c.fill();
  }
}
const DAO = ["#c2185b", "#ff8fb8", "#ffd3e3", "#ffe27a"];
const MAI = ["#e07b00", "#ffd21f", "#fff07a", "#c43c00"];

/** Cành hoa chìa từ góc trên trái xuống. */
function branch(c, tones, seed) {
  const spots = [];
  const grow = (x, y, a, long, wide, depth) => {
    let [px, py] = [x, y];
    for (let i = 0; i < 7; i++) {
      a += spin(seed, depth, i, Math.round(long * 90)) * 0.32;
      const [nx, ny] = [px + Math.cos(a) * long / 7, py + Math.sin(a) * long / 7];
      c.strokeStyle = shade(c, [px, py - wide, nx, ny + wide], [[0, "#7a4a34"], [1, "#2c1710"]]);
      c.lineWidth = wide * (1 - i * 0.1);
      c.lineCap = "round";
      c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke();
      [px, py] = [nx, ny];
      if (depth) spots.push([px + spin(seed, i, depth, 1) * 0.05, py + spin(seed, i, depth, 2) * 0.05]);
      if (depth < 3 && i > 0 && dice(seed, depth, i, 9) < 0.62) grow(px, py, a + (i % 2 ? 0.75 : -0.7), long * mix(0.42, 0.62, dice(seed, i, 4)), wide * 0.55, depth + 1);
    }
  };
  shadow(c, "rgba(0,0,0,.4)", 8, 3);
  grow(-1.02, -0.86, 0.42, 1.75, 0.075, 0);
  // Hoa thưa ra cho thấy cành, không dồn thành cục.
  const list = [];
  for (const [i, [x, y]] of spots.entries()) if (Math.abs(x) < 0.88 && Math.abs(y) < 0.88 && list.every(([p, q]) => Math.hypot(p - x, q - y) > 0.105)) list.push([x, y, i]);
  for (const [x, y, i] of list) if (dice(seed, i, 13) < 0.3) leaf(c, x, y, dice(seed, i, 14) * TURN, 0.12, ["#3f7d1f", "#a5d65a"]);
  for (const [x, y, i] of list) {
    if (dice(seed, i, 15) < 0.28) { c.fillStyle = tones[1]; c.beginPath(); c.arc(x, y, 0.026, 0, TURN); c.fill(); continue; }
    at(c, x, y, dice(seed, i, 16) * TURN, mix(0.075, 0.135, dice(seed, i, 17)), () => blossom(c, tones));
  }
}

/** Đèn lồng Hội An: thân trắng xám để nhuộm màu gì cũng được, nan tre và chụp gỗ vẽ riêng. */
function lantern(c) {
  const body = () => { c.beginPath(); c.moveTo(-0.3, -0.62); c.bezierCurveTo(-1.02, -0.52, -1.02, 0.42, -0.26, 0.62); c.lineTo(0.26, 0.62); c.bezierCurveTo(1.02, 0.42, 1.02, -0.52, 0.3, -0.62); c.closePath(); };
  body();
  c.fillStyle = shade(c, [0, 0.02, 0.05, 0, 0, 0.9], [[0, "#ffffff"], [0.42, "#e9e9e9"], [0.8, "#9a9a9a"], [1, "#5b5b5b"]]);
  c.fill();
  c.save();
  body();
  c.clip();
  for (const x of [-0.92, -0.62, -0.3, 0, 0.3, 0.62, 0.92]) {
    c.strokeStyle = "rgba(40,20,20,.3)"; c.lineWidth = 0.017;
    c.beginPath(); c.moveTo(x * 0.3, -0.64); c.bezierCurveTo(x * 1.08, -0.4, x * 1.08, 0.36, x * 0.28, 0.64); c.stroke();
    c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 0.012;
    c.beginPath(); c.moveTo(x * 0.3 + 0.017, -0.64); c.bezierCurveTo(x * 1.08 + 0.017, -0.4, x * 1.08 + 0.017, 0.36, x * 0.28 + 0.017, 0.64); c.stroke();
  }
  c.restore();
}
function trim(c) {
  const gold = (x0, x1) => shade(c, [x0, 0, x1, 0], [[0, "#6d3c08"], [0.3, "#ffd873"], [0.55, "#d9942a"], [1, "#5a2f05"]]);
  for (const [y, w, h] of [[-0.7, 0.32, 0.1], [0.6, 0.28, 0.09]]) { c.fillStyle = gold(-w, w); c.beginPath(); c.roundRect(-w, y, w * 2, h, 0.03); c.fill(); }
  c.strokeStyle = "#d9b26a"; c.lineWidth = 0.02;
  c.beginPath(); c.moveTo(0, -0.7); c.lineTo(0, -1); c.stroke();
  c.beginPath(); c.moveTo(0, 0.68); c.lineTo(0, 0.76); c.stroke();
  c.fillStyle = "#ffcf5a"; c.beginPath(); c.arc(0, 0.77, 0.035, 0, TURN); c.fill();
  for (let i = -6; i <= 6; i++) { c.strokeStyle = i % 2 ? "#e2231a" : "#ff6a3c"; c.lineWidth = 0.013; c.beginPath(); c.moveTo(i * 0.005, 0.79); c.quadraticCurveTo(i * 0.012, 0.9, i * 0.014, 0.99); c.stroke(); }
}

// ── Đồ dễ thương: viền trắng quanh hình như miếng dán cắt sẵn ──

/** Tô một hình rồi viền; `edge` là viền giấy trắng của miếng dán. */
function part(c, path, fill, { line = "#5a1230", wide = 0.045, edge = 0 } = {}) {
  c.beginPath(); path();
  c.lineJoin = c.lineCap = "round";
  if (edge) { shadow(c, "rgba(40,10,40,.35)", 9, 3); c.strokeStyle = "#fff"; c.lineWidth = edge; c.stroke(); shadow(c, "transparent", 0); }
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (wide) { c.strokeStyle = line; c.lineWidth = wide; c.stroke(); }
}
const oval = (c, x, y, rx, ry = rx, rot = 0) => () => { c.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); c.ellipse(x, y, rx, ry, rot, 0, TURN); };
function heartPath(c, k = 0.8, wob = 0) {
  c.moveTo(0, 0.78 * k);
  c.bezierCurveTo(-0.5 * k, 0.42 * k, (-1.16 + wob) * k, 0.02 * k, -0.95 * k, -0.46 * k);
  c.bezierCurveTo(-0.76 * k, -0.9 * k, -0.2 * k, -0.86 * k, wob * k, -0.4 * k);
  c.bezierCurveTo(0.2 * k, -0.86 * k, 0.76 * k, -0.9 * k, 0.95 * k, -0.46 * k);
  c.bezierCurveTo((1.16 - wob) * k, 0.02 * k, 0.5 * k, 0.42 * k, 0, 0.78 * k);
}
function starPath(c, k = 0.86) {
  // Năm cánh tròn đầu: đi qua trung điểm các cạnh, đỉnh làm điểm kéo cong.
  const pts = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i / 10) * TURN, r = i % 2 ? 0.52 * k : 1.08 * k; return [Math.cos(a) * r, Math.sin(a) * r + 0.05]; });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  c.moveTo(...mid(pts[9], pts[0]));
  pts.forEach((p, i) => c.quadraticCurveTo(...p, ...mid(p, pts[(i + 1) % 10])));
}
/** Hình phồng bóng như kẹo. */
function puffy(c, path, deep, bright) {
  part(c, () => path(c), null, { wide: 0, edge: 0.2 });
  c.beginPath(); path(c);
  c.fillStyle = shade(c, [-0.25, -0.35, 0.05, 0, 0, 1.05], [[0, bright], [0.42, deep], [0.8, deep], [1, bright]]);
  c.fill();
  c.save(); c.beginPath(); path(c); c.clip();
  c.fillStyle = "rgba(255,255,255,.9)"; at(c, -0.4, -0.38, -0.7, 1, () => { c.beginPath(); c.ellipse(0, 0, 0.2, 0.1, 0, 0, TURN); c.fill(); });
  c.fillStyle = "rgba(255,255,255,.75)"; c.beginPath(); c.arc(-0.14, -0.5, 0.05, 0, TURN); c.fill();
  c.restore();
}
function bow(c) {
  const [deep, mid, pale] = ["#e0357c", "#ff7fb2", "#ffc4dc"];
  const tone = shade(c, [0, -0.5, 0, 0.7], [[0, pale], [0.5, mid], [1, deep]]);
  const loop = (d) => () => { c.moveTo(0, 0); c.bezierCurveTo(d * 0.3, -0.62, d * 0.98, -0.72, d * 0.92, -0.12); c.bezierCurveTo(d * 0.9, 0.36, d * 0.34, 0.3, 0, 0); };
  const tail = (d) => () => { c.moveTo(0, 0); c.bezierCurveTo(d * 0.12, 0.34, d * 0.2, 0.6, d * 0.32, 0.92); c.lineTo(d * 0.44, 0.7); c.lineTo(d * 0.68, 0.74); c.bezierCurveTo(d * 0.5, 0.46, d * 0.3, 0.2, 0, 0); };
  for (const p of [tail(-1), tail(1), loop(-1), loop(1), oval(c, 0, 0, 0.18, 0.2)]) part(c, p, null, { wide: 0, edge: 0.2 });
  for (const p of [tail(-1), tail(1), loop(-1), loop(1)]) part(c, p, tone, { line: "#a81755", wide: 0.035 });
  c.strokeStyle = "rgba(168,23,85,.55)"; c.lineWidth = 0.03;
  for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 0.14, -0.04); c.quadraticCurveTo(d * 0.4, -0.2, d * 0.56, -0.24); c.moveTo(d * 0.14, 0.03); c.quadraticCurveTo(d * 0.36, 0.04, d * 0.5, 0); c.stroke(); }
  part(c, oval(c, 0, 0, 0.17, 0.2), shade(c, [-0.05, -0.08, 0, 0, 0, 0.22], [[0, pale], [1, deep]]), { line: "#a81755", wide: 0.035 });
}
function cherry(c) {
  const stem = (x) => () => { c.moveTo(x, 0.12); c.quadraticCurveTo(x * 0.4, -0.5, 0.12, -0.82); };
  for (const x of [-0.42, 0.42]) { part(c, stem(x), null, { line: "#fff", wide: 0.22 }); part(c, oval(c, x, 0.42, 0.4), null, { wide: 0, edge: 0.2 }); }
  for (const x of [-0.42, 0.42]) part(c, stem(x), null, { line: "#3d8b2f", wide: 0.07 });
  leaf(c, 0.12, -0.78, 1.9, 0.62, ["#2f8f2a", "#9bdc62"]);
  for (const x of [-0.42, 0.42]) {
    part(c, oval(c, x, 0.42, 0.38), shade(c, [x - 0.12, 0.28, 0.02, x, 0.42, 0.42], [[0, "#ff7d8e"], [0.45, "#f0163c"], [1, "#94001f"]]), { line: "#7a0019", wide: 0.03 });
    c.fillStyle = "rgba(255,255,255,.92)"; c.beginPath(); c.ellipse(x - 0.14, 0.26, 0.09, 0.055, -0.6, 0, TURN); c.fill();
  }
}
/** Mặt thú tròn: mèo tai nhọn, gấu tai tròn. */
function face(c, ears, fur, inner, more) {
  const head = oval(c, 0, 0.12, 0.8, 0.66);
  part(c, () => { head(); ears(); }, null, { wide: 0, edge: 0.22 });
  part(c, ears, fur); more?.();
  part(c, head, fur);
  c.save(); c.beginPath(); c.ellipse(0, 0.12, 0.78, 0.64, 0, 0, TURN); c.clip(); c.fillStyle = fur; c.fillRect(-0.7, -0.45, 1.4, 0.3); c.restore();
  c.fillStyle = "#33131f";
  for (const x of [-0.32, 0.32]) { c.beginPath(); c.ellipse(x, 0.1, 0.075, 0.1, 0, 0, TURN); c.fill(); }
  c.fillStyle = "#fff"; for (const x of [-0.345, 0.295]) { c.beginPath(); c.arc(x, 0.06, 0.03, 0, TURN); c.fill(); }
  c.fillStyle = "rgba(255,110,150,.55)"; for (const x of [-0.54, 0.54]) { c.beginPath(); c.ellipse(x, 0.3, 0.13, 0.08, 0, 0, TURN); c.fill(); }
  c.fillStyle = inner; c.beginPath(); c.ellipse(0, 0.26, 0.07, 0.05, 0, 0, TURN); c.fill();
  c.strokeStyle = "#33131f"; c.lineWidth = 0.035; c.beginPath(); c.arc(-0.085, 0.32, 0.085, 0.1, Math.PI * 0.95); c.moveTo(0.17, 0.33); c.arc(0.085, 0.32, 0.085, 0.05, Math.PI * 0.9); c.stroke();
}
function kitty(c) {
  const ear = (d) => { c.moveTo(d * 0.7, -0.05); c.quadraticCurveTo(d * 0.82, -0.66, d * 0.68, -0.8); c.quadraticCurveTo(d * 0.46, -0.72, d * 0.2, -0.46); };
  face(c, () => { ear(-1); ear(1); }, "#fffaf4", "#ff7fa6", () => { c.fillStyle = "#ffb6cb"; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * 0.62, -0.3); c.quadraticCurveTo(d * 0.71, -0.58, d * 0.64, -0.66); c.quadraticCurveTo(d * 0.5, -0.6, d * 0.38, -0.44); c.fill(); } });
  c.strokeStyle = "rgba(51,19,31,.6)"; c.lineWidth = 0.022;
  for (const d of [-1, 1]) for (const y of [0.2, 0.32]) { c.beginPath(); c.moveTo(d * 0.6, y); c.lineTo(d * 0.92, y + (y - 0.24) * 0.6); c.stroke(); }
  at(c, 0.5, -0.5, 0.35, 0.42, () => bow(c));
}
function bear(c) {
  face(c, () => { for (const d of [-1, 1]) oval(c, d * 0.58, -0.4, 0.26)(); }, "#c98a55", "#4a2413", () => { c.fillStyle = "#f2c79b"; for (const d of [-1, 1]) { c.beginPath(); c.arc(d * 0.58, -0.4, 0.14, 0, TURN); c.fill(); } });
}
function daisy(c) {
  const ring = () => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TURN; oval(c, Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.33, 0.21, a)(); } };
  part(c, ring, null, { wide: 0, edge: 0.18 });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TURN; part(c, oval(c, Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.33, 0.21, a), "#ffffff", { line: "#c9b7d9", wide: 0.025 }); }
  part(c, oval(c, 0, 0, 0.27), shade(c, [-0.08, -0.08, 0, 0, 0, 0.3], [[0, "#fff08a"], [1, "#ffb300"]]), { line: "#d98800", wide: 0.025 });
}
function smile(c) {
  part(c, oval(c, 0, 0, 0.82), shade(c, [-0.25, -0.3, 0.05, 0, 0, 0.95], [[0, "#fff59a"], [0.6, "#ffd91f"], [1, "#ffab00"]]), { line: "#3a2300", wide: 0.05, edge: 0.24 });
  c.fillStyle = "#3a2300"; for (const x of [-0.26, 0.26]) { c.beginPath(); c.ellipse(x, -0.18, 0.08, 0.16, 0, 0, TURN); c.fill(); }
  c.strokeStyle = "#3a2300"; c.lineWidth = 0.07; c.beginPath(); c.arc(0, 0.02, 0.48, 0.25, Math.PI - 0.25); c.stroke();
}
function plane(c) {
  shadow(c, "rgba(20,20,60,.35)", 12, 6);
  c.fillStyle = "#dfe6f5"; c.beginPath(); c.moveTo(0.95, -0.62); c.lineTo(-0.28, 0.2); c.lineTo(-0.12, 0.72); c.closePath(); c.fill();
  shadow(c, "transparent", 0);
  c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(0.95, -0.62); c.lineTo(-0.95, -0.12); c.lineTo(-0.28, 0.2); c.closePath(); c.fill();
  c.fillStyle = "#f2f5fd"; c.beginPath(); c.moveTo(0.95, -0.62); c.lineTo(0.02, 0.34); c.lineTo(0.5, 0.58); c.closePath(); c.fill();
  c.fillStyle = "#aab6d2"; c.beginPath(); c.moveTo(-0.12, 0.72); c.lineTo(0.02, 0.34); c.lineTo(0.16, 0.42); c.closePath(); c.fill();
}
/** Bút bi: ngòi ở góc dưới trái (-0.88, 0.88). */
function pen(c) {
  at(c, -0.88, 0.88, Math.PI / 4, 1, () => {
    shadow(c, "rgba(20,10,40,.35)", 10, 6);
    const tube = (color) => shade(c, [-0.13, 0, 0.13, 0], color);
    c.fillStyle = tube([[0, "#a9a9b4"], [0.35, "#ffffff"], [1, "#77778a"]]); c.beginPath(); c.moveTo(-0.012, 0); c.lineTo(0.012, 0); c.lineTo(0.09, -0.34); c.lineTo(-0.09, -0.34); c.closePath(); c.fill();
    c.fillStyle = tube([[0, "#cfe0ff"], [0.3, "#ffffff"], [0.7, "#9ab8f5"], [1, "#5d82d8"]]); c.fillRect(-0.1, -1.62, 0.2, 1.3);
    c.fillStyle = "rgba(76,38,170,.8)"; c.fillRect(-0.03, -1.5, 0.06, 1.16);
    c.fillStyle = tube([[0, "#3a1fa0"], [0.35, "#8a6bff"], [1, "#2a1280"]]); c.fillRect(-0.12, -2.3, 0.24, 0.8);
    c.fillStyle = "#c9c9d6"; c.fillRect(0.1, -2.2, 0.045, 0.6);
  });
}
function clip(c) {
  const wire = () => { c.moveTo(0.16, -0.36); c.lineTo(0.16, 0.42); c.arc(0, 0.42, 0.16, 0, Math.PI); c.lineTo(-0.16, -0.6); c.arc(0.07, -0.6, 0.23, Math.PI, 0); c.lineTo(0.3, 0.52); c.arc(0, 0.52, 0.3, 0, Math.PI); c.lineTo(-0.3, -0.3); };
  shadow(c, "rgba(0,0,0,.4)", 6, 3);
  part(c, wire, null, { line: "#e0447f", wide: 0.075 }); shadow(c, "transparent", 0);
  part(c, wire, null, { line: "#ff9cc2", wide: 0.028 });
}
/** Nét bút run tay, mỗi `paths` một lần nhấc bút. */
function scrawl(c, ...paths) {
  c.strokeStyle = "#fff"; c.lineWidth = 0.075; c.lineCap = c.lineJoin = "round";
  for (const p of paths) { c.beginPath(); p(); c.stroke(); }
}

/** Cánh bướm bên phải, gốc ở mép trái; tô trắng để mẫu nhuộm màu. */
function wing(c) {
  const fore = () => { c.moveTo(-0.96, 0.02); c.bezierCurveTo(-0.75, -0.55, 0.05, -1.02, 0.78, -0.93); c.bezierCurveTo(1.04, -0.88, 0.9, -0.42, 0.55, -0.1); c.bezierCurveTo(0.3, 0.1, -0.4, 0.16, -0.96, 0.06); };
  const hind = () => { c.moveTo(-0.96, 0.06); c.bezierCurveTo(-0.5, 0.0, 0.2, 0.0, 0.42, 0.22); c.bezierCurveTo(0.66, 0.5, 0.36, 0.82, 0.1, 0.8); c.bezierCurveTo(0.02, 0.98, -0.2, 0.98, -0.22, 0.78); c.bezierCurveTo(-0.62, 0.68, -0.86, 0.34, -0.96, 0.1); };
  for (const [path, x, y] of [[hind, 0.15, 0.4], [fore, 0.3, -0.45]]) {
    part(c, path, shade(c, [-0.9, 0.05, 0.05, x - 0.3, y * 0.6, 1.25], [[0, "#ffffff"], [0.4, "#e8e8e8"], [0.78, "#8c8c8c"], [1, "#2a2a2a"]]), { line: "#161616", wide: 0.05 });
    c.save(); c.beginPath(); path(); c.clip();
    c.strokeStyle = "rgba(20,20,20,.55)"; c.lineWidth = 0.022;
    for (let k = -4; k <= 6; k++) { c.beginPath(); c.moveTo(-0.96, 0.05); c.quadraticCurveTo(-0.3 + k * 0.03, k * 0.1 - 0.12, 0.95, k * 0.3 - 0.22); c.stroke(); }
    c.fillStyle = "rgba(255,255,255,.95)";
    for (let k = 0; k < 7; k++) { const a = path === fore ? [0.86 - k * 0.06 - (k > 3 ? (k - 3) * 0.05 : 0), -0.84 + k * 0.115] : [0.47 - Math.abs(k - 2) * 0.05 - Math.max(0, k - 3) * 0.12, 0.3 + k * 0.095]; c.beginPath(); c.arc(...a, 0.034, 0, TURN); c.fill(); }
    c.restore();
  }
}
/** Mèo cam làm DJ: đầu, thân áo trùm, tay, tai nghe (trắng để nhuộm màu), kính đen. */
function djHead(c) {
  const [fur, dark, ink] = ["#ffa94d", "#e8762b", "#4a2310"];
  const ear = (d) => () => { c.moveTo(d * 0.74, -0.02); c.quadraticCurveTo(d * 0.86, -0.7, d * 0.7, -0.86); c.quadraticCurveTo(d * 0.46, -0.78, d * 0.16, -0.46); };
  for (const d of [-1, 1]) {
    part(c, ear(d), fur, { line: ink, wide: 0.05 });
    c.fillStyle = "#ff9db0"; c.beginPath(); c.moveTo(d * 0.62, -0.3); c.quadraticCurveTo(d * 0.72, -0.62, d * 0.65, -0.7); c.quadraticCurveTo(d * 0.5, -0.63, d * 0.36, -0.46); c.fill();
  }
  part(c, oval(c, 0, 0.14, 0.86, 0.68), fur, { line: ink, wide: 0.05 });
  c.save(); c.beginPath(); c.ellipse(0, 0.14, 0.835, 0.655, 0, 0, TURN); c.clip();
  c.fillStyle = fur; c.fillRect(-0.66, -0.52, 1.32, 0.3);
  c.fillStyle = dark; for (const [x, w, h] of [[0, 0.075, 0.4], [-0.2, 0.06, 0.28], [0.2, 0.06, 0.28]]) { c.beginPath(); c.ellipse(x, -0.52, w, h, 0, 0, TURN); c.fill(); }
  for (const d of [-1, 1]) for (const y of [0.2, 0.38]) { c.beginPath(); c.ellipse(d * 0.88, y, 0.2, 0.045, d * 0.15, 0, TURN); c.fill(); }
  c.fillStyle = "#fff6ea"; for (const d of [-1, 1]) { c.beginPath(); c.ellipse(d * 0.16, 0.44, 0.24, 0.2, 0, 0, TURN); c.fill(); }
  c.beginPath(); c.ellipse(0, 0.68, 0.3, 0.14, 0, 0, TURN); c.fill();
  c.restore();
  for (const d of [-1, 1]) {
    c.fillStyle = ink; c.beginPath(); c.ellipse(d * 0.37, 0.1, 0.145, 0.175, 0, 0, TURN); c.fill();
    c.fillStyle = "#7ddc6b"; c.beginPath(); c.ellipse(d * 0.37, 0.13, 0.115, 0.13, 0, 0, TURN); c.fill();
    c.fillStyle = "#1a0d08"; c.beginPath(); c.ellipse(d * 0.36, 0.11, 0.085, 0.125, 0, 0, TURN); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(d * 0.37 - 0.045, 0.045, 0.045, 0, TURN); c.fill(); c.beginPath(); c.arc(d * 0.37 + 0.05, 0.17, 0.02, 0, TURN); c.fill();
    c.fillStyle = "rgba(255,90,110,.45)"; c.beginPath(); c.ellipse(d * 0.58, 0.36, 0.12, 0.07, 0, 0, TURN); c.fill();
    c.strokeStyle = "rgba(74,35,16,.7)"; c.lineWidth = 0.022; for (const y of [0.36, 0.46]) { c.beginPath(); c.moveTo(d * 0.48, y); c.quadraticCurveTo(d * 0.8, y - 0.03, d * 1.0, y + (y - 0.42) * 1.2); c.stroke(); }
  }
  c.fillStyle = "#e4566f"; c.beginPath(); c.moveTo(-0.075, 0.3); c.quadraticCurveTo(0, 0.27, 0.075, 0.3); c.quadraticCurveTo(0.04, 0.38, 0, 0.385); c.quadraticCurveTo(-0.04, 0.38, -0.075, 0.3); c.fill();
  c.fillStyle = "#8c2436"; c.beginPath(); c.moveTo(-0.13, 0.46); c.quadraticCurveTo(0, 0.5, 0.13, 0.46); c.quadraticCurveTo(0.1, 0.66, 0, 0.66); c.quadraticCurveTo(-0.1, 0.66, -0.13, 0.46); c.fill();
  c.fillStyle = "#ff8fa3"; c.beginPath(); c.ellipse(0, 0.6, 0.075, 0.05, 0, 0, TURN); c.fill();
  c.strokeStyle = ink; c.lineWidth = 0.034; c.beginPath(); c.moveTo(0, 0.38); c.lineTo(0, 0.44); c.moveTo(-0.24, 0.42); c.quadraticCurveTo(-0.12, 0.52, 0, 0.44); c.quadraticCurveTo(0.12, 0.52, 0.24, 0.42); c.stroke();
}
function djBody(c) {
  const torso = () => { c.moveTo(-0.98, 1.0); c.bezierCurveTo(-0.96, 0.3, -0.8, -0.32, -0.36, -0.5); c.lineTo(0.36, -0.5); c.bezierCurveTo(0.8, -0.32, 0.96, 0.3, 0.98, 1.0); };
  part(c, torso, shade(c, [0, -0.5, 0, 1], [[0, "#ffffff"], [1, "#b9b9c4"]]), { line: "#33202a", wide: 0.045 });
  part(c, () => { c.ellipse(0, -0.42, 0.6, 0.26, 0, 0, TURN); }, "#dcdce4", { line: "#33202a", wide: 0.045 });
  part(c, () => { c.ellipse(0, -0.46, 0.4, 0.14, 0, 0, TURN); }, "#7d7d8c", { line: "#33202a", wide: 0.03 });
  for (const d of [-1, 1]) { c.strokeStyle = "#ffffff"; c.lineWidth = 0.05; c.beginPath(); c.moveTo(d * 0.18, -0.2); c.quadraticCurveTo(d * 0.24, 0.05, d * 0.18, 0.24); c.stroke(); c.strokeStyle = "rgba(51,32,42,.35)"; c.lineWidth = 0.025; c.beginPath(); c.moveTo(d * 0.62, 0.2); c.quadraticCurveTo(d * 0.56, 0.6, d * 0.62, 1); c.stroke(); }
  part(c, () => heartPath(c, 0.2), "#55566a", { wide: 0 });
}
function djPaw(c) {
  const ink = "#4a2310";
  part(c, () => { c.roundRect(-0.34, -1.0, 0.68, 1.86, 0.34); }, "#ffa94d", { line: ink, wide: 0.055 });
  c.fillStyle = "#e8762b"; for (const y of [-0.62, -0.36, -0.1]) { c.beginPath(); c.ellipse(-0.3, y, 0.2, 0.05, 0.1, 0, TURN); c.ellipse(0.3, y, 0.2, 0.05, -0.1, 0, TURN); c.fill(); }
  part(c, oval(c, 0, 0.6, 0.42, 0.34), "#fff6ea", { line: ink, wide: 0.055 });
  c.strokeStyle = ink; c.lineWidth = 0.045; for (const x of [-0.14, 0.14]) { c.beginPath(); c.moveTo(x, 0.92); c.lineTo(x * 0.9, 0.72); c.stroke(); }
}
function cans(c) {
  const ink = "#241820";
  part(c, () => { c.arc(0, 0.1, 0.9, Math.PI * 1.04, Math.PI * 1.96); }, null, { line: ink, wide: 0.24 });
  part(c, () => { c.arc(0, 0.1, 0.9, Math.PI * 1.04, Math.PI * 1.96); }, null, { line: "#f4f4f8", wide: 0.15 });
  for (const d of [-1, 1]) {
    part(c, () => c.roundRect(d * 0.86 - 0.15, -0.14, 0.3, 0.56, 0.13), shade(c, [d * 0.86 - 0.15, 0, d * 0.86 + 0.15, 0], [[0, "#ffffff"], [1, "#b4b4c2"]]), { line: ink, wide: 0.05 });
    part(c, () => c.roundRect(d * 0.86 - 0.05, 0.0, 0.1, 0.28, 0.05), "#ffffff", { line: ink, wide: 0.03 });
  }
}
function shades(c) {
  c.fillStyle = "#0b0b10"; c.beginPath(); c.moveTo(-0.96, -0.3); c.lineTo(0.96, -0.3); c.lineTo(0.96, -0.12); c.lineTo(0.82, -0.12); c.quadraticCurveTo(0.8, 0.3, 0.46, 0.3); c.quadraticCurveTo(0.12, 0.3, 0.1, -0.1); c.lineTo(-0.1, -0.1); c.quadraticCurveTo(-0.12, 0.3, -0.46, 0.3); c.quadraticCurveTo(-0.8, 0.3, -0.82, -0.12); c.lineTo(-0.96, -0.12); c.closePath(); c.fill();
  c.fillStyle = "rgba(255,255,255,.85)"; for (const x of [-0.62, 0.3]) { c.beginPath(); c.moveTo(x, -0.12); c.lineTo(x + 0.13, -0.12); c.lineTo(x + 0.03, 0.12); c.lineTo(x - 0.08, 0.12); c.fill(); c.beginPath(); c.moveTo(x + 0.18, -0.12); c.lineTo(x + 0.23, -0.12); c.lineTo(x + 0.13, 0.12); c.lineTo(x + 0.08, 0.12); c.fill(); }
}

const ART = {
  wing, djHead, djBody, djPaw, cans, shades,
  rose: (c) => rose(c, ["#6d0017", "#d40f36", "#ff6680"]),
  pink: (c) => rose(c, ["#a8205c", "#f5629c", "#ffc2da"]),
  lantern, trim, bow, cherry, kitty, bear, daisy, smile, plane, pen, clip,
  dao: (c) => blossom(c, DAO, 2),
  mai: (c) => blossom(c, MAI),
  daoBranch: (c) => branch(c, DAO, 4),
  maiBranch: (c) => branch(c, MAI, 11),
  petal: (c) => at(c, 0, 0.8, 0, 1.6, () => { petal(c, 0.5, 0, 0.12); c.fillStyle = shade(c, [0, 0, 0, -1], [[0, "#ff7fae"], [1, "#ffe0eb"]]); c.fill(); }),
  puff: (c) => puffy(c, heartPath, "#ff3d7f", "#ffb3cf"),
  star: (c) => puffy(c, starPath, "#ffb400", "#fff0a0"),
  spark: (c) => { c.beginPath(); for (let i = 0; i < 4; i++) { const a = (i / 4) * TURN; c.lineTo(Math.cos(a) * 0.96, Math.sin(a) * 0.96); c.quadraticCurveTo(0, 0, Math.cos(a + TURN / 4) * 0.96, Math.sin(a + TURN / 4) * 0.96); } c.fillStyle = "#fff"; c.fill(); },
  // Hình vẽ nguệch ngoạc một màu trắng, dán lên mới nhuộm màu mực
  inkHeart: (c) => scrawl(c, () => { heartPath(c, 0.74); }, () => { heartPath(c, 0.70, 0.05); }),
  inkStar: (c) => scrawl(c, () => { for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * TURN * 0.4 + spin(i, 4) * 0.05; c.lineTo(Math.cos(a) * 0.8, Math.sin(a) * 0.8); } }),
  inkSwirl: (c) => scrawl(c, () => { for (let i = 0; i < 90; i++) { const a = i * 0.24, r = 0.06 + i * 0.0078; c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.92); } }),
  inkSad: (c) => scrawl(c, () => { c.arc(0, 0, 0.74, 0.1, TURN + 0.25); }, () => { c.arc(0, 0.46, 0.3, Math.PI * 1.15, Math.PI * 1.85); }, () => { c.moveTo(-0.34, -0.24); c.lineTo(-0.2, -0.16); c.moveTo(0.34, -0.24); c.lineTo(0.2, -0.16); }, () => { c.moveTo(0.3, 0.02); c.quadraticCurveTo(0.42, 0.22, 0.3, 0.24); c.quadraticCurveTo(0.18, 0.22, 0.3, 0.02); }),
  inkFlower: (c) => scrawl(c, () => { for (let i = 0; i <= 60; i++) { const a = (i / 60) * TURN, r = 0.5 + 0.26 * Math.cos(a * 5); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }, () => { c.arc(0, 0, 0.17, 0, TURN * 1.1); }),
  inkCloud: (c) => scrawl(c, () => { c.arc(-0.45, 0.1, 0.28, Math.PI * 0.5, Math.PI * 1.45); c.arc(-0.08, -0.16, 0.38, Math.PI * 1.1, Math.PI * 1.85); c.arc(0.42, 0.06, 0.32, Math.PI * 1.4, Math.PI * 2.5); c.lineTo(-0.45, 0.38); }, () => { for (const x of [-0.35, 0, 0.35]) { c.moveTo(x, 0.52); c.lineTo(x - 0.08, 0.78); } }),
  inkRing: (c) => scrawl(c, () => { for (let i = 0; i < 70; i++) { const a = -1.9 + i * 0.105; c.lineTo(Math.cos(a) * (0.86 + 0.0011 * i), Math.sin(a) * (0.78 - 0.0013 * i) + 0.03 * Math.sin(a * 2)); } }),
  inkTick: (c) => scrawl(c, () => { c.moveTo(-0.62, 0.08); c.lineTo(-0.2, 0.6); c.quadraticCurveTo(0.1, -0.2, 0.75, -0.72); }),
};
const BIG = { daoBranch: 2, maiBranch: 2, djHead: 2, djBody: 2 }; // hình phủ nhiều chỗ thì vẽ to hơn
const CELL = 320;
const sheets = new WeakMap(); // tấm nào vẽ rồi thì đổi màu, sửa lời vẫn dùng lại

/** @returns {{ tex: WebGLTexture, cells: Record<string, number[]> }} tấm hình dán gồm đúng các hình đã gọi tên */
export function createStickers(gpu, names) {
  if (!sheets.has(gpu)) sheets.set(gpu, new Map());
  const kept = sheets.get(gpu), key = [...names].join();
  if (!kept.has(key)) kept.set(key, drawSheet(gpu, names));
  return kept.get(key);
}
function drawSheet(gpu, names) {
  const spots = [];
  let [x, y, shelf] = [0, 0, 0];
  for (const name of [...names].sort((a, b) => (BIG[b] ?? 1) - (BIG[a] ?? 1))) {
    const size = CELL * (BIG[name] ?? 1);
    if (x + size > CELL * 4) [x, y, shelf] = [0, y + shelf, 0];
    spots.push({ name, x, y, size });
    x += size;
    shelf = Math.max(shelf, size);
  }
  const canvas = document.createElement("canvas");
  canvas.width = CELL * 4;
  canvas.height = y + shelf;
  const c = canvas.getContext("2d");
  const cells = {};
  for (const { name, x: left, y: top, size } of spots) {
    c.save();
    c.beginPath(); c.rect(left, top, size, size); c.clip();
    c.translate(left + size / 2, top + size / 2);
    c.scale(size / 2.08, size / 2.08); // chừa mép cho khỏi lem sang hình bên
    ART[name](c);
    c.restore();
    cells[name] = [left / canvas.width, (top + size) / canvas.height, (left + size) / canvas.width, top / canvas.height];
  }
  return { ...gpu.image(canvas, { clear: true }), cells, canvas };
}
