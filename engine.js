import { Muxer, ArrayBufferTarget, StreamTarget } from "/vendor/mp4-muxer.mjs";
import { blobStore, flatMp4, timedWebm } from "./mp4.js";
import {
  LAYOUT, finishCode, isCode, lineStart, lyricsToCode, parseLyrics, tapStart, tapText, tokenizeLine, typedChars, typedProgress,
} from "./lyrics.js";
import { BG_SCENES, CAM_MODES, LYRIC_MODES, MIX_PRESETS, renderComposed3D } from "./webgl3d.js";
import { LANGUAGES, lyricOf } from "./codegen.js";
import { createSync } from "./sync.js";
import { createFinder } from "./finder.js";
import { minutesOf } from "./hear.js";
import { letters, madeByAi } from "./own.js";
import { findPrint, firstPrint, isFirstPrint, matchPrint, soundPrint } from "./songs.js";
import { LONG_SECONDS, MAX_SECONDS, MOST_SECONDS, dropMp3Length, fetchTiktok, findLyrics, openJob, readSound, savedLyrics, settleJob, shareSound, soundPrints, tiktokLink, toStamped, isPaid, keepMatch } from "./tiktok.js";
import { filmSheets, readFilm, timeScreen } from "./screen.js";
import { showTab } from "./mobile.js";
import { FADE_OUT, fadeEnds, safeGain } from "./audio.js";
import { showClips } from "./clips.js";
import { BASIC, createLooks } from "./looks.js";
import { clipLengths, dealCards, freePart, moodOf, sayWait } from "./pick.js";
import { createReel, knowsSwipe } from "./reel.js";
import { playAlong, setupMenu, setupPaste } from "./guide.js";
import { nextTier, packageRows, priceFor, xuFor } from "./packages.js";
import { BY_HAND, hearVoice, settleLines } from "./voice.js";
import { heardIn, typedRows, wordGaps } from "./fx/words.js";
import { DRAFT_MAX_AGE, saveDraft, takeDraft, wrapping } from "./draft.js";
import { noteExport, setupFeedback } from "./feedback.js";
import { appOf, setupExit } from "./inapp.js";
import { firstVideoDone, friendDeal, giftTaken, heldInvite, inviteLink, inviteScore, inviteSearch, notNew, paintPays, takeInvite, waitingGift } from "./invite.js";
import {
  MAX_BACKGROUNDS, MAX_IN_USE, coverRect, deleteBackground, listBackgrounds, readBackground, saveBackground,
} from "./backgrounds.js";

