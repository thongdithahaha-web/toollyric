// Mẫu "Phiên live": câu hát là bình luận được ghim to giữa hình, dưới là bình luận chạy, tim bay và quà hoa hồng đếm theo nhịp.

import { lastBefore } from "./beats.js";
import { crop } from "./footage.js";
import { Batch, KIND } from "./gpu.js";
import { FLAT_LENS, clamp, deepen, dice, ease, flat, heart, light, mix, shape2, short, shotAt, spin, stamp, sway, turn2, vivid, wrap } from "./kit.js";
import { WAY, createScreen } from "./screen.js";
import { createStickers } from "./stickers.js";

const REEL = ["pho", "troi", "thanhpho", "cotden", "bien"];
const FANS = ["Bé Na", "Hoàng 2k5", "Linh Linh", "Tuấn ốc", "mê remix", "Thảo mèo", "Duy còi", "An nhiên", "cô Ba trà đá", "Khoa cận"];
const SAYS = ["cuốn quá trời", "suy luôn á", "xin tên bài với", "nghe hoài không chán", "còn ai thức không", "mười điểm", "đúng tâm trạng", "bật loa to lên", "hay xỉu", "chia sẻ rồi nha"];
const DYES = ["#ff5c7a", "#ff9f43", "#22c1a4", "#4d8dff", "#a463ff", "#ff6bd0", "#38b35a"];
const [LEFT, FLOOR, ROW] = [-4.05, -6.35, 1.02];

