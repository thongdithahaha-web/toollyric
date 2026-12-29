// 7 chế độ chuyển động Cube 3D thuần Canvas 2D — phụ thuộc hoàn toàn vào t & kick để xem trước và xuất MP4 khớp 100%.

import { typedChars } from "./lyrics.js";

export const MOTION_MODES = [
  { id: "gimbal", label: "Gimbal cổ điển" },
  { id: "rgb-room", label: "RGB Neon Room (Phòng 3D)" },
  { id: "cube-flip", label: "Cube Flip (Lật khối 90°)" },
  { id: "prism", label: "Prism Carousel (Lăng trụ 4 mặt)" },
  { id: "wire-cage", label: "Wireframe Cube Cage (Lồng 3D)" },
  { id: "dice-roll", label: "Dice Roll (Xúc xắc đổi trục)" },
  { id: "tunnel", label: "3D Cube Tunnel (Đường hầm BPM)" },
  { id: "drum", label: "3D Drum Roll (Trống cuộn 3D)" },
];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutBack = (x) => {
  const u = clamp01(x);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * (u - 1) ** 3 + c1 * (u - 1) ** 2;
};

function rotXYZ(x, y, z, rx, ry, rz) {
  const cz = Math.cos(rz), sz = Math.sin(rz);
  let x1 = x * cz - y * sz;
  let y1 = x * sz + y * cz;
  let z1 = z;

  const cy = Math.cos(ry), sy = Math.sin(ry);
  const x2 = x1 * cy + z1 * sy;
  const y2 = y1;
  const z2 = -x1 * sy + z1 * cy;

  const cx = Math.cos(rx), sx = Math.sin(rx);
  return {
    x: x2,
    y: y2 * cx - z2 * sx,
    z: y2 * sx + z2 * cx,
  };
}

function project(p, cx, cy, focal) {
  const denom = Math.max(80, focal + p.z);
  const s = focal / denom;
  return { x: cx + p.x * s, y: cy + p.y * s, z: p.z, s };
}

function lerp3(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

/** Vẽ 1 tam giác texture từ srcCanvas lên dstCtx, mở rộng clip 0.75px tránh rãnh ghép. */
function drawTexturedTri(ctx, src, sx0, sy0, sx1, sy1, sx2, sy2, dx0, dy0, dx1, dy1, dx2, dy2) {
  const denom = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
  if (Math.abs(denom) < 1e-4) return;
  const area2 = Math.abs((dx1 - dx0) * (dy2 - dy0) - (dx2 - dx0) * (dy1 - dy0));
  if (area2 < 2) return;

  const mx = (dx0 + dx1 + dx2) / 3;
  const my = (dy0 + dy1 + dy2) / 3;
  const pad = (x, y) => {
    const vx = x - mx;
    const vy = y - my;
    const len = Math.hypot(vx, vy) || 1;
    return [x + (vx / len) * 0.75, y + (vy / len) * 0.75];
  };
  const [p0x, p0y] = pad(dx0, dy0);
  const [p1x, p1y] = pad(dx1, dy1);
  const [p2x, p2y] = pad(dx2, dy2);

  const a = ((dx1 - dx0) * (sy2 - sy0) - (dx2 - dx0) * (sy1 - sy0)) / denom;
  const b = ((dy1 - dy0) * (sy2 - sy0) - (dy2 - dy0) * (sy1 - sy0)) / denom;
  const c = ((dx2 - dx0) * (sx1 - sx0) - (dx1 - dx0) * (sx2 - sx0)) / denom;
  const d = ((dy2 - dy0) * (sx1 - sx0) - (dy1 - dy0) * (sx2 - sx0)) / denom;
  const e = dx0 - a * sx0 - c * sy0;
  const f = dy0 - b * sx0 - d * sy0;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p0x, p0y);
  ctx.lineTo(p1x, p1y);
  ctx.lineTo(p2x, p2y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(src, 0, 0);
  ctx.restore();
}

/** Chiếu phối cảnh 3D chuẩn cho một mặt canvas có 4 đỉnh 3D (trong không gian camera). */
function blitPerspectiveFace(ctx, src, c00, c10, c11, c01, cx, cy, focal, alpha = 1, cols = 8, rows = 3) {
  if (alpha <= 0.02) return;
  const sw = src.width;
  const sh = src.height;
  const grid = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const left = lerp3(c00, c01, v);
    const right = lerp3(c10, c11, v);
    const row = [];
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      row.push(project(lerp3(left, right, u), cx, cy, focal));
    }
    grid.push(row);
  }

  ctx.save();
  ctx.globalAlpha *= alpha;
  for (let r = 0; r < rows; r++) {
    const sy0 = (r / rows) * sh;
    const sy1 = ((r + 1) / rows) * sh;
    for (let c = 0; c < cols; c++) {
      const sx0 = (c / cols) * sw;
      const sx1 = ((c + 1) / cols) * sw;
      const p00 = grid[r][c];
      const p10 = grid[r][c + 1];
      const p11 = grid[r + 1][c + 1];
      const p01 = grid[r + 1][c];
      drawTexturedTri(ctx, src, sx0, sy0, sx1, sy0, sx1, sy1, p00.x, p00.y, p10.x, p10.y, p11.x, p11.y);
      drawTexturedTri(ctx, src, sx0, sy0, sx1, sy1, sx0, sy1, p00.x, p00.y, p11.x, p11.y, p01.x, p01.y);
    }
  }
  ctx.restore();
}

