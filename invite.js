// Mời bạn nhận Xu. Link mời là trang chủ kèm ?moi=<mã>. Máy được mời nhớ mã đó tới khi xuất xong video đầu tiên, luật thưởng nằm ở src/invites.mjs.

const KEY = "lyriccode-moi";
const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP_MS = 30 * DAY_MS;
const vn = (n) => n.toLocaleString("vi-VN");

/** Mã mời trong một địa chỉ, rỗng khi không có. */
export const codeIn = (search) => new URLSearchParams(search).get("moi")?.match(/^[A-HJ-NP-Z2-9]{7}$/)?.[0] ?? "";

export const inviteLink = (origin, code) => `${origin}/?moi=${code}`;

function kept() {
  try {
    const it = JSON.parse(localStorage.getItem(KEY));
    return it && (it.done || Date.now() - it.at < KEEP_MS) ? it : null;
  } catch { // trình duyệt chặn bộ nhớ, hoặc nội dung hỏng
    return null;
  }
}

function keep(it) {
  try {
    localStorage.setItem(KEY, JSON.stringify(it));
  } catch { /* chế độ ẩn danh của vài máy không cho ghi: link mời không được tính, web vẫn chạy */ }
}

/** Trang vừa mở từ link mời thì nhớ mã rồi dọn địa chỉ. Ai mời trước thì tính người đó. Trả về true khi vừa nhớ mã mới. */
export function takeInvite() {
  const code = codeIn(location.search);
  if (!code) return false;
  history.replaceState(null, "", location.pathname + location.hash);
  if (kept()) return false;
  keep({ code, device: crypto.randomUUID(), at: Date.now() });
  return Boolean(kept());
}

/** Mã mời và mã máy đang nhớ, để gửi kèm lúc tạo tài khoản. */
export function heldInvite() {
  const { code = "", device = "" } = kept() ?? {};
  return { invite: code, device };
}

/** Quà đang đợi người được mời tạo tài khoản, tính bằng Xu. */
export const waitingGift = () => kept()?.gift ?? 0;

/** Vừa tạo tài khoản: quà đã vào ví, đừng mời nhận nữa. */
export function giftTaken() {
  if (waitingGift()) keep({ ...kept(), gift: 0 });
}

/**
 * Quà nạp lần đầu dành riêng cho người vào từ link mời. Máy chủ và trang web dùng chung hàm này để số báo và số cộng luôn khớp.
 * @param {number | null | undefined} since lúc tạo tài khoản từ link mời, trống khi không phải khách được mời
 * @returns {{ xu: number, until: number } | null} null khi không có hoặc đã hết hạn
 */
export function friendDeal(since, { inviteFriendTopupXu: xu = 0, inviteFriendDays = 0, firstTopupBonusXu = 0 }, now = Date.now()) {
  const until = (since || 0) + inviteFriendDays * DAY_MS;
  return since && xu > firstTopupBonusXu && now < until ? { xu, until } : null;
}

/** Phần đuôi địa chỉ để mang mã sang trình duyệt khác. */
export function inviteSearch() {
  const it = kept();
  return it && !it.done ? `?moi=${it.code}` : "";
}

/** Máy này đã có người dùng rồi, nên từ giờ có bấm link mời cũng không tính là bạn mới. */
export function notNew() {
  if (!kept()) keep({ done: true });
}

/**
 * Xuất xong một video: nếu đây là video đầu tiên của người được mời thì báo máy chủ. Rớt mạng thì để lần xuất sau báo lại.
 * @param {boolean} hasAccount đang đăng nhập thì quà vào ví luôn, chưa thì để dành tới lúc tạo tài khoản
 * @returns {Promise<number>} quà vừa có được, tính bằng Xu
 */
export async function firstVideoDone(hasAccount) {
  const it = kept();
  if (!it) notNew();
  if (!it || it.done) return 0;
  const res = await fetch("/api/invite/done", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: it.code, device: it.device }),
  });
  if (!res.ok) return 0;
  const { giftXu = 0 } = await res.json();
  keep({ ...it, done: true, gift: hasAccount ? 0 : giftXu });
  return giftXu;
}

/** Câu dưới link: đã mời được bao nhiêu, còn được tính mấy bạn. */
export function inviteScore({ used, paid, earnedXu, lately, most }) {
  const left = Math.max(0, most - lately);
  const got = used + paid ? `Đã nhận ${vn(earnedXu)} Xu: ${[used && `${used} bạn làm video`, paid && `${paid} bạn nạp`].filter(Boolean).join(", ")}.` : "Chưa có bạn nào. Gửi link vào nhóm lớp thử xem.";
  return `${got} ${left ? `30 ngày này còn được tính ${left} bạn làm video.` : `Đủ ${most} bạn làm video trong 30 ngày rồi, bạn nạp thì vẫn tính tiếp.`}`;
}

/** Điền mức thưởng vào trang theo bảng giá của máy chủ. Máy chủ tắt thưởng thì mọi chỗ mời bạn ẩn đi. */
export function paintPays({ inviteUseXu = 0, inviteTopupXu = 0, inviteUses = 0, inviteFriendXu = 0, inviteFriendTopupXu = 0, inviteFriendDays = 0, firstTopupBonusXu = 0 }) {
  const fill = (name, text) => {
    for (const el of document.querySelectorAll(`[data-invite-${name}]`)) el.textContent = el.tagName === "B" ? `+${text}` : text;
  };
  fill("use", `${vn(inviteUseXu)} Xu`);
  fill("each", `Tới ${vn(inviteUseXu + inviteTopupXu)} Xu mỗi bạn`);
  fill("topup", `${vn(inviteTopupXu)} Xu`);
  fill("most", String(inviteUses));
  fill("friend", `${vn(inviteFriendXu)} Xu`);
  fill("friend-topup", `${vn(inviteFriendTopupXu)} Xu`);
  fill("days", String(inviteFriendDays));
  fill("usual", `${vn(firstTopupBonusXu)} Xu`);
  for (const el of document.querySelectorAll("[data-invite-on]")) el.hidden = !inviteUseXu;
}
