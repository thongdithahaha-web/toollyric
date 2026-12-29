// Dán link TikTok: lấy video, tách tiếng và hình ngay trên máy, gửi cho máy chủ nghe và đọc ra lời kèm giờ.

export const MAX_SECONDS = 60;
export const LONG_SECONDS = 302; // năm phút, chừa chút lẻ lúc giải nén; nhạc dài hơn thì không cho AI nghe, làm video không lời
export const MOST_SECONDS = 600; // video dài nhất máy chủ cho xuất
const FRAME_WIDTH = 640;
const MAX_FRAMES = 40;

/** Link TikTok đầu tiên trong đoạn chữ, hoặc null. Máy chủ vẫn kiểm lại. */
export function tiktokLink(text) {
  return String(text || "").match(/(?:https?:\/\/)?(?:[a-z]+\.)?tiktok\.com\/[^\s"'<>]+/i)?.[0] ?? null;
}

/** Các mốc chụp hình, cách đều nhau, nằm giữa mỗi khoảng. */
export function frameTimes(seconds) {
  const step = Math.max(1.2, seconds / MAX_FRAMES);
  const times = [];
  for (let t = step / 2; t < seconds && times.length < MAX_FRAMES; t += step) times.push(+t.toFixed(2));
  return times;
}

/** Lời kèm giờ thành chữ cho ô soạn. */
export function toStamped(lines) {
  return lines
    .map(({ text, start }) => {
      if (start === null) return text; // câu chưa có giờ
      const cs = Math.round(start * 100);
      const two = (n) => String(n).padStart(2, "0");
      return `[${two(Math.floor(cs / 6000))}:${two(Math.floor(cs / 100) % 60)}.${two(cs % 100)}] ${text}`;
    })
    .join("\n");
}

/** WAV 16 kHz một kênh, 16 bit: đủ cho máy nghe mà nhẹ. */
export function wavOf(samples, rate) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return new Blob([view], { type: "audio/wav" });
}

// Bộ lọc Butterworth bậc 8: bốn nấc nối nhau, độ nhọn tính bằng dB như Web Audio đòi.
const LOW_PASS = [0.51, 0.6, 0.9, 2.563].map((q) => 20 * Math.log10(q));

/**
 * Tiếng gửi cho AI nghe: một kênh, 16 kHz.
 * @param {number} [speed] nhỏ hơn 1 là khai tần số thấp đi, máy nghe thấy bản chậm hơn
 * @param {number} [from] lấy từ giây thứ mấy
 */
export async function voiceTrack(buffer, seconds, speed = 1, from = 0) {
  const rate = 16000;
  // Trình duyệt hạ tần số mà không lọc: tiếng chũm chọe trên 8 kHz gập xuống đè lên giọng hát, AI nghe không ra chữ nào.
  const full = new OfflineAudioContext(1, Math.ceil(seconds * buffer.sampleRate), buffer.sampleRate);
  const src = new AudioBufferSourceNode(full, { buffer });
  LOW_PASS.reduce((node, Q) => node.connect(new BiquadFilterNode(full, { type: "lowpass", frequency: 7000, Q })), src).connect(full.destination);
  src.start(0, from);
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
  const clean = new AudioBufferSourceNode(ctx, { buffer: await full.startRendering() });
  // Bớt tiếng bass của remix cho giọng nổi lên, có bài nhờ vậy mới nghe ra chữ.
  clean.connect(new IIRFilterNode(ctx, { feedforward: [1.22, -1.22], feedback: [1, -0.94] })).connect(ctx.destination);
  clean.start();
  return wavOf((await ctx.startRendering()).getChannelData(0), rate * speed);
}

function until(target, event, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error(`${event} timeout`)), ms);
    const ok = () => done();
    const bad = () => done(new Error("video error"));
    function done(err) {
      clearTimeout(timer);
      target.removeEventListener(event, ok);
      target.removeEventListener("error", bad);
      if (err) reject(err);
      else resolve();
    }
    target.addEventListener(event, ok);
    target.addEventListener("error", bad);
  });
}

const LIFT = Uint8ClampedArray.from({ length: 256 }, (_, v) => 255 * Math.max(0, (v / 255 - 0.5) * 1.4 + 0.62) ** 0.625);