// Pool canvas offscreen dùng lại để không cấp phát rác mỗi khung hình.
const facePool = Array.from({ length: 8 }, () => {
  const canvas = document.createElement("canvas");
  canvas.width = 920;
  canvas.height = 280;
  return { canvas, ctx: canvas.getContext("2d") };
});

function renderCardToCanvas(slot, row, rowIndex, charCount, isActive, th, state, drawTokenizedLine, bgHasImg) {
  const { canvas, ctx } = facePool[slot % facePool.length];
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);

  // Thẻ kính neon 3D
  const pad = 10;
  const radius = 28;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, pad, cw - pad * 2, ch - pad * 2, radius);
  const g = ctx.createLinearGradient(0, 0, cw, ch);
  g.addColorStop(0, isActive ? th.band : "rgba(18, 10, 28, 0.58)");
  g.addColorStop(1, isActive ? `rgba(${th.glow}, 0.16)` : "rgba(8, 4, 16, 0.45)");
  ctx.fillStyle = g;
  ctx.fill();

  ctx.lineWidth = isActive ? 4 : 2;
  ctx.strokeStyle = isActive ? th.bandBorder : `rgba(${th.glow}, 0.28)`;
  ctx.stroke();

  if (state.codeMode) {
    ctx.font = `700 22px "JetBrainsMono", monospace`;
    ctx.fillStyle = `rgba(${th.glow}, ${isActive ? 0.85 : 0.45})`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(String(rowIndex + 1).padStart(2, "0"), 34, 24);
  }

  if (row) {
    const lines = row.lines;
    const lineH = 66;
    const fontSize = lines.length > 2 ? 38 : 44;
    const totalH = (lines.length - 1) * lineH;
    const startY = ch * 0.52 - totalH * 0.5;
    let activeLine = 0;
    while (activeLine < lines.length - 1 && charCount > lines[activeLine + 1].from) activeLine++;

    let cursorX = 56;
    let cursorY = startY;
    lines.forEach((line, j) => {
      const count = Math.min(line.len, charCount - line.from);
      if (count <= 0 && !(isActive && j === activeLine)) return;
      const y = startY + j * lineH;
      const x = 56 + (j ? 28 : 0);
      ctx.save();
      if (isActive) {
        ctx.shadowColor = `rgba(${th.glow}, ${0.55 * state.glow})`;
        ctx.shadowBlur = 16;
      } else {
        ctx.globalAlpha = 0.72;
      }
      const endX = drawTokenizedLine(ctx, line.tokens, Math.max(0, count), x, y, th, fontSize, bgHasImg);
      if (isActive && j === activeLine) {
        cursorX = endX;
        cursorY = y;
      }
      ctx.restore();
    });

    if (isActive) {
      ctx.fillStyle = th.cursor;
      ctx.shadowColor = `rgba(${th.glow}, 0.95)`;
      ctx.shadowBlur = 18;
      ctx.fillRect(cursorX + 4, cursorY - fontSize * 0.55, 5, fontSize * 1.1);
    }
  }
  ctx.restore();
  return canvas;
}

