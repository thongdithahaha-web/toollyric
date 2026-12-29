// Nhạc Việt remix nhiều người nghe trên TikTok, chọn theo lượt xem ngày 29/12/2026. Trình duyệt và máy chủ dùng chung file này.
// Web không giữ file nhạc nào: khách chạm tên bài thì máy chủ lấy tiếng từ chính clip đó, y như lúc khách tự dán link.
// `clips` là [mã clip, tên kênh]; clip đầu không lấy được thì thử clip sau. Chủ nhạc muốn gỡ bài nào thì xoá dòng đó, kèm chỗ nhắc tới nó ở HITS_FOR.

export const HITS = {
  thanhdo: { name: "Thành Đô", clips: [["7710588902892965140", "shengyucapcut"], ["7709393636579937544", "hnh_theend"]] },
  comita: { name: "Có Mình Và Ta", clips: [["7698973032055917844", "pbao.music.208"], ["7695013814139424021", "vuanh_lyrics"]] },
  bonghoa: { name: "Bông Hoa Đẹp Nhất", clips: [["7702604974580108551", "tramnhacht0605"], ["7697499053134794005", "ngtrung9355"]] },
  haiphut: { name: "Hai Phút Hơn", clips: [["7691245772481826068", "nphmusic24"], ["7687448853628407061", "nghe.nhc.chill75"]] },
  sinhnhat: { name: "Mừng Sinh Nhật", clips: [["7278519719605439762", "thmphm74"], ["7493753580290051346", "g5r.house"]] },
  tetdongday: { name: "Tết Đong Đầy", clips: [["7707175227411041544", "tuankiet.music"], ["7722736265547762996", "pbao.music.208"]] },
  tetsumvay: { name: "Tết Sum Vầy", clips: [["7264583694432685314", "horemix2023"]] },
  menuoi: { name: "Về Mẹ Nuôi", clips: [["7721000501441088769", "pnent"], ["7722153764668329217", "daimeoremixreal"]] },
};
export const HITS_FOR = {
  love: ["thanhdo", "comita", "haiphut", "bonghoa"],
  birthday: ["sinhnhat", "comita", "thanhdo", "haiphut"],
  tet: ["tetdongday", "menuoi", "tetsumvay", "thanhdo"],
  friend: ["haiphut", "comita", "thanhdo", "bonghoa"],
};

export const clipLink = ([id, by]) => `https://www.tiktok.com/@${by}/video/${id}`;
const LINKS = new Set(Object.values(HITS).flatMap(({ clips }) => clips.map(clipLink)));
/** Link này có nằm trong danh sách của web không. */
export const isHit = (link) => LINKS.has(link);
