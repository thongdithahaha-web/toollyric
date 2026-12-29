// Nhạc hộp cho quà tặng: máy tự đánh từng nốt nên không phải tải, không vướng bản quyền.
// "Chúc mừng sinh nhật" và Canon của Pachelbel đã thuộc về công chúng; hai bài còn lại viết riêng cho web.
// Chỉ là số học trên mảng, không đụng Web Audio, nên chạy được cả trong Node để thử.

import { REMIXES } from "./pack.js";
import { remixBeats } from "./remix.js";

const KEYS = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
const midi = (name) => KEYS[name.slice(0, -1)] + 12 * (Number(name.at(-1)) + 1);
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

/** "D5 .5, E5 1, - 2": từng nốt kèm số phách, dấu - là nghỉ. */
function line(text) {
  let at = 0;
  return text.split(",").flatMap((part) => {
    const [name, beats] = part.trim().split(/\s+/);
    const note = { at, len: Number(beats), note: name === "-" ? null : midi(name) };
    at += note.len;
    return note.note === null ? [] : [note];
  });
}
const chord = (text) => text.split(" ").map(midi);

const CANON = ["D3 A3 D4 F#4", "A2 E3 C#4 E4", "B2 F#3 B3 D4", "F#2 C#3 A3 C#4", "G2 D3 G3 B3", "D3 A3 D4 F#4", "G2 D3 G3 B3", "A2 E3 A3 C#4"];

const SONGS = {
  canon: {
    bpm: 76, bar: 4, voice: "box", lead: 0,
    chords: CANON.map((c) => [2, c]),
    parts: [
      "F#5 2, E5 2, D5 2, C#5 2, B4 2, A4 2, B4 2, C#5 2",
      "D5 1, F#5 1, A5 1, G5 1, F#5 1, D5 1, F#5 1, E5 1, D5 1, B4 1, D5 1, A5 1, G5 1, B5 1, A5 1, G5 1",
      "A5 .5, F#5 .25, G5 .25, A5 .5, F#5 .25, G5 .25, A5 .25, A4 .25, B4 .25, C#5 .25, D5 .25, E5 .25, F#5 .25, G5 .25, " +
      "F#5 .5, D5 .25, E5 .25, F#5 .5, F#4 .25, G4 .25, A4 .25, B4 .25, A4 .25, G4 .25, A4 .25, F#4 .25, G4 .25, A4 .25, " +
      "G4 .5, B4 .25, A4 .25, G4 .5, F#4 .25, E4 .25, F#4 .25, E4 .25, D4 .25, E4 .25, F#4 .25, G4 .25, A4 .25, B4 .25, " +
      "G4 .5, B4 .25, A4 .25, B4 .5, C#5 .25, D5 .25, A4 .25, B4 .25, C#5 .25, D5 .25, E5 .25, F#5 .25, G5 .25, A5 .25",
    ],
  },
  birthday: {
    // Ô đầu là lấy đà: hai nốt "chúc mừng" rơi vào phách ba.
    bpm: 112, bar: 3, voice: "box", lead: 3, intro: "G4 .5, B4 .5, D5 .5, B4 .5, D5 .75, D5 .25",
    chords: ["G2 D3 G3 B3", "D2 A2 F#3 A3", "D2 A2 F#3 C4", "G2 D3 G3 B3", "G2 D3 G3 B3", "C2 G2 E3 G3", "D2 A2 F#3 C4", "G2 D3 G3 B3"].map((c) => [3, c]),
    parts: ["E5 1, D5 1, G5 1, F#5 2, D5 .75, D5 .25, E5 1, D5 1, A5 1, G5 2, D5 .75, D5 .25, D6 1, B5 1, G5 1, F#5 1, E5 1, C6 .75, C6 .25, B5 1, G5 1, A5 1, G5 2, D5 .75, D5 .25"],
  },
  tet: {
    bpm: 118, bar: 4, voice: "pluck", lead: 0, drums: "wood",
    chords: ["C3 G3 C4 E4", "A2 E3 A3 C4", "C3 G3 C4 E4", "G2 D3 G3 B3", "A2 E3 A3 C4", "C3 G3 C4 E4", "A2 E3 A3 D4", "C3 G3 C4 E4"].map((c) => [4, c]),
    parts: [
      "C5 .5, D5 .5, E5 1, G5 .5, E5 .5, D5 1, C5 .5, A4 .5, C5 1, D5 .5, E5 .5, D5 1, " +
      "E5 .5, G5 .5, A5 1, G5 .5, E5 .5, C5 1, D5 .5, E5 .5, D5 .5, C5 .5, A4 .5, G4 .5, C5 1, " +
      "A5 .5, G5 .5, A5 .5, C6 .5, A5 1, G5 1, E5 .5, G5 .5, E5 .5, D5 .5, C5 1, D5 1, " +
      "E5 .5, E5 .5, G5 .5, A5 .5, G5 .5, E5 .5, D5 1, C5 .5, D5 .5, E5 .5, D5 .5, C5 2",
    ],
  },
  friend: {
    bpm: 124, bar: 4, voice: "chip", lead: 0, drums: "kit",
    chords: ["C3 G3 C4 E4", "G2 D3 G3 B3", "A2 E3 A3 C4", "F2 C3 F3 A3"].flatMap((c) => [[4, c]]),
    parts: [
      "E5 .5, G5 .5, C6 1, B5 .5, G5 .5, E5 1, D5 .5, G5 .5, B5 1, A5 .5, G5 .5, D5 1, " +
      "C5 .5, E5 .5, A5 1, G5 .5, E5 .5, C5 1, F5 .5, A5 .5, C6 .5, A5 .5, G5 1, E5 .5, D5 .5",
      "E5 1.5, D5 .5, E5 .5, G5 .5, E5 1, D5 1.5, C5 .5, D5 .5, G5 .5, B5 1, " +
      "C6 1, B5 .5, A5 .5, E5 1, A5 1, F5 .5, A5 .5, G5 1, D5 .5, B5 .5, C6 1",
    ],
  },
};

