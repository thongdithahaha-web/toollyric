// Ảnh cho món quà: đọc ảnh khách chọn, thu nhỏ, và ảnh mẫu.
import { LIMITS } from "./pack.js";

const LONG = 1280;

/** @param {Blob} blob @returns {Promise<ImageBitmap | HTMLImageElement>} */
export async function readPhoto(blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.src = url;
    await img.decode().finally(() => setTimeout(() => URL.revokeObjectURL(url), 1000));
    return img;
  }
}

function draw(photo, width, height, fill = "#ffffff") {
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(width), height: Math.round(height) });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Thu ảnh cho vừa món quà. Vẽ lại qua canvas nên vị trí chụp trong ảnh cũng mất luôn. */
export async function shrinkPhoto(blob) {
  const photo = await readPhoto(blob);
  const [w, h] = [photo.naturalWidth ?? photo.width, photo.naturalHeight ?? photo.height];
  let scale = Math.min(1, LONG / Math.max(w, h));
  for (let quality = 0.84; ; quality -= 0.1) {
    const small = await new Promise((done) => draw(photo, w * scale, h * scale).toBlob(done, "image/jpeg", quality));
    if (!small) throw new Error("Máy không đọc được ảnh này.");
    if (small.size <= LIMITS.photoBytes) return small;
    if (quality < 0.6) scale *= 0.8;
  }
}

const SAMPLES = [["meo-vay", "#a9dcff"], ["cho-shiba", "#ff9fc4"], ["meo-van", "#ffd970"]];

/** Ba tấm ảnh mẫu cho món quà mở thử. */
export const samplePhotos = () => Promise.all(SAMPLES.map(async ([name, color]) => {
  const pet = await readPhoto(await (await fetch(`/assets/memes/${name}.webp`)).blob());
  const [w, h] = [pet.naturalWidth ?? pet.width, pet.naturalHeight ?? pet.height];
  const [W, H] = [640, 800];
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgb(255 255 255 / 0.35)";
  for (let y = 0; y < H; y += 80) for (let x = (y / 80) % 2 ? 40 : 0; x < W; x += 80) { ctx.beginPath(); ctx.arc(x + 20, y + 20, 9, 0, 7); ctx.fill(); }
  const scale = Math.min((W * 0.86) / w, (H * 0.88) / h);
  ctx.drawImage(pet, (W - w * scale) / 2, H - h * scale - 14, w * scale, h * scale);
  return canvas;
}));
