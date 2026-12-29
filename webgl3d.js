// Engine trộn hiệu ứng 3D độc lập (Three.js + EffectComposer + UnrealBloomPass + GLSL Shaders).
// Kết hợp tự do: Không gian nền 3D × Kiểu chữ 3D × Chế độ lia Camera × Hạt 3D × Bloom GPU.

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export const BG_SCENES = [
  { id: "none", label: "Nền màu / Ảnh mặc định" },
  { id: "rgb-room", label: "Phòng Cube 3D (RGB)" },
  { id: "synthwave", label: "Synthwave Outrun (GLSL)" },
  { id: "aurora", label: "Aurora Plasma (GLSL)" },
  { id: "tunnel", label: "Cyber Tunnel (BPM)" },
  { id: "wire-cage", label: "Lồng Tesseract 3D" },
];

export const LYRIC_MODES = [
  { id: "classic", label: "Thanh ngang + Phản chiếu" },
  { id: "cube-flip", label: "Cube Flip (Lật 90°)" },
  { id: "prism", label: "Prism 4 mặt" },
  { id: "dice-roll", label: "Dice Roll (Xúc xắc)" },
  { id: "drum", label: "Drum Roll (Trống cuộn)" },
];

export const CAM_MODES = [
  { id: "gimbal", label: "Gimbal lượn nhẹ (Bình thường)" },
  { id: "gimbal-music", label: "Gimbal lượn theo nhạc" },
  { id: "gimbal-beat", label: "Gimbal zoom theo beat" },
  { id: "flycam", label: "Flycam Orbit (Lượn 3D)" },
  { id: "flycam-beat", label: "Flycam lượn theo beat" },
  { id: "cursor", label: "Macro theo con trỏ" },
  { id: "flycam-cursor", label: "Flycam + Theo con trỏ" },
  { id: "room-90", label: "Xoay phòng 90°" },
];