function drawWireBox(ctx, cx, cy, hw, hh, hd, rx, ry, rz, tx, ty, tz, focal, th, glow, kick, alpha = 1) {
  const verts = [
    [-hw, -hh, -hd], [hw, -hh, -hd], [hw, hh, -hd], [-hw, hh, -hd],
    [-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd],
  ].map(([x, y, z]) => {
    const r = rotXYZ(x, y, z, rx, ry, rz);
    return project({ x: r.x + tx, y: r.y + ty, z: r.z + tz }, cx, cy, focal);
  });

  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  ctx.save();
  ctx.lineCap = "round";
  for (const [i, j] of edges) {
    const a = verts[i];
    const b = verts[j];
    const depth = (a.z + b.z) * 0.5;
    const fade = clamp01(1 - (depth + hd) / (hd * 4));
    ctx.strokeStyle = `rgba(${th.glow}, ${(alpha * (0.22 + 0.55 * fade + kick * 0.25) * glow).toFixed(3)})`;
    ctx.lineWidth = (1.6 + fade * 2.2) * (focal / 1100);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const v of verts) {
    const r = 3.5 * v.s;
    ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * (0.4 + kick * 0.45)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(v.x, v.y, Math.max(1.5, r), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function faceCorners(hw, hh, zOff, rx, ry, rz, tx = 0, ty = 0, tz = 0) {
  return [
    [-hw, -hh, zOff],
    [hw, -hh, zOff],
    [hw, hh, zOff],
    [-hw, hh, zOff],
  ].map(([x, y, z]) => {
    const r = rotXYZ(x, y, z, rx, ry, rz);
    return { x: r.x + tx, y: r.y + ty, z: r.z + tz };
  });
}

function drawTexturedFaceRotated(ctx, canvas, hw, hh, zOff, rx, ry, rz, tx, ty, tz, cx, cy, focal, alpha = 1) {
  const [c00, c10, c11, c01] = faceCorners(hw, hh, zOff, rx, ry, rz, tx, ty, tz);
  // Kiểm tra hướng mặt (back-face culling) để mặt quay ra sau không vẽ ngược chữ.
  const p0 = project(c00, cx, cy, focal);
  const p1 = project(c10, cx, cy, focal);
  const p2 = project(c11, cx, cy, focal);
  const cross = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
  if (cross <= 0) return false;
  blitPerspectiveFace(ctx, canvas, c00, c10, c11, c01, cx, cy, focal, alpha);
  return true;
}

/**
 * Vẽ chuyển động 3D lên canvas chính. Trả về true nếu đã vẽ thay cho Gimbal mặc định.
 */
export function renderMotion3D(ctx, W, H, t, kick, state, { rows, activeIdx, activeRow, activeCount, drawTokenizedLine }) {
  const mode = state.motion;
  if (!mode || mode === "gimbal") return false;

  const th = state._theme;
  const minDim = Math.min(W, H);
  const scale = minDim / 1080;
  const cx = W * 0.5;
  const cy = H * 0.49;
  const focal = 1280 * scale;
  const strength = Math.max(0.15, state.gimbal);
  const bgHasImg = Boolean(state.bgImage);

  // Tiến độ lật sang câu mới (0 -> 1 trong 0.45s kể từ row.start)
  const dtRow = activeRow ? Math.max(0, t - activeRow.start) : 1;
  const flipP = easeOutBack(Math.min(1, dtRow / 0.46));

  if (mode === "cube-flip" || mode === "dice-roll") {
    const hw = 430 * scale;
    const hh = 140 * scale;
    const hd = mode === "dice-roll" ? 200 * scale : hh;

    // Xoay nhẹ liên tục + nảy theo bass
    const swayX = Math.sin(t * 1.1) * 0.14 * strength;
    const swayY = Math.cos(t * 0.85) * 0.22 * strength;
    const swayZ = Math.sin(t * 0.65) * 0.05 * strength;
    const tz = -kick * 55 * scale;

    // Góc lật 90° từ câu trước sang câu hiện tại
    const rollAxisY = mode === "dice-roll" && activeIdx % 2 === 1;
    const transAngle = (1 - flipP) * (Math.PI * 0.5);

    const curRx = swayX + (rollAxisY ? 0 : transAngle);
    const curRy = swayY + (rollAxisY ? transAngle : 0);

    // Khung hộp 3D phát sáng bao quanh
    drawWireBox(ctx, cx, cy, hw * 1.03, hh * 1.06, hd * 1.03, curRx, curRy, swayZ, 0, 0, tz, focal, th, state.glow, kick, 0.95);

    // Mặt câu trước đang lật ra sau
    if (activeIdx > 0 && flipP < 0.98) {
      const prevRow = rows[activeIdx - 1];
      const prevCard = renderCardToCanvas(1, prevRow, activeIdx - 1, prevRow.fullLen, false, th, state, drawTokenizedLine, bgHasImg);
      const outRx = curRx - (rollAxisY ? 0 : Math.PI * 0.5);
      const outRy = curRy - (rollAxisY ? Math.PI * 0.5 : 0);
      drawTexturedFaceRotated(ctx, prevCard, hw, hh, -hd, outRx, outRy, swayZ, 0, 0, tz, cx, cy, focal, 1 - flipP * 0.4);
    }

    // Mặt câu hiện tại đang lật vào chính diện
    if (activeRow) {
      const curCard = renderCardToCanvas(0, activeRow, activeIdx, activeCount, true, th, state, drawTokenizedLine, bgHasImg);
      drawTexturedFaceRotated(ctx, curCard, hw, hh, -hd, curRx, curRy, swayZ, 0, 0, tz, cx, cy, focal, 1);
    }

    // Phản chiếu 3D dưới đáy nếu bật Bóng nước
    if (state.water) {
      ctx.save();
      ctx.globalAlpha = 0.24 * state.glow;
      drawWireBox(ctx, cx, cy + hh * 2.35, hw * 0.95, hh * 0.65, hd * 0.95, -curRx, curRy, -swayZ, 0, 0, tz + 60 * scale, focal, th, state.glow, kick * 0.5, 0.45);
      ctx.restore();
    }
    return true;
  }

  if (mode === "prism") {
    const hw = 410 * scale;
    const hh = 135 * scale;
    const radius = hw; // Lăng trụ vuông 4 mặt xung quanh trục Y
    const stepAngle = Math.PI * 0.5;
    const smoothIdx = activeIdx - (1 - flipP);
    const baseYaw = -smoothIdx * stepAngle + Math.sin(t * 0.7) * 0.08 * strength;
    const pitch = (0.12 + Math.sin(t * 0.9) * 0.09) * strength;
    const tz = 120 * scale - kick * 45 * scale;

    drawWireBox(ctx, cx, cy, radius * 1.04, hh * 1.15, radius * 1.04, pitch, baseYaw + smoothIdx * stepAngle, 0, 0, 0, tz, focal, th, state.glow, kick, 0.55);

    const faces = [];
    for (let offset = -1; offset <= 2; offset++) {
      const idx = activeIdx + offset;
      if (idx < 0 || idx >= rows.length) continue;
      const r = rows[idx];
      const faceYaw = baseYaw + idx * stepAngle;
      const count = offset === 0 ? activeCount : offset < 0 ? r.fullLen : Math.min(r.fullLen, 10);
      const card = renderCardToCanvas(offset + 2, r, idx, count, offset === 0, th, state, drawTokenizedLine, bgHasImg);
      const corners = faceCorners(hw, hh, -radius, pitch, faceYaw, 0, 0, 0, tz);
      const zAvg = (corners[0].z + corners[1].z + corners[2].z + corners[3].z) * 0.25;
      faces.push({ card, corners, zAvg, offset });
    }
    faces.sort((a, b) => b.zAvg - a.zAvg);
    for (const f of faces) {
      const [c00, c10, c11, c01] = f.corners;
      const p0 = project(c00, cx, cy, focal);
      const p1 = project(c10, cx, cy, focal);
      const p2 = project(c11, cx, cy, focal);
      if ((p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x) <= 0) continue;
      const alpha = f.offset === 0 ? 1 : 0.6;
      blitPerspectiveFace(ctx, f.card, c00, c10, c11, c01, cx, cy, focal, alpha);
    }
    return true;
  }

  if (mode === "wire-cage") {
    const rx = t * 0.55 * strength;
    const ry = t * 0.8 * strength;
    const rz = t * 0.32 * strength;
    const boxSize = 370 * scale * (1 + kick * 0.08);
    // Lồng Tesseract 2 lớp
    drawWireBox(ctx, cx, cy, boxSize, boxSize, boxSize, rx, ry, rz, 0, 0, 120 * scale, focal, th, state.glow, kick, 0.9);
    drawWireBox(ctx, cx, cy, boxSize * 0.62, boxSize * 0.62, boxSize * 0.62, -rx * 1.2, ry * 1.3, -rz, 0, 0, 120 * scale, focal, th, state.glow, kick, 0.7);

    const cardRx = Math.sin(t * 1.15) * 0.22 * strength;
    const cardRy = Math.cos(t * 0.9) * 0.28 * strength;
    const cardRz = Math.sin(t * 0.6) * 0.06 * strength;
    const hw = 435 * scale;
    const hh = 135 * scale;

    for (let offset = -1; offset <= 1; offset++) {
      const idx = activeIdx + offset;
      if (idx < 0 || idx >= rows.length) continue;
      const r = rows[idx];
      const count = offset === 0 ? activeCount : offset < 0 ? r.fullLen : 0;
      if (offset > 0) continue;
      const card = renderCardToCanvas(offset + 2, r, idx, count, offset === 0, th, state, drawTokenizedLine, bgHasImg);
      const yOff = (offset - (1 - flipP)) * 310 * scale;
      drawTexturedFaceRotated(ctx, card, hw, hh, 0, cardRx, cardRy, cardRz, 0, yOff, -kick * 40 * scale, cx, cy, focal, offset === 0 ? 1 : 0.42);
    }
    return true;
  }

  if (mode === "tunnel") {
    const beatHz = Math.max(1, (state.bpm || 128) / 60);
    const rings = 10;
    const depthSpan = 2200 * scale;
    const swayX = Math.sin(t * 0.9) * 0.14 * strength;
    const swayY = Math.cos(t * 0.75) * 0.18 * strength;

    for (let k = rings - 1; k >= 0; k--) {
      const phase = ((t * beatHz * 0.45 + k / rings) % 1);
      const z = (1 - phase) * depthSpan - 250 * scale;
      const s = 460 * scale * (1 + kick * 0.07);
      const rotZ = (t * 0.3 + phase * 0.7) * strength;
      const alpha = Math.sin(phase * Math.PI) * 0.85;
      drawWireBox(ctx, cx, cy, s, s * 1.15, 60 * scale, swayX, swayY, rotZ, 0, 0, z, focal, th, state.glow, kick, alpha);
    }

    if (activeRow) {
      const hw = 440 * scale;
      const hh = 142 * scale;
      const rx = (0.18 + Math.sin(t * 1.4) * 0.12) * strength + (1 - flipP) * 0.45;
      const ry = Math.cos(t * 1.1) * 0.28 * strength;
      const rz = Math.sin(t * 0.8) * 0.07 * strength;
      const card = renderCardToCanvas(0, activeRow, activeIdx, activeCount, true, th, state, drawTokenizedLine, bgHasImg);
      drawTexturedFaceRotated(ctx, card, hw, hh, 0, rx, ry, rz, 0, 0, -kick * 75 * scale, cx, cy, focal, 1);
    }
    return true;
  }

  if (mode === "drum") {
    const radius = 560 * scale;
    const stepAngle = 0.44;
    const smoothIdx = activeIdx - (1 - flipP);
    const yaw = Math.sin(t * 0.7) * 0.24 * strength;
    const hw = 420 * scale;
    const hh = 122 * scale;

    const slices = [];
    for (let offset = -3; offset <= 3; offset++) {
      const idx = activeIdx + offset;
      if (idx < 0 || idx >= rows.length) continue;
      const theta = (idx - smoothIdx) * stepAngle;
      if (Math.abs(theta) > Math.PI * 0.48) continue;
      const r = rows[idx];
      const count = offset === 0 ? activeCount : offset < 0 ? r.fullLen : Math.min(r.fullLen, 14);
      const card = renderCardToCanvas(offset + 3, r, idx, count, offset === 0, th, state, drawTokenizedLine, bgHasImg);
      const zCenter = radius * (1 - Math.cos(theta)) - kick * 35 * scale;
      const yCenter = radius * Math.sin(theta);
      const corners = faceCorners(hw, hh, 0, -theta, yaw, 0, 0, yCenter, zCenter);
      slices.push({ card, corners, zAvg: zCenter, alpha: Math.max(0.14, Math.cos(theta) ** 1.6), offset });
    }
    slices.sort((a, b) => b.zAvg - a.zAvg);
    for (const s of slices) {
      const [c00, c10, c11, c01] = s.corners;
      blitPerspectiveFace(ctx, s.card, c00, c10, c11, c01, cx, cy, focal, s.offset === 0 ? 1 : s.alpha * 0.8);
    }
    return true;
  }

  if (mode === "rgb-room") {
    return renderRgbNeonRoom(ctx, W, H, t, kick, state, { rows, activeIdx, activeRow, activeCount, drawTokenizedLine });
  }

  return false;
}

// ── RGB Neon Room (Camera đứng bên trong căn phòng lập phương 6 mặt) ──
const ROOM_WALLS = [
  { id: 0, label: "WALL 01 · BACK", color: "244,114,182", right: [1, 0, 0], down: [0, 1, 0], fwd: [0, 0, 1] },
  { id: 1, label: "WALL 02 · RIGHT", color: "34,211,238", right: [0, 0, -1], down: [0, 1, 0], fwd: [1, 0, 0] },
  { id: 2, label: "WALL 03 · FLOOR", color: "52,211,153", right: [1, 0, 0], down: [0, 0, -1], fwd: [0, 1, 0] },
  { id: 3, label: "WALL 04 · LEFT", color: "232,121,249", right: [0, 0, 1], down: [0, 1, 0], fwd: [-1, 0, 0] },
  { id: 4, label: "WALL 05 · CEILING", color: "251,191,36", right: [1, 0, 0], down: [0, 0, 1], fwd: [0, -1, 0] },
  { id: 5, label: "WALL 06 · FRONT", color: "129,140,248", right: [-1, 0, 0], down: [0, 1, 0], fwd: [0, 0, -1] },
];

const ROOM_CYCLE = [0, 1, 2, 3, 4]; // 5 tường chính xoay vòng như bản mẫu (tường 6 vẫn vẽ làm hậu cảnh kín phòng)

function basisToQuat(r, d, f) {
  const m00 = r[0], m01 = d[0], m02 = f[0];
  const m10 = r[1], m11 = d[1], m12 = f[1];
  const m20 = r[2], m21 = d[2], m22 = f[2];
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, 0.25 * s];
  }
  if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  }
  if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
  }
  const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}

