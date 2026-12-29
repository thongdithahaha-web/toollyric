// Chữ của từng kiểu quà: đoạn code gõ tên người nhận, câu cuối, và lời nhắn gợi ý.

/** Tên đặt trong dấu nháy của code thì dấu nháy và gạch chéo phải bỏ. */
const quoted = (name) => name.replace(/["'\\]/g, "");
const fileName = (name) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 14);

export const WORDS = {
  love: {
    label: "Người yêu",
    file: (to) => `gui_${fileName(to) || "cau"}.js`,
    code: (to, from) => [`const cau = "${quoted(to)}";`, "let thuong = 99;", "", "while (cau.o_day) {", "  thuong++; // không dừng được", "}", "", from ? `gui(cau, "${quoted(from)}");` : "gui(cau, thuong);"],
    last: (to) => `Thương ${to}`,
    hints: [
      "Cảm ơn vì đã ở đây. Ngày nào có cậu cũng thành ngày vui.",
      "Anh không giỏi nói nên anh gói hết vào đây. Thương em.",
      "Em không giỏi nói nên em gói hết vào đây. Thương anh.",
      "Nếu được chọn lại từ đầu, mình vẫn chọn cậu.",
    ],
  },
  birthday: {
    label: "Sinh nhật",
    file: (to) => `sinh_nhat_${fileName(to) || "cau"}.py`,
    code: (to) => ["# hôm nay là ngày đặc biệt", `ten = "${quoted(to)}"`, "tuoi += 1", "", 'banh = Banh(vi="dâu")', "while chua_uoc(ten):", "    giu_nen_sang(banh)", "", "thoi_nen(ten)"],
    last: () => "Chúc mừng sinh nhật",
    hints: [
      "Sinh nhật vui vẻ! Tuổi mới bớt thức khuya, thêm nhiều chuyện hay để kể nhé.",
      "Mong mọi điều cậu ước tối nay đều chạy một phát là được, không lỗi dòng nào.",
      "Thêm một tuổi, vẫn là người mình quý nhất hội.",
      "Chúc mừng sinh nhật! Bánh để dành phần mình nha.",
    ],
  },
  tet: {
    label: "Năm mới",
    file: (to) => `chuc_tet_${fileName(to) || "ban"}.sql`,
    code: (to) => ["-- đầu năm chạy một lần", "SELECT lộc, tài, bình_an", "FROM năm_mới", `WHERE tên = '${quoted(to)}'`, "  AND buồn = 0", "LIMIT vô_hạn;"],
    last: () => "Chúc mừng năm mới",
    hints: [
      "Năm mới bình an, học hành suôn sẻ, lì xì đầy túi.",
      "Chúc cả nhà mình một năm nhiều sức khoẻ, nhiều tiếng cười.",
      "Năm cũ cảm ơn nhiều. Năm mới mình lại đi chơi tiếp nhé.",
      "Con chúc bố mẹ năm mới mạnh khoẻ. Con thương bố mẹ nhiều.",
    ],
  },
  friend: {
    label: "Bạn thân",
    file: (to) => `hoi_${fileName(to) || "ban"}.cpp`,
    code: (to) => ["#include <ban_than>", "", "while (true) {", `  di_an("${quoted(to)}");`, "  ke_chuyen_cuoi();", "  khong_bao_gio_chan();", "}", "// cảnh báo: vòng lặp vô tận"],
    last: () => "Bạn thân số một",
    hints: [
      "Cảm ơn vì đã chịu đựng tớ từng ấy năm. Hợp đồng gia hạn vô thời hạn nhé.",
      "Đi đâu cũng được, miễn là có cậu đi cùng.",
      "Không cần dịp gì hết, tự nhiên muốn tặng thôi.",
      "Ngày nào mệt quá thì mở lại cái này nha.",
    ],
  },
};
export const SECRET = "một người bí mật";

/** Dịp gần nhất trong năm, để chọn sẵn cho khách. */
export function dueLook(now = new Date()) {
  const day = (now.getMonth() + 1) * 100 + now.getDate();
  if ((day >= 210 && day <= 214) || (day >= 301 && day <= 308) || (day >= 1014 && day <= 1020)) return "love";
  return day >= 1220 || day < 210 ? "tet" : "birthday";
}

const TET = ["2027-02-06", "2028-01-26", "2029-02-13", "2030-02-02", "2031-01-23"]; // mùng một theo lịch Việt Nam
const DAYS = [["01-01", "năm mới", "tet"], ["02-14", "Valentine", "love"], ["03-08", "8/3", "love"], ["10-20", "20/10", "love"], ["12-24", "Giáng sinh", "friend"]];

/** Ngày để tặng quà sắp tới: `{ look, name, days }`, `days` là số ngày còn lại, 0 là hôm nay. Còn xa quá thì null. */
export function nextDay(now = new Date(), most = 40) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const year = now.getFullYear();
  const all = [
    ...[year, year + 1].flatMap((y) => DAYS.map(([day, name, look]) => ({ at: Date.parse(`${y}-${day}`), name, look }))),
    ...TET.map((day) => ({ at: Date.parse(day), name: "Tết", look: "tet" })),
  ];
  const [next] = all.filter(({ at }) => at >= today).sort((a, b) => a.at - b.at);
  const days = Math.round((next.at - today) / 86_400_000);
  return days > most ? null : { look: next.look, name: next.name, days };
}

/** "Còn 3 ngày là năm mới", hoặc rỗng khi chưa gần dịp nào. */
export function dayWords(now) {
  const next = nextDay(now);
  if (!next) return "";
  return next.days > 1 ? `Còn ${next.days} ngày là ${next.name}` : `${next.days ? "Mai" : "Hôm nay"} là ${next.name}`;
}

/** Từ khoá tìm nhạc trên TikTok cho từng dịp. */
export const FIND = {
  love: { name: "nhạc tình yêu", ask: "nhạc tình yêu remix" },
  birthday: { name: "nhạc sinh nhật", ask: "nhạc chúc mừng sinh nhật remix" },
  tet: { name: "nhạc năm mới", ask: "nhạc tết remix" },
  friend: { name: "nhạc bạn thân", ask: "nhạc bạn thân remix" },
};

const WORD = /(\/\/.*|--.*|#(?!include).*)|("[^"]*"?|'[^']*'?|<\w+>?)|(#include|const|let|while|true|SELECT|FROM|WHERE|AND|LIMIT|for)(?!\p{L}|\w)|([\p{L}_][\p{L}\w]*)(?=\()|(\d+)|([\p{L}_][\p{L}\w]*)|(\s+)|(.)/gu;
const KINDS = ["note", "text", "key", "call", "number", "name", "space", "mark"];
/** Cắt một dòng code thành từng mẩu để tô màu. */
export const paintCode = (row) => [...row.matchAll(WORD)].map((m) => ({ text: m[0], kind: KINDS[m.slice(1).findIndex((x) => x !== undefined)] }));