export const MIX_PRESETS = [
  {
    id: "classic",
    label: "Mặc định",
    bgScene: "none", lyricMode: "classic", camMode: "gimbal",
    water: true, sparkles: true, particles3d: false, bloom: false, beatShake: false,
  },
  {
    id: "gimbal-music-mix",
    label: "Gimbal Nhạc",
    bgScene: "none", lyricMode: "classic", camMode: "gimbal-music",
    water: true, sparkles: true, particles3d: false, bloom: false, beatShake: false,
  },
  {
    id: "gimbal-beat-mix",
    label: "Gimbal Beat",
    bgScene: "none", lyricMode: "classic", camMode: "gimbal-beat",
    water: true, sparkles: true, particles3d: false, bloom: false, beatShake: true,
  },
  {
    id: "flycam-beat-room",
    label: "Flycam Beat",
    bgScene: "rgb-room", lyricMode: "classic", camMode: "flycam-beat",
    water: true, sparkles: true, particles3d: true, bloom: true, beatShake: true,
  },
  {
    id: "flycam-room",
    label: "3D Flycam",
    bgScene: "rgb-room", lyricMode: "classic", camMode: "flycam",
    water: true, sparkles: true, particles3d: true, bloom: true, beatShake: false,
  },
  {
    id: "macro-cursor",
    label: "Macro Con trỏ",
    bgScene: "none", lyricMode: "classic", camMode: "cursor",
    water: true, sparkles: false, particles3d: false, bloom: false, beatShake: false,
  },
  {
    id: "rgb-90",
    label: "Phòng 90°",
    bgScene: "rgb-room", lyricMode: "classic", camMode: "room-90",
    water: false, sparkles: false, particles3d: true, bloom: true, beatShake: false,
  },
  {
    id: "synth-cube",
    label: "Synth Cube",
    bgScene: "synthwave", lyricMode: "cube-flip", camMode: "flycam",
    water: false, sparkles: false, particles3d: true, bloom: true, beatShake: false,
  },
];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutBack = (x) => {
  const u = clamp01(x);
  const c1 = 1.45;
  return 1 + (c1 + 1) * (u - 1) ** 3 + c1 * (u - 1) ** 2;
};
const quintic = (x) => {
  const u = clamp01(x);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

// ── GLSL Shaders ──
const VERT_STD = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BG_THEME_FRAG = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uBot;
  uniform vec3 uGlow;
  uniform float uKick;
  uniform float uGlowAmt;
  uniform float uHasBg;
  uniform float uBgDim;
  uniform sampler2D uBgTex;
  varying vec2 vUv;

  void main() {
    float d = distance(vUv, vec2(0.5, 0.44)) * 1.4;
    vec3 col = d < 0.5 ? mix(uTop, uMid, d * 2.0) : mix(uMid, uBot, clamp((d - 0.5) * 2.0, 0.0, 1.0));
    if (uHasBg > 0.5) {
      vec3 tex = texture2D(uBgTex, vUv).rgb;
      col = mix(tex, uMid, clamp(uBgDim, 0.0, 0.92));
      float shade = smoothstep(1.0, 0.28, vUv.y);
      col = mix(col, uBot, shade * 0.45);
    }
    float aura = exp(-distance(vUv, vec2(0.35, 0.42)) * 2.6);
    col += uGlow * aura * (0.12 + uKick * 0.08) * uGlowAmt;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const GRID_WALL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uColorB;
  uniform float uTime;
  uniform float uKick;
  uniform float uGlow;
  uniform float uCells;
  uniform float uWallIdx;
  uniform float uHasBg;
  uniform float uBgDim;
  uniform sampler2D uBgTex;
  varying vec2 vUv;

  float gridLine(vec2 coord, float width) {
    vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(0.0005));
    float d = min(grid.x, grid.y);
    return 1.0 - min(d / width, 1.0);
  }

  vec3 neonSpectrum(float t) {
    return 0.52 + 0.48 * cos(6.28318 * (t + vec3(0.00, 0.33, 0.67)));
  }

  void main() {
    float rgbPhase = vUv.x * 0.65 + vUv.y * 0.55 - uTime * 0.22 + uWallIdx * 0.17;
    vec3 rgbWave = neonSpectrum(rgbPhase);
    vec3 wallTint = mix(uColor, uColorB, clamp(vUv.x * 0.5 + vUv.y * 0.5, 0.0, 1.0));
    vec3 neonCol = mix(wallTint, rgbWave, 0.58);

    float centerGlow = 1.0 - smoothstep(0.05, 0.88, distance(vUv, vec2(0.5)));
    float pulse = (0.72 + 0.42 * uKick) * max(0.35, uGlow);

    vec3 base = vec3(0.018, 0.020, 0.048) + neonCol * (0.045 + 0.075 * centerGlow) * pulse;
    if (uHasBg > 0.5) {
      vec3 texCol = texture2D(uBgTex, vUv).rgb;
      base = mix(texCol, base, clamp(0.38 + uBgDim * 0.58, 0.22, 0.92));
    }

    float minor = gridLine(vUv * uCells, 1.25);
    float major = gridLine(vUv * (uCells * 0.25), 1.75);
    float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float border = 1.0 - smoothstep(0.0, 0.018, edgeDist);
    float corner = exp(-edgeDist * 14.0) * 0.45;

    vec3 col = base
      + neonCol * (minor * 0.58 + major * 0.48 + corner) * pulse
      + mix(rgbWave, vec3(1.0), 0.18) * border * 1.45 * pulse;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const SYNTHWAVE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uKick;
  uniform float uGlow;
  uniform vec3 uAccentA;
  uniform vec3 uAccentB;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv * 2.0 - 1.0;
    vec3 col = mix(vec3(0.03, 0.01, 0.08), vec3(0.14, 0.03, 0.22), clamp(uv.y + 0.4, 0.0, 1.0));
    vec2 sunPos = vec2(0.0, 0.28);
    float d = length((uv - sunPos) * vec2(0.65, 1.0));
    float sun = smoothstep(0.32, 0.29, d);
    float stripe = step(0.32, fract(uv.y * 18.0 - uTime * 0.25)) + smoothstep(0.18, 0.38, uv.y);
    vec3 sunCol = mix(uAccentA, vec3(1.0, 0.88, 0.35), clamp((uv.y - 0.05) * 2.6, 0.0, 1.0));
    col += sunCol * sun * clamp(stripe, 0.15, 1.0) * (1.1 + uKick * 0.35) * uGlow;
    if (uv.y < 0.02) {
      float z = 0.22 / max(0.015, 0.02 - uv.y);
      vec2 gCoord = vec2(uv.x * z * 1.6, z + uTime * 3.6);
      vec2 g = abs(fract(gCoord - 0.5) - 0.5) / max(fwidth(gCoord), vec2(0.001));
      float line = 1.0 - min(min(g.x, g.y), 1.0);
      float fog = smoothstep(14.0, 1.2, z);
      col += mix(uAccentB, uAccentA, 0.35) * line * fog * (0.9 + uKick * 0.55) * uGlow;
    }
    col += uAccentA * exp(-abs(uv.y - 0.02) * 18.0) * (0.65 + uKick * 0.45) * uGlow;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const AURORA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uKick;
  uniform float uGlow;
  uniform vec3 uAccentA;
  uniform vec3 uAccentB;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }

  void main() {
    vec2 uv = (vUv - 0.5) * 2.4;
    float t = uTime * 0.32;
    vec2 q = vec2(fbm(uv + t * 0.4), fbm(uv + vec2(5.2, 1.3) - t * 0.3));
    float f = fbm(uv + 2.2 * q + vec2(t * 0.25, -t * 0.2));
    vec3 col = vec3(0.015, 0.01, 0.04);
    col += uAccentA * pow(smoothstep(0.32, 0.85, f), 1.6) * (0.85 + uKick * 0.45) * uGlow;
    col += uAccentB * pow(smoothstep(0.45, 0.95, q.x), 2.0) * (0.8 + uKick * 0.35) * uGlow;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ── Shared Renderer & Post-Processing ──
let glCtx = null;
function ensureWebGL(W, H) {
  if (!glCtx) {
    const canvas = document.createElement("canvas");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(58, W / H, 0.1, 140);
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), 0.42, 0.45, 0.52);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    glCtx = { canvas, renderer, scene, camera, composer, bloomPass, w: 0, h: 0, key: "" };
  }
  if (glCtx.w !== W || glCtx.h !== H) {
    glCtx.w = W;
    glCtx.h = H;
    glCtx.renderer.setSize(W, H, false);
    glCtx.composer.setSize(W, H);
    glCtx.bloomPass.setSize(W, H);
    glCtx.camera.aspect = W / H;
    glCtx.camera.updateProjectionMatrix();
  }
  return glCtx;
}

