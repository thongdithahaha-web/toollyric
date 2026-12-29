// Mẫu "Tin nhắn": lời hát thành cuộc trò chuyện lúc nửa đêm, có dấu đang gõ, bong bóng bật lên đúng câu.

import { crop } from "./footage.js";
import { Batch } from "./gpu.js";
import { FLAT_LENS, clamp, deepen, dice, ease, flat, heart, inkOn, light, luma, mix, mix3, scale3, shape2, short, shotAt, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { createScreen } from "./screen.js";

const REEL = ["trang", "pho", "bien", "thanhpho"];
const [SIZE, PAD, FLOOR, ROOF] = [0.64, 0.42, -4.55, 5.1];
const RISE = 0.32;

export const chat = {
  id: "chat",
  name: "Tin nhắn",
  tags: ["chill", "photo"],
  pace: [8, 4],
  fonts: ['500 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [plain], shots, theme, title, sub }) {
    const sung = shots.filter((s) => s.kind === "line");
    // Bong bóng đầu là tấm ảnh kèm tên bài; cứ vài câu lại gửi thêm một ảnh.
    const all = [{ photo: true, at: 0.15, until: 1, words: [], mine: true, pic: 0 }];
    (sung.length ? sung : shots).forEach((s, i) => {
      const mine = Math.floor(i / 2) % 2 === 1;
      if (i && i % 5 === 0 && film.count > 1) all.push({ photo: true, at: Math.max(0.3, s.at - 0.35), words: [], mine, pic: all.length });
      const body = wrap(plain, s.words, { width: 5.7, size: SIZE, gap: 0.27, lead: 1.32, most: 5, align: -1 });
      const wide = Math.max(...body.words.map((w) => w.cx + w.wide / 2)) - Math.min(...body.words.map((w) => w.cx - w.wide / 2));
      all.push({ ...s, ...body, wide, mine, heart: dice(i, 4) < 0.22 });
    });
    const list = all.map((b, i) => ({ ...b, i, w: b.photo ? 4 : b.wide + PAD * 2, h: b.photo ? 4.9 : b.height + PAD * 1.1, gap: i && all[i - 1].mine === b.mine ? 0.14 : 0.42 }));
    const hot = vivid(light(theme.id), 1.9);
    const pale = mix3(hot, scale3(hot, 0.35), 0.45);
    const mine = luma(pale) > 0.34 ? pale : deepen(pale, 0.19); // bong bóng của mình: sáng hẳn thì chữ đen, còn lại đủ sậm cho chữ trắng
    return {
      scenes: shots, list, film, plain, live: new Batch(1024), top: new Batch(512), faces: new Batch(16), cards: [new Batch(4), new Batch(4), new Batch(4)], screen: createScreen(gpu),
      mine, ink: inkOn(mine), hot, theirs: mix3([0.045, 0.045, 0.055], hot, 0.02), name: plain.shape(short(title, 22) || "Người ấy"), sub: plain.shape(short(sub, 26) || "Đang hoạt động"),
      hint: plain.shape("Nhắn tin"),
    };
  },

  slide: () => 0.03,

  slice(s, t, pulse) {
    const out = s.live.clear();
    const top = s.top.clear();
    const faces = s.faces.clear();
    const kick = pulse.kick(t, 7);
    const white = [1, 1, 1];
    const { list } = s;
    const now = shotAt(list, t);
    const next = list[now + 1];
    // Người kia đang gõ: ba chấm nhún trước khi tin tới.
    const typing = next && !next.mine && !next.photo && next.at - t < 0.75 ? clamp((t - (next.at - 0.75)) / 0.18) : 0;
    let y = FLOOR + typing * 1.15;
    const cards = [];
    for (let n = now; n >= 0 && y < ROOF; n--) {
      const b = list[n];
      const e = ease.back((t - b.at) / RISE);
      const room = ease.out((t - b.at) / (RISE * 0.8));
      const mid = y + b.h / 2;
      y += (b.h + b.gap) * room;
      const x = b.mine ? 4.05 - b.w / 2 : -3.2 + b.w / 2;
      const grow = Math.max(0.01, mix(0.3, 1, e)) * (n === now ? 1 + kick * 0.012 : 1);
      const corner = [x + (b.mine ? b.w / 2 : -b.w / 2) * (1 - grow), mid - (b.h / 2) * (1 - grow)];
      const alpha = clamp(room * 1.6) * clamp((ROOF + 0.7 - mid + b.h / 2) / 1.4);
      const m = turn2(grow, grow, 0, corner[0], corner[1]);
      if (b.photo) {
        const card = s.cards[cards.length];
        if (!card) continue;
        const plate = s.now.pics.get(b.pic);
        if (!plate) continue;
        card.clear();
        card.photo(m, b.w, b.h, crop(plate, b.w / b.h), { line: 0.5, alpha });
        cards.push({ batch: card, atlas: s.plain.texture, fill: plate.tex });
        continue;
      }
      shape2(out, m, b.w, b.h, { color: b.mine ? s.mine : s.theirs, alpha, line: 0.52 });
      const left = Math.min(...b.words.map((w) => w.cx - w.wide / 2));
      for (const w of b.words) {
        const said = clamp((t - w.t + 0.05) / 0.12);
        stamp(out, w.shape, turn2(w.size * grow, w.size * grow, 0, corner[0] + (w.cx - left - b.wide / 2) * grow, corner[1] + w.cy * grow), { color: b.mine ? s.ink : white, alpha: alpha * mix(0.28, 1, said) });
      }
      const love = ease.back((t - (b.until ?? 0) + 0.5) / 0.3);
      if (b.heart && love > 0) {
        const [hx, hy] = [x + (b.mine ? -b.w / 2 + 0.1 : b.w / 2 - 0.1), mid - b.h / 2 + 0.02];
        shape2(out, turn2(love, love, 0, hx, hy), 0.72, 0.72, { color: [0.05, 0.05, 0.06], line: 0.36, alpha });
        heart(out, turn2(0.5 * love, 0.5 * love, 0, hx, hy), { color: [1, 0.05, 0.12], alpha });
      }
      if (!b.mine && list[n + 1]?.mine !== false) faces.photo(turn2(1, 1, 0, -3.78, mid - b.h / 2 + 0.42), 0.8, 0.8, crop(s.now.plate, 1, { zoom: 1.2 }), { line: 0.4, alpha });
    }
    if (typing) {
      shape2(out, turn2(typing, typing, 0, -3.2 + 0.85, FLOOR + 0.45), 1.7, 0.95, { color: s.theirs, line: 0.48 });
      for (let k = 0; k < 3; k++) shape2(out, turn2(1, 1, 0, -2.35 + (k - 1) * 0.36, FLOOR + 0.45 + 0.1 * Math.sin(t * 14 - k * 1.1)), 0.22, 0.22, { color: white, alpha: 0.7 * typing, line: 0.11 });
    }
    // Đầu màn và ô gõ.
    shape2(top, turn2(1, 1, 0, 0, 7.1), 9, 2.9, { color: [0.008, 0.008, 0.012], alpha: 0.97 });
    faces.photo(turn2(1, 1, 0, -2.95, 6.55), 1.25, 1.25, crop(s.now.plate, 1, { zoom: 1.2 }), { line: 0.625 });
    for (const [dy, turn] of [[0.12, 0.8], [-0.12, -0.8]]) shape2(top, turn2(1, 1, turn, -3.98, 6.55 + dy), 0.4, 0.075, { color: s.hot, line: 0.03 });
    const text = (shape, size, x, py, color, alpha = 1) => stamp(top, shape, turn2(size, size, 0, x + (shape.width * size) / 2, py), { color, alpha });
    text(s.name, Math.min(0.54, 5.2 / Math.max(1, s.name.width)), -2.05, 6.86, white);
    text(s.sub, 0.37, -1.72, 6.18, white, 0.6);
    shape2(top, turn2(1, 1, 0, -1.93, 6.18), 0.2, 0.2, { color: [0.06, 0.85, 0.25], line: 0.1 });
    shape2(top, turn2(1, 1, 0, -0.45, -5.75), 6.9, 1.02, { color: [0.02, 0.02, 0.026], alpha: 0.85, line: 0.5 });
    text(s.hint, 0.46, -3.5, -5.75, white, 0.45);
    heart(top, turn2(0.85 + kick * 0.25, 0.85 + kick * 0.25, 0, 3.7, -5.75), { color: s.hot });
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: out, atlas: s.plain.texture }, ...cards, { batch: top, atlas: s.plain.texture }, { batch: faces, atlas: s.plain.texture, fill: s.now.plate.tex }],
    };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const kick = pulse.kick(t, 4);
    const now = shotAt(s.list, t);
    const pics = new Map();
    // Ảnh nào còn thấy trên màn mới cần nạp.
    for (let n = now; n >= Math.max(0, now - 7) && pics.size < 3; n--) if (s.list[n].photo) pics.set(s.list[n].pic, s.film.plate(s.list[n].pic + 1, 3 + n, { slot: `gui${n % 3}`, reel: REEL, small: 2 }));
    const plate = s.film.plate(0, t, { reel: REEL, kick: kick * 0.5 });
    s.now = { plate, pics };
    return s.screen({ plate, cam: [1.12 + 0.02 * sway(t, 1) + kick * 0.02, 0, 0, 0] }, null, { soft: 1.2, sat: 0.9, gain: 0.75 - dim * 0.65, aspect });
  },

  post(s, t, pulse) {
    return { tone: 0.2, cut: 1.3, glow: 0.12, sat: 1.05, vig: 0.3, grain: 0.03, zoom: 1 + pulse.kick(t, 9) * 0.008, blur: Math.exp(-pulse.bung(t) * 5) * 0.12 };
  },
};
