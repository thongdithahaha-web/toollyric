// Mèo góp ý: nhảy lên hỏi thăm, bấm vào thì mở ô chat để góp ý hoặc báo sự cố. Dùng chung cho trang chủ và Studio.

const SEEN = "lyriccode_gift"; // ngày gần nhất khách đã mở ô góp ý, để hôm đó thôi không hỏi nữa
const WAIT = 2300; // vé phải cầm chừng này mới gửi được, xem TICKET_WAIT trong src/feedback.mjs

const KINDS = {
  idea: { label: "Góp ý, xin tính năng", icon: "spark", ask: "Bạn muốn web có thêm gì, hay chỗ nào chưa ưng?", hint: "Ví dụ: thêm mẫu ghép hai ảnh", thanks: "Đã nhận, cảm ơn bạn! Người làm web đọc từng tin." },
  bug: { label: "Báo sự cố", icon: "alert", ask: "Bạn đang làm gì thì bị, màn hình hiện ra sao?", hint: "Ví dụ: bấm Lưu video thì đứng ở 80%", thanks: "Đã nhận. Người làm web sẽ xem lỗi này." },
};

/** Khách gõ luôn mà chưa chọn loại thì tự đoán. */
export function guessKind(text) {
  return /(^|\s)(lỗi|hỏng|đứng|treo|giật|lag|đơ|bug|mất|sai|bị)(?=$|[\s.,!?])|(^|\s)(không|ko|k|chưa) (được|chạy|lên|ra|mở|tải|lưu|xuất|nghe|thấy|vào|nhận|cộng)/iu.test(text) ? "bug" : "idea";
}

/** Giữ mấy lỗi gần nhất của trang, để kèm vào tin báo sự cố. */
export function rememberErrors(target = globalThis, most = 5) {
  const errors = [];
  const keep = (e) => {
    const text = String(e?.message ?? e ?? "").slice(0, 200);
    if (text && errors.at(-1) !== text) errors.push(text);
    if (errors.length > most) errors.shift();
  };
  target.addEventListener("error", (e) => keep(e.message && `${e.message} (${String(e.filename).split("/").pop()}:${e.lineno})`));
  target.addEventListener("unhandledrejection", (e) => keep(e.reason));
  const log = target.console.error;
  target.console.error = (...args) => {
    keep(args.map((a) => a?.message ?? a).join(" "));
    log.apply(target.console, args);
  };
  return errors;
}

/** Lần xuất gần nhất: cỡ nào, nén kiểu gì, có xong không. Cất trong máy vì khách hay ra xem video rồi mới quay lại báo lỗi, lúc đó trang đã tải lại. */
const LAST_EXPORT = "lyriccode_export";
export function noteExport(text) {
  try { localStorage.setItem(LAST_EXPORT, JSON.stringify({ text, at: Date.now() })); } catch { /* chế độ ẩn danh */ }
}
export function lastExport(now = Date.now()) {
  try {
    const { text, at } = JSON.parse(localStorage.getItem(LAST_EXPORT)) ?? {};
    return now - at < 24 * 3600_000 ? text : undefined;
  } catch { return undefined; }
}