// ── Texture Helpers ──
const cardPool = Array.from({ length: 8 }, () => {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  return { canvas, ctx, tex, key: "" };
});

function drawCardTexture(slot, { linesData, borderRgb, th, state, drawTokenizedLine, isCurrent = true, label = "" }) {
  const entry = cardPool[slot % cardPool.length];
  const key = JSON.stringify([borderRgb, isCurrent, label, state.theme, state.codeMode, state.glow, linesData.map((l) => [l.textKey, l.count, l.active])]);
  if (entry.key === key) return entry.tex;
  entry.key = key;

  const { canvas, ctx, tex } = entry;
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(14, 14, cw - 28, ch - 28, 28);
  ctx.fillStyle = isCurrent ? "rgba(7, 10, 20, 0.86)" : "rgba(7, 10, 20, 0.56)";
  ctx.fill();
  ctx.lineWidth = isCurrent ? 4.5 : 2.5;
  ctx.strokeStyle = `rgba(${borderRgb}, ${isCurrent ? 0.96 : 0.42})`;
  ctx.stroke();

  if (label) {
    ctx.font = `700 20px "JetBrainsMono", monospace`;
    ctx.fillStyle = `rgba(${borderRgb}, 0.72)`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(label, 40, 28);
  }

  const rowGap = 82;
  const startY = ch * 0.52 - ((linesData.length - 1) * rowGap) * 0.5;
  linesData.forEach((item, idx) => {
    const y = startY + idx * rowGap;
    const totalChars = item.tokens.reduce((s, [tx]) => s + Array.from(tx).length, 0);
    const fontSize = totalChars > 32 ? Math.max(22, Math.floor(880 / (totalChars * 0.62))) : 40;
    ctx.save();
    if (!item.active) ctx.globalAlpha = isCurrent ? 0.68 : 0.46;
    const endX = drawTokenizedLine(ctx, item.tokens, item.count, 48, y, th, fontSize, false);
    if (item.active) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(endX + 4, y - fontSize * 0.52, 5, fontSize * 1.05);
    }
    ctx.restore();
  });
  ctx.restore();
  tex.needsUpdate = true;
  return tex;
}

function slidingWindowData(rows, endIdx, activeCount, isCurrent) {
  const out = [];
  for (let i = Math.max(0, endIdx - 2); i <= endIdx && i < rows.length; i++) {
    const r = rows[i];
    const active = isCurrent && i === endIdx;
    const tokens = r.lines.flatMap((l) => l.tokens);
    out.push({ tokens, textKey: r.code, count: active ? activeCount : r.fullLen, active });
  }
  return out;
}

function singleRowData(row, rowIdx, charCount, isActive, codeMode) {
  const tokens = row.lines.flatMap((l) => l.tokens);
  return {
    label: codeMode ? `LINE ${String(rowIdx + 1).padStart(2, "0")}` : "",
    data: [{ tokens, textKey: row.code, count: charCount, active: isActive }],
  };
}

let cachedBgId = null;
let cachedBgTex = new THREE.Texture();
function getBgTexture(state) {
  if (!state.bgImage) return { hasBg: 0, tex: cachedBgTex };
  if (cachedBgId !== state.bgId) {
    cachedBgId = state.bgId;
    cachedBgTex = new THREE.Texture(state.bgImage);
    cachedBgTex.colorSpace = THREE.SRGBColorSpace;
    cachedBgTex.needsUpdate = true;
  }
  return { hasBg: 1, tex: cachedBgTex };
}

let stageTex = null;
let stageTexCanvas = null;
function getStageTexture(canvas) {
  if (!stageTex || stageTexCanvas !== canvas) {
    stageTexCanvas = canvas;
    stageTex = new THREE.CanvasTexture(canvas);
    stageTex.colorSpace = THREE.SRGBColorSpace;
    stageTex.minFilter = THREE.LinearMipmapLinearFilter;
    stageTex.magFilter = THREE.LinearFilter;
    stageTex.anisotropy = 8;
  }
  stageTex.needsUpdate = true;
  return stageTex;
}

let bokehTex = null;
function getBokehTex() {
  if (bokehTex) return bokehTex;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  bokehTex = new THREE.CanvasTexture(c);
  return bokehTex;
}

function rgbVec(rgbStr) {
  const [r, g, b] = rgbStr.split(",").map((n) => Number(n.trim()) / 255);
  return new THREE.Color(r, g, b);
}

function hexColor(hex) {
  return new THREE.Color(hex);
}

function createParticles(count, spread) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const palette = [
    [1.0, 0.32, 0.68],
    [0.10, 0.88, 1.0],
    [0.18, 0.94, 0.62],
    [1.0, 0.78, 0.16],
    [0.72, 0.45, 1.0],
    [1.0, 0.38, 0.30],
  ];
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.sin(i * 12.9898 + 0.7) * 0.5) * spread;
    pos[i * 3 + 1] = (Math.cos(i * 78.233 + 1.3) * 0.5) * spread;
    pos[i * 3 + 2] = (Math.sin(i * 41.123 + 2.1) * 0.5) * spread;
    const c = palette[i % palette.length];
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.48,
      map: getBokehTex(),
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
}

