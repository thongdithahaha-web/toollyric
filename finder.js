// Màn "Tìm lời": tìm bài gốc có lời kèm giờ, AI nghe để khớp sẵn; chưa đúng thì khách chạm câu đang hát.

import { hear, isVietnamese, matchSong } from "./hear.js";
import { timeOwn } from "./own.js";
import { addTap, choruses, dropAuto, searchSongs, stretch } from "./songs.js";
import { clock } from "./sync.js";
import { toStamped } from "./tiktok.js";
import { BY_HAND } from "./voice.js";

const HANDS_OFF = 2500; // khách vừa tự cuộn thì danh sách đứng yên chừng này mili giây
const REST = 3 * 60_000; // AI vừa từ chối vì hết lượt thì chừng này mili giây sau mới hỏi lại
const PLENTY = 20; // nghe được chừng này âm là đủ để canh giờ lời chép trên hình

const textOf = (song) => song.lines.slice(0, 20).map((l) => l.text).join(" ");

/**
 * @param {object} host cầu nối sang Studio: state, audio, getText, setText, moveTo, play, pause, buffer, toast,
 *   canHear() máy chủ có AI nghe nhạc không, settle(câu, độ tin) nắn đầu câu về lúc giọng cất lên, voiceReady() chờ dò xong giọng, useLyrics(chữ có mốc) viết lời vào ô soạn, chosen(bài) khi khách chọn bài và trả về cách trả lại như cũ, matched() khi khớp xong, ownLyrics() khi khách muốn tự nhập
 */
