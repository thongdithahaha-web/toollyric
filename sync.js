// Màn "Khớp nhạc": gõ nhịp từng câu, rồi nghe lại và chỉnh câu nào lệch.

import { lyricOf } from "./codegen.js";
import { BY_HAND } from "./voice.js";
import { dropLyric, nudgeLyrics, tapFinish, tapNext, tapStart, tapText, tapTime } from "./lyrics.js";

const LEAD = 1; // nghe thử một câu thì phát từ trước câu đó 1 giây
const VIEW = 5; // số giây nhạc trên dải kéo
const STEP = 0.1;
const HOP = 0.01;

/** 62.5 → "1:02,50" */
export function clock(sec) {
  const cs = Math.round(Math.max(0, sec) * 100);
  const pad = (n) => String(n).padStart(2, "0");
  return `${Math.floor(cs / 6000)}:${pad(Math.floor(cs / 100) % 60)},${pad(cs % 100)}`;
}

/** Đoạn nghe thử một câu: đủ nghe lúc vào câu và chỗ nối sang câu sau, không kéo dài qua đoạn nhạc dạo. */
export function replaySpan(rows, i) {
  const { sung } = rows[i];
  const next = rows[i + 1]?.sung ?? Infinity;
  return { from: Math.max(0, sung - LEAD), until: Math.min(next, sung + 4) + 0.3 };
}

/** Câu đang hát ở giây t. */
export function rowAt(rows, t) {
  return Math.max(0, rows.findLastIndex((r) => t >= r.sung - 0.05));
}

/** Đường âm lượng của riêng khoảng giọng hát, để nhìn dải kéo là thấy chỗ vào câu dù nhạc nền to. */
async function voiceEnvelope(buffer) {
  const ctx = new OfflineAudioContext(1, buffer.length, buffer.sampleRate);
  const src = new AudioBufferSourceNode(ctx, { buffer });
  const low = new BiquadFilterNode(ctx, { type: "highpass", frequency: 280 });
  const high = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 3400 });
  src.connect(low).connect(high).connect(ctx.destination);
  src.start();
  const data = (await ctx.startRendering()).getChannelData(0);
  const hop = Math.round(buffer.sampleRate * HOP);
  const env = new Float32Array(Math.floor(data.length / hop));
  let top = 0;
  for (let i = 0; i < env.length; i++) {
    let sum = 0;
    for (let j = i * hop; j < (i + 1) * hop; j += 2) sum += data[j] * data[j];
    env[i] = Math.sqrt(sum / (hop / 2));
    top = Math.max(top, env[i]);
  }
  return top ? env.map((v) => v / top) : env;
}

/**
 * @param {object} host cầu nối sang Studio: state, audio, getText, setText, rewrite, moveTo, play, pause, buffer, toast, settle,
 *   timedBy(câu, có phải AI) ghi lại câu nào do AI canh giờ, câu nào khách tự gõ, finished() khách bấm Xong,
 *   canMatch() AI có canh giờ thay khách được không, matchOwn() cho AI canh giờ rồi trả về kết quả, told(kết quả) câu báo cho khách, whyNot() vì sao AI miễn phí không khớp được,
 *   ownPrice() giá Xu để AI trả tiền khớp giúp (0 là không bán), canPay(làm tiếp) đủ điều kiện trả chưa, chưa thì mở màn đăng nhập hay nạp Xu, buyOwn() nghe, trừ Xu, báo cho khách rồi trả về kết quả, wholeText() lời khách dán lúc đầu, kể cả câu AI đã bỏ
 */
