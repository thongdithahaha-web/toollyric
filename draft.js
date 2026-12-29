// Bài đang chờ xuất: cất trong trình duyệt lúc khách bấm sang Shopee, vì khi quay lại
// điện thoại có thể mở ra một trang mới tinh. Chỉ giữ một bài, lấy ra là xoá.
// Món quà đang gói dở nằm cùng kho, ở ngăn riêng, và còn đó tới khi khách gói món khác.

const DB_NAME = "lyriccode-draft";
const STORE = "draft";
const KEY = "export";
const PRESENT = "present";

export const DRAFT_MAX_AGE = 30 * 60 * 1000;

/** Mở kho, làm một việc, rồi đóng ngay: để kho mở thì trình duyệt không giữ được trang khi khách rời đi. */
function inStore(work) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, "readwrite");
      const out = {};
      work(tx.objectStore(STORE), out);
      tx.oncomplete = () => { db.close(); resolve(out.value ?? null); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

export const saveDraft = (draft) => inStore((store) => store.put(draft, KEY));

/** Lấy bài ra và xoá trong một bước, nên hai thẻ cùng mở thì chỉ một thẻ xuất. */
export const takeDraft = (match = () => true) =>
  inStore((store, out) => {
    const req = store.get(KEY);
    req.onsuccess = () => {
      if (!req.result || !match(req.result)) return;
      out.value = req.result;
      store.delete(KEY);
    };
  });

export const savePresent = (present) => inStore((store) => store.put(present, PRESENT));
export const openPresent = () => inStore((store, out) => {
  const req = store.get(PRESENT);
  req.onsuccess = () => { out.value = req.result; };
});

const OPEN_TAG = "lyriccode_present";
/** Ghi nhớ màn gói quà đang mở: điện thoại đóng trang lúc khách sang app ngân hàng thì lần sau mở lại đúng chỗ. Gọi trống là hỏi. */
export function wrapping(open) {
  try {
    if (open === undefined) return sessionStorage.getItem(OPEN_TAG) === "1";
    if (open) sessionStorage.setItem(OPEN_TAG, "1");
    else sessionStorage.removeItem(OPEN_TAG);
  } catch { /* trình duyệt chặn lưu */ }
  return Boolean(open);
}
