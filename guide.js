// Menu, clip hướng dẫn và nút dán link, dùng chung cho trang chủ và Studio.
import { tiktokLink } from "./tiktok.js";

/** Giây bắt đầu từng bước trong assets/huong-dan.mp4. Quay lại clip thì sửa ở đây. */
export const STARTS = [1.5, 7.7, 16.5];

/** Đang ở bước thứ mấy; đoạn mở đầu tính là bước một. */
export const stepAt = (t) => Math.max(0, STARTS.findLastIndex((s) => t >= s));

/** Nút mở menu và các dòng trong menu. Dòng có `data-press` thì bấm hộ nút mang mã đó, dòng `data-guide` thì gọi `openGuide`. */
export function setupMenu(openGuide) {
  const menu = document.getElementById("menu-dialog");
  const key = document.getElementById("btn-menu");
  key.addEventListener("click", () => {
    menu.showModal();
    key.setAttribute("aria-expanded", "true");
  });
  menu.addEventListener("close", () => key.setAttribute("aria-expanded", "false"));
  menu.addEventListener("click", (e) => {
    const row = e.target.closest("a, button");
    if (e.target !== menu && !row) return;
    menu.close();
    if (row && "guide" in row.dataset) openGuide();
    if (row?.dataset.press) document.getElementById(row.dataset.press).click();
  });
}

/**
 * Nút dán nằm trong ô link: đọc chữ vừa chép, có link TikTok thì điền vào ô rồi chạy luôn.
 * Không có link thì chỉ nhắc, không đổ chữ lạ vào ô vì đó có thể là mật khẩu.
 * @param {{ press?: () => void, run: () => void, tell: (message: string) => void }} options `press` chạy ngay lúc bấm, trước khi chờ
 */
export function setupPaste(input, { press, run, tell }) {
  const btn = input.parentElement.querySelector(".paste-key");
  btn.addEventListener("click", async () => {
    press?.();
    btn.disabled = true;
    let text = null;
    try {
      text = await navigator.clipboard.readText();
    } catch { /* trình duyệt cũ, trình duyệt trong ứng dụng, hoặc khách không cho đọc */ }
    btn.disabled = false;
    if (!btn.offsetParent) return; // khách đóng bảng trong lúc máy hỏi
    if (text === null) {
      tell("Trình duyệt chưa cho đọc link đã chép. Bạn dán tay vào ô này.");
      input.focus();
      return;
    }
    const link = tiktokLink(text);
    if (!link) return tell("Bạn chưa chép link TikTok. Mở video, bấm Chia sẻ, chọn Sao chép liên kết rồi bấm nút dán lại.");
    input.value = link;
    run();
  });
}

/** Ba bước sáng lên theo clip, bấm bước nào thì clip nhảy tới bước đó. */
export function playAlong(clip, list) {
  const steps = [...list.children];
  let loading = null;
  let wanted = false;
  /** Máy chủ trả cả file chứ không cho tua giữa chừng, nên tải hết clip về máy rồi mới phát. */
  const load = () => (loading ??= fetch(clip.dataset.src)
    .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`clip ${res.status}`))))
    .then((blob) => new Promise((ready) => {
      clip.addEventListener("loadedmetadata", ready, { once: true });
      clip.src = URL.createObjectURL(blob);
    })));
  async function play(from) {
    wanted = true;
    try {
      await load();
      if (from !== undefined) clip.currentTime = from;
      if (wanted) await clip.play();
    } catch (err) {
      if (!clip.src) loading = null; // rớt mạng thì lần sau tải lại, trong lúc đó vẫn có ảnh bìa
      console.warn("Chưa phát được clip hướng dẫn:", err);
    }
  }
  function pause() {
    wanted = false;
    clip.pause();
  }
  const mark = () => {
    const now = stepAt(clip.currentTime);
    steps.forEach((li, i) => li.classList.toggle("now", i === now));
  };
  clip.addEventListener("timeupdate", mark);
  clip.addEventListener("click", () => (clip.paused ? play() : pause()));
  steps.forEach((li, i) => li.querySelector("button").addEventListener("click", () => play(STARTS[i])));
  mark();
  return { play, pause };
}
