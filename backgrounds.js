// Kho ảnh nền: ảnh người dùng tự thêm, chỉ nằm trong trình duyệt của họ (IndexedDB), không gửi lên máy chủ.

const DB_NAME = "lyriccode";
const STORE = "backgrounds";
// Đủ phủ khung 1080x1920 cả khi ảnh phóng nhẹ theo nhạc.
const COVER_W = 1200;
const COVER_H = 2134;

export const MAX_BACKGROUNDS = 100;
export const MAX_IN_USE = 12; // một video dùng nhiều nhất chừng này ảnh

/** Phần ảnh gốc cần lấy để phủ kín khung mà không méo, giống object-fit: cover. */
export function coverRect(srcW, srcH, dstW, dstH) {
  const scale = Math.max(dstW / srcW, dstH / srcH);
  const w = dstW / scale;
  const h = dstH / scale;
  return { x: (srcW - w) / 2, y: (srcH - h) / 2, w, h };
}

const wait = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

let dbPromise = null;
function openStore(mode) {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise.then((db) => db.transaction(STORE, mode).objectStore(STORE));
}

export const listBackgrounds = async () =>
  (await wait((await openStore("readonly")).getAll())).sort((a, b) => b.addedAt - a.addedAt);
export const saveBackground = async (item) => wait((await openStore("readwrite")).put(item));
export const deleteBackground = async (id) => wait((await openStore("readwrite")).delete(id));

function resize(bitmap, w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Không nén được ảnh"))), "image/jpeg", 0.88)
  );
}

/** Đọc file ảnh, thu nhỏ vừa đủ dùng. id là mã của nội dung, nên thêm trùng một ảnh vẫn chỉ có một. */
export async function readBackground(file, addedAt) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const id = Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
  const bitmap = await createImageBitmap(file);
  const cover = Math.max(COVER_W / bitmap.width, COVER_H / bitmap.height);
  const full = Math.min(1, cover);
  const small = Math.min(1, 200 / bitmap.width);
  const [blob, thumb] = await Promise.all([
    resize(bitmap, bitmap.width * full, bitmap.height * full),
    resize(bitmap, bitmap.width * small, bitmap.height * small),
  ]);
  bitmap.close();
  return { id, name: file.name || "Ảnh dán", blob, thumb, addedAt };
}
