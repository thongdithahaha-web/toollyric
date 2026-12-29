// Sân khấu của các kiểu video chuyển động: nhận lời, nhạc và màu, vẽ ra khung hình ở giây bất kỳ.
// Cùng một giây thì luôn ra cùng một hình, nên xuất ra y như xem trước.

import { ascii } from "./ascii.js";
import { ask } from "./ask.js";
import { blocks } from "./blocks.js";
import { boba } from "./boba.js";
import { boom } from "./boom.js";
import { booth } from "./booth.js";
import { bump } from "./bump.js";
import { card } from "./card.js";
import { chat } from "./chat.js";
import { chrome } from "./chrome.js";
import { cinema } from "./cinema.js";
import { city } from "./city.js";
import { collage } from "./collage.js";
import { crack } from "./crack.js";
import { cubes } from "./cubes.js";
import { cutout } from "./cutout.js";
import { dust } from "./dust.js";
import { exam } from "./exam.js";
import { fire } from "./fire.js";
import { flag } from "./flag.js";
import { flip } from "./flip.js";
import { floor } from "./floor.js";
import { fly } from "./fly.js";
import { garden } from "./garden.js";
import { gauge } from "./gauge.js";
import { gem } from "./gem.js";
import { git } from "./git.js";
import { glass } from "./glass.js";
import { halo } from "./halo.js";
import { heart } from "./heart.js";
import { heat } from "./heat.js";
import { hole } from "./hole.js";
import { jelly } from "./jelly.js";
import { jump } from "./jump.js";
import { kalei } from "./kalei.js";
import { keys } from "./keys.js";
import { lantern } from "./lantern.js";
import { laptop } from "./laptop.js";
import { led } from "./led.js";
import { letter } from "./letter.js";
import { live } from "./live.js";
import { lock } from "./lock.js";
import { loop } from "./loop.js";
import { manga } from "./manga.js";
import { marble } from "./marble.js";
import { medusa } from "./medusa.js";
import { moth } from "./moth.js";
import { neko } from "./neko.js";
import { pixel } from "./pixel.js";
import { planet } from "./planet.js";
import { plasma } from "./plasma.js";
import { player } from "./player.js";
import { popup } from "./popup.js";
import { poster } from "./poster.js";
import { rain } from "./rain.js";
import { ridge } from "./ridge.js";
import { ring } from "./ring.js";
import { sea } from "./sea.js";
import { sign } from "./sign.js";
import { snap } from "./snap.js";
import { stack } from "./stack.js";
import { street } from "./street.js";
import { suy } from "./suy.js";
import { tape } from "./tape.js";
import { tet } from "./tet.js";
import { tunnel } from "./tunnel.js";
import { vinyl } from "./vinyl.js";
import { wheel } from "./wheel.js";
import { wide } from "./wide.js";
import { createFilm, fitOf } from "./footage.js";
import { createFont } from "./glyphs.js";
import { createGpu } from "./gpu.js";
import { createPulse, dyeOf, planShots, shotAt } from "./kit.js";

export const STYLES = [heart, neko, marble, keys, medusa, gauge, city, boba, fire, card, halo, bump, tunnel, floor, lock, heat, plasma, moth, manga, garden, ask, pixel, popup, ascii, wheel, boom, blocks, git, stack, kalei, snap, wide, booth, jelly, crack, flip, exam, jump, loop, live, suy, sign, gem, planet, ridge, cubes, led, street, dust, sea, hole, glass, fly, laptop, chrome, cutout, rain, poster, player, collage, cinema, letter, chat, vinyl, ring, tape, tet, lantern, flag];
const SHUTTER = 0.55; // cửa trập mở hơn nửa khung hình, như máy quay phim
const SMEAR = 9; // hai lát cách nhau quá chừng này điểm ảnh là thấy thành nhiều bóng

