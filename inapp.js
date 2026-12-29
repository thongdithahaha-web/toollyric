// Khách bấm link trong TikTok, Zalo… thì trang mở ngay trong app đó. Trình duyệt kiểu này trên Android không tải file về máy được, nên mời sang Chrome.

const APPS = [["TikTok", /musical_ly|trill_|BytedanceWebview|TikTok/], ["Zalo", /Zalo/], ["Facebook", /FBA[NV]|FB_IAB/], ["Instagram", /Instagram/], ["một app khác", /; wv\)/]];

/** Tên app đang chứa trang này, rỗng khi khách mở bằng trình duyệt thật hoặc không dùng Android. */
export function appOf(agent = "") {
  return /Android/.test(agent) ? APPS.find(([, sign]) => sign.test(agent))?.[0] ?? "" : "";
}

/** Link mở thẳng trang này trong Chrome. Android lấy dấu # cuối cùng làm ranh giới, nên phần sau # của trang vẫn còn nguyên. */
export function chromeLink(href) {
  const { protocol, host, pathname, search, hash } = new URL(href);
  return `intent://${host}${pathname}${search}${hash}#Intent;scheme=${protocol.slice(0, -1)};action=android.intent.action.VIEW;package=com.android.chrome;end`;
}

/**
 * Bảng mời sang Chrome.
 * @param {string} app tên app từ `appOf`
 * @returns {(options: { href: string, stay: string, note?: string }) => Promise<void>} xong khi khách chọn ở lại; `stay` là chữ của nút ở lại
 */
export function setupExit(app) {
  const at = (id) => document.getElementById(id);
  const dialog = at("chrome-dialog");
  const more = at("chrome-more");
  let link = "";
  at("chrome-app").textContent = app;
  at("btn-open-chrome").addEventListener("click", () => {
    // Có app chặn không cho sang Chrome mà chẳng báo gì, nên chỉ luôn đường thứ hai.
    setTimeout(() => { more.hidden = false; }, 1200);
  });
  at("btn-copy-chrome").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(link);
      more.textContent = "Đã chép link. Bạn mở Chrome rồi dán vào ô địa chỉ nhé.";
    } catch { // app chặn chép, hoặc máy cũ không có
      more.textContent = `App này không cho chép. Bạn mở Chrome rồi gõ: ${new URL(link).host}`;
    }
    more.hidden = false;
  });
  const hint = more.textContent;
  return ({ href, stay, note = "" }) => {
    link = href;
    at("btn-open-chrome").href = chromeLink(href);
    at("btn-stay-here").textContent = stay;
    at("chrome-note").textContent = note;
    at("chrome-note").hidden = !note;
    more.textContent = hint;
    more.hidden = true;
    dialog.showModal();
    return new Promise((resolve) => dialog.addEventListener("close", resolve, { once: true }));
  };
}