export const live = {
  id: "live",
  name: "Phiên live",
  tags: ["teen", "remix", "photo"],
  wash: 0.8,
  pace: [8, 4],
  fonts: ['700 {}px "Be Vietnam Pro", "JetBrainsMono"', '500 {}px "Be Vietnam Pro", "JetBrainsMono"'],

  setup({ gpu, film, fonts: [bold, plain], shots, theme, title, sub, pulse }) {
    const { beats, kicks, heat, hop } = pulse.music;
    const fan = (n) => FANS[(n * 3 + 1) % FANS.length]; // hai người liền nhau không trùng
    const own = film.count > 0; // có ảnh của khách thì thẻ dẹt và nằm thấp cho hở mặt người
    const scenes = shots.map((s, i) => {
      const body = wrap(bold, s.words, { width: own ? 7.3 : 6.6, size: (s.kind === "line" ? 1.02 : 1.35) * (own ? 0.84 : 1), gap: 0.27, lead: 1.24, most: own ? 3 : 4, tall: 4.4, align: -1 });
      const left = own ? 3.65 : 3.3;
      const wide = Math.max(4.6, ...body.words.map((w) => w.cx + w.wide / 2 + left));
      return { ...s, i, ...body, wide, left, by: fan(i), note: plain.shape(s.kind === "title" ? `${fan(i)}: xin tên bài với` : `Trả lời bình luận của ${fan(i)}`) };
    });
    // Bình luận chạy: câu vừa hát xong có người chép lại, xen lời khen cứ bốn phách một lần.
    const said = shots.filter((s) => s.kind === "line").map((s, n) => ({ at: s.until + 0.15, text: short(s.words.map((w) => w.text).join(" "), 27), by: fan(n + 50) }));
    const cheer = beats.filter((b, i) => i % 5 === 2).map((b, n) => ({ at: b.t, text: SAYS[(n * 3) % SAYS.length], by: fan(n + 7) }));
    const talk = [-5, -4, -3, -2, -1].map((n) => ({ at: n * 0.1, text: SAYS[n + 9], by: fan(n + 90) })).concat(said, cheer).sort((a, b) => a.at - b.at)
      .map((c, n) => ({ ...c, n, say: plain.shape(c.text), who: bold.shape(c.by), mark: bold.shape(Array.from(c.by)[0].toLocaleUpperCase("vi")), dye: light(DYES[n % DYES.length]) }));
    // Đoạn bốc thì có người thả hoa hồng liên tục, mỗi phách thêm một bông.
    const gifts = [];
    for (const [i, b] of beats.entries()) {
      const hot = (heat[Math.round(b.t / hop)] ?? 0) > 0.5;
      if (!hot) continue;
      const last = gifts.at(-1);
      if (last && i - last.to <= 2 && last.hits.length < 48) { last.hits.push(b.t); last.to = i; } else gifts.push({ hits: [b.t], to: i, by: bold.shape(fan(i)), mark: bold.shape(Array.from(fan(i))[0].toLocaleUpperCase("vi")) });
    }
    return {
      scenes, talk, gifts: gifts.filter((g) => g.hits.length > 3), film, bold, plain, screen: createScreen(gpu), stickers: createStickers(gpu, ["rose"]),
      ui: new Batch(512), words: new Batch(512), small: new Batch(512), faces: new Batch(8), roses: new Batch(8), top: new Batch(256),
      loves: kicks.filter((k) => k.power > 0.3).map((k, n) => ({ t: k.t, n })), hot: vivid(light(theme.id), 2.4), pill: deepen(vivid(light(theme.id), 2.4), 0.20), cool: vivid(light(theme.fn), 2),
      host: bold.shape(short(title, 16) || "Phòng nhạc"), sub: plain.shape(short(sub, 20) || "đang phát trực tiếp"), follow: bold.shape("Theo dõi"), sent: plain.shape("tặng Hoa hồng"),
      digits: (text) => bold.shape(text),
    };
  },

  slide: () => 0.03,

  slice(s, t, pulse) {
    const [ui, words, small, faces, roses, top] = [s.ui, s.words, s.small, s.faces, s.roses, s.top].map((b) => b.clear());
    const kick = pulse.kick(t, 8);
    const white = [1, 1, 1];
    const put = (out, shape, size, x, y, color, alpha = 1, more = {}) => stamp(out, shape, turn2(size, size, 0, x + (shape.width * size) / 2, y), { color, alpha, ...more });

    // Đầu màn: người đang live, nút theo dõi, số người xem tăng dần
    shape2(ui, turn2(1, 1, 0, -1.48, 6.35), 5.5, 1.12, { color: [0, 0, 0], alpha: 0.42, line: 0.56 });
    faces.photo(turn2(1, 1, 0, -3.66, 6.35), 0.92, 0.92, crop(s.now, 1, { zoom: 1.2 }), { line: 0.46 });
    put(top, s.host, Math.min(0.42, 2.25 / s.host.width), -3.08, 6.53, white);
    put(small, s.sub, Math.min(0.3, 2.25 / s.sub.width), -3.08, 6.08, white, 0.75);
    shape2(ui, turn2(1 + kick * 0.05, 1 + kick * 0.05, 0, 0.2, 6.35), 1.85, 0.76, { color: s.pill, line: 0.38 });
    stamp(top, s.follow, turn2(0.36, 0.36, 0, 0.2, 6.35), { color: white });
    const crowd = 12400 + Math.floor(t * 173 + 400 * (0.5 + 0.5 * sway(t, 2)));
    const seen = s.digits(`${(crowd / 1000).toFixed(1).replace(".", ",")}K`);
    shape2(ui, turn2(1, 1, 0, 3.12, 6.35), 1.9, 0.8, { color: [0, 0, 0], alpha: 0.42, line: 0.4 });
    shape2(ui, turn2(1, 1, 0, 2.5, 6.35), 0.2 + kick * 0.06, 0.2 + kick * 0.06, { color: [1, 0.03, 0.08], line: 0.2 });
    put(top, seen, 0.4, 2.76, 6.35, white);

    // Bình luận chạy từ dưới lên, lót tối phía sau cho dễ đọc
    shape2(ui, turn2(1, 1, 0, -1.6, -5.4), 9, 5.4, { color: [0, 0, 0], alpha: 0.42, soft: 1.4 });
    const now = lastBefore(s.talk.map((c) => ({ t: c.at })), t);
    let y = FLOOR;
    for (let n = now; n >= Math.max(0, now - 5); n--) {
      const c = s.talk[n];
      const e = ease.out((t - c.at) / 0.3);
      const alpha = e * clamp((FLOOR + ROW * 3.75 - y) / (ROW * 0.6));
      if (alpha > 0.01) {
        const pop = mix(0.6, 1, e);
        shape2(ui, turn2(pop, pop, 0, LEFT + 0.34, y), 0.68, 0.68, { color: c.dye, alpha, line: 0.34 });
        stamp(top, c.mark, turn2(0.38 * pop, 0.38 * pop, 0, LEFT + 0.34, y), { color: white, alpha });
        for (const [shape, size, dy, k, out] of [[c.who, 0.32, 0.2, 0.72, top], [c.say, 0.42, -0.24, 1, small]]) {
          put(out, shape, size, LEFT + 0.88, y + dy - 0.03, [0, 0, 0], alpha * 0.6, { soft: 0.1, grow: 0.02 });
          put(out, shape, size, LEFT + 0.88, y + dy, white, alpha * k);
        }
      }
      y += ROW * e;
    }

    // Quà: hoa hồng cộng dồn theo phách
    const gift = s.gifts.findLast((g) => g.hits[0] <= t);
    if (gift && t < gift.hits.at(-1) + 0.9) {
      const many = lastBefore(gift.hits.map((h) => ({ t: h })), t) + 1;
      const beat = t - gift.hits[many - 1];
      const slide = ease.out((t - gift.hits[0]) / 0.35) * (1 - ease.inOut((t - gift.hits.at(-1) - 0.5) / 0.4));
      const [gx, gy] = [mix(-8, 0, slide), -2.1];
      shape2(ui, turn2(1, 1, 0, gx - 1.72, gy), 4.9, 1.15, { color: s.pill, alpha: 0.85, line: 0.57 });
      shape2(ui, turn2(1, 1, 0, gx - 3.6, gy), 0.86, 0.86, { color: s.cool, line: 0.43 });
      stamp(top, gift.mark, turn2(0.44, 0.44, 0, gx - 3.6, gy), { color: white });
      put(top, gift.by, 0.38, gx - 3.02, gy + 0.21, white);
      put(small, s.sent, 0.33, gx - 3.02, gy - 0.25, white, 0.85);
      const pop = 1 + 0.35 * Math.exp(-beat * 9);
      roses.sticker(turn2(pop, pop, Math.sin(t * 5) * 0.12, gx + 0.35, gy + 0.12), 1.75, 1.75, s.stickers.cells.rose);
      const count = s.digits(`x${many}`);
      const size = 0.95 * (1 + 0.5 * Math.exp(-beat * 11));
      stamp(top, count, turn2(size, size, 0.08, gx + 1.35 + count.width * 0.48, gy + 0.05), { color: [0, 0, 0], alpha: 0.5 * slide, soft: 0.12 });
      stamp(top, count, turn2(size, size, 0.08, gx + 1.35 + count.width * 0.48, gy + 0.05), { color: [1, 0.72, 0.08] });
    }

    // Tim bay lên theo trống
    for (let i = lastBefore(s.loves, t), n = 0; i >= 0 && n < 16; i--, n++) {
      const { t: born, n: k } = s.loves[i];
      for (let j = 0; j < 2; j++) {
        const age = t - born - j * 0.09;
        const life = 1.9 + dice(k, j, 4) * 0.7;
        if (age < 0 || age > life) continue;
        const g = age / life;
        const size = (0.5 + dice(k, j, 1) * 0.5) * ease.back(age / 0.25);
        const x = 3.5 + spin(k, j, 2) * 0.35 + Math.sin(age * 4 + k) * 0.35 * g;
        heart(ui, turn2(size, size, Math.sin(age * 5 + k) * 0.3, x, -6 + 7.4 * ease.out(g * 0.42) * 1.05), { color: [s.hot, [1, 0.05, 0.12], s.cool, [1, 0.55, 0.05]][Math.floor(dice(k, j, 3) * 4)], alpha: clamp((1 - g) * 2.5) });
      }
    }

    // Câu hát: thẻ bình luận trắng ghim giữa hình
    const i = shotAt(s.scenes, t);
    const cards = s.cards ??= new Batch(64);
    cards.clear();
    for (const scene of [s.scenes[i - 1], s.scenes[i]]) {
      if (!scene) continue;
      const mine = scene === s.scenes[i];
      const go = mine ? ease.back((t - scene.at + 0.02) / 0.26) : 1 - ease.out((t - s.scenes[i].at) / 0.14);
      if (go <= 0.02 || (!mine && t - s.scenes[i].at > 0.14)) continue;
      const alpha = clamp(go * 2);
      const tilt = spin(scene.i, 6) * 0.035;
      const grow = go * (1 + kick * 0.025);
      const [w, h] = [scene.wide + 0.75, scene.height + 1.5];
      const mid = Math.max(s.film.count ? -9 : 1.95, h / 2 - 1.2);
      const x0 = -scene.wide / 2;
      const at = (x, y, size = 1) => { const [c, r] = [Math.cos(tilt) * grow, Math.sin(tilt) * grow]; return turn2(size * grow, size * grow, tilt, x * c - y * r, mid + x * r + y * c); };
      shape2(cards, at(0.06, -0.14), w + 0.1, h + 0.1, { color: [0, 0, 0], alpha: 0.35 * alpha, line: 0.5, soft: 0.25 });
      const tail = at(x0 + 0.75, -h / 2 + 0.08);
      cards.push([tail[4], tail[5], 0], [-tail[2], -tail[3], 0], [tail[0], tail[1], 0], { box: [-0.42, -0.4, 0.62, 0.4], color: white, alpha, kind: KIND.tri });
      shape2(cards, at(0, 0), w, h, { color: white, alpha, line: 0.46 });
      const noteSize = Math.min(0.36, (scene.wide - 0.1) / scene.note.width);
      stamp(small, scene.note, at(x0 + (scene.note.width * noteSize) / 2, h / 2 - 0.58, noteSize), { color: [0.22, 0.22, 0.25], alpha });
      for (const word of scene.words) {
        const sung = clamp((t - word.t + 0.05) / 0.1);
        const hop2 = sung > 0 ? Math.exp(-(t - word.t) * 9) * 0.12 : 0;
        stamp(words, word.shape, at(word.cx + scene.left + x0, word.cy - 0.42, word.size * (1 + hop2)), { color: [mix(0.62, 0.012, sung), mix(0.62, 0.012, sung), mix(0.65, 0.02, sung)], alpha });
      }
    }
    const [B, P] = [s.bold.texture, s.plain.texture];
    return {
      view: { vp: flat(), lens: FLAT_LENS, wave: 0 },
      layers: [{ batch: ui, atlas: B }, { batch: faces, atlas: B, fill: s.now.tex }, { batch: roses, atlas: B, fill: s.stickers.tex }, { batch: top, atlas: B }, { batch: cards, atlas: B }, { batch: small, atlas: P }, { batch: words, atlas: B }],
    };
  },

  backdrop(s, t, pulse, { dim, aspect }) {
    const i = shotAt(s.scenes, t);
    const kick = pulse.kick(t, 7);
    const heat = pulse.heat(t);
    const pic = (k) => Math.floor(Math.max(0, k) / 2);
    const change = i > 0 && pic(i) !== pic(i - 1);
    const go = (t - s.scenes[i].at + 0.05) / 0.3;
    const cam = (k) => [1.06 + 0.02 * sway(t * 0.5, k) + kick * 0.07 * heat, 0.012 * sway(t, k + 3), 0, 0];
    const plate = (k) => s.film.plate(k, t, { slot: `live${k % 2}`, reel: REEL, kick });
    s.now = plate(pic(i));
    return s.screen({ plate: s.now, cam: cam(pic(i)) }, change && go < 1 ? { plate: plate(pic(i - 1)), cam: cam(pic(i - 1)) } : null, { go, way: heat > 0.45 ? WAY.zoom : WAY.melt, long: 0.3, gain: 1.15 - dim * 0.6, sat: 1.05, aspect });
  },

  post(s, t, pulse) {
    const kick = pulse.kick(t, 10);
    const bung = pulse.bung(t);
    return { tone: 0, cut: 1.6, glow: 0.12, sat: 1.05, vig: 0.28, grain: 0.03, zoom: 1 + Math.exp(-bung * 5) * 0.08 + kick * 0.008, blur: Math.exp(-bung * 5) * 0.15 };
  },
};