/** Hình tối thì làm sáng lên: lời mờ trên nền tối máy hay đọc sót. Trả về false nếu hình đã đủ sáng. */
export function liftDark(pixels) {
  let sum = 0;
  for (let i = 0; i < pixels.length; i += 64) sum += pixels[i] + pixels[i + 1] + pixels[i + 2];
  if (sum / (Math.ceil(pixels.length / 64) * 3) > 80) return false;
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = LIFT[pixels[i]];
    pixels[i + 1] = LIFT[pixels[i + 1]];
    pixels[i + 2] = LIFT[pixels[i + 2]];
  }
  return true;
}

const STALLS = 3; // máy yếu hay khựng: tua kẹt chừng này mốc thì mới coi như không xem được hình

/** Mở video rồi dừng ở từng mốc cho `take(video, t)` chụp, mốc nào tua kẹt thì bỏ qua. Máy không mở được hình thì chụp được tới đâu hay tới đó. */
export async function walkFrames(url, timesOf, take, signal, patience = 4000) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const ready = until(video, "loadeddata", 2 * patience);
    video.src = url;
    video.load();
    await ready;
    if (!video.videoWidth) return;
    let stalls = 0;
    for (const t of timesOf(video)) {
      signal.throwIfAborted();
      const seeked = until(video, "seeked", patience);
      video.currentTime = t;
      try {
        await seeked;
      } catch (err) {
        if (video.error || ++stalls >= STALLS) throw err;
        continue;
      }
      await take(video, t);
    }
  } catch (err) {
    if (signal.aborted) throw err;
    console.warn("Không chụp được hình từ video:", err);
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

/** Từng khung hình riêng, chỉ dựa vào tiếng nếu máy không mở được hình. */
async function grabFrames(url, seconds, signal) {
  const frames = [];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const timesOf = (video) => {
    canvas.width = Math.min(FRAME_WIDTH, video.videoWidth);
    canvas.height = Math.round((canvas.width * video.videoHeight) / video.videoWidth);
    return frameTimes(Math.min(seconds, video.duration || seconds));
  };
  await walkFrames(url, timesOf, async (video, t) => {
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (liftDark(image.data)) ctx.putImageData(image, 0, 0);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.7));
    if (blob) frames.push({ t, blob });
  }, signal);
  return frames;
}

export async function failure(res, fallback) {
  const { error, details } = await res.json().catch(() => ({}));
  return Object.assign(new Error(error || fallback), { shown: true, status: res.status, details });
}

const TRIES = 3;
const CRAWL = 150_000; // trong một nhịp mà nhận chưa được chừng này byte là đang nghẽn

/** Tải một lượt. Quá `patience.open` mili giây chưa thấy trả lời, hoặc cả nhịp `patience.beat` mà nhận quá ít, thì bỏ và báo lỗi có `stuck`. */
async function download(link, take, signal, patience) {
  const job = new AbortController();
  const quit = () => job.abort(signal.reason);
  const giveUp = () => job.abort(Object.assign(new Error("TikTok đang chậm, video tải chưa xong. Bạn thử lại sau ít phút nhé."), { shown: true, stuck: true }));
  signal.throwIfAborted();
  signal.addEventListener("abort", quit);
  let timer = setTimeout(giveUp, patience.open);
  try {
    const res = await fetch("/api/import/tiktok", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ link, take }),
      signal: job.signal,
    });
    if (!res.ok) throw await failure(res, "Chưa lấy được video này. Bạn thử lại sau nhé.");
    const track = JSON.parse(decodeURIComponent(res.headers.get("x-track") || "%7B%7D"));
    clearTimeout(timer);
    let fresh = 0;
    timer = setInterval(() => {
      if (fresh < patience.crawl) giveUp();
      fresh = 0;
    }, patience.beat);
    const parts = [];
    const reader = res.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      parts.push(part.value);
      fresh += part.value.length;
    }
    return { blob: new Blob(parts, { type: res.headers.get("content-type") || "" }), track };
  } catch (err) {
    throw job.signal.aborted ? job.signal.reason : err;
  } finally {
    clearTimeout(timer);
    clearInterval(timer);
    signal.removeEventListener("abort", quit);
  }
}

/** Lấy video từ link. Kho của TikTok có lúc nghẽn giữa chừng mà hỏi lại thì được ngay, nên hai lượt đầu không chờ lâu; lượt cuối thì kiên nhẫn, phòng khi do mạng của khách.
 * `take`: "sound" là chỉ lấy tiếng của video, "song" là lấy nguyên bản nhạc nền. */
