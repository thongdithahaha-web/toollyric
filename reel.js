// Màn lướt mẫu: video chiếm gần trọn màn hình, vuốt lên xuống là sang kiểu khác, nhạc vẫn chạy.
// Ở đây chỉ lo cử chỉ và chuyển thẻ; vẽ khung nào, phát nhạc ra sao là việc của Studio.

const GAP = 14; // khe giữa hai thẻ, khớp với --reel-gap trong styles.css
const SLIDE = 260;
const FLICK = 0.35; // vuốt nhanh hơn chừng này (điểm ảnh mỗi mili giây) thì kéo ngắn cũng đổi thẻ
const LEARNED = "lyriccode-biet-vuot";

/** Máy này đã vuốt đổi mẫu lần nào chưa. */
export function knowsSwipe() {
  try { return Boolean(localStorage.getItem(LEARNED)); } catch { return false; /* chế độ ẩn danh */ }
}

const el = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {object} host
 *   use(thẻ) cho Studio dùng mẫu và màu này, warm(thẻ) dựng sẵn cảnh, easy() chờ thẻ đang xem chạy ổn, draw(ctx, thẻ) vẽ một khung của thẻ ở giây đang phát,
 *   label(thẻ) tên mẫu và tên màu, themes danh sách màu, tap() khi chạm vào video, progress() đã phát tới đâu (0 tới 1)
 */
