// Mẫu "Cửa sổ lỗi": máy tính đời cũ bị "lỗi tim", mỗi câu hát bật lên một hộp báo lỗi, tới đoạn bốc thì cửa sổ bị kéo lê thành cả vệt dài.

import { fitOf } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, biteShots, clamp, deepen, dice, ease, flat, join2, light, mix, mix3, scale3, shape2, short, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { createStickers } from "./stickers.js";

const REEL = ["troi", "phuong", "bien", "troi"];
const KEEP = 4; // số cửa sổ cũ còn nằm lại trên màn
const TRAIL = 13;
const TITLES = ["Lỗi 404: không tìm thấy em", "nguoi_yeu.exe ngừng chạy", "Cảnh báo: tim quá tải", "Bộ nhớ đầy vì nhớ", "Mất kết nối với crush", "Lỗi: chưa lưu kỷ niệm", "Virus tương tư", "Không thể xoá: ký_ức", "Hệ thống cảm xúc", "Đang tải tình yêu… 99%"];
const PAIRS = [["Yêu tiếp", "Thôi"], ["Thử lại", "Bỏ qua"], ["Nhắn tin", "Huỷ"], ["Đồng ý", "Đồng ý"], ["Ôm cái", "Dỗi"]];
const ICONS = [["puff", "tim.exe"], ["daisy", "hoa.png"], ["star", "nhạc"], ["bow", "nơ.zip"], ["cherry", "crush"]];

const BACK = `uniform sampler2D u_pic; uniform vec2 u_size, u_fit; uniform vec3 u_hot, u_cool; uniform float u_time, u_kick, u_gain, u_own;
void main() {
  vec2 grid = vec2(180.0, 320.0), cell = (floor(v_uv * grid) + 0.5) / grid;
  vec2 q = mix(v_uv, cell, 0.9);
  vec3 c = textureLod(u_pic, (q - 0.5) * u_fit * 0.96 + 0.5, 1.0).rgb;
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  vec2 id = floor(v_uv * grid); float bayer = fract(dot(mod(id, 4.0), vec2(0.25, 0.5625)) + 0.5 * mod(floor(id.x * 0.5) + floor(id.y * 0.5), 2.0));
  c = floor(c * 11.0 + bayer * 0.8) / 11.0; c = pow(c, vec3(2.2));
  c = mix(c, mix(mix(u_hot, vec3(1.0), 0.45), mix(u_cool, vec3(1.0), 0.45), v_uv.y), 0.30 - 0.12 * u_own);
  vec2 p = (v_uv - 0.5) * vec2(9.0, 16.0);
  c *= 0.94 + 0.08 * sin(v_uv.y * u_size.y * 0.785);
  c += 0.16 * u_kick * exp(-length(p) * 0.25);
  o = vec4(c * u_gain, 1.0);
}`;

