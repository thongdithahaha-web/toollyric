// Không nhận ra bài thì chép lời hiện trên hình: chụp mỗi giây một khung, ghép thành vài tấm có đánh số cho AI đọc, rồi canh giờ từng câu theo tai nghe.

import { follow, spoken } from "./alike.js";
import { lineStarts } from "./hear.js";
import { failure, liftDark, walkFrames } from "./tiktok.js";

const WIDE = 2048; // bề ngang một tấm
const TALL = 2300;
const LABEL = 30; // dải đen ghi số dưới mỗi khung
const MAX_SHEETS = 6;
const MAX_FRAMES = 90;
const LONGEST = 180; // như phần nghe

/** Mỗi tấm mấy khung, khung to chừng nào, chụp ở những giây nào. */
export function sheetPlan(width, height, seconds) {
  const cols = width / height < 0.8 ? 5 : 4;
  const w = Math.floor(WIDE / cols);
  const h = Math.min(TALL - LABEL, Math.round((w * height) / width));
  const rows = Math.min(5, Math.floor(TALL / (h + LABEL)));
  const long = Math.min(seconds, LONGEST);
  const count = Math.max(1, Math.min(MAX_FRAMES, MAX_SHEETS * cols * rows, Math.floor(long)));
  const step = long / count;
  return { cols, rows, w, h, step, times: Array.from({ length: count }, (_, i) => +((i + 0.5) * step).toFixed(2)) };
}