// ── Room Wall Definitions (22×22×22 room so camera stays well inside) ──
const ROOM_WALLS = [
  { id: 0, label: "WALL 01 · BACK", color: "255,72,176", colorB: "34,211,238", pos: [0, 0, -11], rot: [0, 0, 0], camRight: [1, 0, 0], camUp: [0, 1, 0], camFwd: [0, 0, -1] },
  { id: 1, label: "WALL 02 · RIGHT", color: "34,225,255", colorB: "52,211,153", pos: [11, 0, 0], rot: [0, -Math.PI / 2, 0], camRight: [0, 0, 1], camUp: [0, 1, 0], camFwd: [1, 0, 0] },
  { id: 2, label: "WALL 03 · FLOOR", color: "52,240,165", colorB: "251,191,36", pos: [0, -11, 0], rot: [-Math.PI / 2, 0, 0], camRight: [1, 0, 0], camUp: [0, 0, -1], camFwd: [0, -1, 0] },
  { id: 3, label: "WALL 04 · LEFT", color: "217,70,239", colorB: "99,102,241", pos: [-11, 0, 0], rot: [0, Math.PI / 2, 0], camRight: [0, 0, -1], camUp: [0, 1, 0], camFwd: [-1, 0, 0] },
  { id: 4, label: "WALL 05 · CEILING", color: "255,196,36", colorB: "255,82,145", pos: [0, 11, 0], rot: [Math.PI / 2, 0, 0], camRight: [1, 0, 0], camUp: [0, 0, 1], camFwd: [0, 1, 0] },
  { id: 5, label: "WALL 06 · FRONT", color: "129,140,255", colorB: "244,114,182", pos: [0, 0, 11], rot: [0, Math.PI, 0], camRight: [-1, 0, 0], camUp: [0, 1, 0], camFwd: [0, 0, 1] },
];

const ROOM_QUATS = ROOM_WALLS.map((w) => {
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...w.camRight),
    new THREE.Vector3(...w.camUp),
    new THREE.Vector3(...w.camFwd).negate(),
  );
  return new THREE.Quaternion().setFromRotationMatrix(m);
});

// ── Modular Scene Builder (bgScene + lyricMode + particles3d) ──
function buildComposedScene(gl, bgScene, lyricMode) {
  while (gl.scene.children.length) gl.scene.remove(gl.scene.children[0]);
  gl.key = `${bgScene}:${lyricMode}`;
  const bgGroup = new THREE.Group();
  const lyricGroup = new THREE.Group();
  const pts = createParticles(84, 15);
  gl.scene.add(bgGroup, lyricGroup, pts);

  const bgData = {};
  if (bgScene === "none") {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color() },
        uMid: { value: new THREE.Color() },
        uBot: { value: new THREE.Color() },
        uGlow: { value: new THREE.Color() },
        uKick: { value: 0 },
        uGlowAmt: { value: 1 },
        uHasBg: { value: 0 },
        uBgDim: { value: 0.5 },
        uBgTex: { value: cachedBgTex },
      },
      vertexShader: VERT_STD,
      fragmentShader: BG_THEME_FRAG,
      depthWrite: false,
    });
    const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(52, 52), mat);
    bgMesh.position.z = -18;
    bgGroup.add(bgMesh);
    bgData.bgMat = mat;
    bgData.bgMesh = bgMesh;
  } else if (bgScene === "rgb-room") {
    const wallGeo = new THREE.PlaneGeometry(22, 22);
    const termGeo = new THREE.PlaneGeometry(5.6, 1.96);
    bgData.wallMeshes = [];
    bgData.wallTermMeshes = [];
    for (const w of ROOM_WALLS) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: rgbVec(w.color) },
          uColorB: { value: rgbVec(w.colorB) },
          uTime: { value: 0 },
          uKick: { value: 0 },
          uGlow: { value: 1 },
          uCells: { value: 12 },
          uWallIdx: { value: w.id },
          uHasBg: { value: 0 },
          uBgDim: { value: 0.5 },
          uBgTex: { value: cachedBgTex },
        },
        vertexShader: VERT_STD,
        fragmentShader: GRID_WALL_FRAG,
      });
      const wall = new THREE.Mesh(wallGeo, mat);
      wall.position.set(...w.pos);
      wall.rotation.set(...w.rot);
      bgGroup.add(wall);
      bgData.wallMeshes.push(wall);

      const tMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, depthWrite: false });
      const tm = new THREE.Mesh(termGeo, tMat);
      const normal = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(...w.rot));
      tm.position.set(...w.pos).addScaledVector(normal, 4.5);
      tm.rotation.set(...w.rot);
      tm.visible = false;
      bgGroup.add(tm);
      bgData.wallTermMeshes.push(tm);
    }
  } else if (bgScene === "synthwave" || bgScene === "aurora") {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uKick: { value: 0 },
        uGlow: { value: 1 },
        uAccentA: { value: new THREE.Color(0xf472b6) },
        uAccentB: { value: new THREE.Color(0x22d3ee) },
      },
      vertexShader: VERT_STD,
      fragmentShader: bgScene === "synthwave" ? SYNTHWAVE_FRAG : AURORA_FRAG,
      depthWrite: false,
    });
    const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(52, 52), mat);
    bgMesh.position.z = -18;
    bgGroup.add(bgMesh);
    bgData.shaderMat = mat;
    bgData.bgMesh = bgMesh;
  } else if (bgScene === "tunnel") {
    bgData.rings = Array.from({ length: 16 }, () => {
      const r = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(8.2, 9.2, 0.35)),
        new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 }),
      );
      bgGroup.add(r);
      return r;
    });
  } else if (bgScene === "wire-cage") {
    const outer = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(7.2, 7.2, 7.2)),
      new THREE.LineBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.85 }),
    );
    const inner = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(4.4, 4.4, 4.4)),
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.8 }),
    );
    bgGroup.add(outer, inner);
    bgData.outer = outer;
    bgData.inner = inner;
  }

  const lyricData = {};
  if (lyricMode === "classic") {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 6.8),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    lyricGroup.add(mesh);
    lyricData.stageMesh = mesh;
  } else if (lyricMode === "cube-flip" || lyricMode === "dice-roll") {
    const hw = 5.2, hh = 1.83, hd = lyricMode === "dice-roll" ? 2.8 : 1.83;
    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(hw, hh, hd)),
      new THREE.LineBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.9 }),
    );
    const front = new THREE.Mesh(new THREE.PlaneGeometry(hw * 0.97, hh * 0.97), new THREE.MeshBasicMaterial({ transparent: true }));
    front.position.z = hd * 0.505;
    const prev = new THREE.Mesh(new THREE.PlaneGeometry(hw * 0.97, hh * 0.97), new THREE.MeshBasicMaterial({ transparent: true }));
    lyricGroup.add(wire, front, prev);
    Object.assign(lyricData, { wire, front, prev, hd });
  } else if (lyricMode === "prism") {
    const radius = 2.8;
    const cardW = 5.2, cardH = 1.83;
    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(radius * 2, cardH * 1.15, radius * 2)),
      new THREE.LineBasicMaterial({ color: 0x93e5ff, transparent: true, opacity: 0.65 }),
    );
    lyricGroup.add(wire);
    const faces = Array.from({ length: 4 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), new THREE.MeshBasicMaterial({ transparent: true }));
      const angle = i * (Math.PI / 2);
      m.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      m.rotation.y = angle;
      lyricGroup.add(m);
      return m;
    });
    Object.assign(lyricData, { wire, faces });
  } else if (lyricMode === "drum") {
    const faces = Array.from({ length: 7 }, () => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.83), new THREE.MeshBasicMaterial({ transparent: true }));
      lyricGroup.add(m);
      return m;
    });
    lyricData.faces = faces;
  }

  gl.data = { bgGroup, lyricGroup, pts, bgData, lyricData };
}