export function createReel(host) {
  const well = document.querySelector(".canvas-well");
  const front = document.querySelector(".phone-stage");
  const ghost = el("reel-ghost");
  const gctx = ghost.getContext("2d");
  const name = el("reel-name");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let cards = [];
  let at = 0;
  let open = false;
  let sliding = false;
  let drag = null;
  let again = 0; // vuốt tiếp lúc thẻ trước còn đang trượt: trượt xong thì đi luôn hướng này
  let odd = false;
  let visit = 0; // mỗi lần đổi thẻ tăng một, để việc chuẩn bị của thẻ cũ tự dừng

  const near = (dir) => cards[(at + dir + cards.length) % cards.length];
  const reach = () => front.offsetHeight + GAP;
  const place = (y) => { front.style.translate = `0 ${y}px`; };

  /** Đặt thẻ kế bên vào đúng phía rồi vẽ. */
  function face(dir) {
    ghost.dataset.side = dir > 0 ? "next" : "prev";
    ghost.card = near(dir);
    paint();
  }
  function paint() {
    if (host.draw(gctx, ghost.card)) return;
    gctx.fillStyle = "#14081d"; // phông của mẫu chưa về kịp
    gctx.fillRect(0, 0, ghost.width, ghost.height);
  }

  async function slide(to) {
    const from = front.style.translate || "0 0px";
    place(to);
    if (calm.matches) return;
    const run = front.animate([{ translate: from }, { translate: `0 ${to}px` }], { duration: SLIDE, easing: "cubic-bezier(0.22, 0.8, 0.3, 1)" });
    await Promise.race([run.finished.catch(() => {}), wait(SLIDE + 120)]); // trang nằm nền thì chuyển động không báo xong
    run.cancel();
  }

  /** Hiện tên kiểu một lúc rồi thôi, cho khỏi che video. */
  function say([look, color]) {
    const strong = document.createElement("strong");
    strong.textContent = look;
    name.replaceChildren(strong, ` ${color}`);
    name.classList.remove("on");
    void name.offsetWidth;
    name.classList.add("on");
  }

  /** Lúc khách đang xem thì chuẩn bị sẵn hai thẻ kế bên, để vuốt tới là có hình ngay. Ai cũng vuốt tới nhiều hơn vuốt lui nên thẻ sau làm trước. */
  async function settle() {
    const mine = ++visit;
    const gone = () => mine !== visit || drag || sliding || !open;
    await wait(300);
    if (!gone()) await host.easy();
    if (gone()) return;
    await host.warm(near(1));
    if (gone()) return;
    face(1);
    await wait(700);
    if (!gone()) await host.warm(near(-1));
  }

  async function step(dir) {
    if (!open || !cards.length) return;
    if (sliding) {
      again = dir;
      return;
    }
    sliding = true;
    visit++;
    face(dir);
    learned();
    await slide(-dir * reach());
    at = (at + dir + cards.length) % cards.length;
    await host.use(cards[at]); // vẽ xong thẻ mới rồi mới kéo khung về, nên không thấy nháy
    place(0);
    sliding = false;
    if (!open) return;
    say(host.label(cards[at]));
    const next = again;
    again = 0;
    if (next) step(next);
    else settle();
  }

  function recolor(theme) {
    if (!open || sliding) return;
    const card = cards[at];
    card.theme = theme;
    host.use(card);
    say(host.label(card));
  }
  function nextColor(dir = 1) {
    const { themes } = host;
    if (open) recolor(themes[(themes.indexOf(cards[at].theme) + dir + themes.length) % themes.length]);
  }

  // ── Chỉ cách vuốt cho người mới ──
  const hint = el("reel-hint");
  const SWIPE = hint.textContent;
  let saving = 0;
  function learned() {
    if (hint.hidden || saving) return;
    hint.textContent = "Ưng mẫu nào thì bấm Lưu video";
    saving = setTimeout(unteach, 5000);
    well.classList.remove("nudge");
    try { localStorage.setItem(LEARNED, "1"); } catch { /* chế độ ẩn danh */ }
  }
  function unteach() {
    clearTimeout(saving);
    saving = 0;
    hint.hidden = true;
  }
  function teach() {
    unteach();
    hint.textContent = SWIPE;
    hint.hidden = knowsSwipe();
    well.classList.toggle("nudge", !hint.hidden);
  }

  // ── Cử chỉ ──
  well.addEventListener("pointerdown", (e) => {
    if (!open || drag || e.button || e.target.closest("button, a, .export-overlay")) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: "", dy: 0, early: sliding, trail: [[e.timeStamp, e.clientY]] };
    well.setPointerCapture(e.pointerId);
  });
  well.addEventListener("pointermove", (e) => {
    if (e.pointerId !== drag?.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      well.classList.remove("nudge");
    }
    if (drag.axis === "x") return;
    if (drag.early) {
      if (sliding) return;
      Object.assign(drag, { early: false, y: e.clientY }); // thẻ trước vừa trượt xong, bắt đầu kéo thẻ này
      return;
    }
    const dir = dy < 0 ? 1 : -1;
    if (ghost.card !== near(dir) || ghost.dataset.side !== (dir > 0 ? "next" : "prev")) face(dir);
    drag.dy = dy;
    drag.trail = [...drag.trail.filter(([t]) => e.timeStamp - t < 90), [e.timeStamp, e.clientY]];
    place(dy);
  });
  function release(e, dropped) {
    if (e.pointerId !== drag?.id) return;
    const { axis, x, y, early, trail } = drag;
    const dy = early ? e.clientY - y : drag.dy;
    drag = null;
    if (!axis) return dropped || early ? undefined : host.tap();
    if (axis === "x") {
      const dx = e.clientX - x;
      if (!dropped && Math.abs(dx) > 48) nextColor(dx < 0 ? 1 : -1);
      return;
    }
    const [[t0, y0], [t1, y1]] = [trail[0], trail.at(-1)];
    const speed = t1 > t0 ? (y1 - y0) / (t1 - t0) : 0;
    const far = Math.abs(dy) > front.offsetHeight * 0.18;
    const flick = Math.abs(speed) > FLICK && Math.sign(speed) === Math.sign(dy);
    const back = Math.sign(speed) === -Math.sign(dy) && Math.abs(speed) > FLICK; // kéo đi rồi vuốt ngược lại là đổi ý
    const go = early ? Math.abs(dy) > 40 : far || flick;
    if (!dropped && !back && go) step(dy < 0 ? 1 : -1);
    else if (!early) slide(0).then(settle);
  }
  well.addEventListener("pointerup", (e) => release(e, false));
  well.addEventListener("pointercancel", (e) => release(e, true));

  // Bánh xe và bàn rê: một lượt lăn chỉ đổi một thẻ, dù trình duyệt bắn ra cả chục sự kiện.
  let rolled = 0;
  let quietAt = 0;
  well.addEventListener("wheel", (e) => {
    if (!open) return;
    e.preventDefault();
    const now = performance.now();
    if (now - quietAt > 160) rolled = 0;
    quietAt = now;
    if (rolled === Infinity || sliding) return;
    rolled += e.deltaY;
    if (Math.abs(rolled) < 30) return;
    const dir = rolled > 0 ? 1 : -1;
    rolled = Infinity;
    step(dir);
  }, { passive: false });

  el("reel-up").addEventListener("click", () => step(-1));
  el("reel-down").addEventListener("click", () => step(1));
  el("reel-color").addEventListener("click", () => nextColor(1));

  return {
    get open() { return open; },

    /** @param {{ look: string, theme: string }[]} list thẻ đầu tiên hiện ngay */
    async start(list, { width, height }) {
      cards = list;
      at = 0;
      open = true;
      ghost.width = width;
      ghost.height = height;
      place(0);
      await host.use(cards[0]);
      if (!open) return;
      teach();
      say(host.label(cards[0]));
      settle();
    },

    /** Đổi thẻ đang xem sang đúng màu này. */
    paint: recolor,

    stop() {
      open = false;
      visit++;
      again = 0;
      drag = null;
      unteach();
      well.classList.remove("nudge");
      place(0);
    },

    /** Gọi mỗi khung hình: đang kéo thì thẻ kế bên cũng chạy theo nhạc, hai thẻ thay phiên nhau vẽ cho nhẹ máy. */
    frame() {
      if (!open) return;
      el("reel-bar").style.scale = `${host.progress().toFixed(4)} 1`;
      odd = !odd;
      if (odd && (sliding || drag?.axis === "y")) paint();
    },

    /** @returns {boolean} phím này đã dùng rồi */
    key(e) {
      if (!open) return false;
      if (e.code === "ArrowDown" || e.code === "ArrowUp") step(e.code === "ArrowDown" ? 1 : -1);
      else if (e.code === "ArrowLeft" || e.code === "ArrowRight") nextColor(e.code === "ArrowRight" ? 1 : -1);
      else return false;
      return true;
    },
  };
}