export const popup = {
  id: "popup",
  name: "Cửa sổ lỗi",
  tags: ["code", "teen", "remix", "photo"],
  pace: [2, 2],
  fonts: ['400 {}px "VT323", "JetBrainsMono"', '900 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [dos, big], shots, theme, title, seconds }) {
    const scenes = biteShots(shots, 4, 15).map((s, i) => {
      const body = wrap(big, s.words, { width: 6.2, size: 1.75, gap: 0.24, lead: 1.22, most: 3, tall: 5.4 });
      const wide = Math.max(5.6, Math.max(...body.words.map((w) => Math.abs(w.cx) + w.wide / 2)) * 2 + 0.9);
      const loud = i % 3 === 2 || s.kind === "beat";
      return {
        ...s, i, ...body, wide, high: body.height + 2.75, loud, name: dos.shape(s.kind === "title" ? "Đang mở bài hát…" : TITLES[Math.floor(dice(i, 4) * TITLES.length)]),
        pair: PAIRS[Math.floor(dice(i, 5) * PAIRS.length)].map((x) => dos.shape(x)), icon: Math.floor(dice(i, 6) * 3),
        x: spin(i, 1) * (4.35 - wide / 2) * 0.9, y: 0.9 + spin(i, 2) * 3.1, way: spin(i, 3) > 0 ? 1 : -1,
      };
    });
    const stickers = createStickers(gpu, [...ICONS.map(([x]) => x), "spark"]);
    const [hot, cool] = [vivid(light(theme.id), 1.9), vivid(light(theme.fn), 1.9)];
    return {
      scenes, film, dos, seconds, stickers, prog: gpu.backdrop(BACK), big, chrome: Array.from({ length: KEEP + 2 }, () => new Batch(1024)), tray: new Batch(512), said: Array.from({ length: KEEP + 1 }, () => new Batch(64)), hot, cool, bar: deepen(scale3(hot, 0.62), 0.20), bar2: deepen(scale3(cool, 0.62), 0.20), mark: deepen(hot, 0.13), face: mix3([0.72, 0.70, 0.76], hot, 0.07),
      labels: ICONS.map(([, x]) => dos.shape(x)), start: dos.shape("Bắt đầu"), task: dos.shape(short(title, 16) || "bài hát"), bang: dos.shape("!"), ask: dos.shape("?"),
    };
  },

  slide(s, t) { return t - s.scenes[shotAt(s.scenes, t)].at < 0.2 ? 0.02 : 0.006; },

  /** Khối nổi kiểu máy tính cũ: mép trên trái sáng, mép dưới phải tối. */
  plate(out, m, w, h, face, sunk = false) {
    const [hi, lo] = sunk ? [[0.10, 0.09, 0.13], [1, 1, 1]] : [[1, 1, 1], [0.10, 0.09, 0.13]];
    shape2(out, m, w, h, { color: lo });
    shape2(out, join2(m, turn2(1, 1, 0, -0.03, 0.03)), w - 0.06, h - 0.06, { color: hi });
    shape2(out, m, w - 0.12, h - 0.12, { color: face });
  },

  /** Một cửa sổ, tâm ở `m`; vỏ vẽ vào `out`, lời vẽ vào `said`. Bản nằm trong vệt kéo thì chỉ có vỏ, không có `said`. */
  window(s, out, said, scene, m, t, { now = true, press = 0 } = {}) {
    const ghost = !said;
    const { wide: w, high: h } = scene;
    const at = (x, y, g = 1) => join2(m, turn2(g, g, 0, x, y));
    shape2(out, at(0.14, -0.18), w, h, { color: [0, 0, 0], alpha: ghost ? 0.12 : 0.38, soft: 0.06 });
    popup.plate(out, m, w, h, s.face);
    const top = h / 2 - 0.45;
    const parts = ghost ? 2 : 10; // cửa sổ trong vệt kéo chỉ ló mép, khỏi vẽ kỹ
    for (let k = 0; k < parts; k++) shape2(out, at(-w / 2 + 0.1 + ((k + 0.5) * (w - 0.2)) / parts, top), (w - 0.2) / parts + 0.01, 0.66, { color: now ? mix3(s.bar, s.bar2, k / (parts - 1)) : scale3([0.42, 0.40, 0.46], 1 - k * 0.03) });
    const size = Math.min(0.62, (w - 2.1) / scene.name.width);
    stamp(out, scene.name, at(-w / 2 + 0.24 + (scene.name.width * size) / 2, top, size), { color: [1, 1, 1], grow: 0.006 });
    (ghost ? [0] : [0, 1]).forEach((k) => {
      const spot = at(w / 2 - 0.42 - k * 0.56, top);
      popup.plate(out, spot, 0.5, 0.48, s.face);
      if (k) shape2(out, join2(spot, turn2(1, 1, 0, 0, -0.10)), 0.24, 0.07, { color: [0.02, 0.02, 0.03] });
      else for (const r of [0.785, -0.785]) shape2(out, join2(spot, turn2(1, 1, r)), 0.32, 0.075, { color: [0.02, 0.02, 0.03] });
    });
    const foot = -h / 2 + 0.72;
    if (!ghost) {
      for (const word of scene.words) {
        const hit = t - word.t;
        if (now && hit < -0.02) continue;
        const pop = now ? 1 + 0.22 * Math.exp(-Math.max(0, hit) * 14) : 1;
        stamp(said, word.shape, at(word.cx, word.cy + 0.18, word.size * pop), { color: now && hit < 0.22 ? s.mark : [0.012, 0.010, 0.02] });
      }
    }
    // Biểu tượng nằm cạnh hai nút
    const icon = at(-w / 2 + 0.72, foot);
    if (ghost && scene.icon !== 2) shape2(out, icon, 0.8, 0.8, { color: scene.icon ? [1, 0.62, 0.02] : [0.80, 0.02, 0.05], line: 0.4 });
    else if (scene.icon === 0) {
      shape2(out, icon, 0.86, 0.86, { color: [0.80, 0.02, 0.05], line: 0.43 });
      for (const r of [0.785, -0.785]) shape2(out, join2(icon, turn2(1, 1, r)), 0.52, 0.13, { color: [1, 1, 1] });
    } else if (scene.icon === 1) {
      out.push([icon[4], icon[5], 0], [icon[2], icon[3], 0], [-icon[0], -icon[1], 0], { box: [-0.42, -0.5, 0.42, 0.5], color: [1, 0.62, 0.02], kind: KIND.tri });
      stamp(out, s.bang, join2(icon, turn2(0.8, 0.8, 0, 0, -0.05)), { color: [0.02, 0.02, 0.03], grow: 0.03 });
    } else out.sticker(icon, 1.15, 1.15, s.stickers.cells.puff);
    scene.pair.forEach((shape, k) => {
      const spot = at(w / 2 - 1.17 - (1 - k) * 2.1, foot);
      popup.plate(out, spot, 2.0, 0.78, s.face, k === 0 && press > 0.5);
      stamp(out, shape, join2(spot, turn2(0.56, 0.56)), { color: [0.02, 0.02, 0.03], grow: 0.006 });
      if (k === 0) shape2(out, spot, 1.8, 0.58, { color: [0.05, 0.05, 0.07], kind: KIND.frame, line: 0.022, alpha: 0.6 });
    });
  },

  slice(s, t, pulse) {
    const layers = [];
    const sheet = (batch, font) => { layers.push({ batch: batch.clear(), atlas: font.texture, fill: s.stickers.tex }); return batch; };
    let out = sheet(s.chrome[0], s.dos);
    const kick = pulse.kick(t, 9);
    const heat = pulse.heat(t);
    const beat = pulse.beat(t);
    const i = shotAt(s.scenes, s.now);
    const cells = s.stickers.cells;
    // Biểu tượng trên màn hình nền
    ICONS.forEach(([name], k) => {
      const [x, y] = [-3.72, 6.95 - k * 1.95];
      const hop = kick * 0.12 * (k % 2 === beat.i % 2 ? 1 : 0);
      out.sticker(turn2(1, 1, 0.08 * sway(t, k), x, y + hop), 1.15, 1.15, cells[name]);
      stamp(out, s.labels[k], turn2(0.5, 0.5, 0, x + 0.02, y - 0.80), { color: [0, 0, 0], alpha: 0.6, soft: 0.06, grow: 0.03 });
      stamp(out, s.labels[k], turn2(0.5, 0.5, 0, x, y - 0.78), { color: [1, 1, 1] });
    });

    // Cửa sổ cũ còn nằm lại, cửa sổ mới bật lên trên cùng
    let tip = null;
    for (let k = Math.min(KEEP, i); k >= 0; k--) {
      const scene = s.scenes[i - k];
      const since = t - s.scenes[i].at;
      const now = k === 0;
      const age = t - scene.at;
      const shake = now ? 0.10 * Math.exp(-age * 9) * Math.sin(age * 70) + kick * 0.07 * heat * (beat.i % 2 ? 1 : -1) : 0;
      let [x, y] = [scene.x + shake, scene.y];
      out = sheet(s.chrome[k + 1], s.dos);
      const said = sheet(s.said[k], s.big);
      const size = now ? ease.back(clamp((age + 0.06) / 0.15)) : k === KEEP ? 1 - clamp(since / 0.12) : 1;
      if (size <= 0.02) continue;
      if (scene.loud) {
        // Bị chuột lôi đi lượn một vòng, để lại cả vệt cửa sổ phía sau
        const long = Math.max(0.5, Math.min(1.5, scene.until - scene.at));
        const path = (v) => { const a = v * 4.6; const r = 1.1 + v * 1.7; return [clamp(scene.way * (Math.sin(a) * r), scene.wide / 2 - 4.4, 4.4 - scene.wide / 2), 1.0 + Math.cos(a) * r * 1.25 - 1.1]; };
        const go = ease.inOut(clamp((age - 0.10) / long) * 0.5 + 0.5) * 2 - 1;
        const reach = now ? clamp(go) : 1;
        const many = Math.round(reach * TRAIL);
        for (let g = 0; g < many; g++) { const [gx, gy] = path((g / TRAIL)); popup.window(s, out, null, scene, turn2(1, 1, 0, gx, gy), t, { now }); }
        [x, y] = path(reach);
        x += shake;
      }
      const m = turn2(size, size, 0, x, y);
      popup.window(s, out, said, scene, m, t, { now, press: now && t > scene.until - 0.16 ? 1 : 0 });
      if (now) tip = scene.loud ? [x + scene.wide / 2 - 1.6, y + scene.high / 2 - 0.45] : [x + scene.wide / 2 - 2.9, y - scene.high / 2 + 0.6];
    }

    // Thanh tác vụ
    out = sheet(s.tray, s.dos);
    const B = -7.42;
    popup.plate(out, turn2(1, 1, 0, 0, B), 9.3, 1.16, s.face);
    popup.plate(out, turn2(1, 1, 0, -3.35, B), 2.1, 0.86, s.face, beat.age < 0.12 && beat.bar === 0);
    out.sticker(turn2(1, 1, 0, -4.02, B + 0.01), 0.6 * (1 + kick * 0.2), 0.6 * (1 + kick * 0.2), cells.puff);
    stamp(out, s.start, turn2(0.5, 0.5, 0, -3.0, B), { color: [0.02, 0.02, 0.03], grow: 0.016 });
    popup.plate(out, turn2(1, 1, 0, -0.12, B), 4.1, 0.86, s.face, true);
    const task = Math.min(0.62, 3.7 / s.task.width);
    stamp(out, s.task, turn2(task, task, 0, -0.12, B + 0.05), { color: [0.02, 0.02, 0.03] });
    shape2(out, turn2(1, 1, 0, -2.07 + (3.9 * clamp(t / s.seconds)) / 2, B - 0.34), 3.9 * clamp(t / s.seconds), 0.08, { color: s.bar });
    popup.plate(out, turn2(1, 1, 0, 3.22, B), 2.25, 0.86, s.face, true);
    stamp(out, s.dos.shape(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(s.now % 60)).padStart(2, "0")}`), turn2(0.7, 0.7, 0, 3.22, B), { color: [0.02, 0.02, 0.03], grow: 0.01 });

    // Con trỏ chuột
    if (tip) {
      const [x, y] = tip;
      for (const [g, color] of [[1.28, [0.02, 0.02, 0.03]], [1, [1, 1, 1]]]) {
        const m = turn2(g, g, 0, x + 0.18, y - 0.24);
        shape2(out, join2(m, turn2(1, 1, 0.42, 0.10, -0.30)), 0.15, 0.42, { color });
        const a = 2.0;
        const [c, r] = [Math.cos(a) * g, Math.sin(a) * g];
        out.push([m[4], m[5], 0], [c, r, 0], [-r, c, 0], { box: [-0.27, -0.27, 0.36, 0.27], color, kind: KIND.tri });
      }
    }
    for (let k = 0; k < 6; k++) { const shine = Math.max(0, Math.sin(t * (2 + dice(k, 1)) + k * 2.1)) ** 5 * 0.9; out.sticker(turn2(1, 1, 0, spin(k, 2) * 4, spin(k, 3) * 7), shine, shine, cells.spark, { alpha: 0.9 }); }
    return { view: { vp: flat(), lens: FLAT_LENS, wave: 0 }, layers };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const i = shotAt(s.scenes, t);
    const kick = pulse.kick(t, 7);
    const plate = s.film.plate(Math.floor(i / 4), t, { slot: "popup", reel: REEL, small: 2, kick });
    return { prog: s.prog, values: { u_pic: plate.tex, u_fit: fitOf(plate, aspect), u_hot: s.hot, u_cool: s.cool, u_time: t, u_kick: kick, u_own: s.film.count ? 1 : 0, u_gain: 1.12 - dim * 0.4 } };
  },

  post(s, t, pulse) {
    const heat = pulse.heat(t);
    const kick = pulse.kick(t, 12);
    const bung = pulse.bung(t);
    return { tone: 0, cut: 1.25, glow: 0.14, sat: 1.08, vig: 0.18, grain: 0.025, scan: 0.10, barrel: 0.02, zoom: 1.02 + kick * 0.012 * heat, split: kick * kick * 0.07 * heat + Math.exp(-bung * 4) * 0.5, glitch: Math.exp(-bung * 6) * 0.9 + (heat > 0.75 && kick > 0.92 ? 0.25 : 0), seed: Math.floor(t * 30) % 211 };
  },
};
