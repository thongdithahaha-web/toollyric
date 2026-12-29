// Vá file do MediaRecorder thu: nó ghi vừa quay vừa chép nên đầu file không có độ dài. Thư viện ảnh Android đọc ra 0 hay 1 giây, TikTok thì không nhận.
// MP4 cắt khúc được xếp lại thành MP4 thường (mục lục nằm đầu file); WebM thì điền thêm độ dài.

const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "mvex", "moof", "traf"]);

/** Đọc các hộp trong một khoảng của file MP4. */
function boxes(view, from, to) {
  const list = [];
  for (let at = from; at + 8 <= to;) {
    const type = String.fromCharCode(...[4, 5, 6, 7].map((i) => view.getUint8(at + i)));
    let size = view.getUint32(at);
    let head = 8;
    if (size === 1) {
      size = Number(view.getBigUint64(at + 8));
      head = 16;
    } else if (size === 0) size = to - at;
    if (size < head || at + size > to) break; // khúc cuối bị cắt dở
    list.push({ type, at, body: at + head, end: at + size, kids: CONTAINERS.has(type) ? boxes(view, at + head, at + size) : [] });
    at += size;
  }
  return list;
}
const find = (list, ...path) => path.reduce((found, type) => found?.kids.find((b) => b.type === type), { kids: list });

/** Bảng mục của từng khúc: mẫu nào dài bao lâu, nặng bao nhiêu, nằm ở đâu. */
function readRuns(view, moof, defaults, tracks) {
  let after = moof.at; // không ghi mốc thì đường sau nối tiếp ngay chỗ đường trước hết
  for (const traf of moof.kids.filter((b) => b.type === "traf")) {
    const tfhd = find(traf.kids, "tfhd");
    const flags = view.getUint32(tfhd.body) & 0xffffff;
    const id = view.getUint32(tfhd.body + 4);
    const track = tracks.get(id);
    if (!track) continue;
    let at = tfhd.body + 8;
    const base = flags & 1 ? Number(view.getBigUint64((at += 8) - 8)) : flags & 0x20000 ? moof.at : after;
    if (flags & 2) at += 4;
    const preset = { ...defaults.get(id) };
    for (const [bit, key] of [[8, "duration"], [16, "size"], [32, "flags"]]) if (flags & bit) preset[key] = view.getUint32((at += 4) - 4);

    const tfdt = find(traf.kids, "tfdt");
    let time = !tfdt ? track.next : view.getUint8(tfdt.body) ? Number(view.getBigUint64(tfdt.body + 4)) : view.getUint32(tfdt.body + 4);
    let place = base;
    for (const trun of traf.kids.filter((b) => b.type === "trun")) {
      const has = view.getUint32(trun.body) & 0xffffff;
      const signed = view.getUint8(trun.body);
      const count = view.getUint32(trun.body + 4);
      let p = trun.body + 8;
      if (has & 1) place = base + view.getInt32((p += 4) - 4);
      const first = has & 4 ? view.getUint32((p += 4) - 4) : null;
      const chunk = { at: place, samples: 0, size: 0 };
      for (let i = 0; i < count; i++) {
        const duration = has & 0x100 ? view.getUint32((p += 4) - 4) : preset.duration;
        const size = has & 0x200 ? view.getUint32((p += 4) - 4) : preset.size;
        const mark = has & 0x400 ? view.getUint32((p += 4) - 4) : i === 0 && first !== null ? first : preset.flags;
        const shift = has & 0x800 ? (signed ? view.getInt32((p += 4) - 4) : view.getUint32((p += 4) - 4)) : 0;
        track.samples.push({ time, duration, size, shift, key: !(mark & 0x10000) });
        chunk.samples++;
        chunk.size += size;
        time += duration;
        place += size;
      }
      if (chunk.samples) track.chunks.push(chunk);
    }
    track.next = time;
    after = place;
  }
}

const bytes = (...parts) => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (all.set(p, at), at + p.length), 0);
  return all;
};
const u32 = (...numbers) => {
  const view = new DataView(new ArrayBuffer(numbers.length * 4));
  numbers.forEach((n, i) => view.setUint32(i * 4, n)); // số âm tự thành bù hai
  return new Uint8Array(view.buffer);
};
const box = (type, ...parts) => {
  const body = bytes(...parts);
  return bytes(u32(body.length + 8), Uint8Array.from(type, (c) => c.charCodeAt(0)), body);
};
/** Gom các số giống nhau đứng liền: [3, 3, 5] thành [[2, 3], [1, 5]]. */
const runs = (numbers) => numbers.reduce((list, n) => {
  if (list.at(-1)?.[1] === n) list.at(-1)[0]++;
  else list.push([1, n]);
  return list;
}, []);