/** Chụp cả video thành các tấm. Máy không mở được hình thì `sheets` rỗng. */
export async function filmSheets(url, seconds, signal) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const sheets = [];
  const times = [];
  let plan;
  const cut = async () => {
    const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.75));
    if (blob) sheets.push(blob);
  };
  const timesOf = (video) => {
    plan = sheetPlan(video.videoWidth, video.videoHeight, Math.min(seconds, video.duration || seconds));
    return plan.times;
  };
  await walkFrames(url, timesOf, async (video, t) => {
    const { cols, rows, w, h } = plan;
    const at = times.length % (cols * rows);
    if (!at) {
      if (times.length) await cut();
      const left = plan.times.length - times.length;
      canvas.width = cols * w;
      canvas.height = Math.min(rows, Math.ceil(left / cols)) * (h + LABEL); // đổi cỡ là tấm tự xóa đen
      ctx.font = `700 ${LABEL - 6}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
    }
    const [x, y] = [(at % cols) * w, Math.floor(at / cols) * (h + LABEL)];
    ctx.drawImage(video, x, y, w, h);
    const image = ctx.getImageData(x, y, w, h);
    if (liftDark(image.data)) ctx.putImageData(image, x, y);
    ctx.fillStyle = "#000";
    ctx.fillRect(x, y + h, w, LABEL);
    ctx.fillStyle = "#fff";
    ctx.fillText(String(times.push(t)), x + w / 2, y + h + LABEL / 2);
  }, signal);
  if (times.length) await cut();
  return { sheets, times, step: plan?.step ?? 1 };
}

/** Nhờ AI chép lời từ các tấm hình, theo vé `job`: tên bài ghi trên hình (nếu có) và từng câu kèm giây mà câu đó hiện ra. */
export async function readFilm({ sheets, times }, job, signal) {
  if (!sheets.length) return { title: "", artist: "", lines: [] };
  const form = new FormData();
  form.set("frames", String(times.length));
  for (const [i, sheet] of sheets.entries()) form.append("sheet", sheet, `${i + 1}.jpg`);
  const res = await fetch(`/api/read?job=${job}`, { method: "POST", body: form, signal });
  if (!res.ok) throw await failure(res, "AI chưa đọc được hình. Xu chưa bị trừ, bạn thử lại nhé.");
  const { title, artist, lines } = await res.json();
  return { title, artist, lines: lines.map(({ frame, text }) => ({ text, t: times[frame - 1] })) };
}

const HEARD = 0.5; // nghe ra được từ nửa câu mới lấy giờ theo tai
const ENOUGH = 20; // nghe được ít âm hơn chừng này thì không đủ cớ để nghi chữ trên hình
const SUNG = 0.25; // chữ trên hình ứng được với tiếng hát ít hơn chừng này phần thì không phải lời; đo trên video thật, đúng lời được từ 0,30, sai lời cao nhất 0,23
const GAP = 0.3; // hai câu cách nhau ít nhất chừng này giây
const TRUST = 0.15; // mỗi giây lệch với hình thì đáng ngờ thêm chừng này chữ
const FEW = 10; // cả video chỉ đọc được chừng này chữ thì thường là chữ trang trí

/** Mỗi câu có thể vang lên ở những lúc nào: dò quanh lúc nó hiện trên hình, và dò cả bài một lượt phòng khi AI đếm khung lệch. */
function guesses(lines, said, syllables, step) {
  const sung = said.flatMap((words, line) => words.map((word, i) => ({ word, line, i, size: words.length })));
  const look = (heard, among) => follow(heard.map((s) => s.word), among.map((s) => s.word)).parts
    .flatMap((part) => lineStarts(part.map(([h, s, like]) => ({ ...among[s], at: heard[h].at, like }))));
  const near = lines.flatMap((l, line) => {
    const until = Math.min(lines[line + 1]?.t ?? Infinity, l.t + 0.6 * said[line].length + 1) + 1;
    return look(syllables.filter((s) => s.at > l.t - step - 1 && s.at < until), sung.filter((w) => w.line === line));
  });
  return [...near, ...look(syllables, sung)].filter((g) => g.clear >= HEARD);
}

/** Chuỗi câu nghe rõ nhất mà câu sau vang lên sau câu trước. */
function inOrder(all) {
  const spots = all.sort((a, b) => a.at - b.at);
  const best = [];
  spots.forEach((g, i) => {
    let from = -1;
    for (let j = 0; j < i; j++) if (spots[j].line < g.line && spots[j].at < g.at - GAP && (from < 0 || best[j].sum > best[from].sum)) from = j;
    best.push({ from, sum: g.worth + (from < 0 ? 0 : best[from].sum) });
  });
  const chain = [];
  for (let i = best.reduce((top, b, j) => (b.sum > (best[top]?.sum ?? 0) ? j : top), -1); i >= 0; i = best[i].from) chain.unshift(spots[i]);
  return chain;
}

/** Mấy dòng hiện cùng một lúc thì rải ra theo số chữ. */
function spread(lines, said) {
  return lines.map(({ t }, i) => {
    const first = lines.findIndex((l) => l.t === t);
    const next = lines.find((l) => l.t > t)?.t ?? Infinity;
    const size = (from, to) => said.slice(from, to).flat().length;
    const together = size(first, lines.findLastIndex((l) => l.t === t) + 1);
    return t + (Math.min(0.35 * together, next - t) * size(first, i)) / together;
  });
}

/**
 * Canh giờ các câu đọc trên hình. Câu nào nghe ra thì theo tai, còn lại theo lúc chữ hiện, bù chỗ hình đi trước hoặc sau tiếng.
 * @param {{ t: number, text: string }[]} lines
 * @param {{ syllables: { word: string, at: number }[] }[]} ears các lần AI đã nghe
 * @param {{ step?: number, end?: number }} how `step`: hai khung cách nhau mấy giây
 * @returns {{ lines: { start: number, text: string }[], share: number } | null} `share`: mấy phần chữ nghe ra được; null là chữ này không phải lời
 */
export function timeScreen(lines, ears, { step = 1, end = Infinity } = {}) {
  const said = lines.map((l) => spoken(l.text));
  const total = said.flat().length;
  if (lines.length < 2 || total < FEW) return null;
  const shown = spread(lines, said);
  const spots = ears.flatMap(({ syllables }) => guesses(lines, said, syllables, step))
    .map((g) => ({ ...g, late: g.at - shown[g.line], worth: g.clear * said[g.line].length - TRUST * Math.abs(g.at - shown[g.line]) }))
    .filter((g) => g.worth > 0);
  const chain = inOrder(spots);
  const share = chain.reduce((s, g) => s + g.clear * said[g.line].length, 0) / total;
  const loud = ears.some(({ syllables }) => syllables.length >= ENOUGH);
  if (loud && share < SUNG) return null;

  // Chữ hiện ra đâu đó giữa hai khung, nên đầu bài coi như hình đi sau nửa bước. AI đếm khung lệch thì lệch dần, câu ở giữa hai câu nghe rõ lệch theo tỉ lệ.
  const marks = [{ t: 0, late: -step / 2 }, ...chain.map((g) => ({ t: shown[g.line], late: g.late }))];
  const lateAt = (t) => {
    const [a, b] = [marks.findLast((m) => m.t < t) ?? marks[0], marks.find((m) => m.t >= t)];
    return b ? a.late + ((b.late - a.late) * (t - a.t)) / (b.t - a.t || 1) : a.late;
  };
  let last = -Infinity;
  const timed = lines.map(({ text }, i) => {
    last = Math.max(0, last + GAP, shown[i] + lateAt(shown[i]));
    return { start: Math.round(last * 100) / 100, text };
  });
  return { lines: timed.filter((l) => l.start < end - GAP), share };
}
