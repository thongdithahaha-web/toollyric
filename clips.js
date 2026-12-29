// Dãy clip mẫu ở trang chủ và Studio: tới gần mới tải ảnh bìa, vào tầm mắt mới chạy, điện thoại thì mỗi lúc chỉ vài clip chạy.

const near = { rootMargin: "400px", scrollMargin: "400px" };

/** Máy ít bộ nhớ hoặc ít nhân. Trình duyệt không cho biết thì coi như máy khoẻ. */
export const isWeak = () => (navigator.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4;

/**
 * @param {Iterable<HTMLVideoElement>} list mỗi clip để ảnh bìa ở `data-poster`
 * @returns {{ rest: (on: boolean) => void }} `rest(true)` cho cả dãy nghỉ
 */
export function showClips(list, { ratio = 0.35 } = {}) {
  const clips = [...list];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const most = calm ? 0 : isWeak() ? 2 : matchMedia("(pointer: coarse)").matches ? 3 : clips.length;
  const seen = new Set();
  let resting = false;

  function sort() {
    let left = resting ? 0 : most;
    for (const clip of clips) {
      if (seen.has(clip) && left-- > 0) {
        if (clip.paused) clip.play().catch(() => {});
      } else if (!clip.paused) clip.pause();
    }
  }
  const covers = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.poster = target.dataset.poster;
      covers.unobserve(target);
    }
  }, near);
  const eyes = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) seen[isIntersecting ? "add" : "delete"](target);
    sort();
  }, { threshold: ratio });
  for (const clip of clips) {
    covers.observe(clip);
    if (most) eyes.observe(clip);
  }
  return {
    rest(on) {
      resting = on;
      sort();
    },
  };
}