function slerpQuat(a, b, t) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  let b1 = b;
  if (dot < 0) {
    dot = -dot;
    b1 = [-b[0], -b[1], -b[2], -b[3]];
  }
  if (dot > 0.9995) {
    const x = a[0] + (b1[0] - a[0]) * t;
    const y = a[1] + (b1[1] - a[1]) * t;
    const z = a[2] + (b1[2] - a[2]) * t;
    const w = a[3] + (b1[3] - a[3]) * t;
    const len = Math.hypot(x, y, z, w) || 1;
    return [x / len, y / len, z / len, w / len];
  }
  const th0 = Math.acos(clamp01(dot));
  const th = th0 * t;
  const sin0 = Math.sin(th0);
  const s0 = Math.cos(th) - (dot * Math.sin(th)) / sin0;
  const s1 = Math.sin(th) / sin0;
  return [
    s0 * a[0] + s1 * b1[0],
    s0 * a[1] + s1 * b1[1],
    s0 * a[2] + s1 * b1[2],
    s0 * a[3] + s1 * b1[3],
  ];
}

function quatToBasis(q) {
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const wx = w * x, wy = w * y, wz = w * z;
  return {
    right: [1 - 2 * (yy + zz), 2 * (xy + wz), 2 * (xz - wy)],
    down: [2 * (xy - wz), 1 - 2 * (xx + zz), 2 * (yz + wx)],
    fwd: [2 * (xz + wy), 2 * (yz - wx), 1 - 2 * (xx + yy)],
  };
}