export function createFinder(host) {
  const { state, audio } = host;
  const el = (id) => document.getElementById(id);
  const pane = document.querySelector(".pane-script");
  const form = el("find-form");
  const input = el("find-q");
  const results = el("find-songs");
  const list = el("find-lines");

  let phase = "closed"; // closed | search | aim
  let songs = [];
  let caption = "";
  let song = null;
  let taps = []; // các lần chạm; có `auto` là AI chạm thay
  let before = []; // các bộ `taps` trước đó, để bỏ lần chạm vừa rồi
  let placed = []; // các câu nằm trong đoạn nhạc, kèm giờ
  let original = "";
  let unchoose = null;
  let search = null;
  let marked = -1;
  let press = null;
  let handsOff = 0;
  let known = { key: "", songs: [] }; // lần tìm gần nhất, để dán link xong mở màn này khỏi tìm lại
  const ears = new WeakMap(); // mỗi bản nhạc chỉ cho AI nghe miễn phí một lần; khách trả Xu thì thêm một lần bằng bản mạnh hơn

  // ── AI nghe ──
  let refusedAt = -Infinity; // lần gần nhất AI miễn phí từ chối nghe lời tự dán
  const outOfFree = () => performance.now() - refusedAt < REST;

  async function hearInto(ear, buffer, how) {
    try {
      const heard = await hear(buffer, how);
      ear.got.push(heard);
      if (heard.syllables.length || !how.job) host.heard(buffer, heard.syllables);
      return heard;
    } catch (err) {
      console.warn(err);
      if (how.own && err.refused) refusedAt = performance.now();
      return null;
    }
  }

  /** Canh giờ rồi nắn đầu câu về đúng lúc giọng cất lên; câu AI chưa nghe ra vẫn để trống giờ. */
  async function settledOwn(found) {
    await host.voiceReady();
    if (!found) return null;
    const sure = host.settle(found.lines.filter((l) => l.start !== null));
    return { ...found, lines: found.lines.map((l) => (l.start === null ? l : sure.shift())) };
  }

  /** AI nghe bản nhạc đang mở. Không nghe được thì null, khách vẫn tự chạm được. `own`: nghe cho lời khách tự dán. */
  function listen(vietnamese, own = false) {
    const buffer = host.buffer();
    if (!host.canHear()) return Promise.resolve(null);
    if (!ears.has(buffer)) {
      if (own && outOfFree()) return Promise.resolve(null); // vừa bị từ chối thì khỏi hỏi lại ngay
      const ear = { got: [] };
      ears.set(buffer, ear);
      ear.first = hearInto(ear, buffer, { vietnamese, own }).then((heard) => {
        if (!heard && own) ears.delete(buffer); // hết phần lượt của lời tự dán thì màn tìm lời vẫn còn phần của nó
        return heard;
      });
    }
    return ears.get(buffer).first;
  }

  /** Nhận bài qua `test`, bằng lần nghe miễn phí rồi tới lần nghe khách đã trả Xu, nếu có. */
  async function recognise(heard, test) {
    const ear = ears.get(host.buffer());
    const first = await heard;
    const found = first && test(first);
    if (found) return found;
    const second = ear?.got.find((e) => e !== first);
    return (second && test(second)) || null;
  }

  /** Bài nào trong `list` đúng là bài đang nghe, kèm lời đã canh giờ. Không chắc thì null. */
  const fits = (list) => (ear) => {
    const match = matchSong(ear.syllables, list, ear);
    const lines = match ? stretch(match.taps, match.song.lines, state.duration) : [];
    if (lines.length < 2) return null;
    // Lời không giờ thì chỗ AI nghe sót bị trống, trống nhiều quá thì để khách chạm thêm.
    const covered = lines.at(-1).start - lines[0].start > 0.6 * (ear.syllables.at(-1).at - ear.syllables[0].at);
    return match.song.timed || covered ? { song: match.song, lines } : null;
  };

  /** Bài đã nhận ra, đầu câu nắn về đúng lúc giọng cất lên. */
  async function settled(found) {
    await host.voiceReady();
    return found && { ...found, lines: host.settle(found.lines) };
  }

  async function songsFor(names, signal) {
    const key = JSON.stringify([names, caption]);
    if (known.key === key) return known.songs;
    const songs = await searchSongs(names, { caption, signal });
    if (songs.length) known = { key, songs }; // không thấy thì lần sau hỏi lại, có khi do mạng
    return songs;
  }

  /** Tìm bài và cho AI nghe cùng lúc. Chưa rõ bài tiếng gì thì chờ thấy lời rồi mới cho nghe. */
  async function look(names, signal) {
    const vietnamese = isVietnamese(`${names.join(" ")} ${caption}`);
    if (vietnamese) listen(true);
    const songs = await songsFor(names, signal);
    const heard = listen(vietnamese || !songs.length || isVietnamese(textOf(songs[0])));
    return { songs, heard };
  }

  // ── Tìm bài ──
  async function find(names) {
    search?.abort();
    const job = (search = new AbortController());
    results.replaceChildren();
    say("Đang tìm lời");
    form.classList.add("busy");
    try {
      const found = await look(names, job.signal);
      if (job.signal.aborted) return;
      songs = found.songs;
      renderSongs();
      const pick = songs.length ? "Chạm đúng bài của bạn. Sai bài thì gõ lại tên."
        : !names.length ? "Gõ tên bài gốc, bản remix cũng được." : "Không thấy bài này. Gõ đúng tên bài, thêm tên ca sĩ nếu nhớ.";
      say(host.canHear() ? "AI đang nghe để khớp sẵn" : pick);
      let lines = [];
      const wanted = () => !job.signal.aborted && phase === "search";
      const match = await recognise(found.heard, (ear) => {
        if (ear.lines.length) ({ lines } = ear);
        return matchSong(ear.syllables, found.songs, ear);
      });
      if (!wanted()) return;
      if (match) return choose(match.song);
      if (lines.length > 2) {
        songs = songs.toSpliced(1, 0, { title: "Lời AI nghe được", artist: "Hay sai chữ, bạn sửa lại sau", raw: true, lines });
        renderSongs();
      }
      say(pick);
    } catch (err) {
      if (job.signal.aborted) return;
      console.error(err);
      say("Chưa hỏi được kho lời. Bạn bấm tìm lại sau vài giây.");
    } finally {
      if (search === job) form.classList.remove("busy");
    }
  }

  function renderSongs() {
    results.replaceChildren(...songs.map((s) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cue song";
      const name = document.createElement("strong");
      name.textContent = s.title;
      const by = document.createElement("span");
      by.textContent = [s.artist, s.seconds && clock(s.seconds).split(",")[0]].filter(Boolean).join(", ");
      const tag = document.createElement("span");
      tag.className = s.timed || s.raw ? "tag" : "tag plain";
      tag.textContent = s.timed || s.raw ? "Có giờ" : "Chưa có giờ";
      btn.append(name, by, tag);
      li.append(btn);
      return li;
    }));
    results.scrollTop = 0;
  }

  // ── Chạm câu theo nhạc ──
  function choose(picked) {
    if (picked.raw) {
      phase = "search";
      close();
      host.useLyrics(toStamped(host.settle(picked.lines.map(({ t, text }) => ({ start: t, text })))));
      host.timedBy(picked.lines, true);
      host.toast(`Lời này AI nghe ra nên hay sai chữ. ${host.toReel ? "Bấm Chỉnh thêm để sửa" : "Bạn đọc và sửa lại"} nhé.`);
      return host.matched();
    }
    search?.abort();
    song = picked;
    taps = [];
    before = [];
    placed = [];
    phase = "aim";
    unchoose = host.chosen(song);
    const starts = new Set(choruses(song.lines));
    list.replaceChildren(...song.lines.map(({ text }, i) => {
      const li = document.createElement("li");
      li.innerHTML = '<button class="cue" type="button"><span class="cue-text"></span><span class="cue-time tabular"></span></button>';
      li.querySelector(".cue-text").textContent = text;
      if (starts.has(i)) li.dataset.tag = "Điệp khúc";
      return li;
    }));
    marked = -1;
    render();
    // Mở sẵn tới câu người đăng chép trong mô tả; không có thì tới điệp khúc, vì đoạn trên TikTok phần lớn là điệp khúc.
    const at = song.quote >= 0 ? song.quote : ([...starts][0] ?? 0);
    list.scrollTop = Math.max(0, list.children[at].offsetTop - 8);
    const wanted = () => phase === "aim" && song === picked && !taps.length;
    Promise.all([recognise(listen(true), (ear) => matchSong(ear.syllables, [picked], ear)), host.voiceReady()]).then(([match]) => {
      if (!match || !wanted()) return;
      ({ song, taps } = match); // giờ gốc sai thì đây là bản lời đã bỏ giờ
      update();
      list.scrollTop = Math.max(0, list.children[placed[0]?.line ?? taps[0].line].offsetTop - 8);
    });
  }

  function say(text) {
    el("find-hint").textContent = text;
  }

  function render() {
    const open = phase !== "closed";
    const aiming = phase === "aim";
    pane.classList.toggle("syncing", open);
    document.body.classList.toggle("is-syncing", open);
    document.body.classList.toggle("is-finding", open);
    el("find").hidden = !open;
    if (!open) return;
    form.hidden = results.hidden = el("find-own").parentElement.hidden = aiming;
    list.hidden = el("find-foot").hidden = el("find-other").hidden = !aiming;
    if (!aiming) return;

    const ready = taps.length > 1;
    const auto = ready && taps.every((p) => p.auto);
    const { playing } = state;
    el("find-pad").hidden = playing || taps.length > 0;
    el("find-row").hidden = !playing && !taps.length;
    el("find-undo").disabled = !before.length;
    el("find-done").disabled = !ready;
    if (auto) say(playing ? "Câu tô hồng chạy đúng thì bấm Khớp rồi. Lệch thì chạm câu đang hát." : "AI khớp sẵn rồi. Bấm Từ đầu nghe thử nhé.");
    else if (!song.timed) say(taps.length ? `Được ${taps.length} câu. Hết đoạn thì bấm Khớp rồi.` : "Bài này chưa có giờ. Câu nào vang lên thì chạm câu đó.");
    else if (ready) say("Câu tô hồng chạy đúng thì bấm Khớp rồi. Lệch thì chạm câu đang hát.");
    else if (taps.length) say("Được 1 câu. Nghe tiếp, chạm thêm một câu gần cuối đoạn.");
    else say(playing ? "Câu nào vang lên thì chạm câu đó." : "Phát nhạc rồi chạm câu đang vang lên.");

    const times = new Map(placed.toReversed().map((p) => [p.line, p.start]));
    const touched = new Set(taps.filter((p) => !p.auto).map((p) => p.line));
    [...list.children].forEach((li, i) => {
      li.classList.toggle("todo", ready && !times.has(i));
      li.classList.toggle("hit", touched.has(i));
      li.querySelector(".cue-time").textContent = ready && times.has(i) ? clock(times.get(i)) : "";
    });
  }

  function update() {
    // Lời không giờ thì mốc câu là chỗ ngón tay chạm, tin được hơn mốc chép từ lời của bài gốc.
    const byHand = !song.timed && taps.some((p) => !p.auto);
    placed = host.settle(stretch(taps, song.lines, state.duration), byHand ? BY_HAND : undefined);
    // Đủ hai câu là video trên màn hình chạy chữ thử luôn.
    if (taps.length > 1) {
      host.useLyrics(toStamped(placed));
      host.timedBy(placed, taps.some((p) => p.auto));
    } else host.setText(original);
    render();
  }

  function hit(line, now) {
    if (audio.paused) {
      host.toast("Bấm phát nhạc trước, nghe tới câu đó thì chạm.");
      return;
    }
    before.push(taps);
    // Chạm đúng câu AI đang chỉ thì là nắn thêm; chạm câu khác nghĩa là AI đặt sai đoạn này.
    const agrees = placed.some((p) => p.line === line && Math.abs(p.start - now) < 0.7);
    if (!agrees) taps = song.timed ? dropAuto(taps, now) : taps.filter((p) => !p.auto || (p.line !== line && Math.abs(p.at - now) > 1.5));
    taps = addTap(taps, line, now);
    update();
  }

  function mark(i) {
    if (i === marked) return;
    list.children[marked]?.classList.remove("on");
    marked = i;
    const li = list.children[i];
    if (!li) return;
    li.classList.add("on");
    if (press || performance.now() < handsOff) return;
    // Còn thấy rõ câu này và vài câu sau thì đứng yên, kẻo danh sách trôi đúng lúc ngón tay hạ xuống.
    const y = li.offsetTop - list.scrollTop;
    if (y >= 0 && y + li.offsetHeight < list.clientHeight * 0.7) return;
    list.scrollTo({ top: li.offsetTop - list.clientHeight * 0.1, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function fromTop() {
    host.moveTo(state.trimStart);
    host.play();
  }

  // Ghi giờ lúc ngón tay chạm xuống, nhưng chỉ nhận khi nhấc lên mà không cuộn.
  list.addEventListener("pointerdown", (e) => {
    const li = e.target.closest("li");
    press = li && { line: [...list.children].indexOf(li), now: audio.currentTime, x: e.clientX, y: e.clientY };
  });
  list.addEventListener("pointerup", (e) => {
    const p = press;
    press = null;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 12) hit(p.line, p.now);
  });
  for (const type of ["pointercancel", "pointerleave"]) list.addEventListener(type, () => { press = null; });
  for (const type of ["touchmove", "wheel"]) list.addEventListener(type, () => { handsOff = performance.now() + HANDS_OFF; }, { passive: true });
  list.addEventListener("click", (e) => {
    const li = e.target.closest("li");
    if (li && e.detail === 0) hit([...list.children].indexOf(li), audio.currentTime); // bàn phím
  });

  results.addEventListener("click", (e) => {
    const li = e.target.closest("li");
    if (li) choose(songs[[...results.children].indexOf(li)]);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!input.value.trim()) return input.focus();
    input.blur();
    find([input.value]);
  });
  el("find-pad").addEventListener("click", fromTop); // phải là click thì Safari mới cho phát tiếng
  el("find-again").addEventListener("click", fromTop);
  el("find-undo").addEventListener("click", () => { taps = before.pop() ?? taps; update(); });
  el("find-other").addEventListener("click", () => {
    host.pause();
    host.setText(original);
    unchoose();
    phase = "search";
    say("Chạm đúng bài của bạn. Sai bài thì gõ lại tên.");
    render();
  });
  el("find-own").addEventListener("click", () => { close(); host.ownLyrics(); });
  el("find-close").addEventListener("click", () => close());
  el("find-done").addEventListener("click", () => {
    const count = placed.length;
    if (!count) return host.toast("Chưa câu nào nằm trong đoạn nhạc. Bỏ lần chạm rồi thử lại.");
    phase = "search"; // khớp rồi thì đóng lại không trả lời cũ về
    close();
    host.toast(`Đã khớp ${count} câu. Câu nào lệch thì ${host.toReel ? "bấm Chỉnh thêm" : "vào Khớp nhạc để chỉnh"}.`);
    host.matched();
  });

  /** @param {{ names?: string[], caption?: string }} [hint] tên bài đoán được (trống thì chờ khách gõ) và mô tả của video */
  function open({ names = [], ...hint } = {}) {
    if (!host.buffer()) return host.toast("Chọn nhạc trước rồi tìm lời.");
    host.pause();
    original = host.getText();
    caption = hint.caption || "";
    phase = "search";
    songs = [];
    results.replaceChildren();
    input.value = names[0] || "";
    render();
    if (names.length || hint.caption !== undefined) find(names); // video dán link thì không đoán được tên vẫn cho AI nghe
    else {
      say("Gõ tên bài gốc, bản remix cũng được.");
      if (!matchMedia("(pointer: coarse)").matches) input.focus();
    }
  }

  function close() {
    if (phase === "closed") return;
    search?.abort();
    host.pause();
    if (phase === "aim") {
      if (host.getText() !== original) host.setText(original);
      unchoose();
    }
    phase = "closed";
    render();
  }

  return {
    open,
    close,
    /** Những lần AI đã nghe được bản nhạc đang mở. */
    heard: () => ears.get(host.buffer())?.got ?? [],
    /** Thử tự làm hết bằng phần miễn phí: tìm bài, nghe, khớp. Không chắc thì trả null. */
    async solve({ names = [], ...hint }, signal) {
      caption = hint.caption || "";
      const { songs: list, heard } = await look(names, signal);
      return settled(await recognise(heard, fits(list)));
    },
    /** Canh giờ cho lời khách tự dán, xem own.js. Không chắc thì null, nhưng chữ đã nghe vẫn giúp nắn mốc khách tự gõ. */
    async timeOwn(lines) {
      return settledOwn(await recognise(listen(isVietnamese(textOf({ lines })), true), (ear) => timeOwn(ear, lines)));
    },
    outOfFree,
    /** Bản trả tiền chưa nghe nhạc này thì mới đáng để khách trả Xu. */
    canHearMore: () => !ears.get(host.buffer())?.got.some((heard) => heard.paid),
    /** Như timeOwn nhưng nghe bằng bản trả tiền theo vé. `heard` là false nếu AI không chạy được. */
    async timeOwnAgain(lines, job) {
      const buffer = host.buffer();
      const ear = ears.get(buffer) ?? { got: [] };
      const heard = await hearInto(ear, buffer, { vietnamese: isVietnamese(textOf({ lines })), job });
      if (!heard) return { heard: false, found: null };
      ear.first ??= Promise.resolve(heard); // khách sửa lời rồi khớp lại thì dùng luôn, không trả Xu lần nữa
      ears.set(buffer, ear);
      return { heard: true, found: await settledOwn(timeOwn(heard, lines)) };
    },
    /** Nghe lại bằng bản mạnh hơn theo vé khách trả Xu rồi thử nhận bài lần nữa. Vẫn không ra thì null. */
    async solveAgain({ names = [], ...hint }, job, signal) {
      const buffer = host.buffer();
      const first = await listen(true);
      const ear = ears.get(buffer);
      if (!ear || first?.paid) return null; // Groq hết lượt nên lần đầu đã là bản này nghe rồi
      caption = hint.caption || "";
      const list = await songsFor(names, signal);
      // Không có bài nào để so mà lần đầu nghe đủ chữ để canh giờ rồi thì khỏi tốn thêm.
      if (!list.length && first?.syllables.length >= PLENTY) return null;
      const second = ear.got.find((e) => e !== first) ?? (await hearInto(ear, buffer, { vietnamese: isVietnamese(`${names.join(" ")} ${caption}`) || !list.length || isVietnamese(textOf(list[0])), job }));
      signal.throwIfAborted();
      return settled(second && fits(list)(second));
    },
    /** Gọi mỗi khung hình. */
    frame() {
      if (phase !== "aim" || !taps.length || audio.paused) return;
      const now = state.currentTime;
      mark(placed.findLast((p) => p.start <= now + 0.05)?.line ?? -1);
    },
    /** Nhạc vừa phát, dừng hoặc chạy hết. */
    refresh() {
      if (phase === "aim") render();
    },
  };
}