export async function fetchTiktok(link, signal, { take, beat = 3000 } = {}) {
  for (let turn = 1; ; turn++) {
    const last = turn === TRIES;
    try {
      return await download(link, take, signal, last ? { open: beat * 7, beat: beat * 5, crawl: 1 } : { open: beat * 4, beat, crawl: CRAWL });
    } catch (err) {
      if (last || !err.stuck) throw err;
      console.warn("Tải video bị nghẽn, lấy lại lượt", turn + 1);
    }
  }
}

/** File MP3 lấy có phần đầu mà vẫn ghi độ dài cả bài, có máy tin theo rồi chèn im lặng vào đuôi. Xoá chỗ ghi đó cho máy tự đếm. */
export async function dropMp3Length(blob) {
  const head = new Uint8Array(await blob.slice(0, 4096).arrayBuffer());
  const text = String.fromCharCode(...head);
  const at = Math.max(text.indexOf("Xing"), text.indexOf("Info"));
  if (at < 0) return blob;
  head.fill(0, at, at + 4);
  return new Blob([head, blob.slice(head.length)], { type: blob.type });
}

/** Lời người khác đã khớp cho âm thanh này: `{ title, artist, lines, print }`, lines là null nếu chưa ai khớp. */
export async function readSound(sound, signal) {
  const res = await fetch(`/api/sounds/${encodeURIComponent(sound)}`, { signal });
  if (!res.ok) throw await failure(res, "Chưa đọc được kho lời.");
  return res.json();
}

/** Dấu tiếng của các âm thanh đã có lời, để dò cùng bản nhạc mà TikTok cấp mã khác. */
export async function soundPrints(signal) {
  const res = await fetch("/api/sounds", { signal });
  if (!res.ok) throw await failure(res, "Chưa đọc được kho lời.");
  return (await res.json()).sounds;
}

/** Cất lời vừa khớp để người dán video dùng cùng âm thanh khỏi làm lại. */
export async function shareSound(sound, { title, artist, lines, print }) {
  const res = await fetch(`/api/sounds/${encodeURIComponent(sound)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, artist, lines, print }),
  });
  if (!res.ok) throw await failure(res, "Chưa cất được lời.");
}

/** Lời đã trả Xu cho video này, kèm tên bài, hoặc null. */
export async function savedLyrics(track, signal) {
  const res = await fetch(`/api/import/lyrics/${encodeURIComponent(track.id)}`, { signal });
  if (!res.ok) throw await failure(res, "Có lỗi xảy ra. Bạn thử lại nhé.");
  const saved = await res.json();
  return saved.lines ? saved : null;
}

/** Nhờ AI nghe và đọc ra lời. Máy chủ chỉ trừ Xu khi có lời. */
export async function findLyrics({ buffer, url, track, signal }) {
  const seconds = Math.min(MAX_SECONDS, buffer.duration);
  const [audio, frames] = await Promise.all([voiceTrack(buffer, seconds), grabFrames(url, seconds, signal)]);
  const form = new FormData();
  form.set("audio", audio, "audio.wav");
  form.set("clip", track.id);
  for (const key of ["caption", "music", "spotify"]) form.set(key, track[key] || "");
  for (const f of frames) form.append("frame", f.blob, `${f.t}.jpg`);
  const res = await fetch("/api/import/lyrics", { method: "POST", body: form, signal });
  if (!res.ok) throw await failure(res, "Chưa nghe ra lời. Bạn thử lại sau nhé.");
  return res.json();
}

async function ask(path, body, signal) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  if (!res.ok) throw await failure(res, "AI đang bận. Xu chưa bị trừ. Bạn thử lại sau nhé.");
  return res.json();
}

/** Mở vé dùng AI trả tiền cho video này: `{ job }`, hoặc `{ saved }` nếu khách đã trả Xu cho nó rồi. Chưa trừ Xu. */
export const openJob = (clip, signal) => ask("/api/ai-lyrics", { clip }, signal);

/** Khách đã trả Xu cho AI khớp bản nhạc này chưa. `audio` là dấu của bản nhạc. */
export async function isPaid(audio) {
  const res = await fetch(`/api/keep-match/${audio}`);
  return res.ok && (await res.json()).paid;
}

/** Giữ bản AI khớp để lưu video. Trả về `{ costXu, xuBalance }`; bản nhạc trả rồi thì `costXu` là 0. */
export const keepMatch = (match) => ask("/api/keep-match", match);

/** Ra lời rồi: máy chủ trừ Xu và cất lời vào kho. Trả về `{ lines, costXu, xuBalance }`. */
export const settleJob = (job, found, signal) => ask(`/api/ai-lyrics/${job}`, found, signal);