// Mèo phím của logo, kèm bong bóng chat. Hộp quà thì để dành cho quà tặng.
const PAL = `<svg class="hop" viewBox="0 0 64 64" aria-hidden="true">
  <ellipse class="hop-shade" cx="30" cy="61" rx="20" ry="3"/>
  <g class="hop-body"><path fill="#ff8db0" stroke="#ff8db0" stroke-width="4" stroke-linejoin="round" d="M10 28l1.6-12 9.8 5.6zM50 28l-1.6-12-9.8 5.6z"/><path fill="#ffd3e0" d="M12.8 23.8l.8-5.6 4.4 2.8zM47.2 23.8l-.8-5.6-4.4 2.8z"/><rect x="5" y="25" width="50" height="36" rx="14" fill="#d9527f"/><rect x="5" y="20" width="50" height="36" rx="14" fill="#ff8db0"/><rect x="10" y="24" width="40" height="27" rx="10.5" fill="#ffc2d5"/><g fill="#4b2142"><circle cx="21.500" cy="35" r="3"/><circle cx="38.500" cy="35" r="3"/></g><g fill="#fff"><circle cx="22.600" cy="33.900" r="1"/><circle cx="39.600" cy="33.900" r="1"/></g><path d="M24.500 40.500q2.750 3.700 5.500 0q2.750 3.700 5.500 0" fill="none" stroke="#4b2142" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></g>
  <g class="hop-top"><path fill="#fff" stroke="#4b2142" stroke-width="2.400" stroke-linejoin="round" d="M44 3h12a6 6 0 0 1 6 6v5a6 6 0 0 1-6 6h-4l-5 5v-5h-3a6 6 0 0 1-6-6V9a6 6 0 0 1 6-6z"/><g fill="#d9527f"><circle cx="45" cy="11.500" r="1.900"/><circle cx="50" cy="11.500" r="1.900"/><circle cx="55" cy="11.500" r="1.900"/></g></g>
</svg>`;

const OFFLINE = "Mạng chập chờn nên chưa gửi được. Bạn bấm gửi lại nhé.";
const icon = (id) => `<svg class="ico" aria-hidden="true"><use href="assets/icons.svg?v=9#${id}" /></svg>`;
const el = (tag, className, text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
const today = () => new Date().toDateString();

/** iPhone cất bàn phím ngay lúc chạm, ô chat tụt xuống và nút chạy khỏi ngón tay trước khi kịp bấm. Nhận luôn lúc nhấc tay thì bàn phím còn nguyên. */
function pressFast(btn) {
  let from = null;
  btn.addEventListener("touchstart", (e) => { from = e.changedTouches[0]; }, { passive: true });
  btn.addEventListener("touchend", (e) => {
    const to = e.changedTouches[0];
    if (!e.cancelable || !from || Math.hypot(to.clientX - from.clientX, to.clientY - from.clientY) > 24) return; // đang cuộn, hoặc trượt tay ra để thôi
    e.preventDefault();
    btn.click();
  });
}

async function post(url, body) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  if (res?.ok) return data;
  throw Object.assign(new Error(data?.error || OFFLINE), { code: data?.code });
}

/**
 * @param {{ host?: HTMLElement, context?: () => object }} options `host`: mèo đứng trong khung nào; `context`: mẫu và bài đang mở
 * @returns {{ open: (kind?: string) => void, nudge: (words: string, kind?: string) => void }}
 */
