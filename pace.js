// Giữ cho khung xem trước mượt trên mọi máy: đo xem máy vẽ kịp không rồi đổi độ nét. Chỉ đụng tới xem trước, video xuất ra luôn đủ nét.
// Không đụng DOM để chạy test được bằng Node.

/**
 * Các nấc vẽ, đẹp nhất trước. `zoom` là cỡ hình so với cỡ đủ nét, `slices` là số lát nhoè chuyển động,
 * `every` là mấy mili giây một khung, `wait` là chờ ít nhất chừng đó mới vẽ khung kế (màn hình 90 hay 120 lần mỗi giây vẫn ra đúng nhịp), `load` là số mili giây card phải làm trong mỗi giây xem (đo trung bình các mẫu trên cùng một máy).
 */
export const STEPS = [
  { zoom: 1, slices: 8, every: 1000 / 60, wait: 10, load: 282 },
  { zoom: 1, slices: 3, every: 1000 / 60, wait: 10, load: 186 },
  { zoom: 1, slices: 3, every: 1000 / 30, wait: 27, load: 93 },
  { zoom: 3 / 4, slices: 3, every: 1000 / 30, wait: 27, load: 58 },
  { zoom: 2 / 3, slices: 1, every: 1000 / 30, wait: 27, load: 42 },
  { zoom: 1 / 2, slices: 1, every: 1000 / 30, wait: 27, load: 27 },
  { zoom: 3 / 8, slices: 1, every: 1000 / 30, wait: 27, load: 17 },
];
const STILL = 2; // từ nấc này trở xuống là 30 hình mỗi giây, bằng video xuất ra
const LOOK = 8; // đủ chừng này khung thì biết máy kịp hay không
const CALM = 2500; // mượt liền chừng này mili giây thì thử lên một nấc
const HALF = 42; // trang chạy nửa nhịp là 33 ms mỗi nhịp; chậm hơn nữa thì là máy đuối thật, cứ để nấc nhẹ
const MISSES = 3; // thử lên mà hỏng chừng này lần thì thôi, khỏi thử hoài

/** Máy chưa từng mở web: đoán theo máy, sai thì chưa tới một giây là tự chỉnh. */
export function guessStep({ memory = 8, cores = 8, touch = false } = {}) {
  if (memory <= 4 || cores <= 4) return 4;
  return touch ? 1 : 0;
}

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/**
 * @param {number} first nấc bắt đầu
 * @param {(step: number) => void} [keep] nhận nấc vừa chạy mượt, để lần sau mở web là vẽ đúng nấc đó luôn
 */
export function createPace(first, keep = () => {}) {
  let step = Math.min(STEPS.length - 1, Math.max(0, first));
  const tops = new Map(); // từng mẫu: nấc đẹp nhất mà máy còn kịp
  let look = "";
  let last = 0;
  let skip = 1; // khung đầu sau khi đổi còn bận dựng cảnh, không tính
  let gaps = [];
  let ticked = 0;
  let ticks = []; // khoảng cách giữa các nhịp của trang, vẽ hay không vẽ cũng tính
  let beat = 0; // chính trang chỉ chạy được một nhịp mỗi chừng này mili giây, không phải tại card nên đừng hạ nét
  let free = 0; // số khung mà card làm xong sớm, còn thừa sức
  let trial = null; // vừa đổi nấc: { from, was } là vừa hạ, { from, up: true } là đang thử lên
  let stuck = false; // hạ rồi mà không nhanh hơn: nghẽn ở chỗ khác, hạ nữa chỉ xấu đi
  let misses = 0;
  let sure = false; // đã biết nấc này vừa sức mẫu đang hiện

  function restart() {
    gaps = [];
    ticks = [];
    free = 0;
    skip = 1;
  }
  function go(to) {
    step = to;
    sure = to === STEPS.length - 1;
    restart();
  }

  function judge() {
    const spent = gaps.reduce((s, x) => s + x, 0);
    const early = gaps.length < LOOK;
    if (early && !(gaps.length >= 2 && spent > 300)) return;
    const { every, load } = STEPS[step];
    const now = early ? Math.min(...gaps) : middle(gaps.slice(-LOOK)); // khung nhanh nhất mà còn chậm thì khỏi chờ đủ khung
    const pulse = middle(ticks);
    if (pulse < beat * 0.75) beat = 0; // trang nhanh lại rồi
    if (trial && !trial.up && pulse < HALF && pulse > trial.was * 0.88) {
      // Hạ rồi mà trang vẫn chậm y như cũ: trả lại nấc trước.
      const back = trial.from;
      beat = pulse;
      trial = null;
      tops.delete(look);
      return go(back);
    }
    if (now > Math.max(every, beat) * 1.4) {
      if (stuck) {
        sure = true;
        return restart();
      }
      if (trial?.up) {
        misses++;
        tops.set(look, trial.from);
        const back = trial.from;
        trial = null;
        return go(back);
      }
      if (trial && now > trial.was * 0.88) {
        const back = Math.max(STILL, trial.from);
        trial = null;
        stuck = true;
        return go(back);
      }
      // Mỗi giây máy làm nổi chừng này việc: nhảy thẳng xuống nấc vừa sức, khỏi mò từng nấc.
      const can = ((load * every) / now) * 1.02;
      const fits = STEPS.findIndex((s, i) => i > step && s.load <= can);
      if (step === STEPS.length - 1) {
        sure = true;
        return restart();
      }
      tops.set(look, step + 1);
      trial = { from: step, was: now };
      return go(fits < 0 ? STEPS.length - 1 : fits);
    }
    sure = true;
    if (spent < CALM) return;
    trial = null;
    keep(step);
    const roomy = step <= 1 || free >= gaps.length * 0.8;
    if (step > (tops.get(look) ?? 0) && roomy && misses < MISSES && !stuck) {
      if (pulse > STEPS[step - 1].every * 1.4 && pulse < HALF) beat = pulse;
      trial = { from: step, up: true };
      return go(step - 1);
    }
    restart();
  }

  return {
    get step() { return STEPS[step]; },
    /** Mẫu đang hiện đã chạy ổn, làm thêm việc khác được rồi. */
    get sure() { return sure; },
    /** Gọi mỗi nhịp của trang lúc đang phát. */
    tick(now) {
      if (now - ticked < 1000) ticks.push(now - ticked);
      ticked = now;
    },
    /** Tới giờ vẽ khung mới chưa. */
    due: (now) => now - last >= STEPS[step].wait,
    /** Khung vừa rồi vẽ xong từ bao giờ mà giờ này vẫn còn thừa giờ. */
    since: (now) => now - last,
    /** Vừa vẽ một khung của mẫu này. */
    drew(now, name) {
      if (name !== look) {
        look = name;
        step = Math.max(step, tops.get(name) ?? 0);
        trial = null;
        stuck = false;
        sure = false;
        restart();
      }
      const gap = now - last;
      last = now;
      if (skip > 0) skip--;
      else if (gap < 5000) {
        gaps.push(gap);
        judge();
      }
    },
    /** Card đã xong khung vừa rồi từ lúc còn thừa giờ. */
    early() { free++; },
    /** Vừa có việc khác chen vào (dừng phát, đang vuốt): bỏ mấy khung đang đếm dở. */
    rest: restart,
  };
}
