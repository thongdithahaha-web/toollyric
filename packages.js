// Bảng nạp Xu, dùng chung cho trang chủ, ví trong Studio và máy chủ. Các gói nằm ở src/pricing.mjs, ở đây không ghi lại số nào.

/** Nạp `vnd` đồng thì được bao nhiêu Xu. Số tiền nằm giữa hai gói thì tặng theo tỉ lệ của gói dưới, làm tròn xuống nghìn. */
export function xuFor(packages, vnd) {
  const tier = packages.findLast((p) => vnd >= p.vnd);
  const bonus = tier ? Math.floor((vnd * tier.bonusXu) / tier.vnd / 1000) * 1000 : 0;
  return { total: vnd + bonus, bonus };
}

/** Gói kế tiếp, hoặc null khi đã ở mức cao nhất. */
export const nextTier = (packages, vnd) => packages.find((p) => p.vnd > vnd) ?? null;

/** Số tiền gợi ý để đủ `xu`, luôn kết ở 9.000đ như các gói. */
export const priceFor = (xu, least) => Math.max(least, Math.ceil((xu - 9000) / 10000) * 10000 + 9000);

/**
 * Các dòng của bảng giá.
 * @param {number} videoXu giá một video 1080p dài 30 giây
 * @param {(p: { vnd: number }) => HTMLElement} make tạo thẻ bọc: nút trong ví, link ở trang chủ
 */
export function packageRows(packages, videoXu, make) {
  const vn = (n) => n.toLocaleString("vi-VN");
  return packages.map((p) => {
    const row = make(p);
    row.classList.add("pkg");
    row.classList.toggle("pick", Boolean(p.pick));
    row.dataset.vnd = p.vnd;
    row.innerHTML = `
      <span class="pkg-vnd">${vn(p.vnd)}đ</span>
      <span class="pkg-xu"><strong>${vn(p.totalXu)} Xu</strong><small>${vn(Math.floor(p.totalXu / videoXu))} video</small></span>
      ${p.bonusXu ? `<span class="pkg-more">Đã tặng ${vn(p.bonusXu)}</span>` : ""}
      ${p.pick ? `<span class="pkg-pick">Nên chọn</span>` : ""}`;
    return row;
  });
}