export function setupFeedback({ host = document.body, context = () => ({}) } = {}) {
  const errors = rememberErrors();

  const pal = el("div", "pal");
  pal.innerHTML = `<button class="pal-key" type="button" aria-haspopup="dialog" aria-label="Góp ý hoặc báo sự cố">${PAL}</button><button class="pal-ask" type="button" tabindex="-1" hidden></button>`;
  const key = pal.querySelector(".pal-key");
  const ask = pal.querySelector(".pal-ask");
  host.append(pal);

  const chat = el("dialog", "chat");
  chat.setAttribute("aria-labelledby", "chat-title");
  chat.innerHTML = `
    <header class="chat-head">${PAL}<h3 id="chat-title">Nói với mình nhé</h3><button class="chat-close" type="button" aria-label="Đóng">${icon("close")}</button></header>
    <div class="chat-log" role="log" tabindex="-1"></div>
    <form class="chat-form">
      <label class="chat-trap" aria-hidden="true">Để trống ô này<input name="site" tabindex="-1" autocomplete="off" /></label>
      <textarea name="text" rows="1" maxlength="1000" enterkeyhint="send" autocomplete="off" aria-label="Tin nhắn"></textarea>
      <button class="key pink" type="submit" aria-label="Gửi">${icon("up")}</button>
    </form>`;
  document.body.append(chat);
  const log = chat.querySelector(".chat-log");
  const form = chat.querySelector(".chat-form");
  const trap = form.querySelector("input");
  const box = form.querySelector("textarea");
  const send = form.querySelector("[type=submit]");

  let kind = "";
  let sent = null; // { id, key } của tin đang nói dở
  let pass = null; // vé gửi tin: { ready: Promise<{ ticket, email }>, at: lúc nhận }

  const toEnd = () => { log.scrollTop = log.scrollHeight; };
  function say(words, who = "bot") {
    const line = el("div", `chat-line ${who}`, words);
    log.append(line);
    const next = log.querySelector(".chat-next");
    if (next) log.append(next); // nút này luôn nằm cuối
    toEnd();
    return line;
  }

  function takePass(fresh = false) {
    if (pass && !fresh) return pass;
    const mine = { at: Infinity };
    mine.ready = fetch("/api/feedback/ticket")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(OFFLINE))))
      .then((data) => {
        mine.at = Date.now();
        return data;
      });
    mine.ready.catch(() => { if (pass === mine) pass = null; }); // rớt mạng thì lúc gửi xin lại
    return (pass = mine);
  }

  function start() {
    kind = "";
    sent = null;
    log.replaceChildren();
    box.placeholder = "Viết ở đây";
    say("Có vấn đề gì không? Bạn cứ nói, tin gửi thẳng tới người làm web.");
    const picks = el("div", "chat-picks");
    for (const [id, { label, icon: name }] of Object.entries(KINDS)) {
      const btn = el("button", "key small");
      btn.type = "button";
      btn.innerHTML = icon(name);
      btn.append(label);
      btn.addEventListener("click", () => choose(id));
      picks.append(btn);
    }
    log.append(picks);
  }

  function choose(id) {
    if (kind || !KINDS[id]) return;
    kind = id;
    log.querySelector(".chat-picks")?.remove();
    say(KINDS[id].label, "me");
    say(KINDS[id].ask);
    if (id === "bug") log.append(el("p", "chat-note", "Gửi kèm loại máy, mẫu và bài đang mở, lần xuất và lỗi gần nhất để tìm cho nhanh."));
    box.placeholder = KINDS[id].hint;
    grow();
    toEnd();
    box.focus();
  }

  /** Gửi tin đầu của một chuyện. Vé cũ quá thì xin vé mới rồi gửi lại một lần. */
  async function deliver(message, again = false) {
    const mine = takePass(again);
    const { ticket } = await mine.ready.catch(() => { throw new Error(OFFLINE); });
    await new Promise((go) => setTimeout(go, Math.max(0, mine.at + WAIT - Date.now())));
    const about = { page: location.pathname, screen: `${innerWidth}x${document.documentElement.clientHeight}`, ...(kind === "bug" && { ...context(), exported: lastExport(), errors }) };
    try {
      return await post("/api/feedback", { ticket, kind, message, site: trap.value, context: about });
    } catch (err) {
      if (err.code !== "OLD_TICKET" || again) throw err;
      return deliver(message, true);
    }
  }

  function askContact(email) {
    if (email) return say(`Cần hỏi thêm thì người làm web viết tới ${email}.`);
    const line = say("Muốn được báo lại thì để Zalo, email hoặc tên TikTok ở đây. Không để cũng không sao.");
    const row = el("form", "chat-contact");
    row.innerHTML = `<input maxlength="120" aria-label="Zalo, email hoặc tên TikTok" placeholder="Zalo, email, TikTok" /><button class="key small mint" type="submit">Lưu</button>`;
    const [input, btn] = row.children;
    const { id, key: seal } = sent;
    pressFast(btn);
    row.addEventListener("submit", async (e) => {
      e.preventDefault();
      const contact = input.value.trim();
      if (!contact) return input.focus();
      btn.disabled = true;
      try {
        await post(`/api/feedback/${id}`, { key: seal, contact });
        line.textContent = `Đã lưu cách liên hệ: ${contact}`;
      } catch (err) {
        btn.disabled = false;
        say(err.message);
      }
    });
    line.append(row);
    toEnd();
  }

  async function submit() {
    const message = box.value.trim();
    if (!message || send.disabled) return box.focus();
    if (!kind) {
      kind = guessKind(message);
      log.querySelector(".chat-picks")?.remove();
    }
    const line = say(message, "me going");
    send.disabled = true;
    box.value = "";
    grow();
    try {
      if (sent) await post(`/api/feedback/${sent.id}`, { key: sent.key, message });
      else {
        sent = await deliver(message);
        say(KINDS[kind].thanks);
        askContact((await pass?.ready.catch(() => null))?.email);
        const next = el("button", "chat-next", "Gửi chuyện khác");
        next.type = "button";
        next.addEventListener("click", () => {
          start();
          box.focus();
        });
        log.append(next);
        box.placeholder = "Muốn nói thêm thì viết tiếp";
        grow();
      }
      line.classList.remove("going");
    } catch (err) {
      line.remove();
      box.value ||= message; // chữ khách viết không được mất
      grow();
      say(err.message);
    }
    send.disabled = false;
    toEnd();
  }

  function grow() {
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 132)}px`;
  }

  // Màn nhỏ, hoặc đang có bảng khác mở, thì phủ lên trên; màn rộng thì nằm góc để khách vừa kể vừa thao tác tiếp.
  const narrow = matchMedia("(max-width: 760px)");
  function open(id = "") {
    hush();
    localStorage.setItem(SEEN, today());
    pal.classList.add("calm");
    if (!chat.open) {
      if (narrow.matches || document.querySelector("dialog:modal")) chat.showModal();
      else chat.show();
      if (view) fit();
    }
    if (!log.childElementCount || (id && kind !== id)) start();
    takePass();
    if (id) choose(id);
    else if (narrow.matches) log.focus(); // điện thoại: đừng bật bàn phím che mất câu hỏi
    else box.focus();
    toEnd();
  }

  let hushTimer = 0;
  let asked = "";
  function hush() {
    clearTimeout(hushTimer);
    ask.hidden = true;
    pal.classList.remove("asking");
  }
  /** Mèo nhảy lên hỏi một câu. */
  function nudge(words, id = "") {
    if (chat.open) return;
    asked = id;
    ask.textContent = words;
    ask.hidden = false;
    pal.classList.add("asking");
    clearTimeout(hushTimer);
    hushTimer = setTimeout(hush, 9000);
  }

  key.addEventListener("click", () => (chat.open ? chat.close() : open(ask.hidden ? "" : asked)));
  ask.addEventListener("click", () => open(asked));
  chat.querySelector(".chat-close").addEventListener("click", () => chat.close());
  chat.addEventListener("click", (e) => { if (e.target === chat && chat.matches(":modal")) chat.close(); });
  chat.addEventListener("keydown", (e) => { if (e.key === "Escape") chat.close(); });
  document.addEventListener("click", (e) => {
    const from = e.target.closest?.("[data-chat]");
    if (from) open(from.dataset.chat);
  });
  pressFast(send);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submit();
  });
  box.addEventListener("input", grow);
  box.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return; // bộ gõ tiếng Việt đang ghép chữ thì chưa gửi
    e.preventDefault();
    submit();
  });

  // iPhone không đẩy trang lên khi bàn phím hiện, phải tự đo phần còn nhìn thấy.
  const view = window.visualViewport;
  function fit() {
    if (!chat.open) return; // chưa mở thì khỏi đo, đo lúc trang đang dựng là khựng cả trang
    chat.style.setProperty("--seen", `${Math.round(view.height)}px`);
    chat.style.setProperty("--under", `${Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`);
    toEnd(); // bàn phím hiện lên thì câu hỏi cuối vẫn phải thấy
  }
  if (view) {
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
  }

  // Hỏi thăm hai lần rồi thôi; hôm nay đã mở ô góp ý thì để khách yên.
  if (localStorage.getItem(SEEN) === today()) pal.classList.add("calm");
  else {
    const knock = () => {
      if (pal.classList.contains("calm")) return;
      if (document.hidden || document.querySelector("dialog[open]")) return setTimeout(knock, 6000);
      nudge("Có vấn đề gì không?");
    };
    for (const wait of [7000, 80_000]) setTimeout(knock, wait);
  }
  return { open, nudge };
}
