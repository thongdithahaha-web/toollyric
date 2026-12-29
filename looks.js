// Chọn kiểu video và vẽ bằng kiểu đó. "basic" là kiểu gõ code vẽ bằng canvas thường, máy nào cũng chạy;
// các kiểu còn lại chạy trên card đồ hoạ, giật theo nhịp trống.

import { createBars } from "./fx/bars.js";
import { hearBeats } from "./fx/beats.js";
import { STYLES, createStage } from "./fx/stage.js";
import { STEPS, createPace, guessStep } from "./pace.js";

export const BASIC = "basic";
const EXPORT_SLICES = 16;
const STILL_AFTER = 300; // đứng yên chừng này mili giây thì vẽ lại một khung thật nét
const PEEK = 2 / 3; // khung ló ra lúc vuốt vẽ nhỏ chừng này là đủ, vì đang chạy ngang mắt
const AHEAD = 2; // gửi trước cho card nhiều nhất chừng này khung
const TRIES = 3; // card đồ hoạ bị thu lại quá số lần này thì thôi
const KEPT = "lyriccode-net"; // nấc vẽ mà máy này đã chạy mượt

function firstStep() {
  try {
    const kept = localStorage.getItem(KEPT);
    if (kept !== null && STEPS[kept]) return Number(kept);
  } catch { /* chế độ ẩn danh */ }
  return guessStep({ memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency, touch: matchMedia("(pointer: coarse)").matches });
}

/**
 * @param {{ song: (coded: boolean) => object, from: () => number, pictures: () => { list: ImageBitmap[], dim: number }, buffer: () => AudioBuffer | null,
 *   basic: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void }} host
 */