async function sha256(part) {
  const hash = await crypto.subtle.digest("SHA-256", await new Blob([part]).arrayBuffer());
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

(() => {
  const aiTimed = new WeakMap(); // bản nhạc → những câu do AI canh giờ
  let paidFor = new WeakSet(); // bản nhạc khách đã trả Xu cho AI khớp
  const askedFor = new WeakMap(); // bản nhạc → tài khoản đã hỏi máy chủ là trả chưa

  // ── Bảng màu ──
  const THEMES = {
    // `own`: màu gốc của từng mẫu. Chọn màu khác thì mẫu nào sống bằng ảnh cũng nhuộm ảnh theo.
    "water-luxury": {
      own: true,
      bgTop: "#180924", bgMid: "#0b0412", bgBot: "#040107",
      kw: "#d8b4fe", fn: "#93e5ff", str: "#ffe8b6", cm: "#f9a8d4",
      br: "#fde68a", par: "#f5b8da", id: "#f5a3c7", op: "#e2d4e8",
      band: "rgba(68, 22, 68, 0.48)", bandBorder: "rgba(244, 168, 212, 0.50)",
      cursor: "#fff6fa", glow: "244, 114, 182", star: "#ffe8b6", heart: "249, 168, 212",
    },
    ocean: {
      bgTop: "#071a33", bgMid: "#030c18", bgBot: "#010306",
      kw: "#8fa8ff", fn: "#5ee0ff", str: "#a8fff0", cm: "#7fd6ff",
      br: "#ffe9a0", par: "#6ff0ff", id: "#9fc4ff", op: "#c3d6e6",
      band: "rgba(14, 42, 78, 0.56)", bandBorder: "rgba(79, 210, 255, 0.52)",
      cursor: "#ecfafd", glow: "79, 210, 255", star: "#dcf6ff", heart: "127, 214, 255",
    },
    sakura: {
      bgTop: "#240a1d", bgMid: "#12050f", bgBot: "#060206",
      kw: "#d9a6ff", fn: "#ff9ec7", str: "#fff0b3", cm: "#ffc4dc",
      br: "#ffe1a1", par: "#ffb3d9", id: "#f2a6ff", op: "#e8d2e0",
      band: "rgba(68, 20, 54, 0.50)", bandBorder: "rgba(255, 166, 212, 0.52)",
      cursor: "#fff2f8", glow: "255, 143, 200", star: "#fff0b3", heart: "255, 166, 212",
    },
    neon: {
      bgTop: "#111632", bgMid: "#080b18", bgBot: "#03040a",
      kw: "#dda4f5", fn: "#74dbff", str: "#ffe5a5", cm: "#f4a7dd",
      br: "#ffea90", par: "#7fe5ed", id: "#f58eb9", op: "#c7d1e1",
      band: "rgba(24, 30, 62, 0.56)", bandBorder: "rgba(125, 207, 255, 0.48)",
      cursor: "#fffaf7", glow: "125, 207, 255", star: "#ffe5a5", heart: "245, 142, 185",
    },
    sunset: {
      bgTop: "#260f16", bgMid: "#13070b", bgBot: "#060204",
      kw: "#ff7a93", fn: "#ffcf70", str: "#ffe08a", cm: "#ffb38a",
      br: "#ffd36e", par: "#ffa66e", id: "#ff8fb1", op: "#e9cfc4",
      band: "rgba(66, 24, 32, 0.54)", bandBorder: "rgba(255, 154, 107, 0.52)",
      cursor: "#fff4e4", glow: "255, 154, 107", star: "#ffe08a", heart: "255, 122, 147",
    },
    terminal: {
      bgTop: "#062112", bgMid: "#031109", bgBot: "#010603",
      kw: "#a8ffcf", fn: "#b6ff5c", str: "#d4ff8a", cm: "#6ee7a0",
      br: "#e6ff99", par: "#8af5c8", id: "#5dff8f", op: "#b8d8c4",
      band: "rgba(12, 46, 24, 0.58)", bandBorder: "rgba(77, 255, 136, 0.48)",
      cursor: "#e8ffee", glow: "77, 255, 136", star: "#d4ff8a", heart: "110, 231, 160",
    },
    "red-night": {
      bgTop: "#26070f", bgMid: "#120308", bgBot: "#050104",
      kw: "#ff5468", fn: "#6aa8ff", str: "#ffd9cc", cm: "#ff9fae",
      br: "#ffc27d", par: "#9cc4ff", id: "#ff8c7c", op: "#e6cbd0",
      band: "rgba(74, 14, 28, 0.54)", bandBorder: "rgba(255, 92, 112, 0.52)",
      cursor: "#fff3f2", glow: "255, 84, 104", star: "#ffd9cc", heart: "255, 120, 134",
    },
    candy: {
      bgTop: "#1d1a2b", bgMid: "#0e0c17", bgBot: "#050409",
      kw: "#ff6fa3", fn: "#a5ec70", str: "#ffe17a", cm: "#bba9ff",
      br: "#ffb375", par: "#7be2f5", id: "#7be2f5", op: "#e2deec",
      band: "rgba(50, 40, 82, 0.54)", bandBorder: "rgba(187, 169, 255, 0.50)",
      cursor: "#fdfbff", lamp: "#8f7dff", glow: "187, 169, 255", star: "#ffe17a", heart: "255, 111, 163",
    },
    gold: {
      bgTop: "#1f1505", bgMid: "#0e0902", bgBot: "#040301",
      kw: "#ffb23e", fn: "#ffe08c", str: "#fff4d2", cm: "#dcbd8c",
      br: "#ffd57e", par: "#ffcf73", id: "#ffc466", op: "#e8dcc2",
      band: "rgba(66, 44, 10, 0.54)", bandBorder: "rgba(255, 196, 92, 0.50)",
      cursor: "#fffaec", glow: "255, 190, 84", star: "#fff4d2", heart: "255, 202, 112",
    },
    mono: {
      bgTop: "#17181b", bgMid: "#0a0a0c", bgBot: "#030304",
      kw: "#aab6c8", fn: "#dfe6f0", str: "#ffffff", cm: "#c3cad6",
      br: "#d5dce8", par: "#97a3b6", id: "#8d99ac", op: "#b4bcc9",
      band: "rgba(48, 52, 62, 0.54)", bandBorder: "rgba(214, 222, 236, 0.46)",
      cursor: "#ffffff", lamp: "#7f8da6", glow: "206, 216, 232", star: "#ffffff", heart: "200, 209, 224",
    },
    "rainy-blue": {
      bgTop: "#0c1322", bgMid: "#050912", bgBot: "#020409",
      kw: "#93b4e8", fn: "#7dd3fc", str: "#cbd5e1", cm: "#7c94b8",
      br: "#a5b4fc", par: "#94a3b8", id: "#bae6fd", op: "#9aa8be",
      band: "rgba(18, 30, 56, 0.56)", bandBorder: "rgba(125, 162, 224, 0.44)",
      cursor: "#e2eeff", glow: "125, 162, 224", star: "#cbd5e1", heart: "147, 180, 232",
    },
    "nord-mist": {
      bgTop: "#141923", bgMid: "#0b0e14", bgBot: "#040608",
      kw: "#81a1c1", fn: "#88c0d0", str: "#ebcb8b", cm: "#7b88a1",
      br: "#8fbcbb", par: "#b48ead", id: "#d8dee9", op: "#a9b3c4",
      band: "rgba(28, 36, 50, 0.58)", bandBorder: "rgba(136, 192, 208, 0.42)",
      cursor: "#eceff4", glow: "136, 192, 208", star: "#ebcb8b", heart: "180, 142, 173",
    },
    "mocha-lofi": {
      bgTop: "#1c1411", bgMid: "#0e0907", bgBot: "#050302",
      kw: "#d9a773", fn: "#e2b49a", str: "#f5e6d3", cm: "#a68b7c",
      br: "#e6c384", par: "#c9a08b", id: "#edd5c5", op: "#bfa89c",
      band: "rgba(48, 32, 24, 0.56)", bandBorder: "rgba(217, 167, 115, 0.46)",
      cursor: "#fff3e6", glow: "217, 167, 115", star: "#f5e6d3", heart: "226, 180, 154",
    },
    "crimson-tear": {
      bgTop: "#200910", bgMid: "#100307", bgBot: "#050103",
      kw: "#fb7185", fn: "#fda4af", str: "#fde4cf", cm: "#c28290",
      br: "#fecdd3", par: "#f472b6", id: "#ffe4e6", op: "#d4b4bc",
      band: "rgba(58, 16, 28, 0.56)", bandBorder: "rgba(244, 63, 94, 0.48)",
      cursor: "#fff1f2", glow: "244, 63, 94", star: "#fde4cf", heart: "251, 113, 133",
    },
    monochrome: {
      bgTop: "#141417", bgMid: "#09090b", bgBot: "#020203",
      kw: "#ffffff", fn: "#d4d4d8", str: "#f4f4f5", cm: "#8e8e96",
      br: "#e4e4e7", par: "#a1a1aa", id: "#fafafa", op: "#a8a8b2",
      band: "rgba(38, 38, 44, 0.58)", bandBorder: "rgba(212, 212, 226, 0.45)",
      cursor: "#ffffff", glow: "212, 212, 226", star: "#f4f4f5", heart: "212, 212, 216",
    },
    dracula: {
      bgTop: "#191a26", bgMid: "#0f1018", bgBot: "#05050a",
      kw: "#ff79c6", fn: "#8be9fd", str: "#f1fa8c", cm: "#9ea8cf",
      br: "#bd93f9", par: "#ffb86c", id: "#50fa7b", op: "#d5d8e8",
      band: "rgba(40, 42, 62, 0.56)", bandBorder: "rgba(189, 147, 249, 0.50)",
      cursor: "#f8f8f2", glow: "189, 147, 249", star: "#f1fa8c", heart: "255, 121, 198",
    },
    "tokyo-night": {
      bgTop: "#0f1428", bgMid: "#080b18", bgBot: "#03040a",
      kw: "#bb9af7", fn: "#7aa2f7", str: "#9ece6a", cm: "#7dcfff",
      br: "#e0af68", par: "#73daca", id: "#c0caf5", op: "#9aa5ce",
      band: "rgba(22, 30, 56, 0.58)", bandBorder: "rgba(122, 162, 247, 0.50)",
      cursor: "#e6eeff", glow: "122, 162, 247", star: "#e0af68", heart: "187, 154, 247",
    },
    catppuccin: {
      bgTop: "#1a1728", bgMid: "#100e1b", bgBot: "#06050b",
      kw: "#cba6f7", fn: "#89dceb", str: "#a6e3a1", cm: "#f5c2e7",
      br: "#fab387", par: "#f2cdcd", id: "#b4befe", op: "#cdd6f4",
      band: "rgba(42, 36, 62, 0.54)", bandBorder: "rgba(203, 166, 247, 0.50)",
      cursor: "#f5e0dc", glow: "203, 166, 247", star: "#f9e2af", heart: "245, 194, 231",
    },
    cyberpunk: {
      bgTop: "#170a24", bgMid: "#0b0414", bgBot: "#030107",
      kw: "#f43f5e", fn: "#22d3ee", str: "#fde047", cm: "#c084fc",
      br: "#fde047", par: "#38bdf8", id: "#fb7185", op: "#e2d9f3",
      band: "rgba(46, 16, 64, 0.54)", bandBorder: "rgba(34, 211, 238, 0.54)",
      cursor: "#fef08a", glow: "34, 211, 238", star: "#fde047", heart: "244, 63, 94",
    },
    "mint-ice": {
      bgTop: "#071e26", bgMid: "#031016", bgBot: "#010508",
      kw: "#6ee7b7", fn: "#67e8f9", str: "#e0f2fe", cm: "#7dd3fc",
      br: "#a7f3d0", par: "#93c5fd", id: "#cffafe", op: "#bae6fd",
      band: "rgba(12, 48, 58, 0.54)", bandBorder: "rgba(103, 232, 249, 0.50)",
      cursor: "#ecfeff", glow: "103, 232, 249", star: "#e0f2fe", heart: "110, 231, 183",
    },
  };

  const EXPORT_FPS = 30;

  const DEFAULT_LRC = `[00:01.00] anh luôn giấu kín
[00:02.60] được kể cho em nghe
[00:04.20] hợp rồi lại tan
[00:05.80] thánh nhân đâu đãi kẻ khù khờ
[00:07.00] một mình giữa không gian
[00:08.50] trăm ngàn sắc màu...
[00:09.60] anh chỉ còn
[00:10.50] một màu cô đơn ♡`;

  // Ô lời trống thì hiện mờ lời chỉ dẫn; mẫu gõ code thì chỉ dẫn nằm ngay trong code.
  const boxGuide = (listens, coded) => (coded ? `Dán hoặc gõ lời vào đây
mỗi câu một dòng
xong thì lời tự thành code như này
muốn kiểu khác thì đổi Kiểu code
không có lời thì bấm Tìm lời
${listens ? "nhạc được gửi cho AI nghe\nđể tự khớp từng câu" : "canh giờ từng câu thì Khớp nhạc"}` : `Dán hoặc gõ lời vào đây,
mỗi câu một dòng.

Chưa có lời thì bấm Tìm lời.
${listens ? "Nhạc được gửi cho AI nghe để tự khớp từng câu." : "Muốn canh giờ từng câu thì bấm Khớp nhạc."}`);

  // ── App State ──
  const state = {
    theme: "water-luxury",
    bgScene: "none",
    lyricMode: "classic",
    camMode: "gimbal",
    particles3d: false,
    bloom: false,
    beatShake: false,
    exportRatio: "9:16",
    exportRes: "1080p",
    exportFps: 30,
    exportQuality: "high",
    exportFormat: "mp4",
    water: true,
    sparkles: true,
    header: true,
    watermarkText: "made with lyriccode.vn",
    watermarkOn1080: false,
    exportFilename: "",
    allowCustomWatermark: true,
    adminOnly: true,
    gimbal: 0.85,
    glow: 0.9,
    speed: 0.55,
    cursorSpeed: 0.45,
    bpm: 140,
    title: "MỘT MÀU CÔ ĐƠN",
    sub: "REMIX · MIDNIGHT WATER",
    bgIds: [],
    bgImages: [],
    bgId: null,
    bgImage: null,
    bgDim: 0.5,
    rows: [],
    codeMode: false,
    duration: 28.0,
    trimStart: 0,
    trimEnd: 28.0,
    kicks: [],
    playing: false,
    currentTime: 0,
    hasTouchedTimeline: false,
    tapMode: false,
    tapIndex: 0,
    tapLines: [],
    exporting: false,
    user: null,
    pricing: { minExportXu: 2000, pricePerSecXu: 100, maxExportXu: 15000, firstTopupBonusXu: 3000, minTopupVnd: 19000, aiLyricsXu: 2000, ownMinuteXu: 1000 },
    packages: [],
    videoXu: 3000, // giá một video 1080p dài 30 giây
    sandboxMode: false,
    activeOrder: null,
    pollTimer: null,
    topupEnabled: false,
    afterAuth: null, // việc đang dở phải đăng nhập mới làm tiếp được
  };

  // ── DOM Refs ──
  const previewCanvas = document.getElementById("preview-canvas");
  const pctx = previewCanvas.getContext("2d", { alpha: false });
  const waveCanvas = document.getElementById("wave-canvas");
  const wctx = waveCanvas.getContext("2d");
  const playhead = document.getElementById("playhead");
  const timeReadout = document.getElementById("time-readout");
  const lyricsEditor = document.getElementById("lyrics-editor");
  const lyricsPaint = document.getElementById("lyrics-paint");
  const codeWell = document.getElementById("code-well");
  const lineCountEl = document.getElementById("line-count");
  const bpmReadoutEl = document.getElementById("bpm-readout");
  const btnPlay = document.getElementById("btn-play");
  const btnDemo = document.getElementById("btn-demo");
  const audioInput = document.getElementById("audio-input");
  const codeLang = document.getElementById("code-lang");
  const songTitleInput = document.getElementById("song-title");
  const songSubInput = document.getElementById("song-sub");
  const trimStartInput = document.getElementById("trim-start");
  const trimEndInput = document.getElementById("trim-end");
  const trimStartVal = document.getElementById("trim-start-val");
  const trimEndVal = document.getElementById("trim-end-val");
  const trimDurBadge = document.getElementById("trim-dur-badge");
  const trimMaskLeft = document.getElementById("trim-mask-left");
  const trimMaskRight = document.getElementById("trim-mask-right");
  const btnExportPro = document.getElementById("btn-export-pro");
  const pricingHint = document.getElementById("pricing-hint");
  const exportOverlay = document.getElementById("export-overlay");
  const exportStatus = document.getElementById("export-status");
  const exportBarFill = document.getElementById("export-bar-fill");

  // Auth / Wallet DOM
  const authDialog = document.getElementById("auth-dialog");
  const walletDialog = document.getElementById("wallet-dialog");
  const legalDialog = document.getElementById("legal-dialog");
  const btnOpenAuth = document.getElementById("btn-open-auth");
  const userBadge = document.getElementById("user-badge");
  const userEmailLabel = document.getElementById("user-email-label");
  const xuBalanceLabel = document.getElementById("xu-balance-label");
  const modalXuBalance = document.getElementById("modal-xu-balance");
  const toastRegion = document.getElementById("toast-region");

  const audioEl = new Audio();
  audioEl.crossOrigin = "anonymous";
  let audioCtx = null;
  let audioBuffer = null;
  let audioObjectUrl = null;
  let demoObjectUrl = null;
  let audioLoadId = 0;

  // ── Helpers ──
  const dotted = new Intl.NumberFormat("vi-VN"); // dựng một lần, dựng lại mỗi lần viết giá là chậm
  function fmtXu(n) {
    return `${dotted.format(Math.round(n || 0))} Xu`;
  }

  function showToast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    toastRegion.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
      ...opts,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || "Có lỗi xảy ra.");
      err.status = res.status;
      err.code = data.code;
      err.details = data.details;
      throw err;
    }
    return data;
  }

  function calcLocalCostXu(durationSec) {
    const p = state.pricing;
    const dur = Math.max(1, Math.ceil(durationSec));
    const raw = dur * p.pricePerSecXu;
    return Math.round(Math.min(p.maxExportXu, Math.max(p.minExportXu, raw)) / 100) * 100;
  }

  // Hai việc khách hay thiếu Xu nhất, để ghép vào câu báo giá.
  const SAVE = { act: "lưu được", unit: "clip" };
  const MATCH = { act: "AI khớp được", unit: "bài" };

  /** Số Xu tặng thêm nếu đây là lần nạp đầu và nạp đủ mức tối thiểu. */
  function firstGift(vnd) {
    const { firstTopupBonusXu = 0, minTopupVnd } = state.pricing;
    if (state.user?.bonus_granted || vnd < minTopupVnd) return 0;
    return friendDeal(state.user?.friend_since, state.pricing)?.xu ?? firstTopupBonusXu;
  }

  /** "17:20 ngày 05/01" */
  function dayHour(at) {
    const two = (n) => String(n).padStart(2, "0");
    const d = new Date(at);
    return `${two(d.getHours())}:${two(d.getMinutes())} ngày ${two(d.getDate())}/${two(d.getMonth() + 1)}`;
  }

  function updateUserUI() {
    const gift = firstGift(state.pricing.minTopupVnd);
    const giftNote = document.getElementById("first-gift");
    giftNote.hidden = !gift;
    const deal = friendDeal(state.user?.friend_since, state.pricing);
    giftNote.textContent = deal
      ? `Quà link mời: nạp lần đầu trước ${dayHour(deal.until)} được tặng thêm ${fmtXu(gift)}, sau đó còn ${fmtXu(state.pricing.firstTopupBonusXu)}.`
      : `Lần nạp đầu được tặng thêm ${fmtXu(gift)}.`;
    updateCustomXuPreview();
    if (state.adminOnly) {
      btnOpenAuth.hidden = true;
      userBadge.hidden = true;
      document.getElementById("btn-wallet").hidden = true;
    } else if (state.user) {
      btnOpenAuth.hidden = true;
      userBadge.hidden = false;
      userEmailLabel.textContent = state.user.email;
      document.getElementById("wallet-email").textContent = state.user.email;
      xuBalanceLabel.textContent = fmtXu(state.user.xu_balance);
      modalXuBalance.textContent = fmtXu(state.user.xu_balance);
    } else {
      btnOpenAuth.hidden = false;
      userBadge.hidden = true;
      xuBalanceLabel.textContent = "0 Xu";
      modalXuBalance.textContent = "0 Xu";
    }
    updateTrimUI(); // câu báo giá đổi theo số Xu đang có
    maker?.then((m) => m.paint()).catch(() => {});
    if (offer) paintOffer(); // khách vừa đăng nhập hay nạp Xu từ màn hỏi
  }

  /**
   * Nói giá bằng tiền và bằng việc làm được, vì khách lần đầu chưa biết một Xu đáng bao nhiêu:
   * "Nạp 19.000đ là lưu được clip này và còn dư 6 clip nữa."
   */
  function dealFor(missingXu, { each, act, unit }) {
    const vnd = priceFor(missingXu, state.pricing.minTopupVnd);
    const uses = Math.floor(((state.user?.xu_balance ?? 0) + xuFor(state.packages, vnd).total + firstGift(vnd)) / each);
    return `Nạp ${vnd.toLocaleString("vi-VN")}đ là ${act} ${unit} này${uses > 1 ? ` và còn dư ${uses - 1} ${unit} nữa` : ""}.`;
  }

  function updateTrimUI() {
    const clipDur = Math.max(1, state.trimEnd - state.trimStart);
    trimStartVal.textContent = formatTime(state.trimStart);
    trimEndVal.textContent = formatTime(state.trimEnd);
    trimDurBadge.textContent = clipDur < 60 ? `${Math.round(clipDur)}s` : formatTime(clipDur);
    paintLengths();

    const dur = Math.max(1, state.duration);
    trimMaskLeft.style.width = `${((state.trimStart / dur) * 100).toFixed(2)}%`;
    trimMaskRight.style.width = `${(((dur - state.trimEnd) / dur) * 100).toFixed(2)}%`;

    const freeMode = state.adminOnly || (!state.pricing.pricePerSecXu && !state.pricing.minExportXu);
    const cost = freeMode ? 0 : calcLocalCostXu(clipDur);
    const costEl = document.getElementById("export-cost");
    costEl.textContent = freeMode ? "Miễn phí" : fmtXu(cost);
    costEl.className = freeMode ? "cost free" : "cost tabular";
    const missingXu = cost - (state.user?.xu_balance ?? 0);
    pricingHint.textContent = freeMode
      ? "Admin đang mở xuất 1080p / 4K, ghép nhiều ảnh và mọi hiệu ứng miễn phí."
      : missingXu > 0 && state.topupEnabled
        ? dealFor(missingXu, { each: cost, ...SAVE })
        : `${state.pricing.pricePerSecXu} Xu mỗi giây, ít nhất ${state.pricing.minExportXu.toLocaleString("vi-VN")} và nhiều nhất ${fmtXu(state.pricing.maxExportXu)}.`;
  }

  // ── Độ dài video: đoạn hay nhất, một phút, hay cả bài ──
  const LENGTH_KEYS = [...document.querySelectorAll("#clip-part [data-part]")];
  let dealt = { list: [] };
  let heardTo = 0; // AI chỉ nghe tới giây này của bài
  const sungTo = () => (heardTo && !timedLines().some((l) => l.t > heardTo) ? heardTo : 0); // khách gõ thêm lời phía sau thì thôi

  /** Tính lại khi đổi nhạc, sửa lời, hoặc máy vừa nghe xong nhịp. Khách đang dùng đoạn nào thì giữ yên đoạn đó. */
  function lengths() {
    if (!audioBuffer) return [];
    if (dealt.buffer === audioBuffer && dealt.list.some((l) => l.id !== "all" && isPart(l))) return dealt.list;
    const music = looks.music();
    if (dealt.buffer !== audioBuffer || dealt.music !== music || dealt.rows !== state.rows) {
      dealt = { buffer: audioBuffer, music, rows: state.rows, list: clipLengths({ music, lines: timedLines(), seconds: state.duration, most: MOST_SECONDS, sungTo: sungTo() }) };
    }
    return dealt.list;
  }
  const lengthOf = (id) => lengths().find((l) => l.id === id);
  const picked = () => ({ start: state.trimStart, end: state.trimEnd });
  const isPart = ({ start, end }) => Math.abs(state.trimStart - start) < 0.3 && Math.abs(state.trimEnd - end) < 0.3;
  const sayLength = (seconds) => (seconds < 59.5 ? `${Math.round(seconds)} giây` : seconds < 60.5 ? "1 phút" : formatTime(seconds));

  function usePart({ start, end }) {
    state.trimStart = start;
    state.trimEnd = end;
    trimStartInput.value = String(start);
    trimEndInput.value = String(end);
    updateTrimUI();
    if (state.currentTime < start || state.currentTime >= end) moveTo(start);
  }
  for (const key of LENGTH_KEYS) key.addEventListener("click", () => usePart(lengthOf(key.dataset.part)));

  // Máy này xuất 1080p được mấy khung mỗi giây, nhớ từ lần xuất trước để báo khách phải chờ bao lâu.
  const SPEED_KEY = "lyriccode-toc-do";
  const speedKept = () => { try { return Number(localStorage.getItem(SPEED_KEY)) || 0; } catch { return 0; } };
  function keepSpeed(fps, resolution) {
    if (resolution === "720p" && speedKept()) return; // chỉ có số đo 720p thì tạm tính 1080p chậm gấp đôi
    try {
      localStorage.setItem(SPEED_KEY, (resolution === "720p" ? fps / 2 : fps).toFixed(1));
    } catch { /* máy không cho nhớ thì lần sau báo chung chung */ }
  }

  function paintLengths() {
    const list = lengths();
    const all = list.at(-1);
    const now = picked();
    const seconds = now.end - now.start;
    const whole = all && state.duration - all.end < 1; // bài dài quá mức web cho xuất thì đừng gọi là cả bài
    document.getElementById("clip-part").hidden = list.length < 2;
    for (const key of LENGTH_KEYS) {
      const part = lengthOf(key.dataset.part);
      key.hidden = !part;
      if (!part) continue;
      key.setAttribute("aria-pressed", String(isPart(part)));
      const long = sayLength(part.end - part.start);
      key.textContent = part !== all ? (part.id === "best" ? `${long} hay nhất` : long) : whole ? `Cả bài ${formatTime(all.end)}` : `${Math.round(all.end / 60)} phút đầu`;
    }

    const free = freePart(now, list);
    const cut = free.end - free.start < seconds - 0.5;
    const freeTag = document.querySelector("#btn-export-free .cost");
    if (cut) freeTag.dataset.len = sayLength(free.end - free.start);
    else delete freeTag.dataset.len;

    const fps = speedKept();
    const wait = fps ? (seconds * EXPORT_FPS) / fps : 0;
    const note = document.getElementById("clip-note");
    note.textContent = [
      cut && `Bản miễn phí chỉ lấy ${sayLength(free.end - free.start)}, từ ${formatTime(free.start)} tới ${formatTime(free.end)}. Muốn đủ ${sayLength(seconds)} thì chọn 1080p.`,
      sungTo() && now.end > sungTo() + 1 && `AI nghe được lời tới ${formatTime(sungTo())}, đoạn sau chỉ có hình với nhạc.`,
      all && !whole && isPart(all) && `Nhạc dài ${formatTime(state.duration)}, web xuất dài nhất ${Math.round(MOST_SECONDS / 60)} phút.`,
      wait > 75 ? `Bản đủ mất chừng ${sayWait(wait)} trên máy này, cứ để màn hình mở.` : !wait && seconds > 90 && "Clip dài nên máy làm mất vài phút, cứ để màn hình mở.",
    ].filter(Boolean).join(" ");
    note.hidden = !note.textContent;

    const reelLen = document.getElementById("reel-len");
    reelLen.hidden = list.length < 2;
    if (all) reelLen.textContent = isPart(all) && whole ? `Cả bài ${formatTime(all.end)}` : `${sayLength(seconds)} / ${formatTime(state.duration)}`;
  }

  // ── Deterministic PRNG & Particles ──
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rng = mulberry32(20261222);
  const BOKEH = Array.from({ length: 34 }, () => ({
    x0: rng(), y0: rng(), r: 6 + rng() * 18,
    vy: -0.018 - rng() * 0.032, sway: 0.015 + rng() * 0.03,
    freq: 0.5 + rng() * 0.8, phase: rng() * Math.PI * 2, alpha: 0.1 + rng() * 0.22,
  }));
  const STARS = Array.from({ length: 24 }, () => ({
    x0: 0.05 + rng() * 0.9, y0: 0.05 + rng() * 0.9, size: 8 + rng() * 18,
    vy: -0.01 - rng() * 0.02, freq: 1.8 + rng() * 2.6, phase: rng() * Math.PI * 2,
  }));
  const HEARTS = Array.from({ length: 14 }, () => ({
    x0: 0.08 + rng() * 0.84, y0: rng(), size: 10 + rng() * 15,
    vy: -0.028 - rng() * 0.036, sway: 0.022 + rng() * 0.035,
    freq: 0.65 + rng() * 0.7, phase: rng() * Math.PI * 2, rot: 0.2 + rng() * 0.22, alpha: 0.24 + rng() * 0.34,
  }));
  const SHOOTERS = Array.from({ length: 45 }, (_, i) => ({
    t0: 1.4 + i * 3.4 + rng() * 0.8, x0: 0.2 + rng() * 0.75, y0: 0.08 + rng() * 0.32,
    vx: -0.75 - rng() * 0.35, vy: 0.35 + rng() * 0.2, dur: 0.55 + rng() * 0.25,
  }));

  const gRng = mulberry32(314159);
  const CAM_KEYS = Array.from({ length: 90 }, (_, k) => {
    const isNear = k % 2 === 1;
    return {
      t: k * 3.4,
      z: isNear ? 1.1 + gRng() * 0.12 : 0.78 + gRng() * 0.1,
      rot: (gRng() - 0.5) * 0.11,
      skew: (gRng() - 0.5) * 0.05,
    };
  });

  function sampleGimbal(t) {
    let i = 0;
    while (i < CAM_KEYS.length - 2 && CAM_KEYS[i + 1].t <= t) i++;
    const a = CAM_KEYS[i];
    const b = CAM_KEYS[Math.min(CAM_KEYS.length - 1, i + 1)];
    const u = Math.max(0, Math.min(1, (t - a.t) / Math.max(0.01, b.t - a.t)));
    const s = u * u * u * (u * (u * 6 - 15) + 10);
    return {
      z: 1 + (a.z + (b.z - a.z) * s - 1) * state.gimbal,
      rot: (a.rot + (b.rot - a.rot) * s) * state.gimbal,
      skew: (a.skew + (b.skew - a.skew) * s) * state.gimbal,
    };
  }

  function sampleGimbalMusic(t, beat) {
    const bp = Number.isFinite(beat?.beatPhase) ? beat.beatPhase : t * (Math.max(90, state.bpm || 140) / 60);
    const wave = 0.5 - 0.5 * Math.cos(bp * Math.PI * 0.5);
    const bar = bp * Math.PI * 0.25;
    const strength = state.gimbal;
    return {
      z: 1 + (0.34 + 0.36 * wave) * strength,
      rot: Math.sin(bar) * 0.055 * strength,
      skew: Math.cos(bar) * 0.025 * strength,
    };
  }

  function sampleGimbalBeat(t, beat) {
    const bp = Number.isFinite(beat?.beatPhase) ? beat.beatPhase : t * (Math.max(90, state.bpm || 140) / 60);
    const bar = bp * Math.PI * 0.5;
    const strength = state.gimbal;
    return {
      z: 1 + (0.02 + Math.cos(bp * Math.PI) * 0.16) * strength,
      rot: Math.sin(bar) * 0.068 * strength,
      skew: Math.cos(bar) * 0.030 * strength,
    };
  }

  // ── Lyrics (đọc lời, chia giờ, ngắt dòng nằm ở lyrics.js) ──
  let wantLang = "mix"; // mẫu code người dùng chọn, giữ lại cả khi ô lời trống

  function closePanels() {
    finder.close();
    sync.close();
  }

  function writeInLanguage() {
    closePanels();
    lyricsEditor.value = lyricsToCode(lyricsEditor.value, codeLang.value, state.title);
    codeWell.scrollTop = 0;
    syncLyricsFromEditor();
  }

  // ── Ô soạn đi theo mẫu: mẫu gõ code lên hình thì ô soạn là đúng code đó, mẫu khác chỉ cần lời nên để lời thường ──
  let ownCode = null; // code đang có trong ô, cất nguyên lại trong lúc ô soạn để lời thường, kẻo mất chỗ khách sửa tay
  const boxLang = () => (looks.coded ? wantLang : "none");
  const wordsOf = (text) => tapStart(text).filter((l) => !l.frame).map((l) => lyricOf(l.body)).join("\n");
  const holdsOwn = (text) => ownCode?.words === wordsOf(text) && (ownCode.lang === "own" || ownCode.title === state.title); // code tự ra có tên bài trong đó

  /** Code đã cất, mang theo giờ của lời đang có trong ô. */
  function takeOwn(text) {
    if (text === ownCode.plain) return ownCode.code;
    const sung = (lines) => lines.filter((l) => !l.frame);
    const now = sung(tapStart(text));
    const lines = tapStart(ownCode.code);
    sung(lines).forEach((l, i) => { l.start = now[i].old; });
    return tapText(lines);
  }

  /** Lời viết thành dạng mẫu cần: `coded` là code, không thì lời thường. */
  function inForm(text, coded) {
    if (!coded) return isCode(text) ? lyricsToCode(text, "none", state.title) : text;
    if (!isCode(text) && holdsOwn(text)) return takeOwn(text);
    return finishCode(text, wantLang, state.title);
  }

  /** Đổi mẫu, hay vừa đưa lời vào: viết lại ô soạn cho đúng dạng của mẫu. */
  function dressBox() {
    if (state.tapMode) return; // đang gõ nhịp thì để yên, gõ xong mới viết lại
    const text = lyricsEditor.value;
    const coded = isCode(text);
    if (coded && !looks.coded) ownCode = { code: text, plain: inForm(text, false), words: wordsOf(text), lang: codeLang.value, title: state.title };
    const mine = !coded && looks.coded && holdsOwn(text);
    const next = inForm(text, looks.coded);
    if (next !== text) {
      lyricsEditor.value = next;
      requestAnimationFrame(() => { codeWell.scrollTop = 0; }); // cuộn ngay là trang phải xếp chỗ thêm một lần
    }
    if (mine) codeLang.value = ownCode.lang;
    syncLyricsFromEditor();
  }

  const read = new Map(); // vài bản lời đọc gần nhất: đổi mẫu qua lại thì khỏi dựng cảnh từ đầu
  function rowsOf(text) {
    const key = `${state.duration}|${state.tapMode}|${text}`;
    if (!read.has(key)) {
      if (read.size > 3) read.delete(read.keys().next().value);
      read.set(key, parseLyrics(text, state.duration, { timedOnly: state.tapMode }));
    }
    return read.get(key);
  }

  let other = {}; // lời ở dạng ngược với ô soạn, cho mẫu đang ló ra lúc lướt
  function rowsFor(coded) {
    const text = lyricsEditor.value;
    if (coded === state.codeMode || !text) return state.rows;
    const from = [text, coded, wantLang, state.title];
    if (!other.from || from.some((v, i) => v !== other.from[i])) other = { from, text: inForm(text, coded) };
    return rowsOf(other.text);
  }

  /** Ô soạn dùng đúng bộ màu của video đang chọn. */
  function paintTheme() {
    for (const [name, value] of Object.entries(THEMES[state.theme])) codeWell.style.setProperty(`--v-${name}`, value);
  }

  /** Chữ trong ô soạn trong suốt; bản tô màu nằm ngay dưới, cùng nội dung và cùng cách ngắt dòng. */
  function paintLyrics() {
    const empty = !lyricsEditor.value;
    const guide = () => (looks.coded ? lyricsToCode(boxGuide(hears(), true), wantLang, state.title) : boxGuide(hears(), false));
    lyricsPaint.classList.toggle("ghost", empty);
    codeWell.classList.toggle("plain", !looks.coded);
    codeWell.parentElement.classList.toggle("wordless", looks.bare);
    document.getElementById("no-words-say").textContent = empty ? "Không cần lời vẫn xuất được video." : "Lời bạn nhập vẫn còn, đổi mẫu là hiện lại.";
    const nodes = (empty ? guide() : lyricsEditor.value).split("\n").flatMap((raw) => [
      ...tokenizeLine(raw).map(([txt, kind]) => {
        const span = document.createElement("span");
        span.className = looks.coded || kind === "stamp" ? `t-${kind}` : "";
        span.textContent = txt;
        return span;
      }),
      "\n",
    ]);
    lyricsPaint.replaceChildren(...nodes);
  }

  function syncLyricsFromEditor() {
    paintLyrics();
    state.rows = rowsOf(lyricsEditor.value);
    state.codeMode = isCode(lyricsEditor.value);
    if (!state.codeMode) codeLang.value = wantLang;
    else if (codeLang.value === "none") codeLang.value = "own";
    const sung = state.tapLines.filter((l) => !l.frame);
    lineCountEl.textContent = state.tapMode
      ? `${sung.filter((l) => l.start !== null).length}/${sung.length} câu`
      : `${sungRows().length} câu`;
    paintAi();
  }

  // ── Audio Decoding, Waveform & Beat Analysis ──
  async function loadAudioUrl(url) {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const loadId = ++audioLoadId;
    closePanels();
    audioEl.pause();
    setPlayVisual(false);
    try {
      const blob = await (await fetch(url)).blob();
      if (loadId !== audioLoadId) return;
      // Máy chủ không trả từng đoạn (Range) thì tua sẽ về 0, nên phát từ bản đã tải đủ trong máy.
      if (url.startsWith("blob:")) {
        audioEl.src = url;
      } else {
        demoObjectUrl ||= URL.createObjectURL(blob);
        audioEl.src = demoObjectUrl;
      }
      const decoded = await audioCtx.decodeAudioData(await blob.arrayBuffer());
      if (loadId !== audioLoadId) return;
      audioBuffer = decoded;
      voiceOf(decoded);
      state.currentTime = 0;
      seekLater = null;
      state.duration = audioBuffer.duration;
      state.trimStart = 0;
      state.trimEnd = Math.floor(Math.min(state.duration, MOST_SECONDS) * 10) / 10;
      heardTo = 0;
      trimStartInput.max = String(Math.max(1, state.duration - 1));
      trimEndInput.max = String(state.duration);
      trimStartInput.value = "0";
      trimEndInput.value = String(state.trimEnd);

      detectBeats(audioBuffer);
      drawWaveform(audioBuffer);
      syncLyricsFromEditor();
      updateTrimUI();
      updateTimeReadout();
      return true;
    } catch (err) {
      console.error("Audio decode failed:", err);
      return false;
    }
  }

  function detectBeats(buf) {
    const data = buf.getChannelData(0);
    const sr = buf.sampleRate;
    const hop = Math.floor(sr * 0.02);
    const n = Math.floor(data.length / hop);
    const env = new Float32Array(n);
    const bassEnv = new Float32Array(n);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      let bSum = 0;
      const base = i * hop;
      for (let j = 0; j < hop; j += 4) {
        const s = data[base + j];
        lp += 0.14 * (s - lp);
        sum += s * s;
        bSum += lp * lp;
      }
      env[i] = Math.sqrt(sum / (hop / 4));
      bassEnv[i] = Math.sqrt(bSum / (hop / 4));
    }
    const flux = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const fFull = Math.max(0, env[i] - env[i - 1]);
      const fBass = Math.max(0, bassEnv[i] - bassEnv[i - 1]);
      flux[i] = fBass * 0.72 + fFull * 0.28;
    }
    const sorted = Array.from(flux).sort((a, b) => a - b);
    const thresh = sorted[Math.floor(sorted.length * 0.82)] || 0.015;
    const refPeak = sorted[Math.floor(sorted.length * 0.96)] || Math.max(thresh * 1.6, 0.03);
    const kicks = [];
    let last = -16;
    for (let i = 1; i < n - 1; i++) {
      if (flux[i] > thresh && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && i - last >= 14) {
        const p = Math.max(0.55, Math.min(1.15, flux[i] / (refPeak || 0.03)));
        kicks.push({ t: i * 0.02, p });
        last = i;
      }
    }
    state.kicks = kicks;
    const { bpm } = looks.music(buf);
    if (bpm) {
      state.bpm = Math.round(bpm);
      bpmReadoutEl.textContent = `Bài này khoảng ${Math.round(bpm)} nhịp mỗi phút.`;
      document.body.style.setProperty("--beat", `${(60 / bpm).toFixed(3)}s`);
    }
  }

  function getBeatState(t) {
    const K = state.kicks;
    const beatSec = 60 / Math.max(90, state.bpm || 140);
    if (!K.length) {
      const beatIdx = Math.floor(t / beatSec);
      const dt = t - beatIdx * beatSec;
      const u = Math.max(0, Math.min(1, dt / beatSec));
      const whip = 1 - Math.pow(1 - u, 2.5);
      const easeU = 0.65 * whip + 0.35 * (u * u * (3 - 2 * u));
      const kick = Math.min(1, dt / 0.035) * Math.exp(-dt * 8.0) * 0.55;
      const bounce = Math.min(1, dt / 0.025) * Math.sin(dt * 32) * Math.exp(-dt * 11.5) * 0.55;
      return { kick, bounce, beatIdx, beatPhase: beatIdx + easeU };
    }
    let lo = 0, hi = K.length - 1, idx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (K[mid].t <= t) { idx = mid; lo = mid + 1; } else hi = mid - 1;
    }
    if (idx < 0) return { kick: 0, bounce: 0, beatIdx: 0, beatPhase: (t - K[0].t) / beatSec };
    const t0 = K[idx].t;
    const t1 = idx + 1 < K.length ? K[idx + 1].t : t0 + beatSec;
    const span = Math.max(0.18, t1 - t0);
    const dt = t - t0;
    const u = Math.max(0, Math.min(1, dt / span));
    const whip = 1 - Math.pow(1 - u, 2.5);
    const easeU = 0.65 * whip + 0.35 * (u * u * (3 - 2 * u));
    const beatPhase = idx + easeU;
    if (dt > 0.36) return { kick: 0, bounce: 0, beatIdx: idx, beatPhase };
    const p = K[idx].p;
    const kick = Math.min(1, dt / 0.028) * Math.exp(-dt * 8.2) * p;
    const bounce = Math.min(1, dt / 0.022) * Math.sin(dt * 34) * Math.exp(-dt * 11.5) * p;
    return { kick, bounce, beatIdx: idx, beatPhase };
  }

  function getKickEnergy(t) {
    return getBeatState(t).kick;
  }

  function drawWaveform(buf) {
    const w = waveCanvas.width;
    const h = waveCanvas.height;
    wctx.clearRect(0, 0, w, h);
    const data = buf.getChannelData(0);
    const step = data.length / w;
    wctx.fillStyle = "#62a8dc";
    for (let x = 0; x < w; x += 6) {
      let max = 0;
      const base = Math.floor(x * step);
      for (let j = 0; j < step * 6; j += 16) {
        const v = Math.abs(data[base + j] || 0);
        if (v > max) max = v;
      }
      const bh = Math.max(4, max * h * 0.8);
      wctx.beginPath();
      wctx.roundRect(x + 1, (h - bh) / 2, 4, bh, 2);
      wctx.fill();
    }
  }

  // ── Deterministic Canvas Renderer ──
  const reflCanvas = document.createElement("canvas");
  reflCanvas.width = 1600;
  reflCanvas.height = 140;
  const rctx = reflCanvas.getContext("2d");

  function drawStar(ctx, x, y, size, alpha, color, glowRgb) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 2);
    g.addColorStop(0, `rgba(${glowRgb}, 0.8)`);
    g.addColorStop(1, `rgba(${glowRgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, size * 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.beginPath();
    const inner = size * 0.16;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? size : inner;
      i === 0 ? ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHeart(ctx, x, y, size, rot, alpha, rgb) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = alpha;
    const s = size * 0.065;
    ctx.beginPath();
    ctx.moveTo(0, 5 * s);
    ctx.bezierCurveTo(0, 2 * s, -6 * s, -4 * s, -12 * s, -4 * s);
    ctx.bezierCurveTo(-19 * s, -4 * s, -19 * s, 5 * s, -19 * s, 5 * s);
    ctx.bezierCurveTo(-19 * s, 11 * s, -12 * s, 16 * s, 0, 22 * s);
    ctx.bezierCurveTo(12 * s, 16 * s, 19 * s, 11 * s, 19 * s, 5 * s);
    ctx.bezierCurveTo(19 * s, 5 * s, 19 * s, -4 * s, 12 * s, -4 * s);
    ctx.bezierCurveTo(6 * s, -4 * s, 0, 2 * s, 0, 5 * s);
    ctx.closePath();
    ctx.fillStyle = `rgba(${rgb}, 0.16)`;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = `rgba(${rgb}, 0.92)`;
    ctx.stroke();
    ctx.restore();
  }

  /** `outline`: viền tối quanh chữ, cho ảnh nền sáng mà người dùng để độ tối thấp. */
  function drawTokenizedLine(ctx, tokens, charCount, x, y, th, fontSize, outline = false) {
    ctx.font = `700 ${fontSize}px "JetBrainsMono", monospace`;
    ctx.textBaseline = "middle";
    if (outline) {
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.lineJoin = "round";
      ctx.lineWidth = fontSize * 0.2;
      ctx.strokeStyle = th.bgBot;
      const text = Array.from(tokens.map(([txt]) => txt).join("")).slice(0, Math.max(0, charCount)).join("");
      ctx.strokeText(text, x, y);
      ctx.restore();
    }
    let rem = charCount;
    let cx = x;
    for (const [txt, kind] of tokens) {
      if (rem <= 0) break;
      const arr = Array.from(txt);
      const slice = rem >= arr.length ? txt : arr.slice(0, rem).join("");
      rem -= arr.length;
      ctx.fillStyle = th[kind] || th.op;
      ctx.fillText(slice, cx, y);
      cx += ctx.measureText(slice).width;
    }
    return cx;
  }

  const stageCanvas = document.createElement("canvas");
  stageCanvas.width = 1080;
  stageCanvas.height = 1080;
  const sctx = stageCanvas.getContext("2d");

  function measureCursorAt(tau, rows) {
    if (!rows.length) return LAYOUT.left;
    let idx = 0;
    for (let i = 0; i < rows.length; i++) {
      if (tau >= rows[i].start) idx = i;
    }
    const r = rows[idx];
    const prog = typedProgress(r, tau, state.speed);
    const cntFloor = Math.floor(prog);
    const frac = prog - cntFloor;
    let lineIdx = 0;
    while (lineIdx < r.lines.length - 1 && cntFloor > r.lines[lineIdx + 1].from) lineIdx++;
    const line = r.lines[lineIdx];
    const shown = Math.max(0, Math.min(line.len, cntFloor - line.from));
    pctx.save();
    pctx.font = '700 56px "JetBrainsMono", monospace';
    const chars = Array.from(line.tokens.map(([txt]) => txt).join(""));
    const w0 = pctx.measureText(chars.slice(0, shown).join("")).width;
    let w = w0;
    if (frac > 0 && shown < line.len) {
      const w1 = pctx.measureText(chars.slice(0, shown + 1).join("")).width;
      w = w0 + frac * (w1 - w0);
    }
    pctx.restore();
    return line.x + w;
  }

  function smoothCursorX(t, rows) {
    const sp = Math.max(0.10, Math.min(1.0, state.cursorSpeed ?? 0.45));
    const u = 1 - sp;
    const tauLag = 0.08 + u * u * 0.62;
    const win = tauLag * 3.8;
    const steps = 36;
    let sum = 0;
    let wSum = 0;
    for (let k = 0; k < steps; k++) {
      const f = k / (steps - 1);
      const tau = Math.max(0, t - f * win);
      const w = Math.exp(-(t - tau) / tauLag) * (1 - f * f);
      sum += measureCursorAt(tau, rows) * w;
      wSum += w;
    }
    return sum / (wSum || 1);
  }

  function renderClassicBlock(targetCtx, W, H, t, beat, th, { rows, numbered, activeIdx, activeRow, activeCount, applyCam, img }) {
    const kick = typeof beat === "number" ? beat : beat.kick;
    const bounce = typeof beat === "number" ? 0 : beat.bounce;
    const beatIdx = typeof beat === "number" ? 0 : beat.beatIdx;
    const shakeStrength = state.beatShake ? Math.max(0.25, state.gimbal) : 0;
    const scale = Math.min(W, H) / 1080;
    const frameX = (W - 1080 * scale) * 0.5;
    const cam = state.camMode === "gimbal-beat"
      ? sampleGimbalBeat(t, beat)
      : state.camMode === "gimbal-music"
        ? sampleGimbalMusic(t, beat)
        : sampleGimbal(t);

    let activeLine = 0;
    if (activeRow) {
      while (activeLine < activeRow.lines.length - 1 && activeCount > activeRow.lines[activeLine + 1].from) activeLine++;
    }

    const fontSize = Math.round(56 * scale);
    const rowH = LAYOUT.rowH * scale;
    const lineH = LAYOUT.lineH * scale;
    const activeY = H * 0.495;
    const baseLeft = frameX + LAYOUT.left * scale;
    const activeIndent = frameX + (activeRow ? activeRow.lines[activeLine].x : LAYOUT.left) * scale;

    const lineTops = [];
    let scrollY = 0;
    let top = 0;
    for (let i = 0; i <= activeIdx && i < rows.length; i++) {
      lineTops.push(rows[i].lines.map((line, j) => {
        const gap = j ? lineH : i ? rowH : 0;
        top += gap;
        const p = Math.max(0, Math.min(1, (t - lineStart(rows[i], line, state.speed)) / 0.24));
        scrollY += gap * p * p * p * (p * (p * 6 - 15) + 10);
        return top;
      }));
    }

    targetCtx.save();
    if (applyCam) {
      const beatDir = beatIdx % 2 === 0 ? 1 : -1;
      const beatZoom = shakeStrength ? kick * 0.068 * shakeStrength : kick * 0.015;
      const beatDx = shakeStrength ? bounce * beatDir * 13 * shakeStrength * scale : 0;
      const beatDy = shakeStrength ? -kick * 9 * shakeStrength * scale : 0;
      const beatRot = shakeStrength ? bounce * beatDir * 0.018 * shakeStrength : 0;
      if (state.camMode === "cursor") {
        const curSmooth = smoothCursorX(t, rows);
        const macroZoom = 1.45 + 0.35 * state.gimbal + beatZoom;
        const targetScreenX = frameX + curSmooth * scale;
        const desiredX = W * 0.58;
        const panX = (desiredX - targetScreenX) * 0.85;
        targetCtx.translate(W * 0.5 + panX * macroZoom * 0.55 + beatDx, activeY + beatDy);
        targetCtx.scale(macroZoom, macroZoom);
        targetCtx.rotate(-0.045 * state.gimbal + Math.sin(t * 0.5) * 0.015 * state.gimbal + beatRot);
        targetCtx.transform(1, -0.02 * state.gimbal, 0.03 * state.gimbal, 1, 0, 0);
        targetCtx.translate(-W * 0.5, -activeY);
      } else if (state.camMode === "gimbal-music") {
        const zoom = cam.z + beatZoom;
        const curSmooth = frameX + smoothCursorX(t, rows) * scale;
        const focusX = (frameX + 260 * scale) * 0.38 + curSmooth * 0.62;
        const panX = (W * 0.5 - focusX) * 0.65;
        targetCtx.translate(W * 0.5 + panX * zoom * 0.45 + beatDx, activeY + beatDy);
        targetCtx.scale(zoom, zoom);
        targetCtx.rotate(cam.rot + beatRot);
        targetCtx.transform(1, cam.skew * 0.35, cam.skew, 1, 0, 0);
        targetCtx.translate(-W * 0.5, -activeY);
      } else {
        const zoom = cam.z + beatZoom;
        targetCtx.translate(W * 0.5 + beatDx, activeY + beatDy);
        targetCtx.scale(zoom, zoom);
        targetCtx.rotate(cam.rot + beatRot);
        targetCtx.transform(1, cam.skew * 0.35, cam.skew, 1, 0, 0);
        targetCtx.translate(-W * 0.5, -activeY);
      }
    }

    targetCtx.strokeStyle = `rgba(${th.glow}, 0.14)`;
    targetCtx.lineWidth = 1.5 * scale;
    for (let g = 0; g < 2; g++) {
      const gx = baseLeft + g * LAYOUT.indent * scale;
      targetCtx.beginPath();
      targetCtx.moveTo(gx, activeY - rowH * 5);
      targetCtx.lineTo(gx, activeY + rowH * 2);
      targetCtx.stroke();
    }

    targetCtx.fillStyle = th.band;
    targetCtx.fillRect(-W, activeY - rowH * 0.5, W * 4, rowH);
    targetCtx.strokeStyle = th.bandBorder;
    targetCtx.lineWidth = 2 * scale;
    targetCtx.beginPath();
    targetCtx.moveTo(-W, activeY - rowH * 0.5);
    targetCtx.lineTo(W * 3, activeY - rowH * 0.5);
    targetCtx.moveTo(-W, activeY + rowH * 0.5);
    targetCtx.lineTo(W * 3, activeY + rowH * 0.5);
    targetCtx.stroke();

    let cursorX = activeIndent;
    for (let i = Math.max(0, activeIdx - 6); i <= activeIdx && i < rows.length; i++) {
      const r = rows[i];
      const dist = activeIdx - i;
      const shown = dist === 0 ? activeCount : r.fullLen;
      const numberY = activeY + lineTops[i][0] - scrollY;
      if (numbered && (activeY - numberY) / rowH < 5) {
        targetCtx.save();
        targetCtx.font = `400 ${Math.round(24 * scale)}px "JetBrainsMono", monospace`;
        targetCtx.textAlign = "right";
        targetCtx.textBaseline = "middle";
        targetCtx.fillStyle = `rgba(${th.glow}, ${dist ? 0.3 : 0.75})`;
        targetCtx.fillText(String(i + 1), baseLeft - 14 * scale, numberY);
        targetCtx.restore();
      }

      r.lines.forEach((line, j) => {
        const count = Math.min(line.len, shown - line.from);
        if (count <= 0 && !(dist === 0 && j === activeLine)) return;
        const y = activeY + lineTops[i][j] - scrollY;
        const far = dist && Math.max(dist, (activeY - y) / rowH);
        if (far > 6.5) return;

        targetCtx.save();
        if (dist > 0) {
          targetCtx.globalAlpha = Math.max(0.05, 0.86 - far * 0.16);
          const blurScale = applyCam && state.camMode === "cursor" ? 3.2 : 2.1;
          if ("filter" in targetCtx) targetCtx.filter = `blur(${(dist * blurScale * scale).toFixed(1)}px)`;
        } else {
          targetCtx.shadowColor = `rgba(${th.glow}, ${0.55 * state.glow})`;
          targetCtx.shadowBlur = 22 * scale;
        }
        const endX = drawTokenizedLine(targetCtx, line.tokens, count, frameX + line.x * scale, y, th, fontSize, Boolean(img));
        if (dist === 0 && j === activeLine) cursorX = endX;
        targetCtx.restore();
      });
    }

    const haloR = ((applyCam && state.camMode === "cursor" ? 280 : 200) + kick * 45) * scale;
    const halo = targetCtx.createRadialGradient(cursorX, activeY, 0, cursorX, activeY, haloR);
    halo.addColorStop(0, `rgba(${th.glow}, ${(0.46 + kick * 0.18) * state.glow})`);
    halo.addColorStop(0.35, `rgba(${th.glow}, ${0.15 * state.glow})`);
    halo.addColorStop(1, `rgba(${th.glow}, 0)`);
    targetCtx.fillStyle = halo;
    targetCtx.beginPath();
    targetCtx.arc(cursorX, activeY, haloR, 0, Math.PI * 2);
    targetCtx.fill();

    targetCtx.fillStyle = th.cursor;
    targetCtx.shadowColor = `rgba(${th.glow}, 0.95)`;
    targetCtx.shadowBlur = 24 * scale;
    targetCtx.fillRect(cursorX + 2 * scale, activeY - 34 * scale, 5 * scale, 68 * scale);
    targetCtx.shadowBlur = 0;

    if (activeRow) {
      const horizonY = activeY + rowH * 0.5 + 2 * scale;
      if (state.water) {
        const hg = targetCtx.createLinearGradient(baseLeft - 80 * scale, 0, baseLeft + 900 * scale, 0);
        hg.addColorStop(0, `rgba(${th.glow}, 0.04)`);
        hg.addColorStop(0.45, `rgba(255, 240, 250, ${0.42 + kick * 0.2})`);
        hg.addColorStop(1, `rgba(${th.glow}, 0.04)`);
        targetCtx.fillStyle = hg;
        targetCtx.fillRect(-W, horizonY, W * 4, 2 * scale);
      }

      rctx.clearRect(0, 0, reflCanvas.width, reflCanvas.height);
      const rEndX = drawTokenizedLine(
        rctx, activeRow.lines[activeLine].tokens, activeCount - activeRow.lines[activeLine].from, 40, 70, th, 56
      );
      rctx.fillStyle = th.cursor;
      rctx.fillRect(rEndX + 2, 36, 5, 68);

      const destW = reflCanvas.width * scale;
      const destX = activeIndent - 40 * scale;
      const slices = 34;
      const sliceH = reflCanvas.height / slices;

      targetCtx.save();
      for (let s = 0; s < slices; s++) {
        const progress = s / slices;
        const srcY = reflCanvas.height - (s + 1) * sliceH;
        const dstY = horizonY + 8 * scale + s * sliceH * scale * 0.95;
        const waveAmp = state.water ? (3 + progress * (13 + kick * 10)) * scale : 0;
        const dx = state.water ? Math.sin(t * 4.2 + s * 0.55) * waveAmp : 0;
        targetCtx.globalAlpha = Math.max(0, (1 - progress * 1.15) * 0.42 * state.glow);
        targetCtx.drawImage(
          reflCanvas,
          0, srcY, reflCanvas.width, sliceH,
          destX + dx, dstY, destW, sliceH * scale * 0.98
        );
      }
      targetCtx.restore();
    }

    targetCtx.restore();
  }

  /** Mẫu Gõ code: vẽ bằng canvas thường hoặc trộn không gian 3D (Three.js). */
  function renderFrame(ctx, W, H, t) {
    const scale = Math.min(W, H) / 1080;
    const th = THEMES[state.theme] || THEMES["water-luxury"];
    const beat = getBeatState(t);
    const kick = beat.kick;
    const rows = timedRows();
    const numbered = rows.some((r) => r.frame || r.head);

    ctx.save();
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.44, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, th.bgTop);
    bg.addColorStop(0.5, th.bgMid);
    bg.addColorStop(1, th.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const [img] = state.bgImages;
    if (img) {
      const grow = 1.07 + 0.03 * Math.sin(t * 0.22) + kick * 0.008;
      const c = coverRect(img.width, img.height, W, H);
      const w = c.w / grow;
      const h = c.h / grow;
      const x = c.x + ((c.w - w) / 2) * (1 + 0.7 * Math.sin(t * 0.17));
      const y = c.y + ((c.h - h) / 2) * (1 + 0.7 * Math.cos(t * 0.13));
      ctx.drawImage(img, x, y, w, h, 0, 0, W, H);
      ctx.save();
      ctx.fillStyle = th.bgMid;
      ctx.globalAlpha = state.bgDim;
      ctx.fillRect(0, 0, W, H);
      const shade = ctx.createLinearGradient(0, 0, 0, H * 0.72);
      shade.addColorStop(0, `${th.bgBot}66`);
      shade.addColorStop(0.68, `${th.bgBot}8c`);
      shade.addColorStop(1, `${th.bgBot}00`);
      ctx.globalAlpha = 1;
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    const au = ctx.createRadialGradient(W * 0.35, H * 0.42, 0, W * 0.35, H * 0.42, Math.max(W, H) * 0.75);
    au.addColorStop(0, `rgba(${th.glow}, ${(0.12 + kick * (state.beatShake ? 0.16 : 0.08)) * state.glow})`);
    au.addColorStop(1, `rgba(${th.glow}, 0)`);
    ctx.fillStyle = au;
    ctx.fillRect(0, 0, W, H);

    let activeIdx = 0;
    for (let i = 0; i < rows.length; i++) {
      if (t >= rows[i].start) activeIdx = i;
    }
    const activeRow = rows[activeIdx];
    const activeCount = activeRow ? typedChars(activeRow, t, state.speed) : 0;
    const cursorNormX = (state.camMode === "cursor" || state.camMode === "flycam-cursor" || state.camMode === "gimbal-music")
      ? Math.max(0, Math.min(1, (smoothCursorX(t, rows) - LAYOUT.left) / (LAYOUT.right - LAYOUT.left)))
      : 0.5;

    let drew3D = false;
    try {
      drew3D = renderComposed3D(
        ctx, W, H, t, kick,
        { ...state, _theme: th, codeMode: numbered },
        {
          rows, activeIdx, activeRow, activeCount, drawTokenizedLine, cursorNormX,
          beat: { ...beat, beatShake: state.beatShake },
          renderClassicStage() {
            sctx.clearRect(0, 0, stageCanvas.width, stageCanvas.height);
            renderClassicBlock(sctx, stageCanvas.width, stageCanvas.height, t, beat, th, {
              rows, numbered, activeIdx, activeRow, activeCount, applyCam: false, img,
            });
            return stageCanvas;
          },
        },
      );
    } catch (err) {
      console.warn("WebGL3D fallback:", err);
      drew3D = false;
    }

    if (!drew3D) {
      renderClassicBlock(ctx, W, H, t, beat, th, { rows, numbered, activeIdx, activeRow, activeCount, applyCam: true, img });
    }

    if (state.sparkles) {
      for (const b of BOKEH) {
        const y = ((((b.y0 + t * b.vy) % 1.1) + 1.1) % 1.1 - 0.05) * H;
        const x = (b.x0 + Math.sin(t * b.freq + b.phase) * b.sway) * W;
        const rad = b.r * (2.1 + kick * 0.4) * scale;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, `rgba(${th.glow}, ${(b.alpha * (0.75 + kick * 0.4)).toFixed(3)})`);
        g.addColorStop(1, `rgba(${th.glow}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const sh of SHOOTERS) {
        const dt = t - sh.t0;
        if (dt >= 0 && dt <= sh.dur) {
          const p = dt / sh.dur;
          const x = (sh.x0 + sh.vx * dt) * W;
          const y = (sh.y0 + sh.vy * dt) * H;
          const tx = x - sh.vx * 0.12 * W;
          const ty = y - sh.vy * 0.12 * H;
          const a = Math.sin(p * Math.PI) * 0.85;
          const g = ctx.createLinearGradient(x, y, tx, ty);
          g.addColorStop(0, `rgba(255,255,255,${a})`);
          g.addColorStop(1, `rgba(${th.glow},0)`);
          ctx.strokeStyle = g;
          ctx.lineWidth = 2.4 * scale;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          drawStar(ctx, x, y, 9 * scale, a, "#fff", th.glow);
        }
      }
      for (const st of STARS) {
        const y = ((((st.y0 + t * st.vy) % 1.06) + 1.06) % 1.06 - 0.03) * H;
        const x = (st.x0 + Math.sin(t * 0.5 + st.phase) * 0.014) * W;
        const tw = Math.min(1, Math.pow(0.5 + 0.5 * Math.sin(t * st.freq + st.phase), 2) + kick * 0.35);
        if (tw > 0.1) drawStar(ctx, x, y, st.size * (0.65 + 0.4 * tw) * scale, tw * 0.88, th.star, th.glow);
      }
      for (const h of HEARTS) {
        const y = ((((h.y0 + t * h.vy) % 1.1) + 1.1) % 1.1 - 0.05) * H;
        const x = (h.x0 + Math.sin(t * h.freq + h.phase) * h.sway) * W;
        const centerDim = Math.abs(y - H * 0.49) < H * 0.09 ? 0.32 : 1;
        const a = Math.min(0.9, h.alpha * centerDim * (0.75 + kick * 0.35));
        drawHeart(ctx, x, y, h.size * scale, Math.sin(t * 1.2 + h.phase) * h.rot, a, th.heart);
      }
    }

    if (state.header && state.title.trim()) {
      const headY = Math.min(140 * scale, H * 0.1);
      ctx.save();
      ctx.textAlign = "center";
      ctx.font = `700 ${Math.round(25 * scale)}px "JetBrainsMono", monospace`;
      ctx.fillStyle = "rgba(255, 245, 250, 0.82)";
      ctx.shadowColor = `rgba(${th.glow}, 0.5)`;
      ctx.shadowBlur = 18 * scale;
      ctx.fillText(`✦  ${state.title.toUpperCase()}  ✦`, W * 0.5, headY);
      ctx.shadowBlur = 0;
      ctx.font = `400 ${Math.round(15 * scale)}px "JetBrainsMono", monospace`;
      ctx.fillStyle = `rgba(${th.glow}, 0.65)`;
      ctx.fillText(state.sub.toUpperCase(), W * 0.5, headY + 38 * scale);
      ctx.restore();
    }

    ctx.restore();
  }

  // Dòng tên web không đổi theo thời gian: viết một lần ra tấm riêng rồi dán lên từng khung.
  const stamps = new Map();
  document.fonts.addEventListener("loadingdone", () => stamps.clear());
  function drawWatermark(ctx, W, H) {
    const label = state.watermarkText.trim();
    if (!label) return;
    const { fancy } = looks;
    const key = `${W}x${H} ${fancy} ${label}`;
    if (!stamps.has(key)) {
      if (stamps.size > 7) stamps.clear();
      stamps.set(key, writeStamp(W, H, fancy, label));
    }
    const stamp = stamps.get(key);
    ctx.drawImage(stamp, Math.round((W - stamp.width) / 2), Math.round(H - Math.min(98 * (Math.min(W, H) / 1080), H * 0.06)));
  }
  function writeStamp(W, H, fancy, label) {
    const scale = Math.min(W, H) / 1080;
    const tmp = document.createElement("canvas").getContext("2d");
    tmp.font = `700 ${Math.round(18 * scale)}px "JetBrainsMono", monospace`;
    const boxW = Math.max(120 * scale, tmp.measureText(label).width + 44 * scale);
    const boxH = 38 * scale;
    const stamp = Object.assign(document.createElement("canvas"), { width: Math.ceil(boxW), height: Math.ceil(boxH) });
    const ctx = stamp.getContext("2d");
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(18 * scale)}px "JetBrainsMono", monospace`;
    if (fancy) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
      ctx.beginPath();
      ctx.roundRect(0, 0, boxW, boxH, 19 * scale);
      ctx.fill();
    }
    ctx.fillStyle = fancy ? "rgba(255, 255, 255, 0.9)" : "rgba(255, 255, 255, 0.42)";
    ctx.fillText(label, boxW * 0.5, 26 * scale);
    return stamp;
  }

  // ── Mẫu video ──
  const heardOn = new WeakMap(); // chữ AI nghe được trong từng bản nhạc, để mỗi chữ nện đúng lúc hát
  const voiceOn = new WeakMap(); // chỗ giọng bật trong từng bản nhạc: { voice, ready }
  const breathe = () => (document.hidden ? null : new Promise((done) => setTimeout(done))); // thẻ khuất thì trình duyệt giãn hẹn giờ ra cả giây, nên chạy thẳng

  /** Dò chỗ giọng bật, mỗi bản nhạc một lần. Dò hỏng thì thôi, lời vẫn chạy theo mốc câu. */
  function voiceOf(buffer) {
    if (!buffer) return null;
    if (!voiceOn.has(buffer)) {
      const found = { voice: null };
      const channels = [0, 1].slice(0, buffer.numberOfChannels).map((c) => buffer.getChannelData(c));
      const heard = buffer.duration > LONG_SECONDS ? Promise.resolve(null) : hearVoice(channels, buffer.sampleRate, breathe); // nhạc dài làm video không lời thì dò giọng chi cho nóng máy
      found.ready = heard.then((voice) => { found.voice = voice; }, (err) => console.warn(err));
      voiceOn.set(buffer, found);
    }
    return voiceOn.get(buffer).ready;
  }
  const music = () => ({ heard: heardOn.get(audioBuffer), voice: voiceOn.get(audioBuffer)?.voice, speed: state.speed });

  /** Nắn đầu câu về đúng lúc giọng cất lên. `loose`: giờ đang có tin được tới đâu, xem voice.js. */
  function settle(lines, loose) {
    const { heard, voice } = music();
    return voice ? settleLines(lines, { voice, heard, end: state.duration, loose }) : lines;
  }

  const OLD_EARLY = 0.1; // lời cất trước khi có giờ từng chữ đều sớm chừng này giây, vì hồi đó chưa bù độ báo sớm của máy nghe

  /** Lời đã cất (kho chung, lời đã mua) đặt vào bản nhạc đang mở: giờ từng chữ dùng lại, đầu câu nắn cho khít. */
  async function placeKept(lines) {
    const words = heardIn(lines);
    if (words.length && !heardOn.get(audioBuffer)?.length) heardOn.set(audioBuffer, words);
    await voiceOf(audioBuffer);
    // Có giờ từng chữ rồi thì chỉ nắn chút xíu, vì hai video cắt nhạc lệch nhau vài phần trăm giây.
    if (words.length || !music().voice) return settle(lines, BY_HAND);
    return settle(lines.map((line) => ({ ...line, start: line.start + OLD_EARLY })));
  }

  let typed = {}; // các dòng code kèm giờ gõ từng ký tự, tính lại khi lời, giọng hoặc tốc độ đổi
  function timedRows() {
    const now = { rows: rowsFor(true), ...music(), beats: looks.music(audioBuffer)?.beats };
    if (!typed.from || Object.entries(now).some(([k, v]) => typed.from[k] !== v)) typed = { from: now, rows: typedRows(now.rows, now) };
    return typed.rows;
  }

  const looks = createLooks({
    buffer: () => audioBuffer,
    song: (coded) => ({
      rows: rowsFor(coded), title: state.header ? state.title.trim() : "", sub: state.sub.trim(), theme: THEMES[state.theme],
      ...music(), seconds: state.duration,
    }),
    from: () => state.trimStart,
    pictures: () => ({ list: state.bgImages, dim: state.bgDim }),
    basic: renderFrame,
  });

  /** Một khung của video xuất ra, kèm tên web nếu là bản miễn phí. */
  function drawFrame(ctx, W, H, t, showWatermark, options) {
    looks.frame(ctx, W, H, t, options);
    if (showWatermark) drawWatermark(ctx, W, H);
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function updateTimeReadout() {
    // Chỉ ghi khi có đổi, vì mỗi lần ghi là trình duyệt phải tính lại chỗ đứng của cả trang.
    const text = `${formatTime(state.currentTime)} / ${formatTime(state.duration)}`;
    if (timeReadout.textContent !== text) timeReadout.textContent = text;
    const pct = state.duration > 0 ? (state.currentTime / state.duration) * 100 : 0;
    const left = `${Math.min(100, Math.max(0, pct)).toFixed(1)}%`;
    if (playhead.style.left !== left) playhead.style.left = left;
  }

  // Mỗi lần phát là một cặp nhảy khác. Đổi cặp sau khi dừng để kịp tải ảnh cho lần phát sau.
  const DANCERS = [["meo-trang", "cho-shiba"], ["meo-kinh", "cho-cheems"], ["meo-vay", "cho-husky"], ["meo-tam-the", "meo-van"]];
  const dancerEls = document.querySelectorAll(".dancer");
  let dancerPair = 0;
  let dancerTimer = 0;
  function nextDancers() {
    clearTimeout(dancerTimer);
    dancerTimer = setTimeout(() => {
      if (state.playing) return;
      dancerPair = (dancerPair + 1) % DANCERS.length;
      dancerEls.forEach((el, i) => { el.src = `assets/memes/${DANCERS[dancerPair][i]}.webp`; });
    }, 350);
  }

  const playIcon = document.getElementById("play-icon");
  const soundKey = document.getElementById("reel-sound");
  let silentFrom = 0; // đang chạy hình không tiếng: mốc đồng hồ ứng với giây 0 của bài
  let seekLater = null; // chỗ cần tua tới ngay khi nhạc phát được

  /** Trình duyệt chưa cho ra tiếng thì hình cứ chạy theo đồng hồ, chờ khách chạm một cái. */
  function setSilent(on) {
    silentFrom = on ? performance.now() - state.currentTime * 1000 : 0;
    soundKey.hidden = !on;
  }

  let restForPlay = () => {}; // gán khi kho mẫu dựng xong
  function setPlayVisual(isPlaying) {
    if (!isPlaying) setSilent(false);
    if (state.playing && !isPlaying) nextDancers();
    state.playing = isPlaying;
    finder.refresh();
    document.body.classList.toggle("is-playing", isPlaying);
    restForPlay(isPlaying);
    playIcon.innerHTML = isPlaying
      ? '<rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" />'
      : '<polygon points="6 4 20 12 6 20 6 4" />';
  }

  /** Chưa bấm phát thì khung xem trước dừng ở giữa bài cho có lời. */
  const currentRenderTime = () => (state.hasTouchedTimeline ? state.currentTime : 7.8);

  let lastFrameMs = 0;
  function tick(nowMs = performance.now()) {
    const dtFrame = lastFrameMs ? Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000)) : 0;
    lastFrameMs = nowMs;
    if (state.playing && (silentFrom || (!audioEl.paused && seekLater === null))) {
      if (silentFrom) {
        state.currentTime = (nowMs - silentFrom) / 1000;
      } else {
        const hwTime = audioEl.currentTime;
        const next = state.currentTime + dtFrame;
        state.currentTime = Math.abs(hwTime - next) > 0.16 ? hwTime : next + (hwTime - next) * 0.18;
      }
      if (state.currentTime >= state.trimEnd && reel.open) moveTo(state.trimStart);
      else if (state.currentTime >= state.trimEnd) {
        audioEl.pause();
        audioEl.currentTime = state.trimStart;
        setPlayVisual(false);
        sync.ended();
      }
      updateTimeReadout();
    }
    if (!state.exporting) {
      if (looks.preview(pctx, currentRenderTime(), state.playing)) drawWatermark(pctx, previewCanvas.width, previewCanvas.height);
    }
    sync.frame();
    finder.frame();
    reel.frame();
    requestAnimationFrame(tick);
  }

  // ── Production Export (Server Authorize + Fast WebCodecs MP4 + MediaRecorder fallback) ──
  function canExport() {
    if (state.exporting) return false;
    if (!audioBuffer || !audioEl.src) {
      showToast("Vui lòng chọn file nhạc MP3/M4A trước.");
      return false;
    }
    if (typeof VideoEncoder === "undefined" && typeof MediaRecorder === "undefined") {
      showToast("Trình duyệt này không hỗ trợ xuất video. Vui lòng dùng Chrome hoặc Edge bản mới.");
      return false;
    }
    return true;
  }

  /** Chờ khách từ Shopee quay lại: điện thoại cho trang ngủ khi sang app khác, xuất lúc đó là đứng giữa chừng. */
  async function backFromShopee() {
    await new Promise((r) => setTimeout(r, 1500));
    while (document.hidden) {
      await new Promise((r) => document.addEventListener("visibilitychange", r, { once: true }));
    }
  }

  let exportRunning = false;
  async function exportVideo(resolution, options) {
    if (exportRunning) return; // Bấm hai lần liền thì chỉ chạy một lượt.
    exportRunning = true;
    try {
      await runExport(resolution, options);
    } finally {
      exportRunning = false;
    }
  }

  async function runExport(resolution, { shopee = false } = {}) {
    if (!canExport()) return;

    closePanels();
    saveDialog.close();
    if (state.playing) stopPlaying();
    const ratio = state.exportRatio || "9:16";
    const fps = state.exportFps || EXPORT_FPS;
    const quality = state.exportQuality || "high";
    const format = state.exportFormat || "mp4";
    const { start: trimStart, end: trimEnd } = resolution === "720p" && !state.adminOnly ? freePart(picked(), lengths()) : picked();
    const clipDuration = Math.max(1, trimEnd - trimStart);
    const configHash = hashExportConfig(trimStart, trimEnd);
    const [W, H] = exportDimensions(ratio, resolution);

    const slow = setTimeout(() => showToast("Đang chuẩn bị xuất video."), 400);
    const videoConfig = format === "webm" ? null : await pickVideoConfig(W, H, audioBuffer, fps, quality).finally(() => clearTimeout(slow));
    if (format === "webm") clearTimeout(slow);
    if (!videoConfig && typeof MediaRecorder === "undefined") {
      showToast("Trình duyệt này không hỗ trợ xuất video. Vui lòng dùng Chrome hoặc Edge bản mới.");
      return;
    }
    await voiceOf(audioBuffer); // khớp từng chữ xong rồi mới xuất, kẻo nửa đầu video chạy khác nửa sau
    if (!(await looks.ready())) {
      showToast(`Máy này không chạy được mẫu ${looks.name}. Bạn chọn mẫu Gõ code giúp mình nhé.`);
      return;
    }

    const again = () => resumeExport(resolution, { shopee });
    const withXu = resolution === "1080p" && !shopee; // bản này đã gồm AI khớp
    if (!withXu && !(await keepAi(again, { resolution, shopee }))) return;

    let auth;
    try {
      auth = shopee
        ? { allowNoWatermark: true }
        : await api("/api/exports/authorize", {
            method: "POST",
            body: JSON.stringify({
              durationSeconds: clipDuration,
              resolution,
              aspectRatio: ratio,
              fps,
              motion: looks.fancy ? looks.id : `${state.bgScene}+${state.lyricMode}+${state.camMode}`,
              theme: looks.fancy ? `${looks.id}:${state.theme}` : state.theme,
              configHash,
            }),
          });
    } catch (err) {
      if (err.status === 401) {
        openAuth("register", again);
        showToast("Tạo tài khoản và nạp Xu để xuất 1080p.");
        return;
      }
      if (err.status === 402) {
        askTopup(err.details?.missingXu, { run: again, deal: { each: err.details?.requiredXu, ...SAVE }, draft: { resolution, shopee } });
        showToast(err.message);
        return;
      }
      showToast(err.message);
      return;
    }

    if (state.user && typeof auth.xuBalance === "number") {
      state.user.xu_balance = auth.xuBalance;
      updateUserUI();
      if (auth.costXu > 0) showToast(`Đã trừ ${fmtXu(auth.costXu)} · Bắt đầu xuất 1080p!`);
      else if (auth.reused) showToast("Đang dùng lại lượt xuất trong phiên (0 Xu).");
    }

    if (withXu && aiXu()) {
      paidFor.add(audioBuffer);
      paintAi();
    }
    const showWatermark = !auth.allowNoWatermark || (state.watermarkOn1080 && Boolean(state.watermarkText.trim()));

    state.exporting = true;
    restClips(true);
    document.body.classList.add("is-exporting");
    // Màn hình tắt giữa chừng là trình duyệt dừng xuất.
    const wakeLock = await navigator.wakeLock?.request("screen").catch(() => null);
    exportOverlay.hidden = false;
    exportBarFill.style.width = "0%";

    let cancelled = false;
    let made = false;
    document.getElementById("btn-cancel-export").onclick = () => {
      cancelled = true;
    };

    const began = performance.now();
    /** Còn phải chờ bao lâu, tính từ phần đã làm xong. */
    const leftAt = (percent) => {
      const spent = (performance.now() - began) / 1000;
      const left = percent >= 1 && spent > 3 ? (spent * (100 - percent)) / percent : 0;
      return left > 8 ? `, còn chừng ${sayWait(left)}` : "";
    };
    try {
      const video = await film({
        W, H, fps, quality, format, trimStart, trimEnd, buffer: audioBuffer, source: audioEl.src, isCancelled: () => cancelled,
        paint(ctx, t, options) {
          drawFrame(ctx, W, H, t, showWatermark, options);
        },
        show: (canvas) => pctx.drawImage(canvas, 0, 0, previewCanvas.width, previewCanvas.height),
        progress(text, percent) {
          exportStatus.textContent = text + leftAt(percent ?? 0);
          if (percent !== undefined) exportBarFill.style.width = `${percent.toFixed(1)}%`;
        },
      }, resolution);
      if (video) keepSpeed((clipDuration * EXPORT_FPS * 1000) / (performance.now() - began), resolution);
      if (video) deliverVideo(video.blob, videoName(W, H, video.ext));
      made = Boolean(video);

      if (!cancelled) shareLyrics().catch((err) => console.warn("Chưa cất được lời:", err));
      if (!cancelled && state.user && auth.exportId) {
        await api(`/api/exports/${auth.exportId}/complete`, { method: "POST" }).catch(() => {});
      }
    } catch (err) {
      console.error(err);
      showToast("Xuất video bị gián đoạn. Bấm xuất lại ngay thì không mất thêm Xu.");
      pal.nudge("Lưu bị lỗi hả? Kể mình nghe", "bug");
    } finally {
      state.exporting = false;
      restClips(false);
      looks.stale();
      document.body.classList.remove("is-exporting");
      wakeLock?.release().catch(() => {});
      exportOverlay.hidden = true;
    }
    if (made) friendGift().catch((err) => console.warn("Chưa báo được cho người mời:", err));
  }

  /** Người được mời vừa làm xong video đầu tiên: quà vào ví, hoặc mời tạo tài khoản để nhận. */
  async function friendGift() {
    const xu = await firstVideoDone(Boolean(state.user));
    paintWaitingGift();
    if (!xu) return;
    if (!state.user) {
      if (!document.getElementById("done-dialog").open) claimGift();
      return;
    }
    const { user } = await api("/api/auth/me");
    state.user = user;
    updateUserUI();
    const said = `Quà link mời ${fmtXu(xu)} đã vào ví.`;
    if (document.getElementById("done-dialog").open) doneNote.textContent = `${said} ${doneSay}`;
    else showToast(said);
  }

  /** Tạo tài khoản để lấy quà, xong thì mở ví cho khách thấy Xu vừa vào và hạn của quà nạp lần đầu. */
  function claimGift() {
    document.getElementById("done-dialog").close();
    openAuth("register", () => openWallet("topup"));
  }

  function paintWaitingGift() {
    const xu = state.user ? 0 : waitingGift();
    const claim = document.getElementById("btn-claim");
    claim.hidden = !xu;
    claim.querySelector("span").textContent = `Tạo tài khoản, nhận ${fmtXu(xu)}`;
  }
  document.getElementById("btn-claim").addEventListener("click", claimGift);

  /**
   * Dựng một video: thử từng kiểu nén của máy, không kiểu nào chạy thì phát lên rồi thu lại.
   * @param {{ W: number, H: number, trimStart: number, trimEnd: number, buffer: AudioBuffer, source: string, paint: (ctx: CanvasRenderingContext2D, t: number, options?: object) => void, show?: (canvas: HTMLCanvasElement) => void, progress: (text: string, percent?: number) => void, isCancelled: () => boolean }} job
   * @returns {Promise<{ blob: Blob, ext: string } | null>} null là khách hủy
   */
  async function film(job, name) {
    let config = job.format === "webm" ? null : await pickVideoConfig(job.W, job.H, job.buffer, job.fps, job.quality);
    const note = (end) => noteExport(`${name} ${wayName(config)}, ${end}`);
    try {
      let video;
      while (config) {
        note("đang dở");
        try {
          video = await exportWithWebCodecs({ videoConfig: config, ...job });
          break;
        } catch (err) {
          if (!err.stalled) throw err;
          // Kiểu nén này đứng giữa chừng trên máy này: bỏ nó, làm lại bằng kiểu kế tiếp.
          console.warn("Encoder stalled:", config.codec);
          stalledCodecs.add(codecKey(config));
          delete workingCodec[`${job.W}x${job.H}@${job.fps}:${job.quality}`];
          config = await pickVideoConfig(job.W, job.H, job.buffer, job.fps, job.quality);
        }
      }
      if (!config) {
        note("đang dở");
        video = await exportWithMediaRecorder(job);
      }
      note(video ? "xong" : "khách hủy");
      return video;
    } catch (err) {
      note("lỗi");
      throw err;
    }
  }

  const videoName = (W, H, ext) => {
    const raw = (state.exportFilename || "").trim().replace(/[<>:"/\\|?*\x00-\x1f]+/g, "-").replace(/^-+|-+$/g, "");
    return raw ? `${raw.replace(/\.(mp4|webm)$/i, "")}.${ext}` : `lyriccode-${looks.fancy ? `${looks.id}-` : ""}${state.theme}-${W}x${H}.${ext}`;
  };

  function downloadVideo(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
  }

  // iPhone: tải thẳng thì file nằm trong mục Tệp, khó tìm, còn bảng chia sẻ thì có nút lưu vào ảnh.
  // Android ngược lại: bảng chia sẻ chỉ có các app, còn file tải về tự hiện trong Bộ sưu tập.
  const isAndroid = /Android/.test(navigator.userAgent);
  const doneNote = document.querySelector("#done-dialog .dialog-sub");
  const doneSay = isAndroid ? "Bấm Lưu vào máy, rồi mở Bộ sưu tập, vào album Download là thấy video." : doneNote.textContent;
  if (isAndroid) {
    const [share, save] = ["btn-share-video", "btn-save-video"].map((id) => document.getElementById(id));
    share.lastChild.textContent = "Gửi sang TikTok, Zalo…";
    save.lastChild.textContent = "Lưu vào máy";
    share.classList.remove("pink", "big");
    save.classList.add("pink", "big");
    share.before(save);
  }

  function deliverVideo(blob, name) {
    const file = new File([blob], name, { type: blob.type.split(";")[0] });
    const canShare = isTouch && navigator.canShare?.({ files: [file] });
    if (!canShare) {
      downloadVideo(blob, name);
      showToast(inApp ? "Không thấy video trong máy thì bạn mở web bằng Chrome rồi xuất lại nhé." : "Video đã tải về máy.");
      return;
    }
    const dialog = document.getElementById("done-dialog");
    document.getElementById("btn-share-video").onclick = async () => {
      try {
        await navigator.share({ files: [file] });
        dialog.close();
      } catch (err) {
        // Nói ngay trong bảng, vì dòng báo nổi nằm khuất dưới bảng này.
        if (err.name === "AbortError") return;
        console.error("Share failed:", err);
        doneNote.textContent = `Không mở được bảng chia sẻ. Bạn bấm ${isAndroid ? "Lưu vào máy" : "Tải file về máy"} rồi đăng từ thư viện nhé.`;
      }
    };
    document.getElementById("btn-save-video").onclick = () => {
      downloadVideo(blob, name);
      if (isAndroid) doneNote.textContent = "Đang lưu. Lát nữa bạn mở Bộ sưu tập, vào album Download (Tải xuống) là thấy video.";
    };
    doneNote.textContent = doneSay;
    document.getElementById("done-gift").classList.toggle("off", !openSong() || Boolean(document.querySelector(".maker[open]"))); // video vừa lưu là món quà thì thôi
    dialog.showModal();
  }

  const MAX_FILE_BYTES = 250e6; // video dài thì nén chặt hơn, file to quá điện thoại không mở nổi
  const BIG_FILE_BYTES = 50e6; // từ cỡ này (chừng 55 giây 1080p) thì cất dần ra ngoài thay vì giữ hết trong bộ nhớ
  // Kiểu nén cho từng cỡ, nét hơn đứng trước. Baseline ở cuối vì máy nào cũng chạy.
  const VIDEO_CODECS = {
    2160: ["avc1.640033", "avc1.4d4033", "avc1.4d0032"],
    1080: ["avc1.4d002a", "avc1.42e028"],
    720: ["avc1.42001f"],
  };
  const SPARE_CODECS = { 2160: "vp09.00.50.08", 1080: "vp09.00.40.08", 720: "vp09.00.31.08" };
  const isVp9 = ({ codec }) => codec.startsWith("vp09");
  function exportDimensions(ratio, resolution) {
    const base = resolution === "4k" ? 2160 : resolution === "1080p" ? 1080 : 720;
    if (ratio === "1:1") return [base, base];
    if (ratio === "16:9") return [Math.round((base * 16) / 9 / 2) * 2, base];
    return [base, Math.round((base * 16) / 9 / 2) * 2];
  }
  function bitrateFor(W, H, fps = EXPORT_FPS, quality = "high") {
    const px = W * H;
    const base = px >= 3840 * 2160 ? 18_000_000 : px >= 1080 * 1920 ? 7_500_000 : 3_500_000;
    const qMult = quality === "max" ? 1.55 : quality === "standard" ? 0.68 : 1;
    const fMult = fps >= 60 ? 1.35 : fps <= 24 ? 0.85 : 1;
    return Math.round(base * qMult * fMult);
  }
  function videoEncoderConfig(W, H, codec, turned, fps = EXPORT_FPS, quality = "high") {
    return {
      codec,
      width: turned ? H : W,
      height: turned ? W : H,
      bitrate: bitrateFor(W, H, fps, quality),
      framerate: fps,
      ...(isVp9({ codec }) && { latencyMode: "realtime" }),
    };
  }
  const videoConfigs = (W, H, fps = EXPORT_FPS, quality = "high") => {
    const tier = Math.min(W, H) >= 1440 ? 2160 : Math.min(W, H) >= 1080 ? 1080 : 720;
    return [
      ...[false, true].flatMap((turned) => (VIDEO_CODECS[tier] || VIDEO_CODECS[1080]).map((codec) => videoEncoderConfig(W, H, codec, turned, fps, quality))),
      ...(isAndroid ? [videoEncoderConfig(W, H, SPARE_CODECS[tier] || SPARE_CODECS[1080], false, fps, quality)] : []),
    ];
  };
  /** Tên dễ đọc của cách nén, để kèm vào tin báo sự cố. */
  const wayName = (config) => (!config ? "thu màn hình" : isVp9(config) ? "VP9" : config.width > config.height ? "H.264 xoay ngang" : "H.264");

  function audioEncoderConfig(buffer) {
    return {
      codec: "mp4a.40.2",
      sampleRate: buffer.sampleRate,
      numberOfChannels: Math.min(2, buffer.numberOfChannels),
      bitrate: 192_000,
    };
  }

  /** Some browsers expose the encoders but cannot encode H.264 or AAC, so ask instead of assuming. */
  /** Có Safari báo hỗ trợ, nén 4 khung thì chạy mà 20 khung thì đứng im. Nên thử đúng 20 khung như lúc xuất thật. */
  async function encoderWorks(config) {
    let chunks = 0;
    let encoder;
    try {
      if (!(await VideoEncoder.isConfigSupported(config)).supported) return false;
      encoder = new VideoEncoder({ output: () => { chunks++; }, error: () => {} });
      encoder.configure(config);
      const canvas = document.createElement("canvas");
      canvas.width = config.width;
      canvas.height = config.height;
      const cctx = canvas.getContext("2d");
      for (let i = 0; i < 20; i++) {
        cctx.fillStyle = `hsl(${i * 18} 60% 40%)`;
        cctx.fillRect(0, 0, canvas.width, canvas.height);
        const frame = new VideoFrame(canvas, { timestamp: Math.round((i / EXPORT_FPS) * 1_000_000) });
        encoder.encode(frame, { keyFrame: i === 0 });
        frame.close();
      }
      encoder.flush().catch(() => {});
      // Máy chậm vẫn nhả khung đều. Chỉ coi là đứng khi 2 giây liền không thêm khung nào.
      // Riêng khung đầu phải chờ lâu hơn: điện thoại yếu mất 3, 4 giây mới mở xong bộ nén.
      for (let seen = -1; chunks < 20 && chunks !== seen;) {
        seen = chunks;
        for (let i = 0; i < (seen ? 20 : 80) && chunks === seen; i++) await new Promise((done) => setTimeout(done, 100));
      }
      return chunks === 20;
    } catch {
      return false;
    } finally {
      if (encoder && encoder.state !== "closed") encoder.close();
    }
  }

  /** Kiểu nén chạy được trên máy này, hoặc null thì chuyển sang MediaRecorder. Mỗi cỡ chỉ thử một lần. */
  const workingCodec = {};
  const stalledCodecs = new Set();
  const codecKey = ({ codec, width }) => `${codec} ${width}`;
  async function pickVideoConfig(W, H, buffer = audioBuffer, fps = state.exportFps, quality = state.exportQuality) {
    if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined") return null;
    const audio = await AudioEncoder.isConfigSupported(audioEncoderConfig(buffer)).catch(() => null);
    if (!audio?.supported) return null;
    const key = `${W}x${H}@${fps}:${quality}`;
    if (workingCodec[key] === undefined) {
      workingCodec[key] = null;
      restClips(true);
      for (const config of videoConfigs(W, H, fps, quality)) {
        if (!stalledCodecs.has(codecKey(config)) && await encoderWorks(config)) {
          workingCodec[key] = config;
          break;
        }
      }
      restClips(state.exporting);
    }
    return workingCodec[key];
  }

  /** Identifies everything that shapes the video, so a free retry only covers the same video. */
  function hashExportConfig(trimStart, trimEnd) {
    const text = JSON.stringify([
      state.theme, state.bgScene, state.lyricMode, state.camMode, state.particles3d, state.bloom, state.beatShake,
      state.exportRatio, state.exportFps, state.exportQuality, state.exportFormat,
      state.water, state.sparkles, state.header, state.watermarkText, state.watermarkOn1080,
      state.gimbal, state.glow, state.speed, state.cursorSpeed, state.title, state.sub, lyricsEditor.value, trimStart, trimEnd, audioFingerprint(),
      ...(state.bgIds.length ? [state.bgIds.join(), state.bgDim] : []),
      ...(looks.fancy ? [looks.id] : []),
    ]);
    return hashText(text);
  }

  function audioFingerprint() {
    const data = audioBuffer.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / 256));
    const samples = [];
    for (let i = 0; i < data.length; i += step) samples.push(Math.round(data[i] * 1000));
    return `${data.length}:${samples.join(",")}`;
  }

  /** cyrb53: small non-cryptographic hash. The server treats the value as an opaque retry key. */
  function hashText(text) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  async function exportWithWebCodecs({ videoConfig, W, H, fps = state.exportFps || EXPORT_FPS, trimStart, trimEnd, buffer, paint, show, progress, isCancelled }) {
    const duration = trimEnd - trimStart;
    const totalFrames = Math.max(1, Math.ceil(duration * fps));
    const sr = buffer.sampleRate;
    const ch = Math.min(2, buffer.numberOfChannels);

    const bitrate = Math.min(videoConfig.bitrate, Math.floor((MAX_FILE_BYTES * 8) / duration));
    const store = (bitrate * duration) / 8 > BIG_FILE_BYTES ? blobStore() : null;
    const target = store ? new StreamTarget({ onData: (data, at) => store.write(data, at), chunked: true, chunkSize: 8 * 2 ** 20 }) : new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: isVp9(videoConfig) ? "vp9" : "avc", width: videoConfig.width, height: videoConfig.height, rotation: videoConfig.width > videoConfig.height ? 90 : 0 },
      audio: { codec: "aac", sampleRate: sr, numberOfChannels: ch },
      fastStart: store ? false : "in-memory",
    });

    let encoded = 0;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => { encoded++; muxer.addVideoChunk(chunk, meta); },
      error: (e) => { throw e; },
    });
    videoEncoder.configure({ ...videoConfig, bitrate });

    /** Chờ nén hết hàng đợi. Đứng im 8 giây lúc trang đang mở thì báo lỗi, đừng để khách chờ mãi. */
    async function drain(encoder) {
      let seen = encoded;
      let quiet = 0;
      let timer;
      const stuck = new Promise((resolve, reject) => {
        timer = setInterval(() => {
          if (isCancelled()) resolve();
          else if (document.hidden || encoded !== seen) { seen = encoded; quiet = 0; }
          else if (++quiet >= 8) reject(Object.assign(new Error("Encoder stalled"), { stalled: true }));
        }, 1000);
      });
      const flushed = encoder.flush();
      flushed.catch(() => {}); // Hủy giữa chừng thì flush cũng báo lỗi, bỏ qua.
      try {
        await Promise.race([flushed, stuck]);
      } catch (err) {
        for (const e of [videoEncoder, audioEncoder]) if (e.state !== "closed") e.close();
        throw err;
      } finally {
        clearInterval(timer);
      }
    }

    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => { encoded++; muxer.addAudioChunk(chunk, meta); },
      error: (e) => { throw e; },
    });
    audioEncoder.configure(audioEncoderConfig(buffer));

    // Encode sliced PCM audio in 1024-frame blocks
    const startSample = Math.floor(trimStart * sr);
    const totalSamples = Math.min(buffer.length - startSample, Math.floor(duration * sr));
    const channels = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
    const gain = safeGain(channels, startSample, startSample + totalSamples);
    const blockSize = 4096;
    for (let offset = 0; offset < totalSamples; offset += blockSize) {
      if (isCancelled()) break;
      const framesCount = Math.min(blockSize, totalSamples - offset);
      const planar = new Float32Array(framesCount * ch);
      for (let c = 0; c < ch; c++) {
        planar.set(channels[c].subarray(startSample + offset, startSample + offset + framesCount), c * framesCount);
      }
      if (gain < 1) for (let i = 0; i < planar.length; i++) planar[i] *= gain;
      fadeEnds(planar, { offset, total: totalSamples, rate: sr, channels: ch, cutIn: trimStart > 0.05, cutOut: trimEnd < buffer.duration - 0.3 });
      const ad = new AudioData({
        format: "f32-planar",
        sampleRate: sr,
        numberOfFrames: framesCount,
        numberOfChannels: ch,
        timestamp: Math.round((offset / sr) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(ad);
      ad.close();
      // Nhạc dài mà đổ hết vào một lượt thì máy phải giữ thêm cả bài trong bộ nhớ.
      for (let n = 0; n < 200 && audioEncoder.encodeQueueSize > 64; n++) await new Promise((r) => setTimeout(r, 5));
    }

    const expCanvas = document.createElement("canvas");
    expCanvas.width = W;
    expCanvas.height = H;
    const ectx = expCanvas.getContext("2d");
    let side = null; // khung nằm ngang, đỉnh hình quay sang trái
    if (videoConfig.width > videoConfig.height) {
      side = Object.assign(document.createElement("canvas"), { width: H, height: W }).getContext("2d");
      side.setTransform(0, -1, 1, 0, 0, W);
    }

    for (let i = 0; i < totalFrames; i++) {
      if (isCancelled()) break;
      const t = trimStart + i / fps;
      paint(ectx, t);
      if (i % 2 === 0) show?.(expCanvas);

      side?.drawImage(expCanvas, 0, 0);
      const vf = new VideoFrame(side?.canvas ?? expCanvas, {
        timestamp: Math.round((i / fps) * 1_000_000),
        duration: Math.round(1_000_000 / fps),
      });
      videoEncoder.encode(vf, { keyFrame: i % 60 === 0 });
      vf.close();

      if (i % 4 === 0) {
        const pct = ((i + 1) / totalFrames) * 100;
        progress(`Đang xuất video: ${pct.toFixed(0)}%`, pct);
        if (videoEncoder.encodeQueueSize > 8) await drain(videoEncoder);
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (!isCancelled()) {
      progress("Đang gói lại thành MP4");
      await drain(videoEncoder);
      await drain(audioEncoder);
    }
    if (isCancelled()) {
      videoEncoder.close();
      audioEncoder.close();
      return null;
    }
    muxer.finalize();
    videoEncoder.close();
    audioEncoder.close();

    return { blob: store ? store.file("video/mp4") : new Blob([target.buffer], { type: "video/mp4" }), ext: "mp4" };
  }

  async function exportWithMediaRecorder({ W, H, fps = state.exportFps || EXPORT_FPS, quality = state.exportQuality || "high", format = state.exportFormat || "mp4", trimStart, trimEnd, buffer, source, paint, show, progress, isCancelled }) {
    const expCanvas = document.createElement("canvas");
    expCanvas.width = W;
    expCanvas.height = H;
    const ectx = expCanvas.getContext("2d");

    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") await audioCtx.resume();

    const exportAudio = new Audio(source);
    exportAudio.crossOrigin = "anonymous";
    exportAudio.currentTime = trimStart;
    const srcNode = audioCtx.createMediaElementSource(exportAudio);
    const destNode = audioCtx.createMediaStreamDestination();
    const gainNode = audioCtx.createGain();
    gainNode.gain.value = safeGain(
      Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)),
      Math.floor(trimStart * buffer.sampleRate),
      Math.min(buffer.length, Math.floor(trimEnd * buffer.sampleRate)),
    );
    if (trimEnd < buffer.duration - 0.3) {
      const over = audioCtx.currentTime + trimEnd - trimStart;
      gainNode.gain.setValueAtTime(gainNode.gain.value, over - FADE_OUT);
      gainNode.gain.linearRampToValueAtTime(0, over);
    }
    srcNode.connect(gainNode).connect(destNode);
    srcNode.connect(audioCtx.destination);

    const stream = new MediaStream([
      ...expCanvas.captureStream(fps).getVideoTracks(),
      ...destNode.stream.getAudioTracks(),
    ]);

    // Nói rõ tiếng AAC, không thì Chrome ghi Opus vào MP4 và nhiều app không mở được.
    const mimeList = format === "webm" ? ["video/webm;codecs=vp9,opus", "video/webm"] : ["video/mp4;codecs=avc1.42E028,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
    const mimeType = mimeList.find((m) =>
      MediaRecorder.isTypeSupported(m)
    ) || "";
    const ext = mimeType.includes("mp4") ? "mp4" : "webm";
    const chunks = [];
    const rec = new MediaRecorder(stream, {
      mimeType: mimeType || undefined,
      videoBitsPerSecond: bitrateFor(W, H, fps, quality),
    });
    rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

    const done = new Promise((resolve, reject) => {
      rec.onstop = resolve;
      rec.onerror = (e) => reject(e.error ?? new Error("Không thu được video"));
    });

    rec.start(200);
    const began = performance.now();
    await exportAudio.play();

    function stepLoop() {
      if (isCancelled() || exportAudio.ended || exportAudio.currentTime >= trimEnd) {
        exportAudio.pause();
        if (rec.state !== "inactive") rec.stop();
        return;
      }
      const t = exportAudio.currentTime;
      paint(ectx, t, { slices: 4 }); // thu theo giờ thật nên phải vẽ kịp
      show?.(expCanvas);
      const pct = Math.min(100, ((t - trimStart) / Math.max(1, trimEnd - trimStart)) * 100);
      progress(`Đang xuất video: ${pct.toFixed(0)}%`, pct);
      requestAnimationFrame(stepLoop);
    }
    requestAnimationFrame(stepLoop);
    await done;
    // Để bộ phát tiếng chạy tiếp thì Safari vẫn báo trang đang phát nhạc.
    srcNode.disconnect();
    audioCtx.suspend().catch(() => {});
    if (isCancelled()) return null;
    if (!chunks.length) throw new Error("Không thu được khung hình nào");
    const seconds = (performance.now() - began) / 1000;
    const type = mimeType || "video/webm";
    return { blob: new Blob(await wholeVideo(new Blob(chunks), ext, seconds), { type }), ext };
  }

  /** File vừa thu thiếu độ dài nên điện thoại đọc ra 0 hay 1 giây: điền lại. Vá không được thì vẫn đưa file gốc. */
  async function wholeVideo(blob, ext, seconds) {
    try {
      const buffer = await blob.arrayBuffer();
      return (ext === "mp4" ? flatMp4(buffer)?.parts : timedWebm(buffer, seconds)) ?? [blob];
    } catch (err) {
      console.warn("Chưa điền được độ dài video:", err);
      return [blob];
    }
  }

  // ── Auth & Wallet Modal Logic ──
  const authForm = document.getElementById("auth-form");
  const authTitle = document.getElementById("auth-dialog-title");
  const authEmailInput = document.getElementById("auth-email");
  const authPasswordInput = document.getElementById("auth-password");
  const authError = document.getElementById("auth-error");
  const authGift = document.getElementById("auth-gift");
  const btnAuthSubmit = document.getElementById("btn-auth-submit");
  const btnAuthMode = document.getElementById("btn-auth-mode");
  let authMode = "login";

  function setAuthMode(mode) {
    authMode = mode;
    const isRegister = mode === "register";
    authTitle.textContent = isRegister ? "Tạo tài khoản" : "Đăng nhập";
    btnAuthSubmit.textContent = isRegister ? "Tạo tài khoản" : "Đăng nhập";
    btnAuthMode.textContent = isRegister ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Tạo tài khoản";
    authPasswordInput.autocomplete = isRegister ? "new-password" : "current-password";
    const gift = isRegister ? waitingGift() : 0;
    authGift.hidden = !gift;
    authGift.textContent = `Quà link mời ${fmtXu(gift)} vào ví ngay khi tạo xong.`;
    showAuthError("");
  }

  // Errors go inside the dialog: a modal <dialog> covers the toast region.
  function showAuthError(message) {
    authError.textContent = message;
    authError.hidden = !message;
  }

  function openAuth(mode, then = null) {
    state.afterAuth = then;
    setAuthMode(mode);
    authDialog.showModal();
    authEmailInput.focus();
  }

  btnAuthMode.addEventListener("click", () => setAuthMode(authMode === "login" ? "register" : "login"));
  authDialog.addEventListener("close", () => { authPasswordInput.value = ""; });

  authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!authForm.reportValidity() || btnAuthSubmit.disabled) return;
    showAuthError("");
    btnAuthSubmit.disabled = true;
    try {
      const res = await api(`/api/auth/${authMode}`, {
        method: "POST",
        body: JSON.stringify({ email: authEmailInput.value, password: authPasswordInput.value, ...(authMode === "register" && heldInvite()) }),
      });
      const resume = state.afterAuth;
      const gift = authMode === "register" ? res.user.xu_balance : 0; // ví mới mà có Xu thì đó là quà
      if (authMode === "register") giftTaken();
      state.user = res.user;
      paintWaitingGift();
      updateUserUI();
      askPaid();
      api("/api/auth/me").then((me) => paintInbox(me.inbox)).catch(() => {});
      authDialog.close();
      showToast(
        gift > 0
          ? `Chào mừng! Bạn được tặng +${fmtXu(gift)}.`
          : `Đăng nhập thành công (${fmtXu(res.user.xu_balance)}).`
      );
      resume?.();
    } catch (err) {
      showAuthError(err.message);
    } finally {
      btnAuthSubmit.disabled = false;
    }
  });

  document.querySelectorAll("[data-logout]").forEach((btn) => btn.addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    state.user = null;
    paintInbox();
    paidFor = new WeakSet();
    updateUserUI();
    walletDialog.close();
    showToast("Đã đăng xuất.");
  }));

  // ── Wallet & VietQR ──
  const pkgGrid = document.getElementById("pkg-grid");
  const customVndInput = document.getElementById("custom-vnd");
  const customXuPreview = document.getElementById("custom-xu-preview");
  const qrPanel = document.getElementById("qr-panel");
  const qrStatus = document.getElementById("qr-status");
  const btnSimulatePaid = document.getElementById("btn-simulate-paid");
  const ledgerList = document.getElementById("ledger-list");

  function updateCustomXuPreview() {
    const vnd = Number(customVndInput.value) || 0;
    const { total, bonus } = xuFor(state.packages, vnd);
    const gift = firstGift(vnd);
    const extras = [bonus && `đã tặng ${fmtXu(bonus)}`, gift && `quà lần đầu ${fmtXu(gift)}`].filter(Boolean).join(", ");
    const next = nextTier(state.packages, vnd);
    customXuPreview.textContent = [
      `Nhận ngay ${fmtXu(total + gift)}${extras ? ` (${extras})` : ""}.`,
      next?.bonusXu && `Nạp ${next.vnd.toLocaleString("vi-VN")}đ thì được tặng ${fmtXu(next.bonusXu)}.`,
    ].filter(Boolean).join(" ");
    pkgGrid.querySelectorAll(".pkg").forEach((el) => el.classList.toggle("active", Number(el.dataset.vnd) === vnd));
  }

  function renderPackages() {
    pkgGrid.replaceChildren(...packageRows(state.packages, state.videoXu, (p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.addEventListener("click", () => pickPackage(p.vnd));
      return btn;
    }));
    updateCustomXuPreview();
  }

  function pickPackage(vnd) {
    customVndInput.value = String(vnd);
    updateCustomXuPreview();
    return createTopupQr(vnd);
  }

  /** Khách chọn gói ở trang chủ: đăng nhập xong là hiện mã chuyển khoản của gói đó. */
  function buyPackage(vnd) {
    if (!state.topupEnabled) return;
    if (!state.user) return openAuth("register", () => buyPackage(vnd));
    openWallet("topup");
    pickPackage(vnd);
  }

  async function openWallet(tabName = "topup") {
    if (!state.user) {
      openAuth("login");
      showToast("Đăng nhập để mở ví Xu.");
      return;
    }
    switchWalletTab(tabName);
    walletDialog.showModal();
    await refreshWalletHistory();
  }

  // ── Mời bạn nhận Xu ──
  const inviteInput = document.getElementById("invite-link");
  const inviteScoreEl = document.getElementById("invite-score");

  async function loadInvite() {
    notNew(); // người đi mời thì không còn là bạn mới của ai
    try {
      const mine = await api("/api/invite");
      inviteInput.value = inviteLink(location.origin, mine.code);
      inviteScoreEl.textContent = inviteScore(mine);
    } catch (err) {
      inviteScoreEl.textContent = err.message;
    }
    inviteScoreEl.hidden = false;
  }

  function openInvite() {
    document.getElementById("done-dialog").close();
    if (!state.user) {
      openAuth("register", openInvite);
      showToast("Tạo tài khoản để có link mời riêng.");
      return;
    }
    if (walletDialog.open) switchWalletTab("invite");
    else openWallet("invite");
    loadInvite();
  }
  for (const el of document.querySelectorAll("[data-invite]")) el.addEventListener("click", openInvite);

  async function copyInvite() {
    if (!inviteInput.value) return;
    try {
      await navigator.clipboard.writeText(inviteInput.value);
      inviteScoreEl.textContent = "Đã chép link. Dán vào nhóm chat hoặc phần giới thiệu TikTok của bạn.";
    } catch { // app chặn chép: bôi đen sẵn để khách tự chép
      inviteInput.focus();
      inviteInput.select();
      inviteScoreEl.textContent = "Ở đây không tự chép được. Bạn giữ vào link rồi chọn Sao chép.";
    }
    inviteScoreEl.hidden = false;
  }
  document.getElementById("btn-invite-copy").addEventListener("click", copyInvite);
  document.getElementById("btn-invite-share").addEventListener("click", async () => {
    if (!inviteInput.value) return;
    if (!isTouch || !navigator.share) return copyInvite();
    try {
      await navigator.share({ text: `Dán link TikTok là ra video lyric code, làm miễn phí luôn nè. Vào bằng link này có quà tới ${fmtXu(state.pricing.inviteFriendXu + state.pricing.inviteFriendTopupXu)}:`, url: inviteInput.value });
    } catch (err) {
      if (err.name !== "AbortError") copyInvite();
    }
  });

  // ── Nạp vì đang thiếu Xu cho một việc: nạp đủ thì đóng ví, làm tiếp việc đó, khách khỏi bấm lại từ đầu ──
  const topupGoal = document.getElementById("topup-goal");
  let afterTopup = null; // { needXu, run, drop }
  let balanceTimer = 0;

  /** Mở ví với số tiền vừa đủ phần Xu còn thiếu. `goal` là câu nối sau "Cần thêm 1.000 Xu", `deal` là giá một lần và tên việc, có thì báo luôn bằng tiền. */
  function askTopup(missingXu = 10000, { run = null, goal = "", deal = null, draft = null } = {}) {
    if (!state.topupEnabled) return showToast(`Bạn còn thiếu ${fmtXu(missingXu)}.`);
    const { minTopupVnd } = state.pricing;
    customVndInput.value = String(priceFor(missingXu, minTopupVnd));
    updateCustomXuPreview();
    topupGoal.textContent = [deal ? dealFor(missingXu, deal) : `Cần thêm ${fmtXu(missingXu)} ${goal}.`, run && "Nạp xong máy tự làm tiếp."].filter(Boolean).join(" ");
    afterTopup = run && { needXu: state.user.xu_balance + missingXu, run, drop: draft && keepDraft(draft) };
    openWallet("topup");
    topupGoal.hidden = !(goal || deal);
    if (afterTopup) watchBalance();
  }

  /** Trang bị đóng lúc khách đang chuyển khoản thì mở lại không còn ai canh mã cũ, nên nhìn thẳng số dư. */
  function watchBalance() {
    clearInterval(balanceTimer);
    balanceTimer = setInterval(async () => {
      if (!walletDialog.open || !afterTopup) return clearInterval(balanceTimer);
      if (document.hidden) return;
      const { user } = await api("/api/auth/me").catch(() => ({}));
      const gained = user?.xu_balance - state.user?.xu_balance;
      if (!(gained > 0) || !walletDialog.open) return;
      state.user = user;
      updateUserUI();
      showToast(`Nạp thành công +${fmtXu(gained)}`);
      toppedUp();
    }, 5000);
  }

  /** Cất bài lúc khách sang app ngân hàng, vì điện thoại hay đóng trang chạy ngầm. Trả về hàm bỏ bản cất. */
  function keepDraft(next) {
    const id = crypto.randomUUID();
    const saving = packDraft(id, next).then(saveDraft).catch((err) => console.warn("Chưa cất được bài:", err));
    return () => saving.then(() => takeDraft((d) => d.id === id)).catch(() => {});
  }

  function toppedUp() {
    if (!afterTopup || !(state.user?.xu_balance >= afterTopup.needXu)) return;
    const { run, drop } = afterTopup;
    afterTopup = null;
    drop?.();
    walletDialog.close();
    run();
  }
  walletDialog.addEventListener("close", () => {
    afterTopup?.drop?.();
    afterTopup = null;
    topupGoal.hidden = true;
  });

  function switchWalletTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const active = b.dataset.tab === tabName;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    document.getElementById("tab-topup").hidden = tabName !== "topup";
    document.getElementById("tab-invite").hidden = tabName !== "invite";
    document.getElementById("tab-history").hidden = tabName !== "history";
  }

  async function refreshWalletHistory() {
    if (!state.user) return;
    try {
      const data = await api("/api/wallet");
      state.user = data.user;
      updateUserUI();
      const esc = (s) => String(s || "").replace(/[&<>"']/g, (ch) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
      })[ch]);
      ledgerList.innerHTML = data.ledger.length
        ? data.ledger
            .map((item) => {
              const dt = new Date(item.created_at).toLocaleString("vi-VN");
              const sign = item.delta_xu >= 0 ? "+" : "";
              const cls = item.delta_xu >= 0 ? "plus" : "minus";
              return `
                <div class="ledger-item">
                  <div>
                    <div class="ledger-note">${esc(item.note)}</div>
                    <div class="ledger-time">${esc(dt)} · Còn ${esc(fmtXu(item.balance_after))}</div>
                  </div>
                  <div class="ledger-delta ${cls}">${sign}${item.delta_xu.toLocaleString("vi-VN")} Xu</div>
                </div>
              `;
            })
            .join("")
        : `<div class="ledger-empty">Chưa có giao dịch nào.</div>`;
    } catch {
      // ignore
    }
  }

  async function createTopupQr(amountVnd) {
    try {
      const res = await api("/api/topups", {
        method: "POST",
        body: JSON.stringify({ amountVnd }),
      });
      const o = { ...res.order, giftXu: firstGift(state.pricing.minTopupVnd) };
      state.activeOrder = o;
      qrPanel.hidden = false;
      qrPanel.scrollIntoView({ block: "nearest", behavior: "smooth" });

      const img = document.getElementById("vietqr-img");
      const fb = document.getElementById("qr-fallback");
      img.hidden = false;
      fb.hidden = true;
      img.onerror = () => {
        qrPhone.hidden = true;
        img.onerror = () => { img.hidden = true; fb.hidden = false; fb.textContent = o.transferCode; };
        img.src = o.qrSpareUrl;
      };
      img.src = o.qrUrl;
      qrPhone.hidden = !matchMedia("(pointer: coarse)").matches;
      qrFile = null;
      fetch(o.qrUrl).then((r) => r.blob()).then((blob) => {
        if (state.activeOrder === o && blob.type === "image/png") qrFile = new File([blob], `ma-qr-${o.transferCode}.png`, { type: "image/png" });
      }).catch((err) => console.warn("Chưa lấy được ảnh mã QR:", err));

      document.getElementById("qr-bank").textContent = o.bank.bankId;
      document.getElementById("qr-acc").textContent = o.bank.accountNo;
      document.getElementById("qr-name").textContent = o.bank.accountName;
      document.getElementById("qr-amount").textContent = `${o.expectedVnd.toLocaleString("vi-VN")}đ → ${fmtXu(o.expectedXu + firstGift(o.expectedVnd))}`;
      document.getElementById("qr-code").textContent = o.transferCode;
      qrStatus.className = "qr-status";
      qrStatus.textContent = "Đang chờ chuyển khoản (tự động duyệt 3–10 giây)";
      btnSimulatePaid.hidden = !state.sandboxMode;

      startPollingOrder(o.id);
    } catch (err) {
      showToast(err.message);
    }
  }

  // Khách nạp ngay trên điện thoại thì không tự quét màn hình mình được, phải lưu ảnh rồi mở bằng app ngân hàng.
  let qrFile = null; // tải sẵn, vì bảng chia sẻ chỉ mở được ngay trong cú chạm
  const qrPhone = document.getElementById("qr-phone");
  document.getElementById("btn-save-qr").addEventListener("click", () => {
    if (!qrFile) return showToast("Ảnh mã đang tải, bạn bấm lại sau một giây nhé.");
    if (!navigator.canShare?.({ files: [qrFile] })) return downloadVideo(qrFile, qrFile.name);
    navigator.share({ files: [qrFile] }).catch((err) => { if (err.name !== "AbortError") downloadVideo(qrFile, qrFile.name); });
  });

  /** Số Xu thật sự vào ví, gồm cả quà lần đầu. */
  function gainedXu(paid) {
    return paid.xu_credited + (paid.received_vnd >= state.pricing.minTopupVnd ? state.activeOrder.giftXu : 0);
  }

  function startPollingOrder(orderId) {
    clearInterval(state.pollTimer);
    state.pollTimer = setInterval(async () => {
      if (!walletDialog.open || !state.activeOrder) {
        clearInterval(state.pollTimer);
        return;
      }
      try {
        const res = await api(`/api/topups/${orderId}`);
        if (res.order?.status === "paid") {
          clearInterval(state.pollTimer);
          qrStatus.className = "qr-status paid";
          const gained = gainedXu(res.order);
          qrStatus.textContent = `Đã nhận ${res.order.received_vnd.toLocaleString("vi-VN")}đ · +${fmtXu(gained)}`;
          btnSimulatePaid.hidden = true;
          if (state.user) state.user.xu_balance = res.xuBalance;
          updateUserUI();
          refreshWalletHistory();
          showToast(`Nạp thành công +${fmtXu(gained)}`);
          toppedUp();
        }
      } catch {
        // ignore transient poll errors
      }
    }, 2000);
  }

  btnSimulatePaid.addEventListener("click", async () => {
    if (!state.activeOrder) return;
    try {
      const res = await api(`/api/topups/${state.activeOrder.id}/simulate-paid`, { method: "POST" });
      const gained = gainedXu(res.order);
      state.user.xu_balance = res.xuBalance;
      updateUserUI();
      qrStatus.className = "qr-status paid";
      qrStatus.textContent = `Đã cộng +${fmtXu(gained)} vào ví`;
      btnSimulatePaid.hidden = true;
      refreshWalletHistory();
      showToast(`Nạp thành công +${fmtXu(gained)}`);
      toppedUp();
    } catch (err) {
      showToast(err.message);
    }
  });

  // ── Accessible ARIA validation sync (Modern Web Guidance) ──
  function syncFieldAria(el) {
    if (!el.matches?.("input")) return;
    const inv = el.matches(":user-invalid");
    el.setAttribute("aria-invalid", inv ? "true" : "false");
    const errId = el.dataset.error;
    if (!errId) return;
    const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter((id) => id && id !== errId);
    if (inv) ids.push(errId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  }
  document.addEventListener("blur", (e) => syncFieldAria(e.target), true);
  document.addEventListener("input", (e) => { if (e.target.hasAttribute("aria-invalid")) syncFieldAria(e.target); });

  // ── Event Wiring ──
  for (const [value, { label }] of Object.entries(LANGUAGES)) codeLang.add(new Option(label, value));
  codeLang.value = "mix";
  paintTheme();
  const isSample = () => lyricsToCode(lyricsEditor.value, "none") === DEFAULT_LRC;
  const sungRows = () => state.rows.filter((row) => !row.frame && row.code);
  lyricsEditor.value = lyricsToCode(DEFAULT_LRC, "mix", state.title);
  syncLyricsFromEditor();

  lyricsEditor.addEventListener("input", () => {
    const wasCode = state.codeMode;
    syncLyricsFromEditor();
    if (state.codeMode && !wasCode) codeLang.value = "own";
  });
  let atFocus = "";
  lyricsEditor.addEventListener("focus", () => { atFocus = lyricsEditor.value; });
  // Gõ xong rồi bấm ra ngoài là lời thành code theo kiểu đang chọn. Chỉ chuyển cửa sổ để chép tiếp thì chưa.
  lyricsEditor.addEventListener("blur", () => {
    if (document.activeElement === lyricsEditor) return;
    if (!looks.coded) {
      if (state.codeMode) dressBox();
      if (lyricsEditor.value !== atFocus && sungRows().length && !state.rows.some((row) => row.timed)) showToast(`Đã nhận ${sungRows().length} câu. Bấm Khớp nhạc để canh giờ.`);
      return;
    }
    const code = finishCode(lyricsEditor.value, wantLang, state.title);
    if (code === lyricsEditor.value) return;
    const first = !state.codeMode;
    lyricsEditor.value = code;
    codeLang.value = wantLang;
    syncLyricsFromEditor();
    if (first && !state.rows.some((row) => row.timed)) showToast(`Đã viết ${sungRows().length} câu thành code. Bấm Khớp nhạc để canh giờ.`);
  });
  // Dán cả bài vào thì viết luôn thành code theo kiểu đang chọn, rồi chỉ bước tiếp theo.
  codeLang.addEventListener("change", () => { wantLang = codeLang.value; ownCode = null; });
  lyricsEditor.addEventListener("paste", () => {
    const whole = lyricsEditor.selectionEnd - lyricsEditor.selectionStart >= lyricsEditor.value.trimEnd().length;
    if (!whole) return;
    setTimeout(() => {
      if (!state.rows.length) return;
      if (state.codeMode) {
        codeLang.value = "own"; // dán đè code của mình lên code mẫu thì cũng là code của khách
        dressBox();
      } else if (boxLang() !== "none") {
        codeLang.value = wantLang;
        writeInLanguage();
      }
      const sung = sungRows();
      if (canMatch()) {
        pasted = JSON.stringify(ownLines());
        showToast(`Đã nhận ${sung.length} câu. AI đang nghe để khớp nhạc.`);
        return matchPasted();
      }
      atFocus = lyricsEditor.value; // đã báo ở đây rồi
      showToast(sung.some((row) => row.timed) ? `Đã nhận ${sung.length} câu có sẵn mốc giờ.` : `Đã nhận ${sung.length} câu. Bấm Khớp nhạc để canh giờ.`);
    });
  });
  let titleTyped = false; // khách tự đặt tên thì chọn bài ở Tìm lời không đè lên
  songTitleInput.addEventListener("input", (e) => { state.title = e.target.value; titleTyped = e.isTrusted; });
  songSubInput.addEventListener("input", (e) => { state.sub = e.target.value; });
  codeLang.addEventListener("change", writeInLanguage);

  const isTouch = matchMedia("(pointer: coarse)").matches;

  const panelHost = {
    timedBy,
    state,
    audio: audioEl,
    getText: () => lyricsEditor.value,
    setText(text) {
      lyricsEditor.value = text;
      if (state.tapMode) syncLyricsFromEditor();
      else dressBox();
    },
    rewrite: (text) => (codeLang.value === "own" ? text : lyricsToCode(text, boxLang(), state.title)),
    moveTo,
    play: startPlaying,
    pause: stopPlaying,
    buffer: () => audioBuffer,
    toast: showToast,
    settle,
  };
  const sync = createSync({ ...panelHost, canMatch, matchOwn, told, whyNot, ownPrice, canPay, buyOwn, finished: () => { if (ownLines().every((l) => l.start !== null)) matched(); }, wholeText: () => (own?.gone && inForm(own.after, false) === inForm(lyricsEditor.value, false) ? inForm(own.before, looks.coded) : lyricsEditor.value) });

  // ── Lời khách tự dán: AI nghe rồi canh giờ thay khách ──
  let own = null; // chữ trong ô soạn trước (`before`) và sau (`after`) khi AI canh giờ, và số câu AI đã bỏ (`gone`)
  let pasted = ""; // lời vừa dán vào, để biết khách dán lời trước rồi mới chọn nhạc
  let ownRun = null; // lần đang chạy, để màn Khớp nhạc mở giữa chừng thì chờ chung

  const ownLines = () => sungRows().map((row) => ({ start: row.timed ? row.sung : null, text: lyricOf(row.code) }));

  function isLong() {
    return audioBuffer?.duration > LONG_SECONDS;
  }

  /** AI có nghe bản nhạc đang mở không. Nhạc dài thì thôi: tốn nhiều mà nonstop trộn nhiều bài, nghe ra cũng không khớp. */
  function hears() {
    return state.listens && !isLong();
  }

  /** Nhạc của khách, lời thì chưa câu nào có giờ hoặc câu nào cũng có. Dở dang là khách đang tự làm, đừng đụng vào. */
  function canMatch() {
    const lines = ownLines();
    const timed = lines.filter((l) => l.start !== null).length;
    return Boolean(hears() && audioBuffer && audioEl.src !== demoObjectUrl) && lines.length > 1 && (!timed || timed === lines.length);
  }

  /** @returns {Promise<{ sung: number, left: number, gone: number, kept: boolean } | null | undefined>} null: AI không nghe ra lời này; undefined: khách đã đổi nhạc, sửa lời hoặc tự gõ trong lúc chờ */
  function matchOwn() {
    const buffer = audioBuffer;
    const lines = ownLines();
    const key = JSON.stringify(lines);
    if (ownRun?.buffer === buffer && ownRun.key === key) return ownRun.done;
    const run = async () => {
      const found = await finder.timeOwn(lines).catch((err) => console.warn(err));
      if (audioBuffer !== buffer || state.tapMode || JSON.stringify(ownLines()) !== key) return undefined;
      if (!found) {
        ownRun = null; // rớt mạng hay hết lượt thì lần sau hỏi lại; AI đã nghe được rồi thì không tốn thêm
        return null;
      }
      return applyOwn(found, lines);
    };
    ownRun = { buffer, key, done: run() };
    return ownRun.done;
  }

  /** Ghi giờ AI vừa canh vào ô soạn. */
  function applyOwn(found, lines) {
    const before = lyricsEditor.value;
    const written = codeLang.value === "own" || (holdsOwn(before) && ownCode.lang === "own");
    if (written || (found.lines.length === lines.length && found.lines.every((l, i) => l.line === i))) {
      // Chỉ ghi giờ vào từng dòng, chữ khách đã sửa còn nguyên. Code khách tự viết thì câu AI bỏ cũng để lại.
      const all = tapStart(before);
      const sung = all.filter((l) => !l.frame);
      for (const l of found.lines.toReversed()) sung[l.line].start = l.start;
      panelHost.setText(tapText(all));
    } else {
      useLyrics(toStamped(found.lines));
    }
    if (!found.kept) timedBy(found.lines.filter((l) => l.start !== null), true);
    const gone = written ? 0 : found.gone;
    own = { before, after: lyricsEditor.value, gone };
    const left = sungRows().filter((row) => !row.timed).length;
    return { sung: sungRows().length - left, left, gone, kept: found.kept };
  }

  function whyNot() {
    return finder.outOfFree() ? "AI đang hết lượt nghe thử." : "AI chưa khớp được bài này.";
  }

  // ── AI miễn phí không khớp được thì khách trả Xu để AI nghe bằng bản trả tiền ──
  /** Giá cho bản nhạc đang mở; 0 là không bán: chưa bật, chưa nạp Xu được, hoặc bản trả tiền nghe rồi mà vẫn không ra. */
  function ownPrice() {
    const xu = matchXu();
    return state.sellsOwn && !isLong() && finder.canHearMore() && (state.topupEnabled || state.user?.xu_balance >= xu) ? xu : 0;
  }

  function canPay(then) {
    if (!state.user) {
      openAuth("register", then);
      return false;
    }
    const missingXu = paidFor.has(audioBuffer) ? 0 : ownPrice() - state.user.xu_balance;
    if (missingXu > 0) askTopup(missingXu, { run: then, deal: { each: matchXu(), ...MATCH } });
    return missingXu <= 0;
  }

  /** Dấu của bản nhạc đang mở. */
  async function audioMark() {
    const link = tiktokLoaded?.url === audioEl.src && tiktokLoaded.track.id; // TikTok mỗi lần tải ra một file hơi khác
    return sha256(link || (await (await fetch(audioEl.src)).blob()));
  }

  /** Dấu của đúng bản nhạc và đúng lời này, để máy chủ nhớ là khách đã trả Xu rồi. */
  async function ownClip(lines) {
    return `own:${minutesOf(audioBuffer.duration)}:${await audioMark()}:${await sha256(JSON.stringify(lines.map((l) => l.text)))}`;
  }

  // ── Xem thử bản AI khớp thì thoải mái, lưu video mới trả Xu, một lần cho mỗi bản nhạc. Tự khớp thì miễn phí ──
  const matchXu = () => minutesOf(audioBuffer.duration) * (state.pricing.ownMinuteXu || 0);

  /** Ghi lại câu nào do AI canh giờ (`ai`), câu nào khách tự canh. */
  function timedBy(lines, ai) {
    if (!audioBuffer) return;
    if (!aiTimed.has(audioBuffer)) aiTimed.set(audioBuffer, new Set());
    const kept = aiTimed.get(audioBuffer);
    for (const { text } of lines) kept[ai ? "add" : "delete"](letters(text));
    paintAi();
    if (ai) askPaid();
  }

  /** Số Xu để lưu bài đang mở với lời do AI khớp. 0: khách tự canh quá nửa, trả rồi, hoặc chưa nạp Xu được. */
  function lyricsXu() {
    if (state.adminOnly) return 0;
    const kept = aiTimed.get(audioBuffer);
    if (!kept?.size || paidFor.has(audioBuffer)) return 0;
    const xu = matchXu();
    return madeByAi(ownLines(), kept) && (state.topupEnabled || state.user?.xu_balance >= xu) ? xu : 0;
  }

  /** Mẫu không lời thì có dùng lời AI khớp đâu mà tính tiền. */
  function aiXu() {
    return looks.bare ? 0 : lyricsXu();
  }

  function paintAi() {
    const xu = aiXu();
    document.getElementById("ai-pick").hidden = document.getElementById("pro-ai").hidden = !xu;
    document.getElementById("ai-keep-xu").textContent = fmtXu(xu);
    for (const el of document.querySelectorAll("[data-free]")) {
      el.textContent = xu ? fmtXu(xu) : "Miễn phí";
      el.classList.toggle("free", !xu);
    }
  }

  /** Hỏi máy chủ khách trả cho bản nhạc này chưa, mỗi bản nhạc một lần. */
  async function askPaid() {
    const buffer = audioBuffer;
    if (!state.user || !aiTimed.get(buffer)?.size || paidFor.has(buffer) || askedFor.get(buffer) === state.user.id) return;
    askedFor.set(buffer, state.user.id);
    const paid = await audioMark().then(isPaid).catch(() => askedFor.delete(buffer) && false);
    if (!paid) return;
    paidFor.add(buffer);
    paintAi();
  }

  /** Trả Xu để lưu bản AI khớp. Chưa đăng nhập hay thiếu Xu thì mở màn cần thiết, xong thì `again` chạy tiếp. */
  async function keepAi(again, draft) {
    const xu = aiXu();
    if (!xu) return true;
    if (!state.user) {
      openAuth("register", again);
      showToast("Tạo tài khoản để lưu bản AI khớp.");
      return false;
    }
    const topup = (missingXu) => askTopup(missingXu, { run: again, deal: { each: xu, ...MATCH }, draft });
    if (xu > state.user.xu_balance) {
      topup(xu - state.user.xu_balance);
      return false;
    }
    const buffer = audioBuffer;
    const lines = ownLines().map((l, line) => ({ line, ...l }));
    const timed = withWords(lines.filter((l) => l.start !== null));
    try {
      const { costXu, xuBalance } = await keepMatch({
        clip: await ownClip(lines), title: state.title, artist: state.sub, lines: lines.map((l) => (l.start === null ? l : timed.shift())),
      });
      paidFor.add(buffer);
      state.user.xu_balance = xuBalance;
      updateUserUI();
      paintAi();
      showToast(costXu ? `Trừ ${fmtXu(costXu)}. Bài này lưu lại bao nhiêu lần cũng không trừ nữa.` : "Bài này bạn đã trả Xu rồi, lần này không trừ nữa.");
      return true;
    } catch (err) {
      console.error(err);
      if (err.status === 401) openAuth("login", again);
      else if (err.status === 402) topup(err.details?.missingXu);
      else showToast(err.shown ? err.message : "Mạng bị ngắt giữa chừng. Bạn bấm lưu lại nhé, đã trả rồi thì không trừ lần nữa.");
      return false;
    }
  }

  document.getElementById("ai-own").addEventListener("click", () => {
    reelNext = reel.open; // đang ở màn lướt mẫu thì gõ nhịp xong quay lại đó
    saveDialog.close();
    closeReel();
    showTab("script");
    sync.tapAll();
  });

  /** Làm lần lượt: mở vé, AI nghe, khớp được mới trừ Xu. Khách đổi nhạc, sửa lời trong lúc chờ thì không trừ. */
  async function runOwnJob() {
    const buffer = audioBuffer;
    const lines = ownLines();
    const key = JSON.stringify(lines);
    const same = () => audioBuffer === buffer && !state.tapMode && JSON.stringify(ownLines()) === key;
    const timedOf = (list) => list.filter((l) => l.start !== null);
    const { job, saved } = await openJob(await ownClip(lines));
    if (saved) {
      paidFor.add(buffer);
      const timed = await placeKept(timedOf(saved.lines));
      const placed = saved.lines.map((l) => ({ line: l.line, text: lines[l.line].text, start: l.start === null ? null : timed.shift().start }));
      if (!same()) return null;
      showToast("Bài này bạn đã trả Xu rồi, lần này không trừ nữa.");
      return applyOwn({ lines: placed, gone: lines.length - placed.length, kept: false }, lines);
    }
    const { heard, found } = await finder.timeOwnAgain(lines, job);
    if (!same()) return null;
    if (!found) {
      showToast(heard ? "AI nghe kỹ mà chưa khớp được lời này. Xu chưa bị trừ." : "AI đang bận. Xu chưa bị trừ. Bạn thử lại sau nhé.");
      return null;
    }
    const timed = withWords(timedOf(found.lines));
    const { costXu, xuBalance } = await settleJob(job, { lines: found.lines.map((l) => (l.start === null ? l : timed.shift())) });
    const paid = paidFor.has(buffer); // trả cho bản nhạc này từ trước, lần này chỉ đổi lời
    if (costXu) paidFor.add(buffer);
    state.user.xu_balance = xuBalance;
    updateUserUI();
    if (!same()) {
      if (costXu) showToast(`Đã trừ ${fmtXu(costXu)}. Bấm Khớp nhạc để AI khớp lại với lời mới, không trừ thêm.`);
      return null;
    }
    const got = applyOwn(found, lines);
    showToast(`${counted(got)} ${costXu ? `Trừ ${fmtXu(costXu)}.` : paid ? "Bài này trả rồi nên không trừ nữa." : "Chưa được nửa bài nên không trừ Xu."}`);
    return got;
  }

  function buyOwn() {
    return runOwnJob().catch((err) => {
      console.error(err);
      if (err.status === 401) openAuth("login");
      else if (err.status === 402) askTopup(err.details?.missingXu, { goal: "để AI khớp giúp" });
      else showToast(err.shown ? err.message : "Mạng bị ngắt giữa chừng. Bạn thử lại nhé, đã trả rồi thì không trừ lần nữa.");
      return null;
    });
  }

  /** Nói giá ngay lúc AI vừa khớp xong, đừng để tới lúc lưu khách mới biết. */
  function tryFirst() {
    const xu = lyricsXu();
    return xu ? `Xem thử thoải mái, lưu mới tính ${fmtXu(xu)}.` : "";
  }

  function counted({ sung, left, gone }) {
    const parts = [`AI khớp được ${sung} câu`, left && `còn ${left} câu nghe chưa rõ`, gone && `bỏ ${gone} câu không có trong đoạn nhạc`];
    return `${parts.filter(Boolean).join(", ")}.`;
  }

  function told(got) {
    return `${counted(got)} ${got.left ? "Bạn gõ nốt nhé." : "Nghe thử, câu nào lệch thì chạm để chỉnh."}`;
  }

  /** Vừa dán lời hoặc vừa chọn nhạc: AI canh giờ ở phía sau, xong mới báo. */
  async function matchPasted() {
    const timed = ownLines().every((l) => l.start !== null);
    const got = await matchOwn();
    if (got === undefined || document.body.classList.contains("is-syncing")) return;
    if (!got) return timed || showToast(`${whyNot()} Bấm Khớp nhạc để ${ownPrice() ? "tự gõ nhịp, hoặc nhờ AI mạnh hơn" : "chạm theo từng câu"}.`);
    if (got.left) return showToast(`${counted(got)} Bấm Khớp nhạc để gõ nốt.`);
    showToast(got.kept ? `Lời khớp nhạc rồi, ${got.sung} câu.` : `${counted(got)} ${tryFirst() || (reelNext ? "Câu nào lệch thì bấm Chỉnh thêm." : "Phát nghe thử nhé.")}`);
    matched();
  }

  /** Lời kèm mốc đưa vào ô soạn, viết theo mẫu code đang chọn. */
  function useLyrics(stamped) {
    lyricsEditor.value = lyricsToCode(stamped, boxLang(), state.title);
    codeLang.value = wantLang;
    syncLyricsFromEditor();
  }

  function nameSong(title, sub) {
    songTitleInput.value = state.title = title.toUpperCase();
    songSubInput.value = state.sub = sub.toUpperCase();
  }

  function matched() {
    if (!reelNext) return;
    reelNext = false;
    openReel();
  }

  const finder = createFinder({
    ...panelHost,
    canHear: hears,
    heard: (buffer, syllables) => heardOn.set(buffer, syllables),
    voiceReady: () => voiceOf(audioBuffer),
    settle,
    useLyrics,
    chosen(song) {
      const { title, sub } = state;
      const loaded = tiktokLoaded?.url === audioEl.src ? tiktokLoaded : null;
      const before = loaded?.song;
      if (!titleTyped) nameSong(song.title, song.artist);
      if (loaded) loaded.song = song;
      return () => {
        nameSong(title, sub);
        if (loaded) loaded.song = before;
      };
    },
    get toReel() { return reelNext; },
    matched,
    ownLyrics() {
      showToast(hears() ? "Dán lời vào đây, mỗi câu một dòng. AI tự khớp nhạc." : "Dán hoặc gõ lời, mỗi câu một dòng, rồi bấm Khớp nhạc.");
      if (!isTouch) lyricsEditor.focus();
    },
  });
  document.getElementById("btn-find").addEventListener("click", () => {
    const isSample = audioEl.src === demoObjectUrl;
    finder.open(tiktokLoaded?.url === audioEl.src ? tiktokLoaded.track : { names: isSample || !state.title.trim() ? [] : [state.title] });
  });

  function moveTo(t) {
    state.hasTouchedTimeline = true;
    state.currentTime = t;
    // Safari chưa cho phát thì chưa nạp nhạc; tua lúc đó hai lần là thẻ nhạc kẹt luôn, nên chỉ ghi nhớ lại.
    seekLater = audioEl.readyState > 1 ? null : t;
    if (seekLater === null) audioEl.currentTime = t;
    if (silentFrom) setSilent(true);
    updateTimeReadout();
  }

  function seekTo(t) {
    moveTo(t);
    sync.sought(t);
  }

  function startPlaying() {
    setPlayVisual(true);
    audioEl.play().then(() => {
      if (silentFrom || seekLater !== null) audioEl.currentTime = silentFrom ? state.currentTime : seekLater;
      seekLater = null;
      setSilent(false);
    }, (err) => {
      if (err.name === "AbortError") return; // vừa bấm dừng hoặc đổi bài, chỗ đó đã tự lo
      if (!reel.open || err.name !== "NotAllowedError") setPlayVisual(false);
      else if (state.playing && !silentFrom) setSilent(true);
    });
  }

  /** Gọi ngay trong cú chạm: Safari chỉ cho nhạc tự phát về sau nếu thẻ nhạc này đã từng phát lúc khách chạm. */
  function unlockSound() {
    if (!audioEl.src || state.playing) return;
    audioEl.muted = true;
    audioEl.play().catch(() => {}).then(() => {
      if (!state.playing) audioEl.pause();
      audioEl.muted = false;
    });
  }

  function stopPlaying() {
    audioEl.pause();
    setPlayVisual(false);
  }

  function togglePlay() {
    if (!audioEl.src || sync.toggled()) return;
    if (silentFrom) return startPlaying();
    state.hasTouchedTimeline = true;
    if (audioEl.paused) {
      if (state.currentTime < state.trimStart || state.currentTime >= state.trimEnd) moveTo(state.trimStart);
      startPlaying();
    } else {
      stopPlaying();
    }
  }

  btnPlay.addEventListener("click", togglePlay);
  audioEl.addEventListener("ended", () => {
    if (reel.open && state.playing) {
      moveTo(state.trimStart);
      startPlaying();
      return;
    }
    setPlayVisual(false);
    sync.ended();
  });

  document.querySelector(".wave-wrap").addEventListener("click", (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(frac * state.duration);
  });

  trimStartInput.addEventListener("input", () => {
    const v = Number(trimStartInput.value);
    state.trimStart = Math.min(v, state.trimEnd - 1);
    state.trimEnd = Math.min(state.trimEnd, state.trimStart + MOST_SECONDS);
    trimStartInput.value = String(state.trimStart);
    trimEndInput.value = String(state.trimEnd);
    seekTo(state.trimStart);
    updateTrimUI();
  });

  trimEndInput.addEventListener("input", () => {
    const v = Number(trimEndInput.value);
    // Thanh kéo nhảy từng nửa giây, nên kéo kịch bên phải là lấy tới đúng cuối bài.
    state.trimEnd = v > state.duration - 0.6 ? Math.floor(state.duration * 10) / 10 : Math.max(v, state.trimStart + 1);
    state.trimStart = Math.max(state.trimStart, state.trimEnd - MOST_SECONDS);
    trimStartInput.value = String(state.trimStart);
    trimEndInput.value = String(state.trimEnd);
    updateTrimUI();
  });

  btnDemo.addEventListener("click", () => {
    loadAudioUrl("assets/demo.mp3").then(() => {
      moveTo(0);
      startPlaying();
    });
  });

  audioInput.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = ""; // chọn lại đúng file đó vẫn nhận
    if (tiktokDialog.open && !tiktokJob) tiktokDialog.close();
    closePanels();
    titleTyped = false;
    if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
    audioObjectUrl = URL.createObjectURL(f);
    songTitleInput.value = f.name.replace(/\.[^.]+$/, "").toUpperCase();
    state.title = songTitleInput.value;
    if (state.sub === songSubInput.defaultValue) songSubInput.value = state.sub = ""; // phụ đề của bài mẫu
    // Lời mẫu không phải của bài này, bỏ đi để người dùng biết chỗ dán lời.
    if (isSample()) {
      lyricsEditor.value = "";
      syncLyricsFromEditor();
    }
    loadAudioUrl(audioObjectUrl).then((ok) => {
      if (ok && isLong() && !sungRows().length) return openLong();
      // Lời còn lại của bài trước thì đã có giờ rồi, đừng tốn lượt AI cho nó.
      if (ok && canMatch() && (ownLines()[0].start === null || JSON.stringify(ownLines()) === pasted)) matchPasted();
    });
  });

  // ── Dán link TikTok ──
  const tiktokDialog = document.getElementById("tiktok-dialog");
  const tiktokForm = document.getElementById("tiktok-form");
  const tiktokInput = document.getElementById("tiktok-link");
  const tiktokError = document.getElementById("tiktok-error");
  const tiktokFile = document.getElementById("tiktok-file");
  const tiktokRun = document.getElementById("tiktok-run");
  const tiktokSteps = [...document.querySelectorAll("#tiktok-steps li")];
  const tiktokOffer = document.getElementById("tiktok-offer");
  let tiktokJob = null;
  let offer = null; // bài lạ đang chờ khách chọn trả Xu hay tự tìm lời
  let bareNext = false; // khách chọn video không lời, lấy nhạc xong là mở

  /** @param {{ paid?: boolean }} options `paid`: đang chạy phần khách trả Xu thì đừng mời bỏ ngang */
  function tiktokStep(n, { paid = false } = {}) {
    tiktokRun.classList.toggle("bare", bareNext);
    document.getElementById("run-bare").hidden = paid || bareNext || n > 1;
    tiktokOffer.hidden = true;
    if (n === 0 && state.listens) tiktokSteps[1].textContent = tiktokSteps[1].dataset.ai;
    tiktokForm.hidden = n >= 0;
    tiktokRun.hidden = n < 0;
    tiktokSteps.forEach((li, i) => {
      li.className = i < n ? "done" : i === n ? "now" : "";
      if (i === n) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  function openTiktok(link = "") {
    if (state.exporting || tiktokJob) return;
    bareNext = false;
    tiktokInput.value = link;
    tiktokFail("");
    if (!tiktokDialog.open) tiktokDialog.showModal();
    if (!link) tiktokInput.focus();
  }

  /** Quay lại chỗ dán link, kèm lý do nếu có. */
  function tiktokFail(message, { byFile = false } = {}) {
    tiktokStep(-1);
    tiktokFile.hidden = !byFile;
    tiktokError.textContent = message;
    tiktokError.hidden = !message;
    document.getElementById("tiktok-report").hidden = !message;
    if (!state.aiLyrics) return;
    const { minTopupVnd } = state.pricing;
    const gift = state.topupEnabled ? firstGift(minTopupVnd) : 0;
    document.getElementById("tiktok-xu").textContent = state.user
      ? `Không ra lời thì không trừ. Bạn đang có ${fmtXu(state.user.xu_balance)}.`
      : `Không ra lời thì không trừ.${gift ? ` Lần nạp đầu được tặng thêm ${fmtXu(gift)}.` : ""}`;
  }

  let tiktokLoaded = null; // video vừa lấy, để đổi cách ra lời thì khỏi tải lại

  /** Lấy nhạc từ link vào Studio. */
  async function loadFromLink(link, signal) {
    if (tiktokLoaded?.link === link && audioBuffer && audioEl.src === tiktokLoaded.url) return tiktokLoaded;
    const { blob, track } = await fetchTiktok(link, signal);
    const url = URL.createObjectURL(track.cut && blob.type === "audio/mpeg" ? await dropMp3Length(blob) : blob);
    signal.throwIfAborted();
    closeReel();
    closePanels();
    titleTyped = false;
    if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
    audioObjectUrl = url;
    lyricsEditor.value = "";
    nameSong(track.title || "Nhạc TikTok", track.author || "");
    syncLyricsFromEditor();
    if (!(await loadAudioUrl(url))) throw Object.assign(new Error("Máy bạn không mở được tiếng của video này."), { shown: true });
    signal.throwIfAborted();
    return (tiktokLoaded = { link, url, track });
  }

  const printOf = (make = soundPrint) => make(audioBuffer.getChannelData(0), audioBuffer.sampleRate);

  /** Lời người khác đã khớp cho đúng bản nhạc này, dời theo chỗ video cắt nhạc. Không có thì trả danh sách rỗng. */
  async function sharedLyrics(loaded, signal) {
    const { sound } = loaded.track;
    if (!sound) return [];
    try {
      const mine = printOf();
      const read = async (id) => {
        const shared = await readSound(id, signal);
        const at = shared.lines && matchPrint(isFirstPrint(shared.print) ? printOf(firstPrint) : mine, shared.print);
        return at && { shared, at };
      };
      let found = await read(sound);
      if (!found) {
        // Cùng bản nhạc mà người khác đăng lại thì TikTok cấp mã khác, nên dò bằng tiếng.
        const same = await findPrint(mine, await soundPrints(signal), signal);
        found = same && (await read(same.sound));
      }
      if (!found) return [];
      const { shared, at } = found;
      const lines = shared.lines
        .map(({ t, ...line }) => ({ ...line, start: t + at.shift }))
        .filter(({ start }) => start > -0.3 && start < state.duration - 0.3)
        .map((line) => ({ ...line, start: Math.max(0, line.start) }));
      if (lines.length < 2) return [];
      const placed = await placeKept(lines);
      signal.throwIfAborted();
      loaded.shared = shared;
      if (shared.title) nameSong(shared.title, shared.artist);
      return placed;
    } catch (err) {
      if (signal.aborted) throw err;
      console.error(err);
      return []; // kho lời trục trặc thì vẫn còn cách tìm lời
    }
  }

  /** Câu hát kèm giờ trong ô soạn; trống nếu còn câu chưa khớp. */
  function timedLines() {
    const sung = sungRows();
    return sung.every((r) => r.timed) ? sung.map((r) => ({ t: r.sung, text: lyricOf(r.code) })) : [];
  }

  /** Thêm giờ từng chữ vào lời, để người lấy lời này về cũng khớp từng chữ. */
  function withWords(lines) {
    if (!music().voice) return lines;
    const gaps = wordGaps(parseLyrics(toStamped(lines), state.duration), music());
    return lines.map((line, i) => ({ ...line, w: gaps.get(i) }));
  }

  /** Khách xuất video xong thì lời coi như đúng: cất vào kho chung theo âm thanh TikTok. */
  async function shareLyrics() {
    const sound = tiktokLoaded?.url === audioEl.src && tiktokLoaded.track.sound;
    const lines = timedLines();
    if (!sound || lines.length < 2 || looks.bare || isLong()) return; // mẫu không lời thì khách đã xem lời đâu mà biết đúng
    const { shared, taken, song = shared } = tiktokLoaded;
    // Lấy lời từ kho mà không sửa gì thì gửi lại nguyên bản, để tính là thêm một người thấy đúng.
    // Bản có dấu tiếng kiểu đầu hoặc chưa có giờ từng chữ thì gửi bản mới, để người sau được khớp kỹ hơn.
    const same = shared && !isFirstPrint(shared.print) && shared.lines.some((l) => l.w) && taken === JSON.stringify(lines);
    const kept = () => withWords(lines.map(({ t, text }) => ({ start: t, text }))).map(({ start, ...line }) => ({ t: start, ...line }));
    await shareSound(sound, same ? shared : { title: song?.title, artist: song?.artist, lines: kept(), print: printOf() });
  }

  /** Lời kèm giờ do AI tìm. Đã trả Xu cho video này rồi thì lấy lại lời cũ. */
  async function aiLyrics({ url, track }, signal) {
    const saved = (await savedLyrics(track, signal))?.lines;
    if (saved) {
      showToast("Video này bạn đã trả Xu rồi, lần này không trừ nữa.");
      return saved;
    }
    const { aiLyricsXu } = state.pricing;
    const missingXu = aiLyricsXu - state.user.xu_balance;
    if (missingXu > 0) {
      throw Object.assign(new Error(`AI ra lời cần ${fmtXu(aiLyricsXu)}, bạn còn ${fmtXu(state.user.xu_balance)}.`), { shown: true, status: 402, details: { missingXu } });
    }
    const { lines, costXu, xuBalance } = await findLyrics({ buffer: audioBuffer, url, track, signal });
    state.user.xu_balance = xuBalance;
    updateUserUI();
    if (costXu) showToast(`AI đã ra ${lines.length} câu, trừ ${fmtXu(costXu)}.`);
    return lines;
  }

  /** Chép lời hiện trên hình theo vé, canh giờ theo những gì AI đã nghe. Không có lời thì null. */
  async function screenLyrics({ track }, filming, job, signal) {
    const film = await filming;
    signal.throwIfAborted();
    if (!film?.sheets.length) return null;
    tiktokSteps[1].textContent = "AI đang chép lời trên hình";
    const { title, artist, lines } = await readFilm(film, job, signal);
    const timed = timeScreen(lines, finder.heard(), { step: film.step, end: state.duration });
    if (!timed) return null;
    await voiceOf(audioBuffer);
    signal.throwIfAborted();
    const song = title ? { title, artist } : { title: track.title || "Nhạc TikTok", artist: track.author || "" };
    return { song, lines: settle(timed.lines), read: true };
  }

  // ── Bài lạ: phần AI trả tiền chỉ chạy khi khách đồng ý trả Xu ──
  const canOffer = () => state.reads && (state.topupEnabled || state.user?.xu_balance >= state.pricing.aiLyricsXu);

  function paintOffer(message = "") {
    const error = document.getElementById("offer-error");
    error.textContent = message;
    error.hidden = !message;
    const gift = state.topupEnabled ? firstGift(state.pricing.minTopupVnd) : 0;
    document.getElementById("offer-xu").textContent = [
      state.user && `Bạn đang có ${fmtXu(state.user.xu_balance)}.`,
      gift && `Lần nạp đầu được tặng thêm ${fmtXu(gift)}.`,
    ].filter(Boolean).join(" ");
  }

  function showOffer(loaded) {
    offer = { loaded, job: new AbortController() };
    // Hình chụp ngay trên máy, không tốn gì, nên chụp sẵn cho khách khỏi chờ.
    offer.film = filmSheets(loaded.url, state.duration, offer.job.signal).catch((err) => console.warn(err));
    tiktokForm.hidden = tiktokRun.hidden = true;
    paintOffer();
    tiktokOffer.hidden = false;
    document.getElementById("offer-buy").focus();
  }

  /** Bỏ qua AI trả tiền, mở màn tìm lời cho khách tự làm. */
  function findByHand() {
    offer?.job.abort();
    offer = null;
    tiktokDialog.close();
    showTab("script");
    reelNext = true;
    finder.open(tiktokLoaded.track);
  }

  /** Nghe lại rồi chép lời trên hình theo vé. Trả về lời máy chủ đã trừ Xu, hoặc null nếu không ra lời. */
  async function soldLyrics({ loaded, film }, signal) {
    const { track } = loaded;
    const { job, saved } = await openJob(track.id, signal);
    if (saved) return { ...saved, costXu: 0 };
    const missed = (err) => {
      if (signal.aborted) throw err;
      console.warn(err);
      offer.trouble = err; // cả hai đường cùng hỏng thì mới báo cho khách
    };
    const found = (await finder.solveAgain(track, job, signal).catch(missed)) ?? (await screenLyrics(loaded, film, job, signal).catch(missed));
    signal.throwIfAborted();
    if (!found) {
      if (offer.trouble?.shown) throw offer.trouble;
      return null;
    }
    const { song, lines, read } = found;
    const bought = await settleJob(job, { ...song, lines: withWords(lines), sound: track.sound, print: printOf() }, signal);
    return bought.lines.length ? { ...bought, read } : null;
  }

  async function buyLyrics() {
    if (!offer || tiktokJob) return;
    if (!state.user) return openAuth("register", buyLyrics);
    const missingXu = state.pricing.aiLyricsXu - state.user.xu_balance;
    if (missingXu > 0) return askTopup(missingXu, { run: buyLyrics, goal: "để AI ra lời bài này" });
    const { loaded, job } = offer;
    const { signal } = job;
    tiktokJob = job;
    offer.trouble = null;
    tiktokStep(1, { paid: true });
    tiktokSteps[1].textContent = "AI đang nghe kỹ lại";
    let sold;
    try {
      sold = await soldLyrics(offer, signal);
    } catch (err) {
      if (signal.aborted) return;
      console.error(err);
      tiktokRun.hidden = true;
      tiktokOffer.hidden = false;
      paintOffer(err.shown ? err.message : "Mạng bị ngắt giữa chừng. Xu chưa bị trừ, bạn thử lại nhé.");
      if (err.status === 401) openAuth("login", buyLyrics);
      if (err.status === 402) askTopup(err.details?.missingXu, { run: buyLyrics, goal: "để AI ra lời bài này" });
      return;
    } finally {
      if (tiktokJob === job) tiktokJob = null;
    }
    if (!sold) {
      showToast("AI chưa ra được lời bài này nên không trừ Xu.");
      return findByHand();
    }
    if (sold.costXu) {
      state.user.xu_balance = sold.xuBalance;
      updateUserUI();
    }
    await openSold(loaded, sold);
  }

  /** Mở video với lời khách đã trả Xu. */
  async function openSold(loaded, sold) {
    offer = null;
    paidFor.add(audioBuffer);
    loaded.song = { title: sold.title, artist: sold.artist };
    nameSong(sold.title || loaded.track.title || "Nhạc TikTok", sold.artist);
    tiktokStep(2, { paid: true });
    tiktokDialog.close();
    useLyrics(toStamped(await placeKept(sold.lines)));
    showToast(sold.costXu
      ? `AI ra ${sold.lines.length} câu, trừ ${fmtXu(sold.costXu)}. Chữ nào sai thì bấm Chỉnh thêm.`
      : "Video này bạn đã trả Xu rồi, lần này không trừ nữa.");
    await openReel();
  }
  document.getElementById("offer-buy").addEventListener("click", () => {
    unlockSound();
    buyLyrics();
  });
  document.getElementById("offer-own").addEventListener("click", findByHand);
  tiktokFile.addEventListener("click", () => audioInput.click());

  // ── Video không lời: chỉ cần nhạc, bỏ qua hết phần tìm lời ──
  function openBare(note = "") {
    tiktokJob?.abort(); // đang tìm lời dở thì thôi
    tiktokJob = null;
    bareNext = reelNext = false;
    tiktokDialog.close();
    closeReel();
    if (note) showToast(note);
    else if (!state.bgIds.length) showToast("Bấm nút ảnh ở góc dưới để cho ảnh của bạn vào video.");
    return openReel({ silent: true });
  }

  /** Nhạc dài thì ra thẳng video không lời, kèm một câu cho khách biết vì sao. */
  function openLong() {
    const full = tiktokLoaded?.url === audioEl.src ? tiktokLoaded.track.seconds : 0;
    openBare(full > state.duration + 5
      ? `Nhạc dài ${formatTime(full)}, mình lấy ${Math.round(state.duration / 60)} phút đầu và làm video không lời luôn.`
      : `Nhạc dài ${formatTime(state.duration)} nên mình làm video không lời luôn, khỏi chờ khớp lời.`);
  }

  function skipLyrics() {
    unlockSound();
    if (!tiktokForm.hidden) return makeFromLink(false, true);
    if (tiktokRun.hidden || tiktokSteps[0].className === "done") return openBare();
    bareNext = true; // nhạc còn đang tải
    tiktokStep(0);
  }
  for (const id of ["tiktok-bare", "run-bare", "offer-bare"]) document.getElementById(id).addEventListener("click", skipLyrics);
  document.getElementById("find-bare").addEventListener("click", () => {
    unlockSound();
    openBare();
  });

  async function makeFromLink(withAi, bare = false) {
    if (tiktokJob) return;
    const link = tiktokLink(tiktokInput.value);
    if (!link) {
      tiktokFail("Đây chưa phải link TikTok. Bạn mở video, bấm Chia sẻ rồi Sao chép liên kết.");
      tiktokInput.focus();
      return;
    }
    if (withAi && !state.user) return openAuth("register", () => makeFromLink(true));

    const job = new AbortController();
    const { signal } = job;
    tiktokJob = job;
    bareNext = bare;
    let lines = [];
    try {
      tiktokStep(0, { paid: withAi });
      await booted; // người mới dán link nhanh hơn máy chủ trả lời thì chưa biết có những cách tìm lời nào
      signal.throwIfAborted();
      const loaded = await loadFromLink(link, signal);
      if (isLong()) return openLong();
      if (bareNext) return openBare();
      if (withAi) {
        tiktokStep(1, { paid: true });
        lines = await aiLyrics(loaded, signal);
        await voiceOf(audioBuffer);
        lines = settle(lines);
        signal.throwIfAborted();
        tiktokStep(2, { paid: true });
        if (state.duration > MAX_SECONDS && !lines.some((l) => l.start > MAX_SECONDS)) {
          heardTo = MAX_SECONDS;
          state.trimEnd = MAX_SECONDS;
          trimEndInput.value = String(MAX_SECONDS);
          updateTrimUI();
        }
      } else {
        tiktokStep(1);
        lines = await sharedLyrics(loaded, signal);
        signal.throwIfAborted();
        if (!lines.length && state.user && state.reads) {
          const bought = await savedLyrics(loaded.track, signal).catch(() => null);
          signal.throwIfAborted();
          if (bought) return openSold(loaded, { ...bought, costXu: 0 });
        }
        if (!lines.length && hears()) {
          const found = await finder.solve(loaded.track, signal).catch((err) => {
            if (!signal.aborted) console.warn(err); // màn tìm lời sẽ hỏi lại
          });
          signal.throwIfAborted();
          if (found) {
            ({ lines } = found);
            nameSong(found.song.title, found.song.artist);
            loaded.song = found.song;
          } else if (canOffer()) return showOffer(loaded);
        }
        tiktokStep(2);
      }
    } catch (err) {
      if (signal.aborted) return;
      console.error(err);
      tiktokFail(err.shown ? err.message : "Mạng bị ngắt giữa chừng. Bạn thử lại nhé.", { byFile: err.status === 451 });
      if (err.status === 401) openAuth("login", () => makeFromLink(true));
      if (err.status === 402 && state.topupEnabled) askTopup(err.details?.missingXu, { run: () => makeFromLink(true), goal: "để AI ra lời bài này" });
      return;
    } finally {
      if (tiktokJob === job) tiktokJob = null;
    }

    tiktokDialog.close();
    if (!lines.length) {
      showTab("script");
      if (withAi) showToast("AI không nghe ra lời nên không trừ Xu.");
      reelNext = true;
      finder.open(tiktokLoaded.track);
      return;
    }
    useLyrics(toStamped(lines));
    if (withAi) paidFor.add(audioBuffer);
    timedBy(lines, !withAi && !tiktokLoaded.shared);
    if (!withAi) {
      if (tiktokLoaded.shared) tiktokLoaded.taken = JSON.stringify(timedLines());
      showToast(
        tiktokLoaded.shared ? `Âm thanh này có người khớp lời rồi, ${lines.length} câu.`
          : `AI khớp được ${lines.length} câu. ${tryFirst() || "Câu nào lệch thì bấm Chỉnh thêm."}`,
      );
    }
    await openReel();
  }

  document.getElementById("btn-tiktok").addEventListener("click", () => openTiktok());
  document.getElementById("tiktok-cancel").addEventListener("click", () => tiktokDialog.close());
  document.getElementById("tiktok-ai").addEventListener("click", () => {
    unlockSound();
    makeFromLink(true);
  });
  tiktokForm.addEventListener("submit", (e) => {
    e.preventDefault();
    unlockSound();
    makeFromLink(false);
  });
  // Dán xong một link là chạy luôn, khỏi bấm thêm. Có cách trả Xu để chọn thì chờ khách bấm.
  tiktokInput.addEventListener("paste", () => setTimeout(() => {
    if (!state.aiLyrics && tiktokLink(tiktokInput.value)) tiktokForm.requestSubmit();
  }));
  setupPaste(tiktokInput, { press: unlockSound, run: () => tiktokForm.requestSubmit(), tell: tiktokFail });
  tiktokDialog.addEventListener("close", () => {
    tiktokJob?.abort();
    offer?.job.abort();
    offer = null;
    if (!audioBuffer) loadAudioUrl("assets/demo.mp3");
  });
  let bootDone;
  const booted = new Promise((done) => { bootDone = done; });
  // ── Người mới vào: xem clip ba bước, dán link là chạy ──
  const SEEN = "lyriccode-da-xem-cach-lam";
  const guideDialog = document.getElementById("guide-dialog");
  const guide = playAlong(document.getElementById("guide-clip"), document.getElementById("guide-steps"));
  const guideLink = document.getElementById("guide-link");
  const guideError = document.getElementById("guide-error");
  const isNewcomer = () => {
    try { return !localStorage.getItem(SEEN) && !knowsSwipe(); } catch { return false; } // chế độ ẩn danh thì đừng hiện mãi
  };
  let demoReady = null; // nhạc mẫu đang tải phía sau bảng hướng dẫn
  function openGuide() {
    guideLink.value = "";
    guideError.hidden = true;
    document.getElementById("guide-demo").hidden = Boolean(audioEl.src) && audioEl.src !== demoObjectUrl; // khách đang làm bài của mình thì đừng đè nhạc mẫu lên
    if (state.playing) stopPlaying();
    guideDialog.showModal();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) guide.play(0);
  }
  guideDialog.addEventListener("close", () => {
    guide.pause();
    try { localStorage.setItem(SEEN, "1"); } catch { /* chế độ ẩn danh */ }
  });
  const guideForm = document.getElementById("guide-form");
  const NOT_LINK = "Đây chưa phải link TikTok. Bạn mở video, bấm Chia sẻ rồi Sao chép liên kết.";
  const guideWrong = (message) => {
    guideError.textContent = message;
    guideError.hidden = false;
  };
  guideForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const link = tiktokLink(guideLink.value);
    if (!link) {
      guideWrong(NOT_LINK);
      return guideLink.focus();
    }
    guideError.hidden = true;
    unlockSound();
    guideDialog.close();
    openTiktok(link);
    makeFromLink(false);
  });
  guideLink.addEventListener("paste", () => setTimeout(() => {
    if (tiktokLink(guideLink.value)) guideForm.requestSubmit();
  }));
  setupPaste(guideLink, { press: unlockSound, run: () => guideForm.requestSubmit(), tell: guideWrong });
  document.getElementById("guide-demo").addEventListener("click", async ({ currentTarget: btn }) => {
    unlockSound();
    btn.disabled = true;
    await demoReady;
    if (!audioBuffer) await loadAudioUrl("assets/demo.mp3"); // lần trước rớt mạng
    btn.disabled = false;
    if (!guideDialog.open) return; // chờ lâu nên khách đóng bảng hoặc dán link rồi
    guideDialog.close();
    openReel();
  });
  setupMenu(openGuide);
  const pal = setupFeedback({
    host: document.querySelector(".canvas-well"),
    context: () => ({ look: looks.name, theme: themeChips.find((chip) => chip.dataset.theme === state.theme)?.textContent.trim(), song: state.title, seconds: Math.round(state.duration || 0) }),
  });

  /** Chủ web thì có thêm lối vào hộp thư. */
  function paintInbox(count) {
    document.getElementById("menu-inbox").hidden = count === undefined;
    document.getElementById("menu-inbox-count").textContent = count ? `${count} tin chưa đọc` : "Không có tin mới";
  }

  // ── Gói quà tặng ──
  const fromHash = (text = "") => { try { return decodeURIComponent(text); } catch { return ""; } }; // địa chỉ bị cắt giữa chừng thì coi như không có link
  const askedPresent = location.hash.match(/^#qua(?:=(\w+))?(?:&link=(.+))?$/); // trang chủ gửi kèm dịp tặng hoặc link nhạc
  const wantsPresent = askedPresent && { look: askedPresent[1], link: tiktokLink(fromHash(askedPresent[2])) };
  /** Bài khách đang mở trong Studio, để gói luôn vào quà. Nhạc mẫu thì không tính. */
  const openSong = () => (audioBuffer && audioEl.src !== demoObjectUrl ? { name: state.title || "đang mở", open: () => fetch(audioEl.src).then((r) => r.blob()) } : null);
  let maker = null; // màn gói quà chỉ tải khi có người mở
  async function openMaker(wish) {
    maker ??= import("./present/maker.js").then(({ setupMaker }) => setupMaker({
      api, fmtXu,
      user: () => state.user,
      setXu(xu) { if (state.user) { state.user.xu_balance = xu; updateUserUI(); } },
      giftXu: () => state.pricing.giftXu,
      priceTag: (missingXu) => (state.topupEnabled ? `${priceFor(missingXu, state.pricing.minTopupVnd).toLocaleString("vi-VN")}đ` : fmtXu(state.pricing.giftXu)),
      signIn: (then) => openAuth("register", then),
      topup: (missingXu, then) => askTopup(missingXu, { run: then, deal: { each: state.pricing.giftXu, act: "gói được", unit: "món quà" } }),
      toast: showToast,
      toasts: toastRegion,
      quiet() { if (state.playing) stopPlaying(); closeReel(); closePanels(); },
      async decode(blob) {
        audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
        return audioCtx.decodeAudioData(await blob.arrayBuffer());
      },
      async fetchSong(link, signal, take = "sound") {
        const { blob, track } = await fetchTiktok(link, signal, { take });
        return { blob: track.cut && blob.type === "audio/mpeg" ? await dropMp3Length(blob) : blob, name: track.title || "Nhạc TikTok" };
      },
      current: openSong,
      film,
      deliver: deliverVideo,
    })).catch((err) => {
      maker = null;
      throw err;
    });
    try {
      await (await maker).open(wish);
    } catch (err) {
      console.error(err);
      showToast("Chưa mở được màn gói quà. Bạn kiểm tra mạng rồi bấm lại nhé.");
    }
  }
  for (const el of document.querySelectorAll("[data-present]")) el.addEventListener("click", () => openMaker());
  document.getElementById("guide-gift").addEventListener("click", () => {
    const link = tiktokLink(guideLink.value);
    if (guideLink.value.trim() && !link) return guideWrong(NOT_LINK);
    unlockSound();
    guideDialog.close();
    openMaker({ link });
  });
  document.getElementById("done-gift").addEventListener("click", () => {
    document.getElementById("done-dialog").close();
    openMaker({ current: true });
  });

  takeInvite(); // trước khi địa chỉ được dọn ở dưới
  // Trang chủ đưa link sang sau dấu #, nên link không nằm trong nhật ký máy chủ.
  const handedLink = tiktokLink(fromHash(location.hash.match(/^#tiktok=(.+)/)?.[1]));
  const handedVnd = Number(location.hash.match(/^#nap=(\d+)$/)?.[1] || 0);
  const wantedLook = location.hash.match(/^#mau=(\w+)$/)?.[1];
  const handedLook = [BASIC, ...(looks.works ? looks.styles.map((s) => s.id) : [])].find((id) => id === wantedLook);
  const wantsInvite = location.hash === "#moi";
  const handedHash = handedLink || handedVnd || wantedLook || wantsPresent || wantsInvite ? location.hash : "";
  if (handedHash) history.replaceState(null, "", location.pathname);

  const themeChips = [...document.querySelectorAll("#theme-grid .theme-chip")];
  const reelChips = themeChips.map((chip) => chip.cloneNode(true)); // màn lướt mẫu có dải màu riêng, đứng cạnh video
  document.getElementById("reel-colors").append(...reelChips);
  function pickTheme(name) {
    for (const chip of [...themeChips, ...reelChips]) {
      const on = chip.dataset.theme === name;
      chip.classList.toggle("active", on);
      chip.setAttribute("aria-pressed", String(on));
      if (on) document.getElementById("theme-name").textContent = chip.textContent;
    }
    state.theme = name;
    paintTheme();
  }
  document.getElementById("theme-grid").addEventListener("click", (e) => {
    const btn = e.target.closest(".theme-chip");
    if (!btn) return;
    pickTheme(btn.dataset.theme);
  });

  // ── Kho mẫu: ô nào cũng là một clip mẫu ngắn, cuộn tới mới tải và chạy ──
  const lookGrid = document.getElementById("look-grid");
  const lookFilter = document.getElementById("look-filter");
  const shopeeNote = document.getElementById("shopee-note");
  const shopeeTerms = shopeeNote.textContent;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lookKinds = [...(looks.works ? looks.styles : []), { id: BASIC, name: "Gõ code", tags: ["code"] }];

  const lookChips = lookKinds.map(({ id, name, tags }) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "look-chip";
    chip.dataset.look = id;
    chip.dataset.tags = tags.join(" ");
    const clip = document.createElement("video");
    Object.assign(clip, { muted: true, loop: true, playsInline: true, preload: "none", src: `assets/kho/${id}.mp4?v=4` });
    clip.dataset.poster = `assets/kho/${id}.jpg?v=4`;
    clip.setAttribute("aria-hidden", "true");
    chip.append(clip, name);
    return chip;
  });
  lookGrid.append(...lookChips);
  /** Lúc xuất thì cho các clip mẫu nghỉ: điện thoại chỉ có vài bộ nén và giải nén, hết chỗ là xuất hỏng. */
  const lookClips = showClips(lookChips.map((chip) => chip.firstChild), { ratio: 0.2 });
  let clipsResting = false;
  function restClips(rest) {
    clipsResting = rest;
    lookClips.rest(rest);
  }
  // Điện thoại: đang phát bài thì clip mẫu cũng nghỉ, để dành sức cho khung xem trước.
  const handheld = matchMedia("(pointer: coarse)").matches;
  restForPlay = (playing) => { if (handheld && !clipsResting) lookClips.rest(playing); };
  document.getElementById("look-count").textContent = lookChips.length;

  // ── Ba thẻ của bảng mẫu: mẫu, ảnh, và chỉnh thêm (chỉ mẫu Gõ code có) ──
  const lookPane = document.querySelector(".pane-look");
  const sideKeys = [...lookPane.querySelectorAll("[data-side]")];
  function showSide(name) {
    lookPane.dataset.open = name;
    for (const key of sideKeys) key.setAttribute("aria-pressed", String(key.dataset.side === name));
  }
  for (const key of sideKeys) key.addEventListener("click", () => showSide(key.dataset.side));
  showSide("looks");

  /** Ảnh của khách vào mẫu đang chọn thế nào. */
  function photoSay() {
    const style = looks.styles.find((s) => s.id === looks.id);
    if (style?.noPhoto) return `Mẫu ${style.name} không hiện ảnh. Đổi mẫu khác là ảnh hiện lại.`;
    if (!style?.tags.includes("photo")) return "Mẫu này để ảnh làm nền phía sau.";
    return state.bgIds.length ? "" : "Mẫu này đổi ảnh theo nhịp. Chưa thêm ảnh thì video dùng cảnh vẽ sẵn.";
  }

  function markLook() {
    for (const chip of lookChips) chip.setAttribute("aria-pressed", String(chip.dataset.look === looks.id));
    document.querySelectorAll("[data-basic]").forEach((el) => { el.hidden = looks.fancy; });
    const say = photoSay();
    document.getElementById("bg-need").textContent = say;
    document.getElementById("bg-need").hidden = !say;
    paintAi();
    if (!state.shopee) return;
    document.getElementById("btn-export-shopee").hidden = looks.fancy;
    shopeeNote.hidden = false;
    shopeeNote.textContent = looks.fancy ? `Mẫu ${looks.name} xuất 1080p bằng Xu. Muốn 1080p miễn phí qua Shopee thì chọn mẫu Gõ code.` : shopeeTerms;
  }

  let worded = BASIC; // mẫu có lời chọn gần nhất, để quay lại từ mẫu không lời
  document.getElementById("btn-worded").addEventListener("click", () => pickLook(worded));

  async function pickLook(name) {
    const picking = looks.pick(name);
    dressBox();
    markLook();
    if (!looks.bare) worded = name;
    await picking;
  }

  lookGrid.addEventListener("click", (e) => {
    const chip = e.target.closest(".look-chip");
    if (!chip) return;
    pickLook(chip.dataset.look);
    // Hiệu ứng phải chạy theo nhạc mới thấy, nên chọn mẫu nào là phát luôn.
    if (audioBuffer && !state.playing && !document.body.classList.contains("is-syncing")) togglePlay();
  });
  lookFilter.addEventListener("click", (e) => {
    const pick = e.target.closest("[data-tag]");
    if (!pick) return;
    lookFilter.querySelectorAll("[data-tag]").forEach((b) => b.setAttribute("aria-pressed", String(b === pick)));
    for (const chip of lookChips) chip.hidden = Boolean(pick.dataset.tag) && !chip.dataset.tags.split(" ").includes(pick.dataset.tag);
    lookGrid.scrollTo({ top: 0, left: 0 });
  });
  pickLook(handedLook ?? (looks.works && !calm ? looks.styles[0].id : BASIC));
  if (handedLook) {
    showTab("look"); // điện thoại: mở sẵn hàng mẫu, có dải màu ngay dưới
    requestAnimationFrame(() => {
      const chip = lookChips.find((c) => c.dataset.look === handedLook);
      lookGrid.scrollTo({ top: chip.offsetTop - lookGrid.offsetTop - 60, left: chip.offsetLeft - lookGrid.offsetLeft - 60 });
    });
  }

  // ── Lướt mẫu: cùng khung xem trước, phóng ra cả màn hình, vuốt để đổi mẫu và màu ──
  const saveDialog = document.getElementById("save-dialog");
  const exportDock = document.querySelector(".export-dock");
  let reelNext = false; // khớp lời xong thì mở luôn màn lướt mẫu

  // Bài có lời mà gặp mẫu không lời thì nói trước, kẻo khách tưởng mất chữ.
  const nameOf = ({ name, tags }) => (tags.includes("bare") && sungRows().length ? `${name}, không lời` : name);

  /** Mượn màu của thẻ khác trong một lượt vẽ. */
  function asTheme(theme, run) {
    const now = state.theme;
    state.theme = theme;
    try {
      return run();
    } finally {
      state.theme = now;
    }
  }

  const reel = createReel({
    themes: themeChips.map((chip) => chip.dataset.theme),
    label: ({ look, theme }) => [nameOf(lookKinds.find((k) => k.id === look)), themeChips.find((c) => c.dataset.theme === theme).textContent],
    warm: ({ look, theme }) => asTheme(theme, () => looks.warm(look)),
    easy: () => looks.easy(),
    async use({ look, theme }) {
      pickTheme(theme);
      await pickLook(look);
    },
    draw: (ctx, { look, theme }) => asTheme(theme, () => looks.glimpse(ctx, look, currentRenderTime())),
    tap: togglePlay,
    progress: () => Math.min(1, Math.max(0, (state.currentTime - state.trimStart) / Math.max(1, state.trimEnd - state.trimStart))),
  });

  /** @param {{ keep?: boolean, silent?: boolean }} options `keep`: mở từ Studio hoặc đã chọn mẫu ở trang chủ thì thẻ đầu là mẫu đang chọn; `silent`: video không lời */
  async function openReel({ keep = Boolean(handedLook), silent = !sungRows().length } = {}) {
    if (reel.open || state.exporting || !audioBuffer) return;
    closePanels();
    if (state.playing) stopPlaying();
    const track = tiktokLoaded?.url === audioEl.src ? tiktokLoaded.track : null;
    const music = looks.music();
    const all = lengthOf("all");
    if (isPart(all) && all.end > 65) usePart(lengthOf("best")); // bài ngắn thì lấy cả bài, bài dài thì mở đoạn hay nhất trước
    else updateTrimUI();

    const words = [state.title, state.sub, track?.title, track?.caption, track?.music, ...(track?.names ?? [])].join(" ");
    let cards = looks.works
      ? dealCards(lookKinds, { mood: moodOf(music, state.duration, words), seed: track?.sound || state.title, words, silent })
      : themeChips.map((chip) => ({ look: BASIC, theme: chip.dataset.theme }));
    const first = keep && (looks.quiet || !silent) ? { look: looks.id, theme: state.theme } : calm && cards.find((c) => c.look === BASIC);
    if (first && looks.works) cards = [first, ...cards.filter((c) => c.look !== first.look)];

    document.body.classList.add("is-reel");
    looks.size(devicePixelRatio >= 1.5 ? 1280 : 960);
    moveTo(state.trimStart);
    await reel.start(cards, previewCanvas);
    if (reel.open && !state.playing) startPlaying();
  }

  function closeReel() {
    if (!reel.open) return;
    if (state.playing) stopPlaying();
    saveDialog.close();
    reel.stop();
    document.body.classList.remove("is-reel");
    looks.size(960);
  }

  document.getElementById("btn-reel").addEventListener("click", () => openReel({ keep: true }));
  document.getElementById("reel-link").addEventListener("click", () => {
    if (state.playing) stopPlaying();
    openTiktok();
  });
  document.getElementById("reel-edit").addEventListener("click", () => {
    closeReel();
    showTab("script");
  });
  document.getElementById("reel-colors").addEventListener("click", (e) => {
    const chip = e.target.closest(".theme-chip");
    if (chip) reel.paint(chip.dataset.theme);
  });
  document.getElementById("reel-photo").addEventListener("click", () => bgInput.click());
  soundKey.addEventListener("click", togglePlay);
  let playsOnReturn = false; // khách sang app khác giữa chừng thì quay lại là phát tiếp
  document.addEventListener("visibilitychange", () => {
    if (!reel.open || state.exporting) return;
    if (document.hidden) {
      playsOnReturn = state.playing;
      if (state.playing) stopPlaying();
    } else if (playsOnReturn && !saveDialog.open) startPlaying();
  });

  // Tấm Lưu mượn cả cụm nút xuất của Studio, nên giá, Shopee và điều khoản chỉ viết một nơi.
  document.getElementById("reel-save").addEventListener("click", () => {
    updateTrimUI();
    paintAi();
    saveDialog.querySelector(".dialog-inner").append(exportDock);
    saveDialog.showModal();
  });
  saveDialog.addEventListener("close", () => document.querySelector(".pane-look").append(exportDock));

  // ── Ảnh nền ──
  const bgGrid = document.getElementById("bg-grid");
  const bgInput = document.getElementById("bg-input");
  let backgrounds = [];
  const bitmaps = new Map(); // ảnh đang dùng đã mở sẵn, theo id
  // Điện thoại ít bộ nhớ thì mở ảnh nhỏ hơn.
  const bgWidth = matchMedia("(pointer: coarse)").matches ? 810 : 1080;

  const openPicture = (blob) => createImageBitmap(blob, { resizeWidth: bgWidth, resizeQuality: "high" }).catch(() => createImageBitmap(blob));

  /** Dùng đúng những ảnh này, theo đúng thứ tự này. */
  async function useBackgrounds(items) {
    const list = items.slice(0, MAX_IN_USE);
    state.bgIds = list.map((b) => b.id);
    markBackground();
    for (const item of list) {
      if (bitmaps.has(item.id)) continue;
      try {
        const opened = await openPicture(item.blob);
        if (bitmaps.has(item.id) || !state.bgIds.includes(item.id)) opened.close();
        else bitmaps.set(item.id, opened);
      } catch {
        state.bgIds = state.bgIds.filter((id) => id !== item.id);
        showToast("Có ảnh không mở được. Bạn thêm lại giúp mình nhé.");
      }
    }
    const old = state.bgImages;
    state.bgImages = state.bgIds.map((id) => bitmaps.get(id)).filter(Boolean);
    state.bgId = state.bgIds[0] ?? null;
    state.bgImage = state.bgImages[0] ?? null;
    for (const [id, image] of bitmaps) if (!state.bgIds.includes(id)) { bitmaps.delete(id); image.close(); }
    if (old.length !== state.bgImages.length || old.some((x, i) => x !== state.bgImages[i])) looks.stale();
    markBackground();
  }

  /** Chạm vào ảnh: chưa dùng thì thêm vào cuối, đang dùng thì bỏ ra. */
  function toggleBackground(id) {
    const on = state.bgIds.includes(id);
    if (!on && state.bgIds.length >= MAX_IN_USE) return showToast(`Một video dùng nhiều nhất ${MAX_IN_USE} ảnh. Bỏ bớt một ảnh rồi chọn ảnh này nhé.`);
    const ids = on ? state.bgIds.filter((x) => x !== id) : [...state.bgIds, id];
    useBackgrounds(ids.map((x) => backgrounds.find((b) => b.id === x)).filter(Boolean));
  }

  function markBackground() {
    bgGrid.querySelectorAll("[data-bg]").forEach((b) => {
      const at = state.bgIds.indexOf(b.dataset.bg);
      b.setAttribute("aria-pressed", String(b.dataset.bg ? at >= 0 : !state.bgIds.length));
      if (at >= 0) b.dataset.order = at + 1;
      else delete b.dataset.order;
    });
    const n = state.bgIds.length;
    document.getElementById("bg-count").textContent = n ? `Đang dùng ${n} ảnh` : backgrounds.length ? `${backgrounds.length} ảnh` : "";
    document.getElementById("photo-count").textContent = n || "";
    document.getElementById("bg-dim-row").hidden = !n;
    markLook();
  }

  function renderBackgrounds() {
    bgGrid.querySelectorAll(".bg-tile, .bg-none").forEach((el) => {
      const img = el.querySelector("img");
      if (img) URL.revokeObjectURL(img.src);
      el.remove();
    });
    if (backgrounds.length) {
      const none = document.createElement("button");
      none.type = "button";
      none.className = "bg-none";
      none.dataset.bg = "";
      none.textContent = "Không dùng ảnh";
      bgGrid.append(none);
    }
    for (const item of backgrounds) {
      const tile = document.createElement("div");
      tile.className = "bg-tile";
      const pick = document.createElement("button");
      pick.type = "button";
      pick.className = "bg-pick";
      pick.dataset.bg = item.id;
      const img = document.createElement("img");
      img.src = URL.createObjectURL(item.thumb);
      img.alt = item.name;
      pick.append(img);
      const del = document.createElement("button");
      del.type = "button";
      del.className = "bg-del";
      del.dataset.del = item.id;
      del.setAttribute("aria-label", `Bỏ ảnh ${item.name}`);
      del.textContent = "×";
      tile.append(pick, del);
      bgGrid.append(tile);
    }
    document.getElementById("bg-hint").hidden = backgrounds.length > 0;
    markBackground();
  }

  async function addBackgrounds(files) {
    const images = [...files].filter((f) => f.type.startsWith("image/"));
    if (!images.length) return;
    const now = Date.now();
    const added = [];
    let failed = 0;
    let unsaved = false;
    let full = false;
    const countEl = document.getElementById("bg-count");
    for (const [i, file] of images.entries()) {
      countEl.textContent = `Đang thêm ${i + 1}/${images.length}`;
      let item;
      try {
        item = await readBackground(file, now - i); // ảnh chọn trước đứng trước
      } catch {
        failed++;
        continue;
      }
      if (backgrounds.some((b) => b.id === item.id)) {
        added.push(item);
        continue;
      }
      if (backgrounds.length >= MAX_BACKGROUNDS) {
        full = true;
        break;
      }
      backgrounds.push(item);
      added.push(item);
      await saveBackground(item).catch(() => { unsaved = true; });
    }
    backgrounds.sort((a, b) => b.addedAt - a.addedAt);
    renderBackgrounds();
    // Vừa thêm là dùng luôn, nối tiếp các ảnh đang dùng.
    if (added.length) useBackgrounds([...new Set([...state.bgIds, ...added.map((b) => b.id)])].map((id) => backgrounds.find((b) => b.id === id)).filter(Boolean));
    const { noPhoto, name } = looks.styles.find((s) => s.id === looks.id) ?? {};
    if (full) showToast(`Kho chứa tối đa ${MAX_BACKGROUNDS} ảnh. Bỏ bớt ảnh cũ rồi thêm tiếp nhé.`);
    else if (failed) showToast(`${failed} ảnh không đọc được. Bạn đổi sang JPG, PNG hoặc WebP nhé.`);
    else if (unsaved) showToast("Trình duyệt không cho lưu ảnh, tải lại trang là phải thêm lại.");
    else if (noPhoto && added.length) showToast(`Đã thêm ảnh, nhưng mẫu ${name} không hiện ảnh. Đổi mẫu khác là thấy.`);
  }

  bgInput.addEventListener("change", () => {
    const files = [...bgInput.files];
    bgInput.value = "";
    addBackgrounds(files);
  });
  bgGrid.addEventListener("click", async (e) => {
    const del = e.target.closest("[data-del]");
    if (del) {
      backgrounds = backgrounds.filter((b) => b.id !== del.dataset.del);
      if (state.bgIds.includes(del.dataset.del)) toggleBackground(del.dataset.del);
      renderBackgrounds();
      await deleteBackground(del.dataset.del).catch(() => {});
      return;
    }
    const pick = e.target.closest("[data-bg]");
    if (pick?.dataset.bg) toggleBackground(pick.dataset.bg);
    else if (pick) useBackgrounds([]);
  });
  lookPane.addEventListener("dragover", (e) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    showSide("photos");
    lookPane.classList.add("dropping");
  });
  lookPane.addEventListener("dragleave", (e) => {
    if (!lookPane.contains(e.relatedTarget)) lookPane.classList.remove("dropping");
  });
  lookPane.addEventListener("drop", (e) => {
    lookPane.classList.remove("dropping");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    addBackgrounds(e.dataTransfer.files);
  });
  window.addEventListener("paste", (e) => {
    const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
    if (!files.length || e.clipboardData.getData("text/plain")) return;
    showSide("photos"); // dán ảnh ở đâu cũng mở thẻ Ảnh cho thấy ảnh đã vào
    e.preventDefault();
    addBackgrounds(files);
  });
  document.getElementById("opt-dim").addEventListener("input", (e) => {
    state.bgDim = Number(e.target.value) / 100;
    document.getElementById("val-dim").textContent = `${e.target.value}%`;
  });
  listBackgrounds().then((items) => {
    backgrounds = [...backgrounds, ...items.filter((i) => !backgrounds.some((b) => b.id === i.id))];
    renderBackgrounds();
  }).catch(() => {}); // chế độ ẩn danh có thể chặn IndexedDB: vẫn dùng được ảnh trong phiên này

  document.getElementById("opt-water").addEventListener("change", (e) => { state.water = e.target.checked; });
  document.getElementById("opt-sparkles").addEventListener("change", (e) => { state.sparkles = e.target.checked; });
  document.getElementById("opt-header").addEventListener("change", (e) => { state.header = e.target.checked; });
  document.getElementById("opt-gimbal").addEventListener("input", (e) => {
    state.gimbal = Number(e.target.value) / 100;
    document.getElementById("val-gimbal").textContent = `${e.target.value}%`;
  });
  document.getElementById("opt-glow").addEventListener("input", (e) => {
    state.glow = Number(e.target.value) / 100;
    document.getElementById("val-glow").textContent = `${e.target.value}%`;
  });
  document.getElementById("opt-speed").addEventListener("input", (e) => {
    state.speed = Number(e.target.value) / 100;
    const v = Number(e.target.value);
    document.getElementById("val-speed").textContent = v <= 55 ? "Nhanh" : v <= 75 ? "Vừa" : "Chậm";
  });
  document.getElementById("opt-cursor-speed")?.addEventListener("input", (e) => {
    const v = Number(e.target.value);
    state.cursorSpeed = v / 100;
    const tag = v <= 30 ? "Rất êm" : v <= 65 ? "Êm" : "Nhanh";
    document.getElementById("val-cursor-speed").textContent = `${v}% · ${tag}`;
  });

  // ── Custom Mixer 3D + Watermark + Filename + Export Options ──
  const optBgScene = document.getElementById("opt-bg-scene");
  const optLyricMode = document.getElementById("opt-lyric-mode");
  const optCamMode = document.getElementById("opt-cam-mode");
  const optParticles3d = document.getElementById("opt-particles3d");
  const optBloom = document.getElementById("opt-bloom");
  const optBeat = document.getElementById("opt-beat");
  const optWater = document.getElementById("opt-water");
  const optSparkles = document.getElementById("opt-sparkles");
  const presetGrid = document.getElementById("preset-grid");
  const optWatermark = document.getElementById("opt-watermark");
  const optWatermark1080 = document.getElementById("opt-watermark-1080");
  const optFilename = document.getElementById("opt-filename");
  const expRatio = document.getElementById("exp-ratio");
  const expRes = document.getElementById("exp-res");
  const expFps = document.getElementById("exp-fps");
  const expPreset = document.getElementById("exp-preset");
  const phoneStage = document.querySelector(".phone-stage");

  if (optBgScene && optLyricMode && optCamMode && presetGrid) {
    for (const o of BG_SCENES) optBgScene.add(new Option(o.label, o.id));
    for (const o of LYRIC_MODES) optLyricMode.add(new Option(o.label, o.id));
    for (const o of CAM_MODES) optCamMode.add(new Option(o.label, o.id));

    const syncMixerInputs = () => {
      optBgScene.value = state.bgScene;
      optLyricMode.value = state.lyricMode;
      optCamMode.value = state.camMode;
      optWater.checked = state.water;
      optSparkles.checked = state.sparkles;
      if (optParticles3d) optParticles3d.checked = state.particles3d;
      if (optBloom) optBloom.checked = state.bloom;
      if (optBeat) optBeat.checked = state.beatShake;
    };
    const applyMixPreset = (p) => {
      state.bgScene = p.bgScene;
      state.lyricMode = p.lyricMode;
      state.camMode = p.camMode;
      state.water = p.water;
      state.sparkles = p.sparkles;
      state.particles3d = p.particles3d;
      state.bloom = p.bloom;
      if (typeof p.beatShake === "boolean") state.beatShake = p.beatShake;
      syncMixerInputs();
    };
    for (const p of MIX_PRESETS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `preset-chip${p.id === "classic" ? " active" : ""}`;
      b.dataset.preset = p.id;
      b.textContent = p.label;
      presetGrid.append(b);
    }
    const rndBtn = document.createElement("button");
    rndBtn.type = "button";
    rndBtn.className = "preset-chip";
    rndBtn.dataset.preset = "random";
    rndBtn.textContent = "Trộn ngẫu nhiên 🎲";
    presetGrid.append(rndBtn);

    presetGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-preset]");
      if (!btn) return;
      presetGrid.querySelectorAll("[data-preset]").forEach((b) => b.classList.toggle("active", b === btn));
      if (btn.dataset.preset === "random") {
        const pick = (arr) => arr[Math.floor(Math.random() * arr.length)].id;
        applyMixPreset({
          bgScene: pick(BG_SCENES),
          lyricMode: pick(LYRIC_MODES),
          camMode: pick(CAM_MODES.filter((c) => c.id !== "room-90")),
          water: Math.random() > 0.35,
          sparkles: Math.random() > 0.35,
          particles3d: Math.random() > 0.25,
          bloom: Math.random() > 0.2,
        });
        return;
      }
      const found = MIX_PRESETS.find((p) => p.id === btn.dataset.preset);
      if (found) applyMixPreset(found);
    });
    const clearPresetMark = () => presetGrid.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("active"));
    optBgScene.addEventListener("change", () => { state.bgScene = optBgScene.value; clearPresetMark(); });
    optLyricMode.addEventListener("change", () => { state.lyricMode = optLyricMode.value; clearPresetMark(); });
    optCamMode.addEventListener("change", () => { state.camMode = optCamMode.value; clearPresetMark(); });
    optParticles3d?.addEventListener("change", () => { state.particles3d = optParticles3d.checked; clearPresetMark(); });
    optBloom?.addEventListener("change", () => { state.bloom = optBloom.checked; clearPresetMark(); });
    optBeat?.addEventListener("change", () => { state.beatShake = optBeat.checked; });
    syncMixerInputs();
  }

  optWatermark?.addEventListener("input", (e) => { state.watermarkText = e.target.value; looks.stale(); });
  optWatermark1080?.addEventListener("change", (e) => { state.watermarkOn1080 = e.target.checked; });
  optFilename?.addEventListener("input", (e) => { state.exportFilename = e.target.value; });

  function syncExportOptionUI() {
    if (!expRatio) return;
    state.exportRatio = expRatio.value;
    state.exportRes = expRes.value;
    state.exportFps = Number(expFps.value) || 30;
    const [q, f] = expPreset.value.split(":");
    state.exportQuality = q || "high";
    state.exportFormat = f || "mp4";
    phoneStage.dataset.ratio = state.exportRatio;
    if (state.exportRatio === "1:1") {
      previewCanvas.width = 720; previewCanvas.height = 720; looks.ratio(1);
    } else if (state.exportRatio === "16:9") {
      previewCanvas.width = 960; previewCanvas.height = 540; looks.ratio(16 / 9);
    } else {
      previewCanvas.width = 540; previewCanvas.height = 960; looks.ratio(9 / 16);
    }
    const label = document.getElementById("export-pro-label");
    if (label) label.textContent = `Xuất ${state.exportRes.toUpperCase()} · ${state.exportFps}fps · ${state.exportFormat.toUpperCase()}`;
  }
  for (const sel of [expRatio, expRes, expFps, expPreset]) sel?.addEventListener("change", syncExportOptionUI);
  syncExportOptionUI();

  // Trong TikTok, Zalo… trên Android thì mời sang Chrome trước, kẻo khách chờ xuất, có khi trả cả Xu, mà không lấy được video.
  const inApp = appOf(navigator.userAgent);
  const askChrome = inApp ? setupExit(inApp) : null;
  let stays = !inApp;
  /** @returns {Promise<boolean>} khách vẫn muốn xuất ở đây */
  async function staysHere() {
    if (stays || !canExport()) return stays;
    if (state.playing) stopPlaying();
    const link = tiktokLoaded && audioEl.src === tiktokLoaded.url ? tiktokLoaded.link : "";
    await askChrome({
      href: `${location.origin}/studio${inviteSearch()}#${link ? `tiktok=${encodeURIComponent(link)}` : `mau=${looks.fancy ? looks.id : BASIC}`}`,
      stay: "Vẫn xuất ở đây",
      note: link ? "Sang Chrome, web tự mở lại đúng link TikTok này." : "Sang Chrome, bạn chọn lại nhạc và lời giúp mình nhé.",
    });
    return (stays = true);
  }

  document.getElementById("btn-export-free").addEventListener("click", async () => {
    if (!(await staysHere())) return;
    exportVideo("720p");
  });
  btnExportPro.addEventListener("click", async () => { if (await staysHere()) exportVideo(state.exportRes || "1080p"); });
  document.getElementById("btn-admin-signout")?.addEventListener("click", async () => {
    await api("/api/admin/logout", { method: "POST" }).catch(() => {});
    location.href = "/admin?next=/studio";
  });

  async function keepForShopee() {
    if (await keepAi(keepForShopee, { resolution: "1080p", shopee: true })) showToast("Bấm 1080p qua Shopee lần nữa để xuất.");
  }

  // Nút này là link thật: bấm một lần vừa mở Shopee, vừa xuất. Câu báo trước nằm ngay dưới nút.
  let atShopee = false;
  document.getElementById("btn-export-shopee").addEventListener("click", async (e) => {
    if (atShopee || !canExport()) {
      e.preventDefault();
      return;
    }
    if (!stays) {
      e.preventDefault();
      if (await staysHere()) showToast("Bấm 1080p qua Shopee lần nữa để xuất.");
      return;
    }
    if (aiXu()) {
      e.preventDefault(); // trả Xu trước, kẻo sang Shopee về mới thấy bảng nạp
      return keepForShopee();
    }
    atShopee = true;
    if (state.playing) stopPlaying(); // Đừng để nhạc phát tiếp khi khách đang ở Shopee.
    showToast("Đang mở Shopee. Quay lại đây là video tự xuất.");
    const id = crypto.randomUUID();
    const saving = packDraft(id).then(saveDraft).then(() => true, () => false);
    await backFromShopee();
    atShopee = false;
    const saved = await Promise.race([saving, new Promise((r) => setTimeout(r, 3000, false))]);
    if (saved && !(await takeDraft((d) => d.id === id).catch(() => true))) {
      showToast("Video này đã được xuất ở thẻ kia rồi.");
      return;
    }
    resumeExport("1080p", { shopee: true });
  });

  /** Xuất tiếp sau khi khách đi đâu đó về: sang Shopee, đăng nhập, nạp Xu. */
  let toResume = null;
  async function resumeExport(resolution, options) {
    const config = await pickVideoConfig(...(resolution === "1080p" ? [1080, 1920] : [720, 1280]));
    // Trả Xu trước rồi mới mời bấm xuất, kẻo khách bấm xong lại thấy bảng nạp.
    const bare = resolution === "720p" || options.shopee;
    if (bare && (config || typeof MediaRecorder !== "undefined") && !(await keepAi(() => resumeExport(resolution, options), { resolution, ...options }))) return;
    // Không có WebCodecs thì phải phát nhạc để thu, mà trình duyệt chỉ cho phát tiếng sau một lần chạm.
    if (config) return exportVideo(resolution, options);
    toResume = () => exportVideo(resolution, options);
    document.getElementById("resume-dialog").showModal();
  }
  document.getElementById("btn-resume-export").addEventListener("click", () => {
    document.getElementById("resume-dialog").close();
    toResume?.();
  });

  // ── Cất bài lúc sang Shopee hay app ngân hàng, mở lại nếu trình duyệt quay về bằng một trang mới ──
  const DRAFT_INPUTS = ["song-title", "song-sub", "opt-water", "opt-sparkles", "opt-header", "opt-gimbal", "opt-glow", "opt-speed", "opt-dim"];
  const pack = async (blob) => ({ data: await blob.arrayBuffer(), type: blob.type });
  const unpack = ({ data, type }) => new Blob([data], { type });

  /** `next`: cách xuất khách đang chọn. */
  async function packDraft(id, next = { resolution: "1080p", shopee: true }) {
    const inputs = {};
    for (const key of DRAFT_INPUTS) {
      const el = document.getElementById(key);
      inputs[key] = el.type === "checkbox" ? el.checked : el.value;
    }
    const used = state.bgIds.map((id) => backgrounds.find((b) => b.id === id)).filter(Boolean);
    const draft = {
      id, next, ai: [...(aiTimed.get(audioBuffer) ?? [])], at: Date.now(), inputs, theme: state.theme, look: looks.id,
      lyrics: lyricsEditor.value, wantLang, codeLang: codeLang.value, ownCode,
      trimStart: state.trimStart, trimEnd: state.trimEnd, heard: heardOn.get(audioBuffer),
      track: tiktokLoaded?.url === audioEl.src ? tiktokLoaded.track : null,
    };
    const [audio, ...images] = await Promise.all([
      audioEl.src === demoObjectUrl ? null : fetch(audioEl.src).then((r) => r.blob()).then(pack),
      ...used.map((b) => pack(b.blob)),
    ]);
    return { ...draft, audio, pictures: used.map((b, i) => ({ id: b.id, image: images[i] })) };
  }

  async function restoreDraft(draft) {
    for (const [key, value] of Object.entries(draft.inputs)) {
      const el = document.getElementById(key);
      if (el.type === "checkbox") el.checked = value;
      else el.value = value;
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    }
    if (THEMES[draft.theme]) pickTheme(draft.theme);
    await pickLook(draft.look ?? BASIC);
    wantLang = draft.wantLang;
    codeLang.value = draft.codeLang;
    ownCode = draft.ownCode ?? null;
    lyricsEditor.value = draft.lyrics;
    dressBox();
    if (!(await loadAudioUrl(draft.audio ? URL.createObjectURL(unpack(draft.audio)) : "assets/demo.mp3"))) return false;
    if (draft.heard) heardOn.set(audioBuffer, draft.heard);
    if (draft.track) tiktokLoaded = { link: "", url: audioEl.src, track: draft.track };
    timedBy((draft.ai ?? []).map((text) => ({ text })), true);
    state.trimStart = draft.trimStart;
    state.trimEnd = Math.min(draft.trimEnd, state.duration);
    trimStartInput.value = String(state.trimStart);
    trimEndInput.value = String(state.trimEnd);
    updateTrimUI();
    if (draft.pictures) await useBackgrounds(draft.pictures.map(({ id, image }) => ({ id, blob: unpack(image) })));
    showTab("export");
    return true;
  }
  btnOpenAuth.addEventListener("click", () => {
    openAuth("login");
  });
  document.getElementById("btn-wallet").addEventListener("click", () => openWallet("topup"));
  document.getElementById("btn-open-legal").addEventListener("click", () => legalDialog.showModal());

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => document.getElementById(btn.dataset.close)?.close());
  });
  [authDialog, walletDialog, legalDialog, saveDialog, guideDialog].forEach((d) => {
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  });

  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.addEventListener("click", () => {
      switchWalletTab(b.dataset.tab);
      if (b.dataset.tab === "history") refreshWalletHistory();
      if (b.dataset.tab === "invite") loadInvite();
    });
  });

  customVndInput.addEventListener("input", updateCustomXuPreview);
  document.getElementById("btn-create-qr").addEventListener("click", () => {
    createTopupQr(Number(customVndInput.value));
  });

  document.querySelectorAll(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const txt = document.getElementById(btn.dataset.copy)?.textContent || "";
      navigator.clipboard?.writeText(txt);
      showToast(`Đã copy: ${txt}`);
    });
  });

  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]:not(.chat)")) return;
    // Thanh kéo và nút bật tắt không nhận chữ, nên phím T vẫn phải ăn khi vừa chỉnh chúng xong.
    const typing = e.target.matches("textarea, input:not([type=range], [type=checkbox])") && !e.target.readOnly;
    if (typing) return;
    if (sync.key(e) || reel.key(e)) return e.preventDefault();
    if (e.code === "Space" && !e.target.matches("[type=checkbox]")) {
      e.preventDefault();
      if (!e.repeat) togglePlay();
    }
  });

  // ── Bootstrap Server State + Demo Track ──
  async function init() {
    // Mở trang bình thường thì chỉ dọn bài cũ quá hạn. Quay lại hoặc bị tải lại thì mở tiếp bài đang chờ xuất.
    const fresh = performance.getEntriesByType("navigation")[0]?.type === "navigate";
    // Mời sang Chrome ngay từ đầu, lúc khách chưa làm gì nên chưa mất gì.
    const asked = inApp && fresh && askChrome({ href: location.origin + location.pathname + inviteSearch() + handedHash, stay: "Để sau" });
    if (fresh && !inApp && !handedLink && !handedVnd && !handedLook && !wantsPresent && !wantsInvite && isNewcomer()) openGuide(); // hiện ngay, đừng bắt người mới chờ mạng
    try {
      const [pData, meData] = await Promise.all([api("/api/pricing"), api("/api/auth/me")]);
      state.pricing = pData.pricing;
      state.packages = pData.packages;
      state.videoXu = pData.sample30sXu;
      state.sandboxMode = pData.sandboxMode;
      state.topupEnabled = pData.topupEnabled;
      state.aiLyrics = pData.aiLyrics;
      state.listens = pData.listens;
      state.reads = pData.reads;
      state.sellsOwn = pData.sellsOwn;
      state.adminOnly = Boolean(pData.adminOnly);
      if (typeof pData.watermarkText === "string") {
        state.watermarkText = pData.watermarkText;
        if (optWatermark) optWatermark.value = pData.watermarkText;
      }
      if (typeof pData.allowCustomWatermark === "boolean") {
        state.allowCustomWatermark = pData.allowCustomWatermark;
        if (optWatermark) optWatermark.disabled = !pData.allowCustomWatermark;
      }
      paintLyrics();
      if (pData.listens) for (const el of document.querySelectorAll("[data-ai]")) el.textContent = el.dataset.ai;
      for (const id of ["tiktok-ai", "tiktok-xu"]) document.getElementById(id).hidden = !pData.aiLyrics;
      document.querySelectorAll("[data-ai-xu]").forEach((el) => { el.textContent = fmtXu(state.pricing.aiLyricsXu); });
      document.querySelectorAll("[data-own-xu]").forEach((el) => { el.textContent = fmtXu(state.pricing.ownMinuteXu); });
      document.querySelectorAll("[data-gift-xu]").forEach((el) => { el.textContent = fmtXu(state.pricing.giftXu); });
      for (const el of document.querySelectorAll("[data-gift]")) el.hidden = !pData.gifts;
      paintPays(state.pricing);
      document.getElementById("topup-open").hidden = !pData.topupEnabled;
      document.getElementById("topup-closed").hidden = pData.topupEnabled;
      if (pData.shopeeUrl) {
        document.getElementById("btn-export-shopee").href = pData.shopeeUrl;
        document.getElementById("legal-shopee").hidden = false;
        state.shopee = true;
        markLook();
      }
      state.user = meData.user;
      paintInbox(meData.inbox);
      renderPackages();
      updateUserUI();
      updateTrimUI();
    } catch (err) {
      console.error("Bootstrap error:", err);
    }
    bootDone();
    requestAnimationFrame(tick);
    const isOld = (d) => Date.now() - d.at > DRAFT_MAX_AGE;
    const draft = await takeDraft((d) => !fresh || isOld(d)).catch(() => null);
    if (draft && !isOld(draft) && await restoreDraft(draft)) {
      resumeExport(draft.next?.resolution ?? "1080p", { shopee: draft.next?.shopee ?? true });
      return;
    }
    await asked;
    // Điện thoại đóng trang lúc khách đang gói quà, đi chuyển khoản rồi quay lại thì về đúng màn gói quà.
    if (wantsPresent || (!fresh && wrapping())) {
      demoReady = loadAudioUrl("assets/demo.mp3");
      return openMaker(wantsPresent ?? {});
    }
    if (!handedLink) {
      if (tiktokJob || audioEl.src) return; // khách đã dán link trong lúc chờ
      demoReady = loadAudioUrl("assets/demo.mp3");
      if (state.packages.some((p) => p.vnd === handedVnd)) return buyPackage(handedVnd);
      if (wantsInvite && state.pricing.inviteUseXu) return openInvite();
      if (handedLook) showToast(`Đang mở mẫu ${lookKinds.find((k) => k.id === handedLook)?.name ?? "bạn chọn"}. Chọn nhạc hoặc dán link là thành video của bạn.`);
      else if (isNewcomer() && !document.querySelector("dialog[open]")) openGuide();
      return;
    }
    openTiktok(handedLink); // khách đã bấm Làm video ở trang chủ rồi nên chạy luôn
    makeFromLink(false);
  }

  init();
})();