/** Âm sắc: từng bồi âm là [gấp mấy lần nốt gốc, to bằng mấy, tắt trong mấy giây]. */
const VOICES = {
  box: { gain: 0.3, tones: [[1, 1, 1.5], [2, 0.32, 0.8], [3.01, 0.16, 0.45], [5.4, 0.06, 0.12]] },
  pluck: { gain: 0.26, tones: [[1, 1, 0.75], [2, 0.62, 0.5], [3, 0.4, 0.34], [4, 0.24, 0.24], [5, 0.15, 0.17], [6, 0.09, 0.12]] },
  chip: { gain: 0.2, tones: [[1, 1, 0.55], [3, 0.3, 0.4], [5, 0.12, 0.25]] },
  bass: { gain: 0.3, tones: [[1, 1, 0.9], [2, 0.35, 0.5]] },
  pad: { gain: 0.05, tones: [[1, 1, 2.2], [2, 0.3, 1.6]], soft: 0.16 },
};

/** Phách của một bài có sẵn, remix hay nhạc hộp. */
export const tuneBeats = (id, seconds) => {
  if (REMIXES.includes(id)) return remixBeats(seconds);
  const { bpm, bar } = SONGS[id];
  const gap = 60 / bpm;
  return Array.from({ length: Math.floor(seconds / gap) + 1 }, (_, i) => ({ t: +(i * gap).toFixed(3), bar: i % bar }));
};

/** Một nốt tắt dần. Mỗi mẫu chỉ hai phép nhân thay cho một lần tính sin, nên điện thoại cũng tạo kịp cả bài lúc khách đang đọc tên trên hộp quà. */
function strike(out, rate, at, freq, gain, { tones, soft = 0.004 }) {
  const from = Math.round(at * rate);
  const rise = soft * rate;
  for (const [times, loud, decay] of tones) {
    const w = (2 * Math.PI * freq * times) / rate;
    if (w > 2.8) continue;
    const fade = Math.exp(-1 / (decay * 0.42 * rate));
    const turn = 2 * Math.cos(w) * fade;
    const fade2 = fade * fade;
    let [y1, y2] = [0, -Math.sin(w) / fade];
    const to = Math.min(out.length, from + Math.round(decay * 2.2 * rate));
    const level = gain * loud;
    const full = Math.min(to, from + Math.ceil(rise));
    for (let i = from; i < to; i++) {
      const y = turn * y1 - fade2 * y2;
      out[i] += i < full ? (y1 * level * (i - from)) / rise : y1 * level;
      y2 = y1;
      y1 = y;
    }
  }
}

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 31 - 1;
  };
}

function drum(out, rate, at, kind) {
  const from = Math.round(at * rate);
  const noise = seeded(from + 7);
  const [span, gain] = { kick: [0.22, 0.42], hat: [0.05, 0.05], clap: [0.12, 0.1], wood: [0.07, 0.16] }[kind];
  const to = Math.min(out.length, from + Math.round(span * rate));
  let phase = 0;
  for (let i = from; i < to; i++) {
    const s = (i - from) / rate;
    const fade = (1 - s / span) ** 2;
    phase += (2 * Math.PI * (kind === "kick" ? 46 + 90 * Math.exp(-s * 34) : 1180)) / rate;
    out[i] += gain * fade * (kind === "hat" || kind === "clap" ? noise() : Math.sin(phase));
  }
}