export function createLooks(host) {
  let stage = createStage();
  let lost = 0;
  let id = BASIC;
  let live = BASIC; // mẫu đang hiện ở khung xem trước: mẫu mới sẵn sàng mới đổi sang
  const OPENED = -60; // màn mở đầu coi như đã diễn xong từ lâu
  let from = OPENED;
  const inked = new Set(); // kiểu nào đã tải đủ phông chữ
  const warmed = new Set(); // kiểu nào đã dựng cảnh và dịch xong shader trên card đang dùng
  const failed = new Set(); // kiểu nào dựng hỏng thì thôi, vẽ kiểu gõ code thay
  const sounds = new WeakMap(); // nhịp của từng bản nhạc

  const styleOf = (name) => STYLES.find((s) => s.id === name);
  /** Mẫu có gõ code lên hình, hay chỉ cần lời. */
  const showsCode = (name) => name === BASIC || styleOf(name)?.reads === "code";

  /** Trình duyệt có thể thu lại card đồ hoạ khi trang ngủ, nhất là trên điện thoại: dựng lại sân khấu mới. */
  function wake() {
    if (stage?.broken) {
      stage = ++lost < TRIES ? createStage() : null;
      warmed.clear();
    }
    return stage;
  }

  /** Tải phông, dựng cảnh, dịch shader của một mẫu mà không làm trang đứng hình. */
  const load = (name) => ready(name).catch((err) => {
    failed.add(name);
    console.warn("Chưa dựng được mẫu", name, err);
  });
  async function ready(name) {
    const style = styleOf(name);
    if (!style || !wake()) return;
    const song = host.buffer() && songNow(name); // chụp ngay, vì màu của thẻ sắp vuốt tới chỉ đúng trong lượt này
    if (!inked.has(name)) {
      await stage.fontsReady(style);
      inked.add(name);
    }
    if (!song || !wake()) return;
    const mine = stage;
    await mine.warm(style, song);
    if (mine === stage && !mine.broken) warmed.add(name);
  }

  function music(buffer = host.buffer()) {
    if (!buffer) return null;
    if (!sounds.has(buffer)) {
      const sound = [buffer.getChannelData(0), buffer.sampleRate];
      sounds.set(buffer, { ...hearBeats(...sound), bars: createBars(...sound) });
    }
    return sounds.get(buffer);
  }

  const canStage = (name) => name !== BASIC && warmed.has(name) && host.buffer() && wake();
  const songNow = (name) => ({ ...host.song(showsCode(name)), music: music() });

  function paint(ctx, name, w, h, t, { height = h, slices }) {
    const { list, dim } = host.pictures();
    const frame = stage.draw({ style: styleOf(name), song: songNow(name), w: Math.round((height * w) / h), h: height, t, from, slices, pictures: list, dim });
    ctx.drawImage(frame, 0, 0, w, h);
  }

  // ── Xem trước ──
  let tall = 960; // bề cao đủ nét của khung xem trước
  let shown = []; // những gì khung đang hiện được vẽ từ đó; không đổi thì khỏi vẽ lại cho đỡ nóng máy
  let changed = 0; // lần cuối khung đổi hình
  let asked = false; // đã hỏi card xong khung vừa rồi chưa
  let warming = "";
  let drawnAt = 0;
  let clogged = false; // đầu lượt này card còn kẹt khung trước
  const pace = createPace(firstStep(), (step) => {
    try { localStorage.setItem(KEPT, String(step)); } catch { /* chế độ ẩn danh */ }
  });

  /** Khung xem trước thu lại đúng cỡ đang vẽ, trình duyệt tự kéo giãn ra cho vừa chỗ. */
  let ratio = 9 / 16;
  function fit({ canvas }, zoom) {
    const height = Math.round((tall * zoom) / 16) * 16;
    const width = Math.round((height * ratio) / 2) * 2;
    if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
    return [width, height];
  }

  /** Vẽ khung xem trước. @returns {boolean} có vẽ gì mới không */
  function preview(ctx, t, playing) {
    const now = performance.now();
    const staged = canStage(live);
    if (!staged && live !== BASIC && host.buffer() && !failed.has(live) && warming !== live && wake()) {
      warming = live; // nhạc vừa về, hoặc card vừa bị thu lại: dựng cảnh xong mới chuyển sang
      load(live).finally(() => { warming = ""; });
    }
    const owed = stage?.owed ?? 0;
    const busy = clogged = owed >= (playing ? AHEAD : 1);
    if (playing) {
      pace.tick(now);
      if (!asked && pace.since(now) >= 14) {
        asked = true;
        if (!owed) pace.early();
      }
      if (busy || !pace.due(now)) return false;
    } else if (busy) return false;

    from = playing ? host.from() : OPENED; // đang dừng thì cho xem mẫu lúc đã bày xong
    const song = host.song(showsCode(staged ? live : BASIC));
    const { list, dim } = host.pictures();
    const key = [staged ? live : BASIC, t, from, list, dim, stage, host.buffer(), tall, ...Object.values(song)];
    const same = key.length === shown.length - 1 && key.every((v, i) => v === shown[i]);
    if (!same) changed = now;
    const still = !playing && now - changed > STILL_AFTER;
    if (staged ? same && shown.at(-1) === still : same && !playing && now - drawnAt < 100) return false;
    shown = [...key, still];
    const step = still && pace.step.zoom < 1 ? STEPS[1] : pace.step;
    const [w, h] = fit(ctx, step.zoom);
    if (staged) {
      paint(ctx, live, w, h, t, step);
      stage.mark();
    } else host.basic(ctx, w, h, t);
    if (playing) pace.drew(now, staged ? live : BASIC);
    else pace.rest();
    asked = false;
    drawnAt = now;
    return true;
  }

  let peeked = []; // khung của mẫu khác vẽ gần nhất

  return {
    styles: STYLES,
    get id() { return id; },
    get fancy() { return id !== BASIC; },
    get works() { return Boolean(wake()); },
    get name() { return styleOf(id)?.name; },
    /** Mẫu đang chọn có gõ code lên hình. */
    get coded() { return showsCode(id); },
    /** Mẫu đang chọn chỉ cần nhạc, không hiện lời. */
    get bare() { return Boolean(styleOf(id)?.tags.includes("bare")); },
    /** Mẫu đang chọn không có lời vẫn đẹp. */
    get quiet() { return Boolean(styleOf(id)?.tags.includes("quiet")); },
    music,
    preview,
    warm: load,
    /** Chờ tới lúc mẫu đang phát chạy ổn rồi mới làm thêm việc khác, kẻo máy yếu phải gánh hai mẫu cùng lúc. */
    async easy(most = 4000) {
      for (const late = performance.now() + most; (clogged || !pace.sure) && performance.now() < late;) await new Promise((done) => setTimeout(done, 60));
    },
    ratio(r) {
      ratio = r > 0 ? r : 9 / 16;
      shown = [];
    },
    /** Bề cao đủ nét của khung xem trước. */
    size(height) {
      tall = height;
      shown = [];
    },
    /** Một khung của mẫu khác, để ló ra lúc khách vuốt. @returns {boolean} đã sẵn sàng để vẽ chưa */
    glimpse(ctx, name, t) {
      if (name !== BASIC && !canStage(name)) return false;
      const what = [ctx, name, host.song(true).theme];
      if (clogged && what.every((v, i) => v === peeked[i])) return true; // card chưa rảnh thì để nguyên khung cũ
      peeked = what;
      pace.rest(); // hai mẫu chia nhau card, nên đừng tính mấy khung này
      const step = pace.step === STEPS[0] ? STEPS[0] : { zoom: Math.min(PEEK, pace.step.zoom), slices: 1 };
      const [w, h] = fit(ctx, step.zoom);
      if (name === BASIC) host.basic(ctx, w, h, t);
      else {
        paint(ctx, name, w, h, t, step);
        stage.mark();
      }
      return true;
    },
    /** Khung xem trước vừa bị chỗ khác vẽ đè. */
    stale() { shown = []; },

    async pick(name) {
      id = styleOf(name) && wake() ? name : BASIC;
      await load(id);
      if (id === BASIC || inked.has(id)) live = id; // trong lúc tải mà khách bấm mẫu khác thì theo mẫu bấm sau
    },

    /** Gọi trước khi xuất: đủ phông và đủ card rồi mới trừ Xu. @returns {Promise<boolean>} */
    async ready() {
      if (id === BASIC) return true;
      await load(id);
      return Boolean(canStage(id));
    },

    /** Một khung của video xuất ra. */
    frame(ctx, w, h, t, { slices = EXPORT_SLICES } = {}) {
      if (id === BASIC) return host.basic(ctx, w, h, t);
      if (!canStage(id)) throw new Error("Card đồ hoạ bị ngắt giữa chừng");
      from = host.from();
      paint(ctx, id, w, h, t, { slices });
      if (stage.broken) throw new Error("Card đồ hoạ bị ngắt giữa chừng");
    },
  };
}