/** @returns sân khấu, hoặc null nếu máy không chạy được WebGL2 */
export function createStage() {
  let gpu;
  try {
    gpu = createGpu();
  } catch (err) {
    console.warn("Card đồ hoạ không chạy được hiệu ứng:", err);
  }
  if (!gpu) return null;
  let lost = false;
  gpu.canvas.addEventListener("webglcontextlost", () => { lost = true; });
  const fonts = new Map();
  const scenes = new Map(); // mỗi kiểu giữ cảnh đã dựng, để đổi qua lại không phải dựng lại
  const film = createFilm(gpu);
  let pulse = null;
  let queue = null; // đang dựng sẵn cảnh thì việc vẽ chữ xếp vào đây, làm dần cho khỏi khựng
  const later = (job) => (queue ? queue.push(job) : job());
  gpu.ready = () => { while (queue?.length) queue.shift()(); }; // cảnh nào in chữ ra tấm riêng ngay lúc dựng thì phải có chữ liền

  const cssOf = (font) => font.css ?? font; // phông cần nét thật mịn hay cần rải hạt thì ghi { css, fine, dots }
  const font = (f) => {
    const key = `${cssOf(f)}|${Boolean(f.fine)}|${f.dots ?? 0}`;
    if (!fonts.has(key)) fonts.set(key, createFont(gpu.gl, cssOf(f), f, later));
    return fonts.get(key);
  };

  /** Dựng lại cảnh khi lời, nhạc, màu hay kiểu đổi; không đổi gì thì dùng tiếp. `jobs` của cảnh là những chữ còn chờ vẽ. */
  function prepare(style, song, slowly = false) {
    const old = scenes.get(style.id);
    if (old && Object.entries(song).every(([k, v]) => old.from[k] === v)) return old;
    if (pulse?.music !== song.music) pulse = createPulse(song.music);
    old?.data.free?.();
    const jobs = [];
    queue = slowly ? jobs : null;
    try {
      const made = { from: { ...song }, jobs, dye: dyeOf(song.theme), data: style.setup({ ...song, gpu, film, fonts: style.fonts.map(font), shots: planShots(song, style.pace), pulse }) };
      scenes.set(style.id, made);
      return made;
    } finally {
      queue = null;
    }
  }

  /** Mẫu chỉ cần một ảnh làm nền thì nhận ảnh này; có nhiều ảnh thì mỗi câu một ảnh. */
  function backdropImage(data, t, aspect) {
    const plate = film.picture(shotAt(data.scenes, t));
    return plate && { tex: plate.tex, fit: fitOf(plate, aspect) };
  }

  return {
    get broken() { return lost; },
    get owed() { return lost ? 0 : gpu.owed; },
    mark: () => gpu.mark(),
    /** Dựng sẵn cảnh và chờ card dịch xong shader, để lúc hiện ra không bị khựng. */
    async warm(style, song) {
      const rest = () => new Promise((done) => setTimeout(done));
      const { jobs } = prepare(style, song, true);
      while (jobs.length && !lost) {
        for (const stop = performance.now() + 6; jobs.length && performance.now() < stop;) jobs.shift()();
        await rest();
      }
      for (const late = performance.now() + 4000; !lost && gpu.compiling && performance.now() < late;) await new Promise((done) => setTimeout(done, 16));
    },
    fontsReady: (style) => Promise.all(style.fonts.map((f) => document.fonts.load(cssOf(f).replace("{}", "96"), "Aắộ").catch(() => {}))),
    /**
     * `from` là giây mà video bắt đầu, để mẫu nào có màn mở đầu thì diễn đúng lúc đó.
     * `song` gồm rows, title, sub, theme, music, heard, voice, speed, seconds; đổi cái nào thì cảnh dựng lại.
     * @param {{ style: object, song: object, w: number, h: number, t: number, fps: number, slices: number, pictures?: ImageBitmap[], dim?: number }} job
     * @returns {HTMLCanvasElement} khung hình vừa vẽ; dùng ngay trong cùng lượt chạy
     */
    draw({ style, song, w, h, t, from = 0, fps = 30, slices = 16, pictures = [], dim = 0.5 }) {
      film.open(pictures, w, h);
      const { data, dye, jobs } = prepare(style, song);
      while (jobs.length) jobs.shift()();
      const aspect = w / h;
      data.from = t < from ? 0 : from;
      data.now = t; // giữa khung hình: những gì đổi đột ngột phải đổi cho cả khung, không đổi giữa chừng các lát
      const open = SHUTTER / fps;
      const n = slices > 1 ? Math.max(3, Math.min(slices, Math.ceil((style.slide(data, t, open, pulse, aspect) * h) / SMEAR))) : 1;
      return gpu.draw({
        w, h, frame: Math.round(t * fps), slices: n, guard: style.guard ?? 1,
        // Nền tính trước, tiện thể chuẩn bị luôn các hình mà `slice` cần.
        backdrop: style.backdrop(data, t, pulse, { theme: song.theme, image: backdropImage(data, t, aspect), dim, aspect }),
        slice: (i) => style.slice(data, t + (n > 1 ? (i / (n - 1) - 0.5) * open : 0), pulse, aspect, { open: open / n, h }),
        // Mẫu sống bằng ảnh thì ít chỗ có màu riêng, nên đổi màu là nhuộm cả khung; ảnh của khách nhuộm nhẹ tay hơn.
        post: { ...style.post(data, t, pulse, aspect), ...dye, wash: song.theme.own ? 0 : (style.wash ?? 0) * (pictures.length ? 0.6 : 1) },
      });
    },
  };
}
