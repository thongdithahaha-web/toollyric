// Biến nhạc thành file WAV để thẻ <audio> phát: iPhone gạt nút im lặng thì Web Audio câm, thẻ <audio> vẫn kêu.
import { cutSong, piecesOf } from "./cut.js";
import { ADPCM, REMIXES, fromAdpcm } from "./pack.js";
import { remixUrl } from "./remix.js";
import { playTune } from "./tunes.js";

/** @param {Float32Array[]} channels */
export function wavOf(channels, rate) {
  const [frames, wide] = [channels[0].length, channels.length * 2];
  const out = new DataView(new ArrayBuffer(44 + frames * wide));
  const text = (at, word) => [...word].forEach((ch, i) => out.setUint8(at + i, ch.charCodeAt(0)));
  text(0, "RIFF");
  out.setUint32(4, 36 + frames * wide, true);
  text(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, channels.length, true);
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * wide, true);
  out.setUint16(32, wide, true);
  out.setUint16(34, 16, true);
  text(36, "data");
  out.setUint32(40, frames * wide, true);
  const samples = new Int16Array(out.buffer, 44);
  channels.forEach((list, c) => {
    for (let i = 0; i < frames; i++) samples[i * channels.length + c] = Math.max(-1, Math.min(1, list[i])) * 32767;
  });
  return out.buffer;
}

const opened = new Map(); // bài remix đã tải về và giải nén
function openRemix(id) {
  if (!opened.has(id)) {
    const load = async () => {
      const res = await fetch(remixUrl(id));
      if (!res.ok) throw new Error(`remix ${res.status}`);
      const buffer = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await res.arrayBuffer());
      return { rate: buffer.sampleRate, channels: Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)) };
    };
    opened.set(id, load().catch((err) => {
      opened.delete(id); // lần sau thử tải lại
      throw Object.assign(new Error("Chưa tải được nhạc. Bạn kiểm tra mạng rồi thử lại nhé.", { cause: err }), { retry: true });
    }));
  }
  return opened.get(id);
}

/** Bài có sẵn, dài đúng `seconds` giây. Remix thì cắt từ bản đã dựng, nhạc hộp thì đánh từng nốt. */
export async function makeTune(id, seconds) {
  if (!REMIXES.includes(id)) return playBox(id, seconds);
  const { channels, rate } = await openRemix(id);
  return new Blob([wavOf(cutSong(channels, rate, piecesOf(channels[0].length / rate, 0, seconds)), rate)], { type: "audio/wav" });
}

/** Đánh cả bài ở luồng riêng cho hình khỏi khựng; máy không cho mở luồng thì đánh ngay tại chỗ. */
function playBox(id, seconds) {
  const here = () => {
    const { channels, rate } = playTune(id, seconds);
    return wavOf(channels, rate);
  };
  return new Promise((resolve) => {
    let worker;
    try {
      worker = new Worker(new URL("./tune-worker.js", import.meta.url), { type: "module" });
    } catch {
      return resolve(here());
    }
    const done = (wav) => {
      worker.terminate();
      resolve(wav);
    };
    worker.onmessage = (e) => done(e.data);
    worker.onerror = () => done(here());
    worker.postMessage({ id, seconds });
  }).then((wav) => new Blob([wav], { type: "audio/wav" }));
}

/** Đoạn nhạc khách tự chọn, lấy ra từ gói quà. */
export function songBlob({ type, bytes }) {
  if (type !== ADPCM) return new Blob([bytes], { type });
  const { samples, rate } = fromAdpcm(bytes);
  return new Blob([wavOf([samples], rate)], { type: "audio/wav" });
}