/** Chép một hộp kiểu mvhd, tkhd, mdhd nhưng thay độ dài. `skip`: số byte giữa phần giờ tạo và độ dài. */
function withLength(source, view, item, skip, length) {
  const wide = view.getUint8(item.body) === 1;
  const at = item.body - item.at + 4 + (wide ? 16 : 8) + skip;
  const copy = source.slice(item.at, item.end);
  const to = new DataView(copy.buffer);
  if (wide) to.setBigUint64(at, BigInt(length));
  else to.setUint32(at, length);
  return copy;
}

/**
 * Xếp MP4 cắt khúc thành MP4 thường, giữ nguyên hình và tiếng.
 * @param {ArrayBuffer} buffer
 * @returns {{ parts: Uint8Array[], seconds: number } | null} null khi file vốn không cắt khúc
 */
export function flatMp4(buffer) {
  const view = new DataView(buffer);
  const source = new Uint8Array(buffer);
  const top = boxes(view, 0, buffer.byteLength);
  const moov = top.find((b) => b.type === "moov");
  const moofs = top.filter((b) => b.type === "moof");
  if (!moov || !moofs.length) return null;

  const defaults = new Map((find(moov.kids, "mvex")?.kids ?? []).filter((b) => b.type === "trex")
    .map((b) => [view.getUint32(b.body + 4), { duration: view.getUint32(b.body + 12), size: view.getUint32(b.body + 16), flags: view.getUint32(b.body + 20) }]));
  const tracks = new Map(moov.kids.filter((b) => b.type === "trak").map((trak) => {
    const tkhd = find(trak.kids, "tkhd");
    const mdhd = find(trak.kids, "mdia", "mdhd");
    const id = view.getUint32(tkhd.body + (view.getUint8(tkhd.body) ? 20 : 12));
    return [id, { trak, tkhd, mdhd, rate: view.getUint32(mdhd.body + (view.getUint8(mdhd.body) ? 20 : 12)), samples: [], chunks: [], next: 0 }];
  }));
  for (const moof of moofs) readRuns(view, moof, defaults, tracks);

  const live = [...tracks.values()].filter((t) => t.samples.length);
  if (!live.length) return null;
  const mvhd = find(moov.kids, "mvhd");
  const scale = view.getUint32(mvhd.body + (view.getUint8(mvhd.body) ? 20 : 12));
  const zero = Math.min(...live.map((t) => t.samples[0].time / t.rate)); // đường nào bắt đầu trước là giây 0
  for (const t of live) {
    // Độ dài mỗi mẫu lấy theo giờ của mẫu kế tiếp, để chỗ hở giữa hai khúc không làm lệch tiếng với hình.
    t.lengths = t.samples.map((s, i) => Math.max(0, (t.samples[i + 1]?.time ?? s.time + s.duration) - s.time));
    t.length = t.lengths.reduce((a, b) => a + b, 0);
    t.late = t.samples[0].time / t.rate - zero;
  }
  const seconds = Math.max(...live.map((t) => t.late + t.length / t.rate));

  const chunks = live.flatMap((t) => t.chunks).sort((a, b) => a.at - b.at);
  const build = (start) => {
    let at = start;
    for (const c of chunks) {
      c.to = at;
      at += c.size;
    }
    return box("moov", withLength(source, view, mvhd, 4, Math.round(seconds * scale)), ...live.map((t) => {
      const stbl = find(t.trak.kids, "mdia", "minf", "stbl");
      const own = Math.round((t.length / t.rate) * scale);
      const wait = Math.round(t.late * scale);
      const lengths = runs(t.lengths);
      const shifts = runs(t.samples.map((s) => s.shift));
      const keys = t.samples.flatMap((s, i) => (s.key ? [i + 1] : []));
      const perChunk = t.chunks.flatMap((c, i) => (c.samples === t.chunks[i - 1]?.samples ? [] : [[i + 1, c.samples, 1]]));
      const table = box("stbl",
        source.subarray(find(stbl.kids, "stsd").at, find(stbl.kids, "stsd").end),
        box("stts", u32(0, lengths.length, ...lengths.flat())),
        ...(shifts.length > 1 || shifts[0][1] ? [box("ctts", u32(0x1000000, shifts.length, ...shifts.flat()))] : []),
        ...(keys.length < t.samples.length ? [box("stss", u32(0, keys.length, ...keys))] : []),
        box("stsc", u32(0, perChunk.length, ...perChunk.flat())),
        box("stsz", u32(0, 0, t.samples.length, ...t.samples.map((s) => s.size))),
        box("stco", u32(0, t.chunks.length, ...t.chunks.map((c) => c.to))));
      const keep = (list, ...but) => list.filter((b) => !but.includes(b.type)).map((b) => source.subarray(b.at, b.end));
      const mdia = find(t.trak.kids, "mdia");
      return box("trak",
        withLength(source, view, t.tkhd, 8, own + wait),
        ...(wait ? [box("edts", box("elst", u32(0, 2, wait, -1, 0x10000, own, 0, 0x10000)))] : []),
        box("mdia", withLength(source, view, t.mdhd, 4, t.length), ...keep(mdia.kids, "mdhd", "minf"), box("minf", ...keep(find(mdia.kids, "minf").kids, "stbl"), table)));
    }));
  };
  const ftyp = box("ftyp", Uint8Array.from("isom", (c) => c.charCodeAt(0)), u32(0x200), Uint8Array.from("isomiso2avc1mp41", (c) => c.charCodeAt(0)));
  const start = ftyp.length + build(0).length + 8;
  const size = chunks.reduce((n, c) => n + c.size, 8);
  return { parts: [ftyp, build(start), u32(size), Uint8Array.from("mdat", (c) => c.charCodeAt(0)), ...chunks.map((c) => source.subarray(c.at, c.at + c.size))], seconds };
}