/** Tiếng vang trong phòng: bốn đường dội, hai tầng làm mờ. */
function room(dry, rate, spread) {
  const size = dry.length;
  const wet = new Float32Array(size);
  for (const ms of [29.7, 37.1, 41.1, 43.7]) {
    const lag = Math.round(((ms + spread) * rate) / 1000);
    const loop = new Float32Array(lag);
    let low = 0;
    for (let i = 0, k = 0; i < size; i++) {
      const back = loop[k];
      low += 0.45 * (back - low);
      loop[k] = dry[i] + low * 0.8;
      wet[i] += back * 0.25;
      if (++k === lag) k = 0;
    }
  }
  for (const ms of [5, 1.7]) {
    const lag = Math.round(((ms + spread / 9) * rate) / 1000);
    const loop = new Float32Array(lag);
    for (let i = 0, k = 0; i < size; i++) {
      const back = loop[k];
      const put = wet[i] + back * 0.6;
      wet[i] = back - put * 0.6;
      loop[k] = put;
      if (++k === lag) k = 0;
    }
  }
  return wet;
}

const FADE = 1.6;

/** @returns {{ channels: Float32Array[], rate: number }} đúng `seconds` giây, cuối bài nhỏ dần */
export function playTune(id, seconds, rate = 44100) {
  const song = SONGS[id];
  const gap = 60 / song.bpm;
  const size = Math.round(seconds * rate);
  const [left, right, middle] = [0, 0, 0].map(() => new Float32Array(size));
  const loop = song.chords.reduce((sum, [len]) => sum + len, 0);
  const melody = song.parts.map(line);
  const hit = (out, beat, note, gain, voice) => {
    const at = beat * gap;
    if (at < seconds) strike(out, rate, at, hz(note), gain * VOICES[voice].gain, VOICES[voice]);
  };

  for (const { at, note } of song.intro ? line(song.intro) : []) hit(left, at, note, 0.9, song.voice);
  for (let turn = 0, base = song.lead; base * gap < seconds; turn++, base += loop) {
    let at = base;
    for (const [len, name] of song.chords) {
      const [root, ...rest] = chord(name);
      hit(middle, at, root, 1, "bass");
      for (const note of rest) hit(right, at, note + 12, 1, "pad");
      // Rải hợp âm bên tay trái, lượt đầu để trống cho giai điệu vào nhẹ.
      if (turn > 0 || song.drums) rest.forEach((note, i) => { for (let b = i + 0.5; b < len; b += rest.length) hit(right, at + b, note + 12, 0.34, song.voice); });
      at += len;
    }
    for (const { at: when, note } of melody[turn % melody.length]) hit((when * 2) % 2 ? right : left, base + when, note, 1, song.voice);
    for (const { at: when, note } of melody[turn % melody.length]) hit(middle, base + when, note, 0.55, song.voice);
    if (song.drums) {
      for (let b = 0; b < loop; b++) {
        const when = (base + b) * gap;
        if (when >= seconds) break;
        if (song.drums === "wood") {
          drum(middle, rate, when, b % 4 === 0 ? "kick" : "wood");
          if (b % 4 === 3 && when + gap / 2 < seconds) drum(middle, rate, when + gap / 2, "wood");
        } else {
          drum(middle, rate, when, b % 2 ? "clap" : "kick");
          if (when + gap / 2 < seconds) drum(middle, rate, when + gap / 2, "hat");
        }
      }
    }
  }

  const dry = new Float32Array(size);
  for (let i = 0; i < size; i++) dry[i] = middle[i] + 0.5 * (left[i] + right[i]);
  let peak = 0;
  const channels = [[left, 0], [right, 1.3]].map(([side, spread]) => {
    const out = room(dry, rate, spread);
    for (let i = 0; i < size; i++) {
      out[i] = 0.8 * side[i] + middle[i] + 0.3 * out[i];
      const loud = Math.abs(out[i]);
      if (loud > peak) peak = loud;
    }
    return out;
  });
  const gain = 0.79 / (peak || 1);
  const tail = Math.min(size, FADE * rate);
  for (const out of channels) for (let i = 0; i < size; i++) out[i] *= size - i < tail ? (gain * (size - i)) / tail : gain;
  return { channels, rate };
}
