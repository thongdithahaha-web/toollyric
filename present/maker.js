// Màn gói quà trong Studio. Mượn ví, đăng nhập, bộ xuất video và chỗ lấy nhạc TikTok của Studio qua `host`.
import { hearBeats } from "../fx/beats.js";
import { openPresent, savePresent, wrapping } from "../draft.js";
import { setupPaste } from "../guide.js";
import { tiktokLink } from "../tiktok.js";
import { beatsOf, cutSong, piecesOf, startOf } from "./cut.js";
import { encodeSong } from "./encode.js";
import { LIMITS, LOOKS, OWN_SONG, REMIXES, TUNES, openPack, packGift, remixFor, tidyBeats, tidyText } from "./pack.js";
import { readPhoto, shrinkPhoto } from "./photos.js";
import { longest, planGift } from "./plan.js";
import { SILENCE, createPlayer } from "./player.js";
import { remixUrl } from "./remix.js";
import { createScene, drawBox, loadFonts } from "./scene.js";
import { makeTune, songBlob, wavOf } from "./sound.js";
import { HITS, HITS_FOR, clipLink } from "./songs.js";
import { tuneBeats } from "./tunes.js";
import { FIND, WORDS, dueLook } from "./words.js";

const TUNE_NAMES = {
  pachelbel: "Canon", party: "Sinh nhật", lion: "Múa lân", moth: "Bướm vàng", jasmine: "Hoa nhài", night: "Đêm phố",
  canon: "Dịu dàng", birthday: "Mừng sinh nhật", tet: "Đầu năm", friend: "Tung tăng",
};
const TASTE = 16; // nghe thử một bài remix chừng này giây
const SAMPLE_NAME = "Linh"; // tên hiện ở chỗ xem thử lúc khách chưa gõ
const KEEP_SONG = 25e6; // nhạc nặng hơn thì không cất vào bản nháp
const FRESH = 30 * 60 * 1000;

const icon = (name) => `<svg class="ico" aria-hidden="true"><use href="/assets/icons.svg?v=9#${name}" /></svg>`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const dayOf = (t) => new Date(t).toLocaleDateString("vi-VN");

const HTML = `
  <header class="mk-top">
    <button class="key small mk-icon" data-do="close" type="button" aria-label="Đóng" title="Đóng">${icon("close")}</button>
    <h2 id="mk-title" tabindex="-1" autofocus>Gói quà tặng</h2>
    <button class="key small" data-do="list" type="button" hidden>${icon("gift")}Quà đã gói</button>
  </header>
  <div class="mk-body">
    <form class="mk-form mk-sheet" novalidate>
      <fieldset class="mk-looks"><legend>Tặng dịp gì?</legend><div class="mk-look-row"></div></fieldset>
      <div class="mk-pair">
        <label class="mk-field">Tặng ai<input name="to" maxlength="${LIMITS.name}" autocomplete="off" placeholder="${SAMPLE_NAME}" enterkeyhint="next" /></label>
        <label class="mk-field">Từ ai<input name="from" maxlength="${LIMITS.name}" autocomplete="off" placeholder="Hoặc để trống" enterkeyhint="next" /></label>
      </div>
      <fieldset class="mk-music"><legend>Nhạc</legend>
        <p class="mk-or" id="mk-hits">Nhạc Việt remix đang hot, chạm là có</p>
        <div class="mk-hits" role="group" aria-labelledby="mk-hits"></div>
        <label class="mk-tune mk-own" hidden><input type="radio" name="tune" value="${OWN_SONG}" />${icon("music")}<span></span></label>
        <p class="mk-song" role="status"></p>
        <label class="mk-start" hidden><span>Bắt đầu từ <output class="tabular"></output></span><input type="range" name="start" min="0" step="0.1" /></label>
        <p class="mk-or">Thích bài khác thì dán link</p>
        <div class="mk-link"><span class="paste-box"><input name="link" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-label="Link TikTok" /><button class="paste-key" type="button" aria-label="Dán link đã chép" title="Dán link đã chép">${icon("paste")}</button></span><button class="key pink small" data-do="link" type="button">Lấy nhạc</button></div>
        <div class="mk-ways">
          <a class="key small" target="_blank" rel="noopener">${icon("search")}<span></span></a>
          <button class="key small" data-do="current" type="button" hidden>${icon("disc")}<span></span></button>
          <label class="key small">${icon("music")}<span>Chọn file nhạc</span><input type="file" name="song" accept="audio/*,video/mp4,.mp3,.m4a,.wav" /></label>
        </div>
        <details class="mk-calm"><summary><span>Nhạc web tự làm</span></summary>
          <p class="mk-or">Remix không lời</p><div class="mk-tunes" data-set="remix"></div>
          <p class="mk-or">Nhạc hộp nhẹ nhàng</p><div class="mk-tunes" data-set="box"></div>
        </details>
      </fieldset>
      <div class="mk-field"><span id="mk-photo-label">Ảnh, nhiều nhất ${LIMITS.photos} tấm</span>
        <div class="mk-photos" role="group" aria-labelledby="mk-photo-label"><label class="mk-add">${icon("photo")}<span>Thêm ảnh</span><input type="file" name="photos" accept="image/*" multiple /></label></div>
      </div>
      <div class="mk-field"><label for="mk-message">Lời nhắn</label>
        <textarea id="mk-message" name="message" rows="4" maxlength="${LIMITS.message}"></textarea>
        <button class="key small mk-hint" data-do="hint" type="button">${icon("spark")}Gợi ý câu khác</button>
      </div>
      <p class="mk-small">Chỉ dùng ảnh và nhạc bạn được phép dùng. Ảnh chỉ gửi lên lúc bạn bấm gói quà.</p>
    </form>

    <section class="mk-done mk-sheet" aria-labelledby="mk-done-title" hidden>
      <h3 id="mk-done-title" tabindex="-1">Gói xong rồi</h3>
      <p class="mk-say"></p>
      <div class="mk-share"><input class="mk-url" readonly aria-label="Link món quà" /><button class="key pink" data-do="copy" type="button">${icon("copy")}<span>Chép link</span></button></div>
      <button class="key pink big" data-do="share" type="button" hidden>${icon("share")}Gửi link</button>
      <button class="key mint" data-do="film" type="button">${icon("download")}<span>Lưu video 1080p</span></button>
      <a class="key" target="_blank" rel="noopener">${icon("eye")}Mở thử như người nhận</a>
      <p class="mk-small mk-until"></p>
      <div class="mk-pair"><button class="key small" data-do="edit" type="button">${icon("pencil")}Sửa món quà</button><button class="key small" data-do="fresh" type="button">${icon("gift")}Gói món khác</button></div>
    </section>

    <section class="mk-list mk-sheet" aria-labelledby="mk-list-title" hidden>
      <h3 id="mk-list-title" tabindex="-1">Quà đã gói</h3>
      <ul></ul>
      <button class="key" data-do="back" type="button">${icon("left")}Quay lại</button>
    </section>

    <section class="mk-stage" aria-label="Xem thử">
      <div class="mk-phone"><canvas aria-hidden="true"></canvas></div>
      <p class="mk-offer">Trả một lần cho cả món: link mở quà giữ 6 tháng và video 1080p. Sửa lại lúc nào cũng được.</p>
      <div class="mk-bar">
        <button class="key mk-only-phone" data-do="edit" type="button">${icon("pencil")}Sửa</button>
        <button class="key mk-play" data-do="play" type="button">${icon("replay")}<span>Xem thử</span></button>
        <button class="key pink mk-wrap" data-do="wrap" type="button">${icon("gift")}<span></span></button>
      </div>
    </section>
  </div>
  <div class="mk-foot mk-only-phone"><button class="key pink big" data-do="watch" type="button">${icon("eye")}Xem thử miễn phí</button></div>`;