const WALL_QUATS = ROOM_WALLS.map((w) => basisToQuat(w.right, w.down, w.fwd));

const termPool = Array.from({ length: 6 }, () => {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 340;
  return { canvas, ctx: canvas.getContext("2d") };
});

const wallBgCanvas = document.createElement("canvas");
wallBgCanvas.width = 640;
wallBgCanvas.height = 640;
const wallBgCtx = wallBgCanvas.getContext("2d");

/** Cắt đoạn thẳng 3D vào mặt phẳng gần z >= nearZ. */
function clipSegmentNear(a, b, nearZ) {
  if (a.z < nearZ && b.z < nearZ) return null;
  if (a.z >= nearZ && b.z >= nearZ) return [a, b];
  const t = (nearZ - a.z) / (b.z - a.z);
  const hit = lerp3(a, b, t);
  return a.z >= nearZ ? [a, hit] : [hit, b];
}

/** Cắt đa giác 3D vào mặt phẳng gần z >= nearZ (Sutherland-Hodgman). */
function clipPolyNear(pts, nearZ) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const cur = pts[i];
    const nxt = pts[(i + 1) % pts.length];
    const curIn = cur.z >= nearZ;
    const nxtIn = nxt.z >= nearZ;
    if (curIn && nxtIn) {
      out.push(nxt);
    } else if (curIn && !nxtIn) {
      out.push(lerp3(cur, nxt, (nearZ - cur.z) / (nxt.z - cur.z)));
    } else if (!curIn && nxtIn) {
      out.push(lerp3(cur, nxt, (nearZ - cur.z) / (nxt.z - cur.z)));
      out.push(nxt);
    }
  }
  return out;
}

