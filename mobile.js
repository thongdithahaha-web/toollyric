// Studio trên điện thoại: ba phím ở đáy đổi bảng chỉnh, video luôn nằm trên màn hình.

const narrow = matchMedia("(max-width: 760px)");
const touch = matchMedia("(pointer: coarse)");
const body = document.body;
const tabs = [...document.querySelectorAll(".tabbar [data-tab]")];

/** Mở một bảng; để trống là đóng bảng cho video to ra. */
export function showTab(name) {
  body.dataset.tab = name;
  for (const b of tabs) {
    const on = b.dataset.tab === name;
    b.classList.toggle("down", on);
    b.setAttribute("aria-pressed", String(on));
  }
}

for (const b of tabs) {
  b.addEventListener("click", () => showTab(body.dataset.tab === b.dataset.tab ? "" : b.dataset.tab));
}

let lastTab = "script";
document.getElementById("preview-canvas").addEventListener("click", () => {
  if (!narrow.matches || body.classList.contains("is-syncing") || body.classList.contains("is-reel")) return;
  if (body.dataset.tab) {
    lastTab = body.dataset.tab;
    showTab("");
  } else {
    showTab(lastTab);
  }
});

// Bàn phím ảo che nửa màn hình, nên lúc gõ lời thì nhường hết chỗ cho ô soạn.
const pane = document.querySelector(".pane-script");
pane.addEventListener("focusin", (e) => {
  if (narrow.matches && touch.matches && e.target.matches("input, textarea") && !e.target.readOnly) {
    body.classList.add("is-writing");
  }
});
pane.addEventListener("focusout", (e) => {
  if (!e.relatedTarget?.matches?.(".pane-script input, .pane-script textarea")) body.classList.remove("is-writing");
});
document.getElementById("btn-write-done").addEventListener("click", () => {
  document.activeElement?.blur();
  body.classList.remove("is-writing");
});

// iPhone tự phóng to trang khi chạm vào ô chữ nhỏ hơn 16px; khoá mức này thì vẫn chụm tay phóng to được.
if (CSS.supports("-webkit-touch-callout", "none")) {
  document.querySelector('meta[name="viewport"]').content += ", maximum-scale=1";
}

// Safari không thu nhỏ trang khi bàn phím hiện, phải tự đo phần còn nhìn thấy.
const vv = window.visualViewport;
function fit() {
  if (!narrow.matches || vv.scale > 1.01) return;
  document.documentElement.style.setProperty("--app-h", `${Math.round(vv.height)}px`);
  if (body.classList.contains("is-writing")) window.scrollTo(0, 0);
}
if (vv) {
  vv.addEventListener("resize", fit);
  vv.addEventListener("scroll", fit);
  narrow.addEventListener("change", fit);
  fit();
}

showTab("script");
