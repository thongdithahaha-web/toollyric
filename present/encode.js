// Nén đoạn nhạc khách chọn để gửi kèm món quà. Máy có bộ nén AAC thì ra m4a, không có thì dùng ADPCM.
import { ArrayBufferTarget, Muxer } from "/vendor/mp4-muxer.mjs";
import { ADPCM, LIMITS, toAdpcm } from "./pack.js";

const SPARE_RATE = 32000;

const BITRATES = [160_000, 128_000, 96_000]; // tốt trước, lấy mức cao nhất mà cả đoạn còn vừa gói

/** Máy không nén được mức này thì trả null, nén nửa chừng mà hỏng thì báo lỗi. */
async function toAac(channels, rate, bitrate) {
  const config = { codec: "mp4a.40.2", sampleRate: rate, numberOfChannels: channels.length, bitrate };
  if (typeof AudioEncoder === "undefined" || !(await AudioEncoder.isConfigSupported(config).catch(() => null))?.supported) return null;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, audio: { codec: "aac", sampleRate: rate, numberOfChannels: channels.length }, fastStart: "in-memory" });
  let broken = null;
  const encoder = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (err) => { broken = err; } });
  encoder.configure(config);
  const total = channels[0].length;
  for (let at = 0; at < total; at += 4096) {
    const size = Math.min(4096, total - at);
    const data = new Float32Array(size * channels.length);
    channels.forEach((list, c) => data.set(list.subarray(at, at + size), c * size));
    const block = new AudioData({ format: "f32-planar", sampleRate: rate, numberOfFrames: size, numberOfChannels: channels.length, timestamp: Math.round((at / rate) * 1e6), data });
    encoder.encode(block);
    block.close();
  }
  // Có máy báo nén được mà đứng im, nên chờ có hạn.
  const done = await Promise.race([encoder.flush().then(() => true, () => false), new Promise((go) => setTimeout(go, 8000, false))]);
  if (encoder.state !== "closed") encoder.close();
  if (!done || broken) throw broken ?? new Error("bộ nén đứng im");
  muxer.finalize();
  return new Uint8Array(target.buffer);
}

async function toMono(channels, rate) {
  const ctx = new OfflineAudioContext(1, Math.ceil((channels[0].length / rate) * SPARE_RATE), SPARE_RATE);
  const buffer = ctx.createBuffer(channels.length, channels[0].length, rate);
  channels.forEach((list, c) => buffer.copyToChannel(list, c));
  const node = ctx.createBufferSource();
  node.buffer = buffer;
  node.connect(ctx.destination);
  node.start();
  return (await ctx.startRendering()).getChannelData(0);
}

/** @returns {Promise<{ kind: "song", type: string, bytes: Uint8Array }>} */
export async function encodeSong(channels, rate) {
  const seconds = channels[0].length / rate;
  try {
    for (const bitrate of BITRATES) {
      if ((bitrate / 8) * seconds > LIMITS.songBytes) continue;
      const bytes = await toAac(channels, rate, bitrate);
      if (bytes && bytes.length <= LIMITS.songBytes) return { kind: "song", type: "audio/mp4", bytes };
    }
  } catch (err) {
    console.warn("Không nén được AAC:", err);
  }
  return { kind: "song", type: ADPCM, bytes: toAdpcm(await toMono(channels, rate), SPARE_RATE) };
}