function renderTerminalWindow(slot, wallColor, rows, endIdx, activeCount, isCurrent, th, state, drawTokenizedLine) {
  const { canvas, ctx } = termPool[slot % termPool.length];
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);

  const pad = 12;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, pad, cw - pad * 2, ch - pad * 2, 26);
  ctx.fillStyle = isCurrent ? "rgba(8, 10, 20, 0.84)" : "rgba(8, 10, 20, 0.45)";
  ctx.fill();
  ctx.lineWidth = isCurrent ? 4 : 2;
  ctx.strokeStyle = `rgba(${wallColor}, ${isCurrent ? 0.92 : 0.35})`;
  if (isCurrent) {
    ctx.shadowColor = `rgba(${wallColor}, 0.75)`;
    ctx.shadowBlur = 22;
  }
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Cửa sổ trượt tối đa 3 dòng (2 câu trước + câu hiện tại ở dưới cùng)
  const fromIdx = Math.max(0, endIdx - 2);
  const visible = [];
  for (let i = fromIdx; i <= endIdx && i < rows.length; i++) {
    const r = rows[i];
    const isLineActive = isCurrent && i === endIdx;
    const count = isLineActive ? activeCount : r.fullLen;
    const lineTokens = r.lines.flatMap((l) => l.tokens);
    visible.push({ tokens: lineTokens, count, isLineActive });
  }

  const rowGap = 80;
  const startY = ch * 0.5 - ((visible.length - 1) * rowGap) * 0.5;
  visible.forEach((item, idx) => {
    const y = startY + idx * rowGap;
    const totalChars = item.tokens.reduce((s, [tx]) => s + Array.from(tx).length, 0);
    const fontSize = totalChars > 34 ? Math.max(22, Math.floor(850 / (totalChars * 0.62))) : 40;
    ctx.save();
    if (!item.isLineActive) ctx.globalAlpha = isCurrent ? 0.68 : 0.48;
    else {
      ctx.shadowColor = `rgba(${wallColor}, ${0.55 * state.glow})`;
      ctx.shadowBlur = 16;
    }
    const endX = drawTokenizedLine(ctx, item.tokens, item.count, 46, y, th, fontSize, false);
    if (item.isLineActive) {
      ctx.fillStyle = th.cursor;
      ctx.shadowColor = `rgba(${wallColor}, 0.95)`;
      ctx.shadowBlur = 18;
      ctx.fillRect(endX + 4, y - fontSize * 0.52, 5, fontSize * 1.05);
    }
    ctx.restore();
  });
  ctx.restore();
  return canvas;
}