/**
 * Điền độ dài vào đầu file WebM.
 * @param {ArrayBuffer} buffer
 * @returns {Uint8Array[] | null} null khi file đã có độ dài hoặc không đọc được
 */
export function timedWebm(buffer, seconds) {
  const b = new Uint8Array(buffer);
  /** Số có độ dài thay đổi của EBML: số bit 0 đứng đầu cho biết mấy byte. */
  const number = (at, keepMark) => {
    const long = Math.clz32(b[at]) - 23;
    let value = keepMark ? b[at] : b[at] & (0xff >> long);
    for (let i = 1; i < long; i++) value = value * 256 + b[at + i];
    return { long, value };
  };
  const walk = (at, end, want) => {
    while (at < end && b[at]) {
      const id = number(at, true);
      const size = number(at + id.long, false);
      const body = at + id.long + size.long;
      if (id.value === want) return { at, body, size: size.value, sizeAt: at + id.long, sizeLong: size.long };
      at = body + size.value;
    }
    return null;
  };
  const segment = walk(0, b.length, 0x18538067);
  const info = segment && walk(segment.body, b.length, 0x1549a966);
  if (!info || walk(info.body, info.body + info.size, 0x4489)) return null;
  const step = walk(info.body, info.body + info.size, 0x2ad7b1);
  let tick = 1e6; // mặc định mỗi nhịp là một mili giây
  if (step) tick = b.subarray(step.body, step.body + step.size).reduce((n, v) => n * 256 + v, 0);
  const length = new DataView(new ArrayBuffer(11));
  length.setUint16(0, 0x4489);
  length.setUint8(2, 0x88);
  length.setFloat64(3, (seconds * 1e9) / tick);
  const size = new DataView(new ArrayBuffer(8));
  size.setBigUint64(0, BigInt(info.size + 11) | (1n << 56n));
  // Phần Segment có ghi sẵn cỡ thì file không phải đang thu dở, đừng đụng vào.
  const open = number(segment.sizeAt, false);
  if (open.value !== 2 ** (7 * open.long) - 1) return null;
  return [b.subarray(0, info.sizeAt), new Uint8Array(size.buffer), new Uint8Array(length.buffer), b.subarray(info.body)];
}

/**
 * Chỗ cất video đang xuất, dồn thành từng khối Blob để trình duyệt giữ ngoài bộ nhớ của trang.
 * Gom cả video dài vào một mảng thì lúc gói lại cần gấp ba dung lượng file, điện thoại tự đóng trang.
 */
export function blobStore() {
  let parts = [];
  let size = 0;
  return {
    /** Ghi nối đuôi, hoặc ghi đè lên chỗ đã có (đầu file được điền độ dài sau cùng). */
    write(data, at) {
      const blob = new Blob([data]);
      const end = at + data.byteLength;
      if (at > size) parts.push(new Blob([new Uint8Array(at - size)]));
      if (at >= size) parts.push(blob);
      else {
        const old = new Blob(parts);
        parts = [old.slice(0, at), blob, old.slice(Math.min(end, size))];
      }
      size = Math.max(size, end);
    },
    file: (type) => new Blob(parts, { type }),
  };
}