export function createSync(host) {
  const { state, audio } = host;
  const el = (id) => document.getElementById(id);
  const pane = document.querySelector(".pane-script");
  const list = el("sync-list");
  const pad = el("sync-pad");
  const strip = el("sync-strip");
  const sctx = strip.getContext("2d");

  let phase = "closed"; // closed | hear | ready | count | tap | review
  let filling = false; // đang gõ nốt chỗ AI chưa nghe ra, gặp câu đã có giờ thì dừng
  let deaf = false; // AI miễn phí không khớp được: hết lượt, hoặc nghe rồi mà không ra lời này
  let buying = false; // AI đang nghe theo vé khách trả Xu
  let picked = null; // số thứ tự câu người dùng đang chỉnh; trống thì theo câu đang hát
  let soloUntil = null; // đang nghe thử một câu thì dừng ở giây này
  let shiftAll = false;
  let drag = null;
  let viewFrom = 0;
  let viewRow = -1;
  let original = "";
  let countRun = 0;
  let envelope = null;
  let envelopeOf = null;
  let marked = -1;

  const rows = () => state.rows.filter((r) => !r.frame && r.code);
  const tapAt = () => state.tapLines.map((l, i) => i).filter((i) => !state.tapLines[i].frame);
  const current = () => picked ?? rowAt(rows(), state.currentTime);

  // ── Hiện ra màn hình ──
  function items() {
    if (phase === "tap" || phase === "count") {
      return tapAt().map((i) => ({ text: lyricOf(state.tapLines[i].body), at: state.tapLines[i].start }));
    }
    return rows().map((r) => ({ text: lyricOf(r.code), at: r.timed && phase !== "ready" ? r.sung : null }));
  }

  function renderList() {
    const all = items();
    while (list.children.length > all.length) list.lastChild.remove();
    all.forEach(({ text, at }, i) => {
      let li = list.children[i];
      if (!li) {
        li = document.createElement("li");
        li.innerHTML = '<button class="cue" type="button"><span class="cue-time tabular"></span><span class="cue-text"></span></button><button class="cue-from" type="button"><svg class="ico" aria-hidden="true"><use href="assets/icons.svg?v=9#record" /></svg>Gõ từ đây</button><button class="cue-from cue-drop" type="button" aria-label="Bỏ câu này" title="Bỏ câu này"><svg class="ico" aria-hidden="true"><use href="assets/icons.svg?v=9#trash" /></svg></button>';
        list.append(li);
      }
      li.querySelector(".cue-time").textContent = at === null ? "chưa gõ" : clock(at);
      li.querySelector(".cue-text").textContent = text;
      li.classList.toggle("todo", at === null);
    });
    list.children[marked]?.classList.remove("on");
    marked = -1;
  }

  /** Tô câu đang tới lượt và cuộn danh sách để luôn thấy nó cùng câu trước, câu sau. */
  function mark(i) {
    if (i === marked) return;
    list.children[marked]?.classList.remove("on");
    marked = i;
    const li = list.children[i];
    if (!li) return;
    li.classList.add("on");
    const top = li.offsetTop - (list.clientHeight - li.offsetHeight) / 2;
    list.scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function render() {
    const open = phase !== "closed";
    const tapping = phase === "tap" || phase === "count";
    pane.classList.toggle("syncing", open);
    document.body.classList.toggle("is-syncing", open);
    el("sync").hidden = !open;
    if (!open) return;
    list.classList.toggle("fixing", phase === "review");
    el("sync-tap").hidden = phase === "review";
    el("sync-fix").hidden = phase !== "review";
    el("sync-tap-row").hidden = !tapping;
    el("sync-restart").hidden = phase !== "review";
    el("sync-done").hidden = tapping;
    renderList();
    const done = state.tapLines.filter((l) => !l.frame && l.start !== null).length;
    const turn = tapping ? tapAt().indexOf(state.tapIndex) + 1 : 0;
    el("sync-hint").textContent = {
      hear: buying ? "AI đang nghe kỹ, khớp được mới trừ Xu." : "AI đang nghe để khớp sẵn. Bạn chờ vài giây nhé.",
      ready: deaf ? `${host.whyNot()} Tới câu nào thì chạm câu đó.` : "Nhạc chạy, tới câu nào thì chạm câu đó.",
      count: "Chuẩn bị nghe câu đầu.",
      tap: `Câu ${turn} trong ${tapAt().length}`,
      review: rows().every((r) => r.timed) ? "Chạm câu nào lệch để chỉnh." : "Câu ghi \"chưa gõ\" thì bấm Gõ từ đây.",
    }[phase];
    el("sync").classList.toggle("busy", phase === "hear");
    pad.disabled = buying; // đang trả Xu mà chuyển sang gõ tay thì mất công nghe
    if (phase === "hear") setPad(buying ? "Chờ vài giây nhé" : "Không muốn chờ thì", buying ? "AI đang khớp giúp bạn" : "Tự gõ nhịp");
    const price = phase === "ready" && deaf ? host.ownPrice() : 0;
    el("sync-buy").hidden = !price;
    el("sync-buy-xu").textContent = `${price.toLocaleString("vi-VN")} Xu`;
    if (phase === "ready") setPad("Mỗi câu chạm một lần", "Bắt đầu gõ nhịp");
    el("sync-undo").disabled = !done;
    if (phase === "tap") {
      setPad(audio.paused ? "Đang dừng, chạm để phát tiếp" : "Chạm khi câu này vang lên", lyricOf(state.tapLines[state.tapIndex]?.body || ""));
    }
  }

  function setPad(say, line) {
    el("pad-say").textContent = say;
    el("pad-line").textContent = line;
  }

  // ── Gõ nhịp ──
  /** Gõ từ câu thứ k; các câu trước đó giữ mốc cũ. Gõ từ đầu thì đếm 3, 2, 1 cho kịp chuẩn bị. */
  /** Gõ từ câu thứ k. `all`: làm lại từ đầu, kể cả những câu AI đã bỏ. */
  function beginTap(k = 0, all = false) {
    const known = rows();
    const lines = tapStart(all ? host.wholeText() : host.getText());
    filling = !all && known[k]?.timed === false;
    original = host.getText();
    state.tapLines = lines;
    state.tapMode = true;
    picked = null;
    soloUntil = null;
    const at = tapAt();
    at.slice(0, k).forEach((i, n) => { lines[i].start = known[n].timed ? known[n].sung : null; });
    state.tapIndex = at[k];
    host.setText(tapText(lines));
    if (k) {
      phase = "tap";
      // Giờ của câu chưa gõ chỉ là chia đều, nên nghe từ ngay sau câu trước cho khỏi lỡ.
      const after = known[k - 1].sung + 0.01;
      host.moveTo(filling && known[k - 1].timed ? after : Math.max(after, known[k].sung - 2.5));
      host.play();
      render();
    } else {
      countIn();
    }
  }

  async function countIn() {
    const run = ++countRun;
    phase = "count";
    // Safari chỉ cho phát tiếng nếu thẻ audio đã được phát trong lúc chạm, nên phát rồi dừng ngay
    // để mở khoá. Đừng để nó chạy câm suốt lúc đếm: tua và mở tiếng khi đang chạy làm Safari đứng im.
    audio.muted = true;
    audio.play().catch(() => {});
    host.pause();
    audio.muted = false;
    host.moveTo(state.trimStart);
    render();
    for (const n of ["3", "2", "1"]) {
      setPad("Chuẩn bị", n);
      await new Promise((r) => setTimeout(r, 650));
      if (run !== countRun) return;
    }
    phase = "tap";
    host.play();
    render();
  }

  function stamp() {
    if (phase !== "tap") return;
    if (audio.paused) {
      host.play();
      render();
      return;
    }
    const previous = state.tapLines.findLast((l) => l.start !== null)?.start ?? null;
    Object.assign(state.tapLines[state.tapIndex], { start: tapTime(audio.currentTime, previous), tapped: true });
    state.tapIndex = tapNext(state.tapLines, state.tapIndex + 1);
    if (state.tapIndex >= state.tapLines.length || (filling && state.tapLines[state.tapIndex].old !== null)) {
      stopTap();
      picked = null;
      const left = rows().filter((r) => !r.timed).length;
      if (left) {
        host.pause();
        host.toast(`Xong đoạn này, còn ${left} câu chưa gõ.`);
        return;
      }
      host.moveTo(Math.max(state.trimStart, rows()[0].sung - LEAD));
      host.play();
      host.toast(`Đủ ${rows().length} câu. Nghe lại thử, câu nào lệch thì chạm vào câu đó.`);
      return;
    }
    host.setText(tapText(state.tapLines));
    render();
  }

  /** Bỏ mốc từ câu thứ k trở đi và phát lại ngay trước câu đó. */
  function redoFrom(k) {
    const at = tapAt();
    const { start } = state.tapLines[at[k]];
    if (start === null) return;
    at.slice(k).forEach((i) => { state.tapLines[i].start = null; });
    state.tapIndex = at[k];
    host.setText(tapText(state.tapLines));
    const before = k ? state.tapLines[at[k - 1]].start + 0.01 : state.trimStart;
    host.moveTo(Math.max(before, start - 1.5));
    host.play();
    render();
  }

  /** Thôi gõ: câu đã gõ giữ mốc mới, chưa gõ câu nào thì trả lại như cũ. */
  function stopTap() {
    if (!state.tapMode) return;
    countRun++;
    if (phase === "count") {
      audio.pause();
      audio.muted = false;
    }
    const any = state.tapLines.some((l) => l.start !== null);
    // Tay chạm lệch một chút là thường, nên câu vừa gõ được nắn nhẹ về đúng lúc giọng cất lên.
    const tapped = state.tapLines.filter((l) => l.tapped && l.start !== null);
    host.settle(tapped.map((l) => ({ start: l.start, text: lyricOf(l.body) })), BY_HAND).forEach(({ start }, i) => { tapped[i].start = start; });
    host.timedBy(tapped.map((l) => ({ text: lyricOf(l.body) })), false);
    state.tapMode = false;
    host.setText(any ? tapFinish(state.tapLines) : original);
    phase = rows().some((r) => r.timed) ? "review" : "ready";
    viewRow = -1;
    render();
  }

  // ── Nghe lại và chỉnh ──
  function listen(i) {
    const { from, until } = replaySpan(rows(), i);
    picked = i;
    soloUntil = until;
    host.moveTo(from);
    host.play();
  }

  /** Dời câu đang chọn hoặc cả bài, rồi phát lại ngay trước câu đó để nghe thử. */
  function shift(delta) {
    const i = current();
    const row = rows()[i];
    if (phase !== "review" || !row) return;
    const wholeSong = !audio.paused && soloUntil === null; // đang nghe cả bài thì chỉnh xong vẫn nghe tiếp
    host.setText(nudgeLyrics(host.getText(), state.duration, delta, shiftAll ? null : row.sung).text);
    renderList();
    listen(i);
    if (wholeSong) soloUntil = null;
  }

  /** Bỏ câu không có trong đoạn nhạc. */
  function drop(i) {
    if (rows().length < 2) return host.toast("Chỉ còn một câu, bạn sửa trong ô lời nhé.");
    host.pause();
    host.setText(host.rewrite(dropLyric(host.getText(), state.duration, rows()[i].sung)));
    picked = Math.min(i, rows().length - 1);
    soloUntil = null;
    viewRow = marked = -1;
    renderList();
  }

  async function loadEnvelope() {
    const buffer = host.buffer();
    if (!buffer || envelopeOf === buffer) return;
    envelopeOf = buffer;
    envelope = null;
    try {
      const env = await voiceEnvelope(buffer);
      if (envelopeOf === buffer) envelope = env;
    } catch (err) {
      console.error("Không vẽ được dải nhạc:", err);
    }
  }

  /** Vạch của câu đang chỉnh khi đang kéo: không vượt câu trước và câu sau, giống lúc ghi thật. */
  function dragged(all, i) {
    if (!drag) return 0;
    if (shiftAll) return Math.max(drag.by, -all[0].sung);
    const lo = i ? all[i - 1].sung + 0.05 : 0;
    const hi = i < all.length - 1 ? all[i + 1].sung - 0.05 : state.duration;
    return Math.min(hi, Math.max(lo, all[i].sung + drag.by)) - all[i].sung;
  }

  function drawStrip(all, i) {
    const dpr = window.devicePixelRatio || 1;
    const w = strip.clientWidth;
    const h = strip.clientHeight;
    if (!w || !all[i]) return;
    if (strip.width !== Math.round(w * dpr) || strip.height !== Math.round(h * dpr)) {
      strip.width = Math.round(w * dpr);
      strip.height = Math.round(h * dpr);
    }
    const at = all[i].sung;
    // Đổi câu, hoặc vạch ra sát mép, thì mới dời khung nhìn; còn lại đứng yên để thấy vạch chạy.
    if (!drag && (viewRow !== i || at < viewFrom + VIEW * 0.1 || at > viewFrom + VIEW * 0.9)) {
      viewRow = i;
      viewFrom = at - VIEW * 0.4;
    }
    const by = dragged(all, i);
    const x = (t) => ((t - viewFrom) / VIEW) * w;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.clearRect(0, 0, w, h);

    const from = x(at + by);
    const to = x(Math.min(all[i].end, all[i + 1] ? all[i + 1].sung + (shiftAll ? by : 0) : all[i].end));
    sctx.fillStyle = "#ffd6e3";
    sctx.fillRect(from, 0, Math.max(0, to - from), h);

    if (envelope) {
      const gap = 3;
      const per = (VIEW / w) * gap;
      for (let k = 0; k * gap < w; k++) {
        const a = Math.floor((viewFrom + k * per) / HOP);
        let v = 0;
        for (let n = Math.max(0, a); n <= a + per / HOP && n < envelope.length; n++) v = Math.max(v, envelope[n]);
        const bar = Math.max(2, Math.sqrt(v) * (h - 14));
        const px = k * gap;
        sctx.fillStyle = px >= from && px < to ? "#d9527f" : "#8cc3ea";
        sctx.fillRect(px, (h - bar) / 2, 2, bar);
      }
    }
    sctx.fillStyle = "rgba(75, 33, 66, 0.35)";
    all.forEach((r, k) => { if (k !== i) sctx.fillRect(x(r.sung + (shiftAll ? by : 0)) - 1, 0, 2, h); });

    sctx.fillStyle = "#4b2142";
    if (!drag && state.playing) sctx.fillRect(x(state.currentTime) - 1, 0, 2, h);
    // Vạch của câu, có núm ở giữa để biết là kéo được.
    sctx.fillRect(from - 1.5, 0, 3, h);
    sctx.beginPath();
    sctx.roundRect(from - 11, h / 2 - 11, 22, 22, 8);
    sctx.fill();
    sctx.strokeStyle = "#fff";
    sctx.lineWidth = 2;
    sctx.lineCap = sctx.lineJoin = "round";
    sctx.beginPath();
    for (const s of [-1, 1]) {
      sctx.moveTo(from + s * 3, h / 2 - 4);
      sctx.lineTo(from + s * 7, h / 2);
      sctx.lineTo(from + s * 3, h / 2 + 4);
    }
    sctx.stroke();

    if (drag) list.children[i].querySelector(".cue-time").textContent = clock(at + by);
  }

  strip.addEventListener("pointerdown", (e) => {
    const all = rows();
    if (!all.length) return;
    strip.setPointerCapture(e.pointerId);
    picked = current();
    host.pause();
    drag = { x: e.clientX, by: 0, moved: false };
  });
  strip.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 3) drag.moved = true;
    if (drag.moved) drag.by = (dx / strip.clientWidth) * VIEW;
  });
  strip.addEventListener("pointerup", (e) => {
    if (!drag) return;
    const all = rows();
    const i = current();
    const by = dragged(all, i);
    const { moved } = drag;
    drag = null;
    if (moved) {
      shift(by);
      return;
    }
    // Chỉ chạm thì nghe từ đúng chỗ đó.
    const { until } = replaySpan(all, i);
    const t = viewFrom + ((e.clientX - strip.getBoundingClientRect().left) / strip.clientWidth) * VIEW;
    soloUntil = Math.max(until, t + 1);
    host.moveTo(Math.max(0, t));
    host.play();
  });
  strip.addEventListener("pointercancel", () => {
    drag = null;
    renderList();
  });

  // ── Nút ──
  list.addEventListener("click", (e) => {
    const li = e.target.closest("li");
    if (!li) return;
    const i = [...list.children].indexOf(li);
    if (phase === "tap") redoFrom(i);
    else if (phase === "review" && e.target.closest(".cue-drop")) drop(i);
    else if (phase === "review" && e.target.closest(".cue-from")) beginTap(i);
    else if (phase === "review") listen(i);
  });
  // pointerdown chứ không phải click: mốc giờ phải là lúc ngón tay chạm xuống.
  pad.addEventListener("pointerdown", (e) => {
    if (phase !== "tap") return;
    e.preventDefault();
    stamp();
  });
  // Bắt đầu thì phải là click, vì Safari chưa coi chạm xuống là được phép phát tiếng.
  pad.addEventListener("click", () => { if (phase === "ready" || phase === "hear") beginTap(); });
  el("sync-undo").addEventListener("click", () => {
    const at = tapAt();
    redoFrom(at.findLastIndex((i) => state.tapLines[i].start !== null));
  });
  el("sync-stop").addEventListener("click", () => { host.pause(); stopTap(); });
  el("sync-restart").addEventListener("click", () => beginTap(0, true));
  el("sync-early").addEventListener("click", () => shift(-STEP));
  el("sync-late").addEventListener("click", () => shift(STEP));
  el("sync-replay").addEventListener("click", () => { if (rows().length) listen(current()); });
  el("sync-all").addEventListener("click", (e) => {
    shiftAll = !shiftAll;
    e.currentTarget.classList.toggle("down", shiftAll);
    e.currentTarget.setAttribute("aria-pressed", String(shiftAll));
  });
  el("sync-done").addEventListener("click", () => { close(); host.finished(); });
  el("btn-sync").addEventListener("click", () => open());
  el("sync-buy").addEventListener("click", buy);

  /** `fresh`: khách muốn tự gõ hết. Chưa gõ câu nào mà bấm Xong thì giờ cũ còn nguyên. */
  function open(fresh = false) {
    if (!host.buffer()) return host.toast("Chọn nhạc trước rồi khớp lời.");
    if (!rows().length) return host.toast("Dán lời bài hát vào trước rồi khớp nhạc.");
    host.pause();
    picked = null;
    soloUntil = null;
    viewRow = -1;
    deaf = false;
    phase = fresh ? "ready" : rows().some((r) => r.timed) ? "review" : host.canMatch() ? "hear" : "ready";
    render();
    loadEnvelope();
    if (phase === "hear") hearFirst();
  }

  /** Lời chưa có giờ thì để AI canh trước, không ra mới tới lượt khách gõ. */
  async function hearFirst() {
    const got = await host.matchOwn();
    if (phase !== "hear") return; // khách không chờ
    deaf = got === null;
    phase = got ? "review" : "ready";
    viewRow = -1;
    render();
    if (got) host.toast(host.told(got));
  }

  /** Hết lượt miễn phí thì khách trả Xu để AI khớp. Không khớp được thì không mất gì, quay lại chỗ gõ tay. */
  async function buy() {
    if (phase !== "ready" || buying || !host.canPay(buy)) return;
    host.pause();
    buying = true;
    phase = "hear";
    render();
    const got = await host.buyOwn();
    buying = false;
    if (phase === "hear" || (got && phase === "ready")) {
      phase = got ? "review" : "ready";
      viewRow = -1;
    }
    render();
  }

  function close() {
    if (phase === "closed") return;
    stopTap();
    host.pause();
    phase = "closed";
    picked = null;
    soloUntil = null;
    render();
  }

  return {
    close,
    tapAll: () => open(true),
    /** Gọi mỗi khung hình. */
    frame() {
      if (phase === "tap") mark(tapAt().indexOf(state.tapIndex));
      if (phase === "ready" || phase === "count") mark(0);
      if (phase !== "review") return;
      if (soloUntil !== null && state.playing && state.currentTime >= soloUntil) {
        host.pause();
        soloUntil = null;
      }
      const all = rows();
      // Nghe cả bài mà qua hết câu vừa chỉnh thì lại theo câu đang hát.
      if (picked !== null && soloUntil === null && state.playing && state.currentTime > replaySpan(all, picked).until - 0.3) picked = null;
      const i = current();
      mark(i);
      drawStrip(all, i);
    },
    /** Người dùng bấm phát hoặc dừng. Trả về true nếu màn này đã lo. */
    toggled() {
      if (phase === "count") return true;
      if (phase === "ready") { beginTap(); return true; }
      if (phase === "review" && audio.paused) { picked = null; soloUntil = null; }
      if (phase === "tap") setTimeout(render);
      return false;
    },
    /** Người dùng tua. Đang gõ mà tua lùi là để gõ lại các câu từ chỗ đó. */
    sought(t) {
      picked = null;
      soloUntil = null;
      if (phase !== "tap") return;
      const at = tapAt();
      const k = at.findIndex((i) => state.tapLines[i].start !== null && state.tapLines[i].start >= t);
      if (k < 0) return;
      at.slice(k).forEach((i) => { state.tapLines[i].start = null; });
      state.tapIndex = at[k];
      host.setText(tapText(state.tapLines));
      render();
    },
    /** Hết đoạn nhạc. */
    ended() {
      if (phase !== "tap") return;
      const left = state.tapLines.filter((l) => !l.frame && l.start === null).length;
      stopTap();
      host.toast(`Hết nhạc mà còn ${left} câu chưa gõ. Bấm Gõ từ đây ở câu còn thiếu để gõ tiếp.`);
    },
    /** @returns {boolean} true nếu phím này đã được dùng */
    key(e) {
      if (phase === "closed" || phase === "count") return phase === "count" && e.code === "Space";
      const tapKey = e.code === "KeyT" || e.key.toLowerCase() === "t";
      if (phase === "ready" && tapKey) { if (!e.repeat) beginTap(); return true; }
      if (phase === "tap" && (tapKey || e.code === "Space")) {
        if (!e.repeat) stamp(); // giữ phím không được tính là nhiều câu
        return true;
      }
      if (phase === "tap" && e.code === "Backspace") { el("sync-undo").click(); return true; }
      if (phase !== "review" || e.target.matches("input, select")) return false;
      if (e.code === "ArrowLeft" || e.code === "ArrowRight") { shift(e.code === "ArrowLeft" ? -STEP : STEP); return true; }
      if (e.code === "ArrowUp" || e.code === "ArrowDown") {
        listen(Math.min(rows().length - 1, Math.max(0, current() + (e.code === "ArrowUp" ? -1 : 1))));
        return true;
      }
      return false;
    },
  };
}