function renderRgbNeonRoom(ctx, W, H, t, kick, state, { rows, activeIdx, activeRow, activeCount, drawTokenizedLine }) {
  const th = state._theme;
  const scale = Math.min(W, H) / 1080;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const focal = 980 * scale;
  const strength = Math.max(0.15, state.gimbal);
  const nearZ = 60 * scale;

  // Nền phòng tối hoàn toàn để viền neon và chữ nổi bật
  ctx.fillStyle = "#05070e";
  ctx.fillRect(0, 0, W, H);

  const dtRow = activeRow ? Math.max(0, t - activeRow.start) : 1;
  const rawP = clamp01(dtRow / 0.58);
  const transP = rawP < 0.5 ? 4 * rawP ** 3 : 1 - (-2 * rawP + 2) ** 3 / 2;

  const currWallIdx = ROOM_CYCLE[activeIdx % ROOM_CYCLE.length];
  const prevWallIdx = ROOM_CYCLE[Math.max(0, activeIdx - 1) % ROOM_CYCLE.length];
  const qCam = activeIdx > 0 ? slerpQuat(WALL_QUATS[prevWallIdx], WALL_QUATS[currWallIdx], transP) : WALL_QUATS[0];
  const basis = quatToBasis(qCam);

  // Orbit nhẹ theo thời gian & strength
  const driftYaw = Math.sin(t * 0.7) * 0.08 * strength;
  const driftPitch = Math.cos(t * 0.55) * 0.06 * strength;
  const cosY = Math.cos(driftYaw), sinY = Math.sin(driftYaw);
  const cosP = Math.cos(driftPitch), sinP = Math.sin(driftPitch);

  // Camera luôn đứng BÊN TRONG khối lập phương (camDist < R)
  const R = 1000 * scale;
  const dollyPull = activeIdx > 0 ? Math.sin(rawP * Math.PI) * 260 * scale : 0;
  const camDist = 420 * scale + dollyPull - kick * 40 * scale;
  const camPos = [-basis.fwd[0] * camDist, -basis.fwd[1] * camDist, -basis.fwd[2] * camDist];

  function toCam(wx, wy, wz) {
    const vx = wx - camPos[0];
    const vy = wy - camPos[1];
    const vz = wz - camPos[2];
    const x0 = vx * basis.right[0] + vy * basis.right[1] + vz * basis.right[2];
    const y0 = vx * basis.down[0] + vy * basis.down[1] + vz * basis.down[2];
    const z0 = vx * basis.fwd[0] + vy * basis.fwd[1] + vz * basis.fwd[2];
    const x1 = x0 * cosY + z0 * sinY;
    const z1 = -x0 * sinY + z0 * cosY;
    const y2 = y0 * cosP - z1 * sinP;
    const z2 = y0 * sinP + z1 * cosP;
    return { x: x1, y: y2, z: z2 };
  }

  // Bước 1: Vẽ toàn bộ 6 mặt tường + lưới + ảnh nền (từ xa tới gần)
  const wallInfos = ROOM_WALLS.map((w) => {
    const pt = (u, v, lift = 0) => [
      w.fwd[0] * (R - lift) + w.right[0] * u + w.down[0] * v,
      w.fwd[1] * (R - lift) + w.right[1] * u + w.down[1] * v,
      w.fwd[2] * (R - lift) + w.right[2] * u + w.down[2] * v,
    ];
    const centerCam = toCam(...pt(0, 0));
    const c00 = toCam(...pt(-R, -R));
    const c10 = toCam(...pt(R, -R));
    const c11 = toCam(...pt(R, R));
    const c01 = toCam(...pt(-R, R));
    return { w, pt, centerCam, c00, c10, c11, c01 };
  }).sort((a, b) => b.centerCam.z - a.centerCam.z);

  for (const info of wallInfos) {
    const { w, pt, c00, c10, c11, c01 } = info;
    const poly = clipPolyNear([c00, c10, c11, c01], nearZ);
    if (poly.length < 3) continue;
    const pts2d = poly.map((p) => project(p, cx, cy, focal));

    ctx.save();
    ctx.beginPath();
    pts2d.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = `rgba(${w.color}, 0.045)`;
    ctx.fill();
    ctx.restore();

    // Ảnh nền đặt lên WALL 01 · BACK (khi mặt này ở phía trước camera)
    if (w.id === 0 && state.bgImage && c00.z > nearZ && c10.z > nearZ && c11.z > nearZ && c01.z > nearZ) {
      wallBgCtx.clearRect(0, 0, 640, 640);
      const img = state.bgImage;
      const side = Math.min(img.width, img.height);
      wallBgCtx.drawImage(img, (img.width - side) * 0.5, (img.height - side) * 0.5, side, side, 0, 0, 640, 640);
      blitPerspectiveFace(ctx, wallBgCanvas, c00, c10, c11, c01, cx, cy, focal, Math.max(0.22, 1 - state.bgDim * 0.72), 6, 6);
    }

    // Lưới neon 10x10 có cắt near-plane để không bao giờ vỡ hình
    ctx.save();
    ctx.strokeStyle = `rgba(${w.color}, ${(0.22 + kick * 0.16) * state.glow})`;
    ctx.lineWidth = 1.5 * scale;
    const gridN = 10;
    for (let g = 1; g < gridN; g++) {
      const f = -R + (2 * R * g) / gridN;
      const segH = clipSegmentNear(toCam(...pt(-R, f)), toCam(...pt(R, f)), nearZ);
      if (segH) {
        const a = project(segH[0], cx, cy, focal);
        const b = project(segH[1], cx, cy, focal);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      const segV = clipSegmentNear(toCam(...pt(f, -R)), toCam(...pt(f, R)), nearZ);
      if (segV) {
        const a = project(segV[0], cx, cy, focal);
        const b = project(segV[1], cx, cy, focal);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Viền cạnh tường RGB
    const edges = [[c00, c10], [c10, c11], [c11, c01], [c01, c00]];
    ctx.lineWidth = 2.8 * scale;
    for (const [ea, eb] of edges) {
      const seg = clipSegmentNear(ea, eb, nearZ);
      if (!seg) continue;
      const p0 = project(seg[0], cx, cy, focal);
      const p1 = project(seg[1], cx, cy, focal);
      const grad = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
      grad.addColorStop(0, `rgba(244,114,182,${0.7 * state.glow})`);
      grad.addColorStop(0.5, `rgba(${w.color},${0.9 * state.glow})`);
      grad.addColorStop(1, `rgba(52,211,153,${0.7 * state.glow})`);
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // Nhãn WALL 0X ở góc trên trái tường
    const lblCam = toCam(...pt(-R * 0.78, -R * 0.78));
    if (lblCam.z > nearZ * 1.5) {
      const lblPt = project(lblCam, cx, cy, focal);
      ctx.font = `700 ${Math.max(11, Math.round(18 * lblPt.s * scale))}px "JetBrainsMono", monospace`;
      ctx.fillStyle = `rgba(${w.color}, 0.65)`;
      ctx.textAlign = "left";
      ctx.fillText(w.label, lblPt.x, lblPt.y);
    }
    ctx.restore();
  }

  // Bước 2: Vẽ các hộp Code Terminal nổi trên tường (vẽ sau tường để không bao giờ bị lưới đè tối chữ!)
  const wallLastIdx = new Map();
  for (let i = Math.max(0, activeIdx - 5); i <= activeIdx; i++) {
    wallLastIdx.set(ROOM_CYCLE[i % ROOM_CYCLE.length], i);
  }

  const terminals = [];
  for (const info of wallInfos) {
    const { w, pt } = info;
    const wallRowIdx = wallLastIdx.get(w.id);
    if (wallRowIdx === undefined || !rows.length) continue;
    const isCurrentWall = w.id === currWallIdx;
    const hw = 580 * scale;
    const hh = 200 * scale;
    const lift = 55 * scale;
    const t00 = toCam(...pt(-hw, -hh, lift));
    const t10 = toCam(...pt(hw, -hh, lift));
    const t11 = toCam(...pt(hw, hh, lift));
    const t01 = toCam(...pt(-hw, hh, lift));
    if (Math.min(t00.z, t10.z, t11.z, t01.z) <= nearZ) continue;
    const tp0 = project(t00, cx, cy, focal);
    const tp1 = project(t10, cx, cy, focal);
    const tp2 = project(t11, cx, cy, focal);
    if ((tp1.x - tp0.x) * (tp2.y - tp0.y) - (tp1.y - tp0.y) * (tp2.x - tp0.x) <= 0) continue;
    const zCenter = (t00.z + t10.z + t11.z + t01.z) * 0.25;
    terminals.push({ w, wallRowIdx, isCurrentWall, t00, t10, t11, t01, zCenter });
  }
  terminals.sort((a, b) => (a.isCurrentWall === b.isCurrentWall ? b.zCenter - a.zCenter : a.isCurrentWall ? 1 : -1));

  for (const tm of terminals) {
    const card = renderTerminalWindow(
      tm.w.id,
      tm.w.color,
      rows,
      tm.wallRowIdx,
      tm.isCurrentWall ? activeCount : rows[tm.wallRowIdx].fullLen,
      tm.isCurrentWall,
      th,
      state,
      drawTokenizedLine,
    );
    blitPerspectiveFace(ctx, card, tm.t00, tm.t10, tm.t11, tm.t01, cx, cy, focal, tm.isCurrentWall ? 1 : 0.45, 8, 3);
  }

  // Bước 3: Hạt bokeh RGB nhiều màu trôi trong phòng 3D
  if (state.sparkles) {
    const rgbList = ["244,114,182", "34,211,238", "52,211,153", "251,191,36", "167,139,250"];
    for (let i = 0; i < 20; i++) {
      const px = Math.sin(t * 0.4 + i * 1.7) * 750 * scale;
      const py = ((((i * 0.13 + t * -0.08) % 1) + 1) % 1 - 0.5) * 1400 * scale;
      const pz = Math.cos(t * 0.35 + i * 2.1) * 750 * scale;
      const pc = toCam(px, py, pz);
      if (pc.z < nearZ * 2) continue;
      const sp = project(pc, cx, cy, focal);
      const r = (5 + (i % 4) * 3.5) * sp.s * (1 + kick * 0.35);
      const c = rgbList[i % rgbList.length];
      const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r * 2);
      g.addColorStop(0, `rgba(${c}, 0.85)`);
      g.addColorStop(1, `rgba(${c}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return true;
}
