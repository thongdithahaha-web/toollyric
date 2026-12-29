import { showClips } from "./clips.js";
import { tiktokLink } from "./tiktok.js";
import { playAlong, setupMenu, setupPaste } from "./guide.js";
import { packageRows, priceFor } from "./packages.js";
import { setupFeedback } from "./feedback.js";
import { inviteSearch, paintPays, takeInvite } from "./invite.js";
import { GROUNDS, boxSvg } from "./present/box.js";
import { dayWords, dueLook } from "./present/words.js";

(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  takeInvite();
  const invited = Boolean(inviteSearch()); // còn quà chưa lấy thì lần sau vào lại vẫn nhắc
  document.getElementById("invited").hidden = !invited;
  document.querySelector(".first-bonus").hidden = invited; // khách được mời có mức quà nạp khác, đừng để hai con số chọi nhau

  // ── Bàn phím ──
  const ACCENT = { q: "pink", t: "butter", p: "sky", a: "mint", l: "pink", z: "sky", m: "butter" };
  const keyEls = {};
  const letters = document.getElementById("letters");
  for (const row of ["qwertyuiop", "asdfghjkl", "zxcvbnm"]) {
    const rowEl = document.createElement("div");
    rowEl.className = "board-row";
    for (const ch of row) {
      const key = document.createElement("button");
      key.type = "button";
      key.tabIndex = -1;
      key.className = `key ${ACCENT[ch] || ""}`;
      key.textContent = ch.toUpperCase();
      key.dataset.ch = ch;
      keyEls[ch] = key;
      rowEl.appendChild(key);
    }
    letters.appendChild(rowEl);
  }
  const spaceKey = document.getElementById("space-key");

  function press(el) {
    if (!el) return;
    el.classList.add("down");
    clearTimeout(el.upTimer);
    el.upTimer = setTimeout(() => el.classList.remove("down"), 110);
  }
  // "ớ" → "o", "đ" → "d": gõ chữ nào thì đúng phím đó lún.
  const keyFor = (ch) => {
    if (ch === " ") return spaceKey;
    return keyEls[ch.toLowerCase().replace("đ", "d").normalize("NFD")[0]];
  };

  // ── Video mẫu trong điện thoại ──
  const canvas = document.getElementById("hero-canvas");
  const ctx = canvas.getContext("2d");
  const W = 320;
  const H = 569;
  canvas.width = W * 2;
  canvas.height = H * 2;

  const THEMES = {
    sakura: { bg1: "#3b1633", bg2: "#14081a", kw: "#f5b8ff", fn: "#ff9fd0", str: "#fff0ba", cm: "#ffd1e6", op: "#f0deea", glow: "255,158,208" },
    water: { bg1: "#2a1344", bg2: "#0f081c", kw: "#d8b4fe", fn: "#93e5ff", str: "#ffe8b6", cm: "#f9a8d4", op: "#e8dcf0", glow: "196,150,255" },
    ocean: { bg1: "#0f2d50", bg2: "#07101f", kw: "#9cb6ff", fn: "#7ce6ff", str: "#b9fff2", cm: "#93dcff", op: "#d3e6f2", glow: "95,215,255" },
    mint: { bg1: "#12382d", bg2: "#071612", kw: "#a7f3d0", fn: "#d9f99d", str: "#fef08a", cm: "#99f6e4", op: "#d1fae5", glow: "134,239,172" },
  };
  let theme = THEMES.sakura;
  const swatches = document.querySelectorAll(".swatch-key");
  swatches.forEach((btn) =>
    btn.addEventListener("click", () => {
      swatches.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      theme = THEMES[btn.dataset.t];
    })
  );

  const LINES = [
    [["const ", "kw"], ["dieu", "op"], [" = ", "op"], ['"nhớ em nhiều"', "str"], [";", "op"]],
    [["gui", "fn"], ["(", "op"], ['"một chút thương"', "str"], [");", "op"]],
    [["// tim đập hơi nhanh", "cm"]],
    [["return ", "kw"], ['"chỉ thích mình em"', "str"], [";", "op"]],
  ];
  const TEXT = LINES.map((tokens) => Array.from(tokens.map(([s]) => s).join("")));

  let line = 0;
  let typed = reduced ? TEXT[0].length : 0;
  let nextAt = 600;
  let manualUntil = 0;
  const hearts = [];

  function typeOne() {
    if (typed >= TEXT[line].length) {
      line = (line + 1) % LINES.length;
      typed = 0;
    }
    typed++;
    if (typed === TEXT[line].length && !reduced) {
      for (let i = 0; i < 7; i++) {
        hearts.push({ x: 40 + Math.random() * 240, y: H * 0.5, v: 40 + Math.random() * 60, s: 7 + Math.random() * 9, born: performance.now(), p: Math.random() * 6 });
      }
    }
    return TEXT[line][typed - 1];
  }

  function userType(el) {
    manualUntil = performance.now() + 2600;
    press(el);
    typeOne();
    typeOne();
  }

  document.getElementById("board").addEventListener("pointerdown", (e) => {
    const key = e.target.closest("[data-ch]");
    if (key) userType(key);
  });
  spaceKey.addEventListener("click", () => userType(spaceKey));
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const el = keyEls[e.key.toLowerCase()];
    if (el) userType(el);
  });

  function drawLine(tokens, chars, x, y) {
    let rem = chars;
    for (const [txt, kind] of tokens) {
      if (rem <= 0) break;
      const arr = Array.from(txt);
      const slice = arr.slice(0, rem).join("");
      rem -= arr.length;
      ctx.fillStyle = theme[kind];
      ctx.fillText(slice, x, y);
      x += ctx.measureText(slice).width;
    }
    return x;
  }

  function heart(x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.7, y - s, x, y - s * 0.3);
    ctx.bezierCurveTo(x + s * 0.7, y - s, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
    ctx.fill();
  }

  // Khung gõ thử nằm giữa trang: chưa cuộn tới thì khỏi vẽ, để máy dành sức cho clip.
  let inView = false;
  let drawnAt = 0;
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; }).observe(canvas);

  function draw(now) {
    requestAnimationFrame(draw);
    if (!inView || now - drawnAt < 10) return; // màn hình 120 lần mỗi giây thì hai lần mới vẽ một
    drawnAt = now;
    if (!reduced && now > manualUntil && now >= nextAt) {
      press(keyFor(typeOne()));
      nextAt = now + (typed === TEXT[line].length ? 1100 : 95);
    }

    const t = reduced ? 0 : now / 1000;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const bg = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H / 2, H * 0.72);
    bg.addColorStop(0, theme.bg1);
    bg.addColorStop(1, theme.bg2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(Math.sin(t * 0.55) * 0.045);
    ctx.scale(1.04, 1.04);
    ctx.translate(-W / 2, -H / 2);
    ctx.font = '600 16px "JetBrains Mono", ui-monospace, Menlo, monospace';
    ctx.textBaseline = "middle";

    const y = H / 2;
    const rh = 42;
    ctx.fillStyle = `rgba(${theme.glow},0.16)`;
    ctx.fillRect(-40, y - rh / 2, W + 80, rh);
    ctx.fillStyle = `rgba(${theme.glow},0.45)`;
    ctx.fillRect(-40, y - rh / 2, W + 80, 1);
    ctx.fillRect(-40, y + rh / 2, W + 80, 1);

    for (let d = 1; d <= 3; d++) {
      ctx.globalAlpha = [0, 0.55, 0.28, 0.12][d];
      drawLine(LINES[(line - d + LINES.length) % LINES.length], 99, 22, y - d * rh);
    }
    ctx.globalAlpha = 1;
    ctx.shadowColor = `rgba(${theme.glow},0.6)`;
    ctx.shadowBlur = 18;
    const endX = drawLine(LINES[line], typed, 22, y);
    ctx.fillStyle = "#fff";
    ctx.fillRect(endX + 2, y - 10, 2.5, 20);
    ctx.restore();

    ctx.fillStyle = "#fff5f9";
    for (let i = 0; i < 12; i++) {
      const tw = reduced ? 0.5 : (0.5 + 0.5 * Math.sin(t * 2 + i * 1.3)) ** 2;
      const x = (((i * 73 + 19) % 90) / 100 + 0.05) * W;
      const sy = (((i * 41 + 11) % 86) / 100 + 0.07) * H;
      const r = (3.5 + (i % 4) * 2) * (0.6 + tw * 0.45);
      ctx.globalAlpha = tw * 0.85;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const rad = k % 2 ? r * 0.22 : r;
        ctx.lineTo(x + Math.cos(a) * rad, sy + Math.sin(a) * rad);
      }
      ctx.fill();
    }

    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      const age = (now - h.born) / 1000;
      if (age > 2.2) {
        hearts.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, age * 6) * (1 - age / 2.2);
      ctx.fillStyle = `rgb(${theme.glow})`;
      heart(h.x + Math.sin(age * 3 + h.p) * 9, h.y - h.v * age, h.s);
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(draw);

  // ── Tính giá: dùng bảng giá thật của máy chủ, chưa tải được thì dùng số mặc định ──
  let gifts = true; // máy chủ tắt quà tặng thì ô link ở đầu trang chỉ còn một việc là làm video
  let pricing = { minExportXu: 2000, pricePerSecXu: 100, maxExportXu: 15000 };
  const sec = document.getElementById("calc-sec");
  const vn = (n) => n.toLocaleString("vi-VN");
  function updateCalc() {
    const s = Number(sec.value);
    const cost = Math.min(pricing.maxExportXu, Math.max(pricing.minExportXu, s * pricing.pricePerSecXu));
    const len = s < 60 ? `${s} giây` : `${Math.floor(s / 60)} phút${s % 60 ? ` ${s % 60}` : ""}`;
    document.getElementById("calc-len").textContent = len;
    sec.setAttribute("aria-valuetext", len);
    document.getElementById("calc-cost").textContent = cost ? `${vn(cost)} Xu` : "Miễn phí";
    document.getElementById("free-note").textContent =
      s > 30 ? "Có gắn tên LyricCode, chỉ lấy 30 giây hay nhất" : "Có gắn tên LyricCode";
  }
  sec.addEventListener("input", updateCalc);
  updateCalc();
  fetch("/api/pricing")
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((data) => {
      pricing = data.pricing;
      paintPays(pricing);
      if (!pricing.inviteUseXu) document.getElementById("invited").hidden = true;
      document.getElementById("gift-xu").textContent = vn(pricing.firstTopupBonusXu);
      document.getElementById("present-cost").textContent = `${vn(pricing.giftXu)} Xu`;
      document.getElementById("present-xu").textContent = data.topupEnabled ? `${vn(priceFor(pricing.giftXu, pricing.minTopupVnd))}đ` : `${vn(pricing.giftXu)} Xu`;
      gifts = data.gifts;
      for (const el of document.querySelectorAll("[data-gift]")) el.hidden = !gifts;
      document.getElementById("shopee-row").hidden = !data.shopeeUrl;
      if (data.shopeeUrl) document.getElementById("pro-note").textContent = "Mẫu nào cũng xuất được, gồm luôn AI khớp";
      if (!pricing.pricePerSecXu && !pricing.minExportXu) document.getElementById("rate").textContent = "miễn phí (0 Xu)"; else document.getElementById("rate").textContent =
        `${vn(pricing.pricePerSecXu)} Xu mỗi giây, ít nhất ${vn(pricing.minExportXu)} và nhiều nhất ${vn(pricing.maxExportXu)} Xu`;
      document.getElementById("topup-note").hidden = data.topupEnabled;
      document.getElementById("topup-table").hidden = !data.topupEnabled;
      document.getElementById("gift-more").textContent = vn(pricing.firstTopupBonusXu);
      document.getElementById("pkg-rows").replaceChildren(...packageRows(data.packages, data.sample30sXu, (p) => {
        const link = document.createElement("a");
        link.href = `/studio#nap=${p.vnd}`;
        return link;
      }));
      document.getElementById("ai-cost").textContent = `${vn(pricing.aiLyricsXu)} Xu`;
      document.getElementById("ai-row").hidden = !(data.reads && data.topupEnabled);
      document.getElementById("own-cost").textContent = `${vn(pricing.ownMinuteXu)} Xu`;
      document.getElementById("own-row").hidden = !(data.listens && pricing.ownMinuteXu && data.topupEnabled);
      if (data.listens) for (const el of document.querySelectorAll("[data-ai]")) el.textContent = el.dataset.ai;
      updateCalc();
    })
    .catch(() => {});

  // ── Dán link: chuyển sang Studio, link nằm sau dấu # nên không gửi lên máy chủ ở bước này ──
  const NOT_LINK = "Đây chưa phải link TikTok. Bạn mở video, bấm Chia sẻ rồi Sao chép liên kết.";
  const toVideo = (link) => (link ? `/studio#tiktok=${encodeURIComponent(link)}` : "/studio");
  const toGift = (link) => `/studio#qua${link ? `&link=${encodeURIComponent(link)}` : ""}`;
  /** Ô link của một form. `ready` chạy khi khách vừa dán đúng link, `go` nhận link lúc bấm nút và trả về trang cần mở. */
  function linkBox(name, go, ready) {
    const form = document.getElementById(`${name}-form`);
    const input = document.getElementById(`${name}-input`);
    const note = document.getElementById(`${name}-note`);
    const tell = (message, wrong = true) => {
      note.textContent = message;
      note.classList.toggle("wrong", wrong);
    };
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const typed = input.value.trim();
      const link = tiktokLink(typed);
      if (typed && !link) {
        tell(NOT_LINK);
        input.select();
        return;
      }
      location.href = go(link, e.submitter);
    });
    const run = () => ready(form, tell);
    input.addEventListener("paste", () => setTimeout(() => { if (tiktokLink(input.value)) run(); }));
    setupPaste(input, { run, tell });
  }
  // Đầu trang có hai việc cho một link nên dán xong thì hỏi khách muốn việc nào. Chỉ còn một việc thì chạy luôn.
  linkBox("link", (link, key) => (key?.value === "gift" ? toGift(link) : toVideo(link)), (form, tell) => {
    if (!gifts) return form.requestSubmit();
    tell("Có link rồi. Bạn muốn làm video hay gói thành quà?", false);
    form.classList.add("ready");
  });
  linkBox("gift", toGift, (form) => form.requestSubmit());

  // ── Hộp quà ở đầu trang: nhắc dịp sắp tới, chạm vào là mở thử ──
  const day = document.querySelector(".gift-day");
  const look = dueLook();
  day.href = `/qua?kieu=${look}`;
  day.querySelector(".gift-day-box").innerHTML = boxSvg(look);
  ["--day", "--day-side", "--day-ink"].forEach((name, i) => day.style.setProperty(name, GROUNDS[look][i]));
  day.querySelector("b").textContent = dayWords() || "Có quà nè!";

  // ── Clip của từng mẫu: chỉ tải và chạy khi cuộn tới ──
  const guide = playAlong(document.getElementById("guide-clip"), document.getElementById("guide-steps"));
  if (!reduced) {
    const watch = new IntersectionObserver((entries) => {
      for (const { isIntersecting } of entries) {
        if (isIntersecting) guide.play();
        else guide.pause();
      }
    }, { threshold: 0.35 });
    watch.observe(document.getElementById("guide-clip"));
  }
  showClips(document.querySelectorAll(".look-row video, #present-clip"));
  // Bốn hộp quà vẽ bằng chính hình trong món quà, tới gần mới tải phần vẽ.
  const boxes = document.querySelectorAll("[data-box]");
  new IntersectionObserver(async ([e], seen) => {
    if (!e.isIntersecting) return;
    seen.disconnect();
    const { drawBox } = await import("./present/scene.js");
    for (const el of boxes) drawBox(el.getContext("2d"), el.dataset.box, el.width, el.height);
  }, { rootMargin: "500px" }).observe(boxes[0]);
  setupMenu();
  setupFeedback();
})();
