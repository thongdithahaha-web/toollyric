// Diễn món quà trên một canvas, bám theo giờ của thẻ <audio>. Trang mở quà và chỗ xem thử dùng chung.

import { isWeak } from "../clips.js";

const MOST = 1.5e6; // số điểm ảnh nhiều nhất mỗi khung hình
export const SILENCE = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAAAA";

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ onEnd?: () => void, onMute?: () => void, mark?: string }} options `mark`: chữ mờ đóng lên bản xem thử
 */
export function createPlayer(canvas, { onEnd, onMute, mark = "" } = {}) {
  const ctx = canvas.getContext("2d");
  const audio = new Audio();
  audio.preload = "auto";
  let scene = null;
  let mode = "rest"; // rest: hộp chờ mở, play, hold: đứng ở một giây, end
  let at = 0; // giây đang diễn
  let until = 0; // hold: chạy tới giây này rồi dừng
  let peeked = "";
  let tick = 0;
  let last = 0;
  let clock = 0; // giờ trôi đều, cho những thứ luôn động đậy
  let sharp = isWeak() ? 0.7 : 1;
  let slow = 0;
  let url = "";

  function fitCanvas() {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const scale = Math.min(devicePixelRatio || 1, Math.sqrt(MOST / Math.max(1, w * h))) * sharp;
    const [W, H] = [Math.round(w * scale), Math.round(h * scale)];
    if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
  }

  function frame(now) {
    tick = requestAnimationFrame(frame);
    if (now - last < 10) return; // màn hình 120 lần mỗi giây thì hai lần mới vẽ một
    const gap = Math.min(0.1, (now - last) / 1000);
    last = now;
    clock += gap;
    if (!scene || !canvas.clientWidth) return;
    // Máy yếu thì vẽ thô hơn một chút cho hình vẫn mượt.
    slow = gap > 0.027 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 12 && sharp > 0.45) [sharp, slow] = [sharp * (gap > 0.055 ? 0.6 : 0.8), 0];
    if (mode === "play") {
      at += gap;
      if (!audio.paused && audio.src !== SILENCE && !audio.ended) {
        const off = audio.currentTime - at;
        at += Math.abs(off) > 0.15 ? off : off * 0.08; // giờ của audio nhảy cóc nên kéo về từ từ
      }
      if (at >= scene.total) {
        [mode, at] = ["end", scene.total];
        onEnd?.();
      }
    } else if (mode === "hold" && at < until) at = Math.min(until, at + gap);
    fitCanvas();
    scene.draw(ctx, canvas.width, canvas.height, mode === "rest" ? -1 : at, mode === "play" ? at : clock);
    if (mark && mode !== "rest") {
      const size = Math.max(11, canvas.width * 0.036);
      ctx.font = `800 ${size}px "M PLUS Rounded 1c", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      const wide = ctx.measureText(mark).width + size * 1.6;
      ctx.fillStyle = "rgb(20 8 29 / 0.55)";
      ctx.fillRect(canvas.width / 2 - wide / 2, canvas.height * 0.035, wide, size * 1.9);
      ctx.fillStyle = "#fff";
      ctx.fillText(mark, canvas.width / 2, canvas.height * 0.035 + size * 1.32);
    }
  }

  return {
    audio,
    get mode() { return mode; },
    get at() { return at; },
    show(next) {
      scene = next;
      if (mode === "end" || at > scene.total) at = scene.total;
      if (!tick) { last = performance.now(); tick = requestAnimationFrame(frame); }
    },
    /** @param {Blob} blob */
    hear(blob) {
      if (url) URL.revokeObjectURL(url);
      audio.src = url = URL.createObjectURL(blob);
      if (mode === "play") {
        audio.currentTime = at;
        audio.play().catch(() => onMute?.());
      }
    },
    /** Gọi ngay trong cú chạm khi nhạc chưa kịp xong: trình duyệt ghi nhận khách đã cho phép phát tiếng. */
    unlock() {
      if (url) return;
      audio.src = SILENCE;
      audio.play().catch(() => {});
    },
    play(from = 0) {
      [mode, at, peeked] = ["play", from, ""];
      if (!url) return;
      audio.currentTime = from;
      audio.play().catch(() => onMute?.());
    },
    pause() {
      if (mode !== "play") return;
      audio.pause();
      [mode, until] = ["hold", at];
    },
    rest() {
      audio.pause();
      [mode, at, peeked] = ["rest", 0, ""];
    },
    /** Nhảy tới một cảnh, không tiếng: chạy từ đầu cảnh tới giây đẹp nhất rồi đứng đó. */
    peek(kind, index = 0) {
      audio.pause();
      const name = `${kind} ${index}`;
      until = scene.spot(kind, index);
      if (peeked !== name || mode !== "hold") at = Math.max(0, (scene.acts.find((a) => a.kind === kind && (kind !== "photo" || a.index === index))?.from ?? until) + 0.25);
      else at = Math.min(at, until);
      [mode, peeked] = ["hold", name];
    },
    stop() {
      cancelAnimationFrame(tick);
      tick = 0;
      audio.pause();
    },
  };
}