/**
 * Kết xuất phối hợp đa lớp 3D WebGL. Trả về false nếu người dùng dùng combo 2D thuần (Gimbal/Cursor + Nền mặc định + Classic + không hạt 3D/Bloom).
 */
export function renderComposed3D(
  ctx, W, H, t, kick, state,
  { rows, activeIdx, activeRow, activeCount, drawTokenizedLine, renderClassicStage, cursorNormX, beat },
) {
  const { bgScene, lyricMode, camMode, particles3d, bloom } = state;
  const beatOn = beat ? beat.beatShake !== false : Boolean(state.beatShake);
  const bounce = beat?.bounce || 0;
  const beatDir = (beat?.beatIdx || 0) % 2 === 0 ? 1 : -1;
  const needsWebGL = bgScene !== "none" || lyricMode !== "classic" || camMode === "flycam" || camMode === "flycam-beat" || camMode === "flycam-cursor" || camMode === "room-90" || particles3d || bloom;
  if (!needsWebGL) return false;

  const gl = ensureWebGL(W, H);
  if (gl.key !== `${bgScene}:${lyricMode}`) buildComposedScene(gl, bgScene, lyricMode);

  const th = state._theme;
  const strength = Math.max(0.15, state.gimbal);
  const { bgGroup, lyricGroup, pts, bgData, lyricData } = gl.data;

  const beatBloom = beatOn ? kick * 0.34 : kick * 0.2;
  gl.bloomPass.strength = bloom ? (bgScene === "rgb-room" ? 0.45 + beatBloom : 0.48 + beatBloom * 1.2) * state.glow : 0;
  gl.bloomPass.radius = 0.50;
  gl.bloomPass.threshold = bgScene === "rgb-room" ? 0.42 : 0.38;

  const dtRow = activeRow ? Math.max(0, t - activeRow.start) : 1;
  const flipP = easeOutBack(Math.min(1, dtRow / 0.46));

  // ── 1. Update Camera (Lia cam độc lập với nền & chữ!) ──
  const baseDist = gl.camera.aspect < 1 ? 8.2 : 6.4;
  const useRoom90 = camMode === "room-90" && bgScene === "rgb-room";
  const wantCursorPan = camMode === "cursor" || camMode === "flycam-cursor" || camMode === "gimbal-music";
  const curOffsetX = wantCursorPan ? (cursorNormX - 0.5) * (camMode === "gimbal-music" ? 1.5 : 2.4) * strength : 0;
  const curZoom = camMode === "cursor" ? 1.8 : 0;

  if (useRoom90) {
    // Chế độ Xoay phòng 90°: dùng 5 tường riêng lẻ như RGB Neon Room
    const cycle = [0, 1, 2, 3, 4];
    const turns = [{ at: rows[0]?.start ?? 0, wall: 0, rowIdx: 0 }];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r.frame && r.start - turns.at(-1).at >= 2.6) {
        turns.push({ at: r.start, wall: cycle[turns.length % cycle.length], rowIdx: i });
      }
    }
    let k = 0;
    while (k + 1 < turns.length && turns[k + 1].at <= t) k++;
    const currW = turns[k].wall;
    const prevW = k > 0 ? turns[k - 1].wall : currW;
    const rawP = k > 0 ? clamp01((t - turns[k].at) / 0.85) : 1;
    const transP = quintic(rawP);

    if (k > 0) gl.camera.quaternion.slerpQuaternions(ROOM_QUATS[prevW], ROOM_QUATS[currW], transP);
    else gl.camera.quaternion.copy(ROOM_QUATS[0]);

    const drift = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(Math.cos(t * 0.45) * 0.035 * strength, Math.sin(t * 0.55) * 0.045 * strength, 0),
    );
    gl.camera.quaternion.multiply(drift);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(gl.camera.quaternion);
    const beatPull = beatOn ? kick * 0.45 * strength : kick * 0.1;
    const pull = (k > 0 ? Math.sin(rawP * Math.PI) * 1.4 : 0) - beatPull;
    gl.camera.position.copy(fwd).multiplyScalar(-3.2 - pull);
    if (beatOn) {
      gl.camera.position.y += kick * 0.08 * strength;
      gl.camera.rotateZ(bounce * beatDir * 0.024 * strength);
    }
    gl.camera.fov = (gl.camera.aspect < 1 ? 66 : 52) + kick * (beatOn ? 3.4 * strength : 0.9);
    gl.camera.updateProjectionMatrix();

    // Tắt lyricGroup ở giữa nếu đang bám lên 5 mặt tường
    lyricGroup.visible = lyricMode !== "classic";
    if (bgData.wallTermMeshes) {
      bgData.wallTermMeshes.forEach((tm, idx) => {
        if (lyricMode !== "classic" || !rows.length) { tm.visible = false; return; }
        const isCur = idx === currW;
        const isPrev = k > 0 && idx === prevW && rawP < 0.95;
        if (!isCur && !isPrev) { tm.visible = false; return; }
        const rIdx = isCur ? activeIdx : Math.max(0, turns[k].rowIdx - 1);
        const r = rows[rIdx];
        if (!r) { tm.visible = false; return; }
        tm.visible = true;
        const data = slidingWindowData(rows, rIdx, isCur ? activeCount : r.fullLen, isCur);
        tm.material.map = drawCardTexture(idx, {
          linesData: data,
          borderRgb: ROOM_WALLS[idx].color,
          th, state, drawTokenizedLine,
          isCurrent: isCur,
          label: ROOM_WALLS[idx].label,
        });
        tm.material.opacity = isCur ? 1 : (1 - transP) * 0.65;
        tm.material.needsUpdate = true;
      });
    }
  } else {
    // Chế độ Flycam Orbit (Video 2) / Macro Cursor / Gimbal:
    // Toàn bộ khối chữ ở tâm (0,0,0), camera bay lượn mượt phía trước để thấy chiều sâu căn phòng 3D!
    lyricGroup.visible = true;
    if (bgData.wallTermMeshes) bgData.wallTermMeshes.forEach((tm) => { tm.visible = false; });

    const isGimbalMusic = camMode === "gimbal-music";
    const isGimbalBeat = camMode === "gimbal-beat";
    const isFlyBeat = camMode === "flycam-beat";
    const isFly = camMode === "flycam" || camMode === "flycam-cursor";
    const bp = Number.isFinite(beat?.beatPhase) ? beat.beatPhase : t * (Math.max(90, state.bpm || 140) / 60);

    const yaw = isFlyBeat
      ? Math.sin(bp * Math.PI * 0.5) * 0.44 * strength
      : isGimbalBeat
        ? Math.sin(bp * Math.PI * 0.5) * 0.08 * strength
        : isGimbalMusic
          ? Math.sin(bp * Math.PI * 0.25) * 0.14 * strength
          : isFly
            ? Math.sin(t * 0.42) * 0.34 * strength
            : camMode === "cursor"
              ? -0.10 * strength
              : Math.sin(t * 0.55) * 0.06 * strength;
    const pitch = isFlyBeat
      ? Math.sin(bp * Math.PI) * 0.19 * strength
      : isGimbalBeat
        ? Math.cos(bp * Math.PI) * 0.06 * strength
        : isGimbalMusic
          ? Math.cos(bp * Math.PI * 0.25) * 0.07 * strength
          : isFly
            ? Math.sin(t * 0.29 + 0.6) * 0.16 * strength
            : camMode === "cursor"
              ? 0.07 * strength
              : Math.cos(t * 0.45) * 0.04 * strength;
    const roll = isFlyBeat
      ? -Math.cos(bp * Math.PI * 0.5) * 0.095 * strength
      : isGimbalBeat
        ? Math.sin(bp * Math.PI * 0.5) * 0.072 * strength
        : isGimbalMusic
          ? Math.sin(bp * Math.PI * 0.25) * 0.045 * strength
          : isFly
            ? Math.cos(t * 0.35) * 0.06 * strength
            : Math.sin(t * 0.4) * 0.03 * strength;

    const beatZoom3D = beatOn ? kick * (isFlyBeat || isGimbalBeat ? 0.78 : 0.62) * strength : kick * 0.12;
    const swoopDolly = isFlyBeat
      ? Math.cos(bp * Math.PI) * 0.65 * strength
      : isGimbalBeat
        ? -Math.cos(bp * Math.PI) * 1.15 * strength
        : isGimbalMusic
          ? -(2.3 + 1.25 * (0.5 - 0.5 * Math.cos(bp * Math.PI * 0.5))) * strength
          : isFly
            ? Math.sin(t * 0.31) * 0.85 * strength
            : 0;
    const rDist = Math.max(2.9, baseDist - curZoom + swoopDolly - beatZoom3D);
    const beatX = beatOn ? bounce * beatDir * 0.18 * strength : 0;
    const beatY = beatOn ? kick * 0.10 * strength : 0;
    gl.camera.position.set(
      rDist * Math.sin(yaw) + curOffsetX + beatX,
      rDist * Math.sin(pitch) + beatY,
      rDist * Math.cos(yaw),
    );
    gl.camera.lookAt(curOffsetX * 0.65, 0, 0);
    gl.camera.rotateZ(roll + (beatOn ? bounce * beatDir * 0.032 * strength : 0));
    const beatFovPulse = kick * (beatOn ? (isFlyBeat || isGimbalBeat ? 4.8 : 3.8) * strength : 0.8)
      + (isFlyBeat ? Math.cos(bp * Math.PI) * 2.2 * strength : isGimbalMusic ? -4.2 * strength : 0);
    gl.camera.fov = (gl.camera.aspect < 1 ? (bgScene === "rgb-room" ? 68 : 62) : (bgScene === "rgb-room" ? 54 : 48)) + beatFovPulse;
    gl.camera.updateProjectionMatrix();
  }

  // ── 2. Update Background Scene ──
  const bgInfo = getBgTexture(state);
  if (bgScene === "none") {
    bgData.bgMat.uniforms.uTop.value.copy(hexColor(th.bgTop));
    bgData.bgMat.uniforms.uMid.value.copy(hexColor(th.bgMid));
    bgData.bgMat.uniforms.uBot.value.copy(hexColor(th.bgBot));
    bgData.bgMat.uniforms.uGlow.value.copy(rgbVec(th.glow));
    bgData.bgMat.uniforms.uKick.value = kick;
    bgData.bgMat.uniforms.uGlowAmt.value = state.glow;
    bgData.bgMat.uniforms.uHasBg.value = bgInfo.hasBg;
    bgData.bgMat.uniforms.uBgDim.value = state.bgDim;
    bgData.bgMat.uniforms.uBgTex.value = bgInfo.tex;
    // Khóa nền 2D theo góc camera để luôn phủ kín khung hình
    bgData.bgMesh.position.copy(gl.camera.position).add(new THREE.Vector3(0, 0, -24).applyQuaternion(gl.camera.quaternion));
    bgData.bgMesh.quaternion.copy(gl.camera.quaternion);
  } else if (bgScene === "rgb-room") {
    bgData.wallMeshes.forEach((wall, idx) => {
      wall.material.uniforms.uTime.value = t;
      wall.material.uniforms.uKick.value = kick;
      wall.material.uniforms.uGlow.value = state.glow;
      wall.material.uniforms.uHasBg.value = idx === 0 ? bgInfo.hasBg : 0;
      wall.material.uniforms.uBgDim.value = state.bgDim;
      wall.material.uniforms.uBgTex.value = bgInfo.tex;
    });
  } else if (bgScene === "synthwave" || bgScene === "aurora") {
    bgData.shaderMat.uniforms.uTime.value = t;
    bgData.shaderMat.uniforms.uKick.value = kick;
    bgData.shaderMat.uniforms.uGlow.value = state.glow;
    bgData.shaderMat.uniforms.uAccentA.value.copy(rgbVec(th.glow));
    bgData.shaderMat.uniforms.uAccentB.value.copy(rgbVec(th.heart));
    bgData.bgMesh.position.copy(gl.camera.position).add(new THREE.Vector3(0, 0, -24).applyQuaternion(gl.camera.quaternion));
    bgData.bgMesh.quaternion.copy(gl.camera.quaternion);
  } else if (bgScene === "tunnel") {
    const beatHz = Math.max(1, (state.bpm || 128) / 60);
    bgData.rings.forEach((r, k) => {
      const phase = ((t * beatHz * 0.4 + k / bgData.rings.length) % 1);
      r.position.z = phase * 26 - 18;
      r.rotation.z = (t * 0.3 + phase * 0.9) * strength;
      r.scale.setScalar(1 + kick * 0.06);
      r.material.color.copy(rgbVec(th.glow));
      r.material.opacity = Math.sin(phase * Math.PI) * 0.85;
    });
  } else if (bgScene === "wire-cage") {
    bgData.outer.material.color.copy(rgbVec(th.glow));
    bgData.inner.material.color.copy(rgbVec(th.heart));
    bgData.outer.rotation.set(t * 0.35 * strength, t * 0.55 * strength, t * 0.2 * strength);
    bgData.inner.rotation.set(-t * 0.45 * strength, t * 0.65 * strength, -t * 0.25 * strength);
    bgGroup.scale.setScalar(1 + kick * (beatOn ? 0.15 : 0.08));
  }

  // ── 3. Update Lyric Stage ──
  if (lyricGroup.visible) {
    lyricGroup.scale.setScalar(beatOn ? 1 + kick * 0.072 * strength : 1);
    if (lyricMode === "classic") {
      const stageCanvas = renderClassicStage();
      lyricData.stageMesh.material.map = getStageTexture(stageCanvas);
      const scaleW = Math.max(1, gl.camera.aspect / 0.5625);
      lyricData.stageMesh.scale.set(Math.min(1.5, scaleW), Math.min(1.5, scaleW), 1);
      lyricGroup.rotation.set(0, 0, 0);
    } else if (lyricMode === "cube-flip" || lyricMode === "dice-roll") {
      const { wire, front, prev, hd } = lyricData;
      wire.material.color.copy(rgbVec(th.glow));
      const rollY = lyricMode === "dice-roll" && activeIdx % 2 === 1;
      const transA = (1 - flipP) * (Math.PI * 0.5);
      lyricGroup.rotation.x = rollY ? 0 : transA;
      lyricGroup.rotation.y = rollY ? transA : 0;

      if (activeRow) {
        front.visible = true;
        const { label, data } = singleRowData(activeRow, activeIdx, activeCount, true, state.codeMode);
        front.material.map = drawCardTexture(0, { linesData: data, borderRgb: th.glow, th, state, drawTokenizedLine, isCurrent: true, label });
      } else {
        front.visible = false;
      }
      if (activeIdx > 0 && flipP < 0.96) {
        prev.visible = true;
        const pr = rows[activeIdx - 1];
        const { label, data } = singleRowData(pr, activeIdx - 1, pr.fullLen, false, state.codeMode);
        prev.material.map = drawCardTexture(1, { linesData: data, borderRgb: th.glow, th, state, drawTokenizedLine, isCurrent: false, label });
        if (rollY) {
          prev.position.set(-hd * 0.505, 0, 0);
          prev.rotation.set(0, -Math.PI * 0.5, 0);
        } else {
          prev.position.set(0, hd * 0.505, 0);
          prev.rotation.set(-Math.PI * 0.5, 0, 0);
        }
      } else {
        prev.visible = false;
      }
    } else if (lyricMode === "prism") {
      const { wire, faces } = lyricData;
      wire.material.color.copy(rgbVec(th.glow));
      const smoothIdx = activeIdx - (1 - flipP);
      lyricGroup.rotation.set(0, -smoothIdx * (Math.PI * 0.5), 0);
      faces.forEach((f, slot) => {
        let bestIdx = activeIdx;
        for (let d = -1; d <= 2; d++) {
          if (((activeIdx + d) % 4 + 4) % 4 === slot) { bestIdx = activeIdx + d; break; }
        }
        if (bestIdx < 0 || bestIdx >= rows.length) { f.visible = false; return; }
        f.visible = true;
        const r = rows[bestIdx];
        const isCur = bestIdx === activeIdx;
        const count = isCur ? activeCount : bestIdx < activeIdx ? r.fullLen : Math.min(r.fullLen, 10);
        const { label, data } = singleRowData(r, bestIdx, count, isCur, state.codeMode);
        f.material.map = drawCardTexture(slot, { linesData: data, borderRgb: th.glow, th, state, drawTokenizedLine, isCurrent: isCur, label });
        f.material.opacity = isCur ? 1 : 0.62;
      });
    } else if (lyricMode === "drum") {
      const radius = 5.2;
      const step = 0.44;
      const smoothIdx = activeIdx - (1 - flipP);
      lyricGroup.position.z = -radius;
      lyricData.faces.forEach((f, slot) => {
        const idx = activeIdx + (slot - 3);
        if (idx < 0 || idx >= rows.length) { f.visible = false; return; }
        const theta = (idx - smoothIdx) * step;
        if (Math.abs(theta) > Math.PI * 0.48) { f.visible = false; return; }
        f.visible = true;
        const r = rows[idx];
        const isCur = idx === activeIdx;
        const count = isCur ? activeCount : idx < activeIdx ? r.fullLen : Math.min(r.fullLen, 14);
        const { label, data } = singleRowData(r, idx, count, isCur, state.codeMode);
        f.material.map = drawCardTexture(slot, { linesData: data, borderRgb: th.glow, th, state, drawTokenizedLine, isCurrent: isCur, label });
        f.material.opacity = isCur ? 1 : Math.max(0.2, Math.cos(theta) ** 1.5);
        f.position.set(0, -radius * Math.sin(theta), radius * Math.cos(theta));
        f.rotation.set(theta, 0, 0);
      });
    }
  }

  pts.visible = Boolean(particles3d);
  pts.rotation.y = t * 0.08;
  pts.rotation.x = Math.sin(t * 0.14) * 0.06;

  gl.composer.render();
  ctx.drawImage(gl.canvas, 0, 0, W, H);
  return true;
}