function addStyles() {
  return new Promise((done) => {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "/present/maker.css", onload: done, onerror: done });
    document.head.append(link);
  });
}

/**
 * @param {{
 *   api: (url: string, init?: object) => Promise<object>, user: () => { xu_balance: number } | null, setXu: (xu: number) => void, giftXu: () => number,
 *   priceTag: (missingXu: number) => string, signIn: (then: () => void) => void, topup: (missingXu: number, then: () => void) => void,
 *   fmtXu: (xu: number) => string, toast: (text: string) => void, toasts: HTMLElement, quiet: () => void,
 *   decode: (blob: Blob) => Promise<AudioBuffer>, fetchSong: (link: string, signal: AbortSignal) => Promise<{ blob: Blob, name: string }>,
 *   current: () => { name: string, open: () => Promise<Blob> } | null, film: Function, deliver: (blob: Blob, name: string) => void,
 * }} host
 */
export async function setupMaker(host) {
  const dialog = document.createElement("dialog");
  dialog.className = "maker gingham";
  dialog.setAttribute("aria-labelledby", "mk-title");
  dialog.innerHTML = HTML;
  await addStyles();
  document.body.append(dialog);
  const $ = (query) => dialog.querySelector(query);
  const form = $("form");
  const { to: toBox, from: fromBox, message: messageBox, link: linkBox, start: startBar } = form.elements;
  const button = (name) => $(`[data-do="${name}"]`);

  const player = createPlayer($("canvas"), { mark: "Xem thử", onEnd: () => paintPlay() });
  const sample = new Audio(); // nghe thử từng bài nhạc
  let gift = null;
  let scene = null;
  let beats = [];
  let sold = []; // quà đã gói của tài khoản này
  let view = "form";
  let busy = "";
  let filming = null;

  // ── Món quà đang gói ──
  const blank = (look = dueLook()) => ({ draft: crypto.randomUUID(), paid: "", look, to: "", from: "", message: WORDS[look].hints[0], typed: false, tune: remixFor(look), photos: [], song: null });

  const inBytes = async (blob) => ({ data: await blob.arrayBuffer(), type: blob.type });
  const inBlob = ({ data, type }) => new Blob([data], { type });
  let keepTimer = 0;
  /** Cất bản nháp ngay trong máy khách, để lỡ đóng trang thì không mất công làm lại. */
  function keep(wait = 700) {
    clearTimeout(keepTimer);
    keepTimer = setTimeout(async () => {
      const { photos, song, ...rest } = gift;
      try {
        await savePresent({
          ...rest, at: Date.now(), photos: await Promise.all(photos.filter((p) => p.blob).map((p) => inBytes(p.blob))),
          song: song && song.blob.size <= KEEP_SONG ? { name: song.name, start: song.start, hit: song.hit, ...(await inBytes(song.blob)) } : null,
        });
      } catch (err) {
        console.warn("Chưa cất được bản nháp:", err);
      }
    }, wait);
  }

  async function revive({ photos, song, at, ...rest }) {
    const back = { ...blank(), ...rest, photos: [], song: null };
    back.photos = (await Promise.all(photos.map(async (p) => ({ blob: inBlob(p), image: await readPhoto(inBlob(p)).catch(() => null) })))).filter((p) => p.image);
    if (song) back.song = await loadSong(inBlob(song), song).catch(() => null);
    if (back.tune === OWN_SONG && !back.song) back.tune = remixFor(back.look);
    return back;
  }

  // ── Dựng cảnh và nhạc ──
  const shown = () => ({ look: gift.look, to: tidyText(gift.to, LIMITS.name) || SAMPLE_NAME, from: tidyText(gift.from, LIMITS.name), message: tidyText(gift.message, LIMITS.message, true), photos: gift.photos.filter((p) => p.image).map((p) => p.image) });

  function piecesNow(seconds) {
    return piecesOf(gift.song.buffer.duration, gift.song.start, seconds);
  }

  /** Vẽ lại chỗ xem thử. `act` là cảnh khách đang sửa. */
  function refresh(act, index) {
    const now = shown();
    const count = { message: now.message, photos: now.photos.length };
    beats = gift.tune === OWN_SONG && gift.song
      ? tidyBeats(beatsOf(gift.song.music.beats, piecesNow(longest(count))).map((b) => b.t)).map((t) => ({ t }))
      : tuneBeats(gift.tune === OWN_SONG ? remixFor(gift.look) : gift.tune, LIMITS.seconds);
    scene = createScene({ ...now, beats });
    player.show(scene);
    if (act) player.peek(act, index);
    paintPlay();
    gift.dirty = true;
    keep();
    clearTimeout(soundTimer);
    soundTimer = setTimeout(() => sound().catch(() => {}), 500); // chưa tải được thì lúc bấm xem thử sẽ thử lại
  }

  let soundTimer = 0;
  let made = { key: "", blob: null };
  /** Bản nhạc dài đúng bằng cảnh đang có. Không đổi gì thì trả bản cũ. */
  async function sound() {
    clearTimeout(soundTimer);
    const { tune, song } = gift;
    const total = scene.total;
    const key = [tune, tune === OWN_SONG && song ? `${song.id} ${song.start}` : "", total.toFixed(2)].join();
    if (made.key !== key) {
      const blob = tune === OWN_SONG && song
        ? Promise.resolve(new Blob([wavOf(cutNow(total), song.buffer.sampleRate)], { type: "audio/wav" }))
        : makeTune(tune === OWN_SONG ? remixFor(gift.look) : tune, total);
      made = { key, blob };
      blob.catch(() => { if (made.blob === blob) made = { key: "", blob: null }; });
      const done = await blob;
      if (made.key === key) player.hear(done);
    }
    return made.blob;
  }
  function cutNow(total) {
    const { buffer } = gift.song;
    const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, c) => buffer.getChannelData(c));
    return cutSong(channels, buffer.sampleRate, piecesNow(total));
  }

  async function watch() {
    sample.pause();
    player.unlock(); // phải gọi ngay trong cú chạm thì điện thoại mới cho phát tiếng
    try {
      await sound();
    } catch (err) {
      return host.toast(err.message);
    }
    player.play();
    paintPlay();
  }
  function paintPlay() {
    button("play").lastChild.textContent = player.mode === "play" ? "Từ đầu" : player.mode === "end" ? "Xem lại" : "Xem thử";
  }

  // ── Vẽ form ──
  for (const look of LOOKS) {
    const label = document.createElement("label");
    label.className = "mk-look";
    label.innerHTML = `<input type="radio" name="look" value="${look}" /><canvas width="176" height="176" aria-hidden="true"></canvas><span>${WORDS[look].label}</span>`;
    drawBox(label.querySelector("canvas").getContext("2d"), look, 176, 176);
    $(".mk-look-row").append(label);
  }
  for (const tune of [...REMIXES, ...TUNES]) {
    const label = document.createElement("label");
    label.className = "mk-tune";
    label.innerHTML = `<input type="radio" name="tune" value="${tune}" />${icon("sound")}<span>${TUNE_NAMES[tune]}</span>`;
    $(`.mk-tunes[data-set=${REMIXES.includes(tune) ? "remix" : "box"}]`).append(label);
  }

  function paintForm() {
    form.elements.look.value = gift.look;
    form.elements.tune.value = gift.tune;
    [toBox.value, fromBox.value, messageBox.value] = [gift.to, gift.from, gift.message];
    paintPhotos();
    paintSong();
    paintPrice();
  }

  function paintPhotos() {
    const box = $(".mk-photos");
    const add = $(".mk-add");
    box.querySelectorAll(".mk-photo").forEach((el) => el.remove());
    for (const photo of gift.photos) {
      const item = document.createElement("div");
      item.className = "mk-photo";
      if (photo.image) {
        const thumb = Object.assign(document.createElement("canvas"), { width: 168, height: 168 });
        const [w, h] = [photo.image.naturalWidth ?? photo.image.width, photo.image.naturalHeight ?? photo.image.height];
        const side = Math.min(w, h);
        thumb.getContext("2d").drawImage(photo.image, (w - side) / 2, (h - side) * 0.3, side, side, 0, 0, 168, 168);
        const drop = Object.assign(document.createElement("button"), { type: "button", innerHTML: icon("close") });
        drop.setAttribute("aria-label", "Bỏ ảnh này");
        drop.addEventListener("click", () => {
          gift.photos = gift.photos.filter((p) => p !== photo);
          paintPhotos();
          refresh(gift.photos.length ? "photo" : "name");
          (box.querySelector("button") ?? add.querySelector("input")).focus();
        });
        item.append(thumb, drop);
      }
      add.before(item);
    }
    add.hidden = gift.photos.length >= LIMITS.photos;
  }

  let gone = false; // khách vừa bấm sang TikTok tìm bài
  $(".mk-ways a").addEventListener("click", () => {
    gone = true;
    player.pause();
    sample.pause();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || !gone || !dialog.open) return;
    gone = false;
    if (busy === "song") return;
    songNote = "Chép link rồi thì bấm nút dán trong ô này nhé.";
    $(".mk-link").classList.add("mk-call");
    paintSong();
  });

  /** Bốn bài hot hợp với dịp đang chọn. */
  function paintHits() {
    const box = $(".mk-hits");
    if (box.dataset.look !== gift.look) {
      box.dataset.look = gift.look;
      box.replaceChildren(...HITS_FOR[gift.look].map((hit) => {
        const key = Object.assign(document.createElement("button"), { type: "button", className: "mk-tune mk-hit", innerHTML: `${icon("music")}<span></span>` });
        key.dataset.hit = hit;
        key.lastChild.textContent = HITS[hit].name;
        key.addEventListener("click", () => tapHit(hit));
        return key;
      }));
    }
    for (const key of box.children) {
      key.setAttribute("aria-pressed", String(gift.tune === OWN_SONG && gift.song?.hit === key.dataset.hit && busy !== "song"));
      key.classList.toggle("going", busy === "song" && taking === key.dataset.hit);
    }
  }

  let taking = ""; // bài hot đang tải
  let songNote = ""; // lấy nhạc xong hay hỏng thì báo ngay dưới mấy bài hot
  function paintSong() {
    const { song } = gift;
    const own = gift.tune === OWN_SONG;
    paintHits();
    $(".mk-own").hidden = !song || HITS_FOR[gift.look].includes(song.hit); // bài hot thì đã sáng ngay trong danh sách
    if (song) $(".mk-own span").textContent = song.name;
    const wait = busy === "song";
    $(".mk-song").textContent = wait ? "Đang lấy nhạc" : songNote;
    $(".mk-song").classList.toggle("going", wait);
    button("link").disabled = wait;
    if (wait || own) $(".mk-link").classList.remove("mk-call");
    linkBox.placeholder = "Link TikTok bài bạn thích";
    const slide = own && song && scene ? song.buffer.duration - scene.total : 0;
    $(".mk-start").hidden = !(slide > 1);
    if (slide > 1) {
      startBar.max = slide.toFixed(1);
      startBar.value = song.start;
      $(".mk-start output").textContent = clock(song.start);
    }
    $(".mk-ways a").href = `https://www.tiktok.com/search?q=${encodeURIComponent(FIND[gift.look].ask)}`;
    $(".mk-ways a span").textContent = `Tìm ${FIND[gift.look].name}`;
    $(".mk-calm summary span").textContent = own ? "Nhạc web tự làm" : `Nhạc web tự làm, đang chọn ${TUNE_NAMES[gift.tune]}`;
    const current = host.current();
    button("current").hidden = !current;
    if (current) button("current").lastChild.textContent = `Dùng bài ${current.name}`;
  }

  /** Giá ghi bằng thứ khách phải trả ngay lúc này: đủ Xu thì ghi Xu, thiếu thì ghi số tiền cần nạp. */
  function paintPrice() {
    const missing = host.giftXu() - (host.user()?.xu_balance ?? 0);
    const label = busy === "wrap" ? "Đang gói" : gift.paid ? "Lưu thay đổi" : `Gói quà, ${missing > 0 ? host.priceTag(missing) : host.fmtXu(host.giftXu())}`;
    button("wrap").lastChild.textContent = label;
    button("wrap").disabled = busy === "wrap";
    $(".mk-offer").hidden = Boolean(gift.paid);
  }

  function show(next) {
    view = next;
    dialog.dataset.view = next;
    form.hidden = next !== "form" && next !== "watch";
    $(".mk-done").hidden = next !== "done";
    $(".mk-list").hidden = next !== "list";
    button("list").hidden = !sold.length || next === "list";
    if (next === "done" || next === "list") {
      player.pause();
      $(".mk-body").scrollTop = 0;
      $(next === "done" ? "#mk-done-title" : "#mk-list-title").focus({ preventScroll: true });
    }
  }

  // ── Khách sửa ──
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", (e) => {
    const { name, value } = e.target;
    if (name === "look") {
      const before = remixFor(gift.look);
      gift.look = value;
      if (!gift.typed) messageBox.value = gift.message = WORDS[value].hints[0];
      if (gift.tune === before) form.elements.tune.value = gift.tune = remixFor(value);
      paintSong();
      refresh("box");
    } else if (name === "tune") {
      gift.tune = value;
      songNote = "";
      $(".mk-link").classList.remove("mk-call");
      refresh();
      paintSong();
      if (value !== OWN_SONG) hearTune(value);
      else hearOwn();
    } else if (name === "to" || name === "from") {
      gift[name] = value;
      refresh(name === "to" ? "name" : "last");
    } else if (name === "message") {
      gift.message = value;
      gift.typed = Boolean(value.trim());
      if (gift.typed) gift.mine = value;
      refresh(value.trim() ? "letter" : "last");
    } else if (name === "start") {
      gift.song.start = Number(value);
      $(".mk-start output").textContent = clock(gift.song.start);
    }
  });
  // Bấm lại bài đang chọn: đang kêu thì tắt, đang im thì nghe.
  form.addEventListener("click", (e) => {
    if (e.target.name !== "tune" || e.target.value !== gift.tune) return;
    if (!sample.paused) sample.pause();
    else if (gift.tune === OWN_SONG) hearOwn();
    else hearTune(gift.tune);
  });
  // Đứng vào ô nào thì chỗ xem thử mở đúng cảnh của ô đó.
  form.addEventListener("focusin", (e) => {
    const act = { to: "name", from: "last", message: "letter" }[e.target.name];
    if (act && scene && player.mode !== "play") player.peek(act === "letter" && !shown().message ? "last" : act);
  });
  startBar.addEventListener("change", async () => {
    refresh();
    hear(await sound());
  });
  form.elements.photos.addEventListener("change", async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    const room = LIMITS.photos - gift.photos.length;
    if (files.length > room) host.toast(`Một món quà có nhiều nhất ${LIMITS.photos} ảnh.`);
    const mine = gift;
    for (const [file, spot] of files.slice(0, room).map((file) => [file, { blob: null, image: null }])) {
      mine.photos.push(spot);
      paintPhotos();
      try {
        spot.blob = await shrinkPhoto(file);
        spot.image = await readPhoto(spot.blob);
      } catch (err) {
        console.warn("Không đọc được ảnh:", err);
        mine.photos = mine.photos.filter((p) => p !== spot);
        host.toast("Có tấm ảnh máy không đọc được, bạn chọn tấm khác nhé.");
      }
      if (gift !== mine) return;
      paintPhotos();
      if (spot.image) refresh("photo", mine.photos.filter((p) => p.image).indexOf(spot));
    }
  });

  // ── Nhạc ──
  const samples = {};
  function hear(blob) {
    if (sample.src.startsWith("blob:")) URL.revokeObjectURL(sample.src);
    sample.src = URL.createObjectURL(blob);
    sample.play().catch(() => {});
  }
  async function hearOwn() {
    player.pause();
    hear(await sound());
  }
  sample.addEventListener("timeupdate", () => { if (sample.src.includes("/nhac/") && sample.currentTime > TASTE) sample.pause(); });
  async function hearTune(id) {
    player.pause();
    if (REMIXES.includes(id)) { // phát thẳng từ file, kêu ngay trong cú chạm
      if (sample.src.startsWith("blob:")) URL.revokeObjectURL(sample.src);
      sample.src = remixUrl(id);
      return void sample.play().catch(() => {});
    }
    samples[id] ??= makeTune(id, 9);
    const blob = await samples[id];
    if (gift.tune === id && dialog.open && player.mode !== "play") hear(blob);
  }

  /** `start`: giây bắt đầu khách đã chọn; bỏ trống thì máy tìm chỗ bung. */
  async function loadSong(blob, { name, start, hit = "" }) {
    const buffer = await host.decode(blob);
    const music = hearBeats(buffer.getChannelData(0), buffer.sampleRate);
    const part = start === undefined ? startOf(music, buffer.duration, (scene?.total ?? 30) + 4) : { start, drop: false };
    return { id: crypto.randomUUID(), blob, name, hit, buffer, music, ...part };
  }
  /** Bài trong danh sách: lấy tiếng từ clip của kênh đăng bài, clip đầu hỏng thì thử clip sau. */
  const fetched = new Map();
  async function openHit(hit) {
    if (fetched.has(hit)) return fetched.get(hit);
    const { name, clips } = HITS[hit];
    let broken;
    for (const clip of clips) {
      try {
        const { blob } = await host.fetchSong(clipLink(clip), AbortSignal.timeout(60_000), "song");
        const got = { blob, name, hit, by: clip[1] };
        fetched.set(hit, got);
        return got;
      } catch (err) {
        console.warn("Không lấy được", clipLink(clip), err);
        broken = err;
        if (err.status === 429) break; // hết lượt thì hỏi clip khác cũng vậy
      }
    }
    if (broken.status === 429) throw broken;
    throw Object.assign(new Error(`TikTok đang không cho lấy bài ${name}. Bạn chọn bài khác nhé.`), { shown: true });
  }
  function tapHit(hit) {
    if (gift.song?.hit !== hit) return takeSong(() => openHit(hit), hit);
    if (gift.tune === OWN_SONG && !sample.paused) return sample.pause();
    if (gift.tune !== OWN_SONG) {
      form.elements.tune.value = gift.tune = OWN_SONG;
      refresh();
      paintSong();
    }
    hearOwn();
  }
  async function takeSong(open, hit = "") {
    if (busy) return host.toast("Đang lấy nhạc, bạn chờ một chút nhé.");
    [busy, taking] = ["song", hit];
    if (!sample.src) { // chạm lần đầu thì cho phát một tiếng im, nhạc về tới nơi điện thoại mới chịu kêu
      sample.src = SILENCE;
      sample.play().catch(() => {});
    }
    paintSong();
    player.pause();
    sample.pause();
    const mine = gift;
    try {
      const { blob, by, ...what } = await open();
      const song = await loadSong(blob, what);
      if (gift !== mine) return;
      gift.song = song;
      form.elements.tune.value = gift.tune = OWN_SONG;
      linkBox.value = "";
      songNote = song.drop ? "Nắp hộp sẽ bật ra đúng lúc nhạc bung." : "Đã chọn sẵn đoạn hay nhất của bài.";
      if (by) songNote += ` Nhạc từ @${by} trên TikTok.`;
      refresh();
      hear(await sound());
    } catch (err) {
      console.warn("Không lấy được nhạc:", err);
      songNote = err.name === "TimeoutError" ? "TikTok trả lời lâu quá. Bạn bấm lần nữa nhé." : err.shown || err.expose || err.status ? err.message : "Máy không mở được bài này. Bạn chọn bài khác nhé.";
      host.toast(songNote);
    } finally {
      busy = "";
      paintSong();
    }
  }
  form.elements.song.addEventListener("change", (e) => {
    const [file] = e.target.files;
    e.target.value = "";
    if (file) takeSong(async () => ({ blob: file, name: file.name.replace(/\.[^.]+$/, "") }));
  });
  function takeLink() {
    const link = tiktokLink(linkBox.value);
    if (!link) return host.toast("Bạn dán link TikTok vào ô trước nhé.");
    linkBox.blur();
    takeSong(() => host.fetchSong(link, AbortSignal.timeout(90_000)));
  }
  linkBox.addEventListener("keydown", (e) => { if (e.key === "Enter") takeLink(); });
  // Dán đúng link là lấy luôn. Gõ tay từng chữ thì chờ khách bấm.
  let typedLink = 0;
  linkBox.addEventListener("input", () => {
    const { length } = linkBox.value;
    if (length - typedLink > 12 && tiktokLink(linkBox.value)) takeLink();
    typedLink = length;
  });
  setupPaste(linkBox, { run: takeLink, tell: host.toast });

  // ── Trả Xu và lấy link ──
  const linkOf = (id) => `${location.origin}/q/${id}`;
  async function wrap() {
    if (busy === "song") return host.toast("Đang lấy nhạc, bạn chờ một chút nhé.");
    if (busy) return;
    if (gift.photos.some((p) => !p.image)) return host.toast("Ảnh đang được thu nhỏ, bạn chờ một chút nhé.");
    if (!tidyText(gift.to, LIMITS.name)) {
      show("form");
      toBox.focus();
      return host.toast("Bạn điền tên người nhận đã nhé.");
    }
    if (gift.tune === OWN_SONG && !gift.song) {
      show("form");
      $(".mk-music").scrollIntoView({ block: "center" });
      return host.toast("Bạn chọn bài nhạc của mình, hoặc lấy một bài có sẵn nhé.");
    }
    if (!gift.paid) {
      if (!host.user()) return host.signIn(wrap);
      const missing = host.giftXu() - host.user().xu_balance;
      if (missing > 0) return host.topup(missing, wrap);
    }
    player.pause();
    busy = "wrap";
    paintPrice();
    const mine = gift;
    try {
      const { look, tune } = mine;
      const { to, from, message } = shown();
      const files = await Promise.all(mine.photos.map(async ({ blob }) => ({ kind: "photo", type: "image/jpeg", bytes: new Uint8Array(await blob.arrayBuffer()) })));
      const own = tune === OWN_SONG;
      if (own) files.push(await encodeSong(cutNow(scene.total), mine.song.buffer.sampleRate));
      const body = packGift({ look, to, from, message, tune, ...(own && { beats: beats.map((b) => b.t) }) }, files);
      const made = await host.api(`/api/gifts/${mine.draft}`, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body });
      host.setXu(made.xuBalance);
      mine.paid = made.id;
      mine.dirty = false;
      mine.cost = made.costXu || mine.cost;
      keep(0);
      paintDone();
      show("done");
      loadSold();
    } catch (err) {
      if (err.status === 401) return host.signIn(wrap);
      if (err.status === 402) return host.topup(err.details?.missingXu ?? 0, wrap);
      if (err.code === "GIFT_GONE") Object.assign(mine, { draft: crypto.randomUUID(), paid: "" });
      console.error(err);
      host.toast(err.code === "GIFT_GONE" ? "Món quà cũ đã bị gỡ. Bấm lần nữa để gói thành món mới." : err.status ? err.message : "Chưa gửi được món quà. Bạn kiểm tra mạng rồi bấm lại nhé, không bị trừ Xu hai lần đâu.");
    } finally {
      busy = "";
      paintPrice();
    }
  }

  function paintDone() {
    const { to } = shown();
    $(".mk-say").textContent = `Gửi link này cho ${to}. Chạm vào hộp là quà mở ra.`;
    $(".mk-url").value = linkOf(gift.paid);
    $(".mk-done a").href = `/q/${gift.paid}`;
    const until = sold.find((g) => g.id === gift.paid)?.expiresAt ?? Date.now() + 180 * 86_400_000;
    $(".mk-until").textContent = [gift.cost && `Đã trừ ${host.fmtXu(gift.cost)}.`, `Ai có link đều mở được. Link giữ tới ${dayOf(until)}.`].filter(Boolean).join(" ");
    button("share").hidden = !(navigator.share && matchMedia("(pointer: coarse)").matches);
    $(".mk-share .key").classList.toggle("pink", button("share").hidden);
    paintPrice();
  }

  async function copyLink(id, btn) {
    const word = btn.lastChild;
    try {
      await navigator.clipboard.writeText(linkOf(id));
      const before = word.textContent;
      word.textContent = "Đã chép";
      setTimeout(() => { word.textContent = before; }, 1800);
    } catch {
      $(".mk-url").select();
      host.toast("Trình duyệt không cho chép tự động. Bạn giữ vào link rồi chọn Sao chép nhé.");
    }
  }

  async function saveVideo() {
    const btn = button("film");
    if (filming) return void (filming.cancelled = true);
    const job = (filming = { cancelled: false });
    const lock = await navigator.wakeLock?.request("screen").catch(() => null);
    player.stop();
    const say = (text) => { btn.lastChild.textContent = text; };
    say("Đang chuẩn bị");
    let source = "";
    try {
      source = URL.createObjectURL(await sound());
      const film = createScene({ ...shown(), beats }); // cảnh riêng, khỏi giành chỗ với màn xem thử
      const video = await host.film({
        W: 1080, H: 1920, trimStart: 0, trimEnd: film.total, buffer: await host.decode(await sound()), source,
        paint: (ctx, t) => film.draw(ctx, 1080, 1920, t),
        progress: (text, percent) => say(percent === undefined ? "Đang gói thành file" : `Đang làm video ${percent.toFixed(0)}%, bấm để dừng`),
        isCancelled: () => job.cancelled,
      }, "quà 1080p");
      if (video) host.deliver(video.blob, `qua-tang-${WORDS[gift.look].file(shown().to).split(".")[0]}.${video.ext}`);
    } catch (err) {
      console.error(err);
      host.toast(err.name === "NotAllowedError" ? "Máy cần thêm một cú chạm. Bạn bấm Lưu video lần nữa nhé." : "Chưa lưu được video. Bạn bấm lại nhé, không tốn thêm Xu.");
    } finally {
      URL.revokeObjectURL(source);
      lock?.release().catch(() => {});
      filming = null;
      say("Lưu video 1080p");
      player.show(scene);
    }
  }

  // ── Quà đã gói ──
  async function loadSold() {
    if (!host.user()) sold = [];
    else sold = (await host.api("/api/gifts").catch(() => ({ gifts: sold }))).gifts;
    button("list").hidden = !sold.length || view === "list";
    $(".mk-list ul").replaceChildren(...sold.map((item) => {
      const row = document.createElement("li");
      row.innerHTML = `<canvas width="112" height="112" aria-hidden="true"></canvas><div><strong></strong><small></small></div><button class="key small" type="button">${icon("copy")}<span>Link</span></button><button class="key small" type="button">${icon("pencil")}<span>Sửa</span></button>`;
      drawBox(row.querySelector("canvas").getContext("2d"), item.look, 112, 112, { lid: item.opens ? 0.08 : 0 });
      row.querySelector("strong").textContent = item.to;
      row.querySelector("small").textContent = item.opens ? `Đã mở ${item.opens} lần, lần đầu ${new Date(item.openedAt).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" })}` : `Chưa mở. Gói ngày ${dayOf(item.createdAt)}`;
      const [copy, edit] = row.querySelectorAll("button");
      copy.setAttribute("aria-label", `Chép link quà của ${item.to}`);
      edit.setAttribute("aria-label", `Sửa quà của ${item.to}`);
      copy.addEventListener("click", () => copyLink(item.id, copy));
      edit.addEventListener("click", () => reopen(item, edit));
      return row;
    }));
  }

  /** Mở lại món đã gói để sửa: lấy đúng những gì đang nằm sau link. */
  async function reopen(item, btn) {
    btn.disabled = true;
    try {
      const res = await fetch(`/api/gifts/${item.id}`);
      if (!res.ok) throw new Error("gone");
      const { head, files } = openPack(new Uint8Array(await res.arrayBuffer()));
      const song = files.find((f) => f.kind === "song");
      await start({
        ...blank(head.look), ...head, typed: true, draft: item.draft, paid: item.id,
        photos: await Promise.all(files.filter((f) => f.kind === "photo").map(async ({ type, bytes }) => {
          const blob = new Blob([bytes], { type });
          return { blob, image: await readPhoto(blob) };
        })),
        song: song ? await loadSong(songBlob(song), { name: "Nhạc đã chọn", start: 0 }) : null,
      });
      show("form");
    } catch (err) {
      console.warn("Không mở lại được quà:", err);
      host.toast("Chưa mở lại được món quà này. Bạn thử lại nhé.");
    } finally {
      btn.disabled = false;
    }
  }

  async function start(next) {
    const { dirty } = next;
    gift = next;
    songNote = "";
    made = { key: "", blob: null };
    player.rest();
    refresh();
    gift.dirty = Boolean(dirty);
    paintForm();
  }

  const DO = {
    close: () => dialog.close(),
    list: () => { loadSold(); show("list"); },
    back: () => show("form"),
    hint() {
      // Câu khách tự viết cũng nằm trong vòng gợi ý, bấm thêm vài lần là gặp lại.
      const all = [...WORDS[gift.look].hints, ...(gift.mine ? [gift.mine] : [])];
      messageBox.value = gift.message = all[(all.indexOf(gift.message) + 1) % all.length];
      gift.typed = gift.message === gift.mine;
      refresh("letter");
    },
    async current() {
      const now = host.current();
      if (now) takeSong(async () => ({ blob: await now.open(), name: now.name }));
    },
    link: takeLink,
    watch() { show("watch"); watch(); },
    play: watch,
    wrap,
    edit() { player.pause(); show("form"); },
    copy: (btn) => copyLink(gift.paid, btn),
    share: () => navigator.share({ title: `${shown().to} ơi, có quà nè!`, url: linkOf(gift.paid) }).catch((err) => { if (err.name !== "AbortError") copyLink(gift.paid, $(".mk-share .key")); }),
    film: saveVideo,
    fresh: () => { start(blank()); show("form"); toBox.focus(); },
  };
  dialog.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-do]");
    if (btn) DO[btn.dataset.do](btn);
  });
  dialog.addEventListener("cancel", (e) => {
    if (e.target !== dialog || view === "form") return;
    e.preventDefault(); // phím Esc hay vuốt lùi ở màn con thì về form trước
    DO.edit();
  });
  const toastsHome = host.toasts.parentElement;
  dialog.addEventListener("close", () => {
    toastsHome.append(host.toasts);
    player.rest();
    player.stop();
    sample.pause();
    if (filming) filming.cancelled = true;
    wrapping(false);
  });

  return {
    /** @param {{ link?: string, look?: string, current?: boolean }} wish mở màn kèm link nhạc, dịp tặng, hoặc lấy luôn bài đang mở trong Studio */
    async open({ link, look, current } = {}) {
      host.quiet();
      wrapping(true);
      dialog.append(host.toasts); // dòng báo nổi phải nằm trong hộp thoại thì mới hiện lên trên
      if (!dialog.open) dialog.showModal();
      if (gift) player.show(scene);
      else {
        const parts = dialog.querySelectorAll(".mk-body, .mk-foot");
        for (const el of parts) el.inert = true; // chưa lấy xong món gói dở thì chưa cho gõ
        const kept = await openPresent().catch(() => null);
        const done = kept?.paid && Date.now() - kept.at > FRESH; // món đã gói xong từ lâu thì mở món mới, món cũ có trong danh sách
        const begun = kept && (kept.to || kept.from || kept.typed || kept.photos.length || kept.song); // mở ra xem rồi thôi thì không tính là đang gói dở
        const fresh = () => blank(LOOKS.includes(look) ? look : undefined);
        await start(begun && !done ? await revive(kept).catch(fresh) : fresh());
        if (gift.paid) paintDone();
        show(gift.paid && !gift.dirty ? "done" : "form"); // sửa dở chưa lưu thì về form
        for (const el of parts) el.inert = false;
        // Phông về sau thì đo lại chữ. Vẽ lại chứ khách chưa sửa gì, nên giữ nguyên dấu "đã lưu".
        loadFonts().then(() => {
          const { dirty } = gift;
          refresh();
          gift.dirty = dirty;
        }).catch(() => {});
      }
      if ((link || current) && view !== "form") await start(blank()); // món trước đã gói xong thì nhạc mới là cho món mới
      if ((link || current) && view !== "form") show("form");
      paintPrice();
      paintSong();
      loadSold();
      if (link) takeSong(() => host.fetchSong(link, AbortSignal.timeout(90_000)));
      else if (current) DO.current();
    },
    /** Ví hay tài khoản vừa đổi. */
    paint() { if (gift) paintPrice(); },
  };
}
