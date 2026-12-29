// Hộp quà mèo vẽ bằng SVG cho nút và thẻ trên trang: cùng dáng với hộp trong món quà (catBox ở scene.js) mà không phải tải phần vẽ canvas.
// Ba nhóm .hop-* nhún theo nhịp chung trong base.css.

const PINK = { face: "#ff8db0", side: "#d9527f", panel: "#ffc2d5", blush: "#ff7fa8", bow: "#ffd970", knot: "#dfa62f" };
const COLORS = {
  love: PINK,
  birthday: PINK,
  tet: { face: "#ffcf4d", side: "#d18f1c", panel: "#ffe69b", blush: "#ffab5c", bow: "#ff6d7a", knot: "#a5122b" },
  friend: { face: "#b996f2", side: "#8259c4", panel: "#dccafc", blush: "#ff9fc4", bow: "#ffd970", knot: "#dfa62f" },
};

const INK = "#4b2142";
/** Màu nền của từng dịp: mặt thẻ, thành thẻ, màu chữ. */
export const GROUNDS = { love: ["#3a1238", "#210921", "#ffe3ec"], birthday: ["#8fd0ff", "#5aa3da", INK], tet: ["#c5213a", "#8c1026", "#fff0c2"], friend: ["#8fe3c0", "#54b48c", INK] };
const rect = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const both = (draw) => draw(-1) + draw(1);

/** @param {"love" | "birthday" | "tet" | "friend"} look */
export function boxSvg(look) {
  const c = COLORS[look] ?? PINK;
  const body = [
    rect(-270, -380, 540, 380, 96, c.side), rect(-270, -430, 540, 380, 96, c.face), rect(-212, -372, 424, 266, 78, c.panel),
    both((s) => `<ellipse cx="${s * 146}" cy="-202" rx="32" ry="21" fill="${c.blush}"/><circle cx="${s * 84}" cy="-262" r="32" fill="${INK}"/><circle cx="${s * 84 + 11}" cy="-274" r="10" fill="#fff"/>`),
    `<path d="M-50-202Q-25-166 0-202Q25-166 50-202" fill="none" stroke="${INK}" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/>`,
  ];
  const lid = [
    both((s) => `<path d="M${s * 262}-500L${s * 236}-624L${s * 128}-540Z" fill="${c.face}" stroke="${c.face}" stroke-width="34" stroke-linejoin="round"/><path d="M${s * 240}-530L${s * 226}-598L${s * 170}-548Z" fill="${c.panel}"/>`),
    rect(-304, -502, 608, 118, 50, c.side), rect(-304, -536, 608, 118, 50, c.face), rect(-44, -536, 88, 118, 8, c.bow),
    both((s) => `<path d="M${s * 14}-552Q${s * 74}-668 ${s * 138}-634Q${s * 164}-574 ${s * 14}-546Z" fill="${c.bow}" stroke="${c.bow}" stroke-width="26" stroke-linejoin="round"/><ellipse cx="${s * 92}" cy="-598" rx="24" ry="13" transform="rotate(${s * -29} ${s * 92} -598)" fill="${c.knot}"/>`),
    rect(-36, -594, 72, 66, 26, c.knot),
  ];
  const part = (name, shapes) => `<g class="${name}"><g transform="translate(32 67) scale(0.097)">${shapes.join("")}</g></g>`;
  return `<svg class="hop" viewBox="0 0 64 72" aria-hidden="true"><ellipse class="hop-shade" cx="32" cy="68" rx="25" ry="3.4"/>${part("hop-body", body)}${part("hop-top", lid)}</svg>`;
}
