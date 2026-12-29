// Viết lời bài hát thành code của nhiều ngôn ngữ, và đọc ngược code về lời. Không đụng DOM.

const quoted = (s) => `"${s.replace(/"/g, "'")}"`;
const sql = (s) => `'${s.replace(/'/g, "’")}'`;
const text = (s) => s.replace(/[<>]/g, "");

/** open: các dòng mở khối, close: dòng đóng khối, lines: mỗi câu hát lấy lần lượt một mẫu. */
export const LANGUAGES = {
  js: {
    label: "JavaScript",
    open: (n) => `async function ${n.camel}() {`,
    close: "}",
    lines: [
      (s) => `const tim = ${quoted(s)};`,
      (s) => `await nho(${quoted(s)});`,
      (s) => `// ${s}`,
      (s) => `let em = ${quoted(s)};`,
      (s) => `yeu.push(${quoted(s)});`,
      (s) => `console.log(${quoted(s)});`,
    ],
  },
  py: {
    label: "Python",
    open: (n) => `def ${n.snake}():`,
    lines: [
      (s) => `print(${quoted(s)})`,
      (s) => `em = ${quoted(s)}`,
      (s) => `# ${s}`,
      (s) => `nho.append(${quoted(s)})`,
      (s) => `yield ${quoted(s)}`,
      (s) => `if anh: yeu(${quoted(s)})`,
    ],
  },
  java: {
    label: "Java",
    open: (n) => `void ${n.camel}() {`,
    close: "}",
    lines: [
      (s) => `String tim = ${quoted(s)};`,
      (s) => `nho.add(${quoted(s)});`,
      (s) => `// ${s}`,
      (s) => `System.out.println(${quoted(s)});`,
      (s) => `throw new Nho(${quoted(s)});`,
    ],
  },
  sql: {
    label: "SQL",
    open: () => "BEGIN;",
    close: "COMMIT;",
    lines: [
      (s) => `SELECT ${sql(s)} FROM tim;`,
      (s) => `UPDATE em SET nho = ${sql(s)};`,
      (s) => `-- ${s}`,
      (s) => `INSERT INTO yeu VALUES (${sql(s)});`,
    ],
  },
  cpp: {
    label: "C++",
    open: () => "int main() {",
    close: "}",
    lines: [
      (s) => `cout << ${quoted(s)};`,
      (s) => `string em = ${quoted(s)};`,
      (s) => `// ${s}`,
      (s) => `nho.push_back(${quoted(s)});`,
      (s) => `auto tim = ${quoted(s)};`,
    ],
  },
  html: {
    label: "HTML",
    open: (n) => `<div class="${n.camel}">`,
    close: "</div>",
    lines: [
      (s) => `<h1>${text(s)}</h1>`,
      (s) => `<p>${text(s)}</p>`,
      (s) => `<!-- ${text(s)} -->`,
      (s) => `<button>${text(s)}</button>`,
    ],
  },
  go: {
    label: "Go",
    open: (n) => `func ${n.camel}() {`,
    close: "}",
    lines: [
      (s) => `tim := ${quoted(s)}`,
      (s) => `fmt.Println(${quoted(s)})`,
      (s) => `// ${s}`,
      (s) => `go yeu(${quoted(s)})`,
      (s) => `defer nho(${quoted(s)})`,
    ],
  },
  rust: {
    label: "Rust",
    open: (n) => `fn ${n.snake}() {`,
    close: "}",
    lines: [
      (s) => `let tim = ${quoted(s)};`,
      (s) => `println!(${quoted(s)});`,
      (s) => `// ${s}`,
      (s) => `nho.push(${quoted(s)});`,
      (s) => `let mut em = ${quoted(s)};`,
    ],
  },
  bash: {
    label: "Bash",
    open: () => "#!/bin/bash",
    lines: [
      (s) => `git commit -m ${quoted(s)}`,
      (s) => `echo ${quoted(s)}`,
      (s) => `# ${s}`,
      (s) => `export TIM=${quoted(s)}`,
    ],
  },
  php: {
    label: "PHP",
    open: (n) => `function ${n.camel}() {`,
    close: "}",
    lines: [
      (s) => `$tim = ${quoted(s)};`,
      (s) => `echo ${quoted(s)};`,
      (s) => `// ${s}`,
      (s) => `$nho[] = ${quoted(s)};`,
    ],
  },
};

const MIX_LINES = 3; // chế độ trộn: mỗi ngôn ngữ giữ ba câu rồi đổi
const BLOCK_NAMES = ["nho em", "ngay mua", "loi hua", "dem dai", "ve ben anh"];

/** Tên bài viết kiểu tên hàm, không dấu. */
export function codeNames(title) {
  const words = title
    .normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d")
    .toLowerCase().match(/[a-z0-9]+/g)?.slice(0, 4) || [];
  if (!words.length || /^\d/.test(words[0])) words.unshift("bai", "hat");
  return {
    camel: words.map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join(""),
    snake: words.join("_"),
  };
}

/**
 * @param {string[]} lyrics từng câu hát
 * @param {string} lang khoá trong LANGUAGES, hoặc "mix"
 * @returns {{ body: string, from: number | null }[]} from: số thứ tự câu hát, null là dòng khung của code
 */
export function writeCode(lyrics, lang, title = "") {
  const keys = Object.keys(LANGUAGES);
  const size = lang === "mix" ? MIX_LINES : lyrics.length;
  const out = [];
  for (let at = 0, block = 0; at < lyrics.length; at += size, block++) {
    const { open, close, lines } = LANGUAGES[lang === "mix" ? keys[block % keys.length] : lang];
    out.push({ body: open(codeNames(block ? BLOCK_NAMES[(block - 1) % BLOCK_NAMES.length] : title)), from: null });
    lyrics.slice(at, at + size).forEach((s, i) => {
      // Vòng trộn thứ hai lấy mẫu khác vòng đầu.
      const pick = lang === "mix" ? i + Math.floor(block / keys.length) * MIX_LINES : i;
      out.push({ body: `  ${lines[pick % lines.length](s)}`, from: at + i });
    });
    if (close) out.push({ body: close, from: null });
  }
  return out;
}

const FRAME = [
  /[{[(]$/, /^[}\])]+[;,)]*$/, /^#!/, /^(BEGIN|COMMIT);$/, /^<\/?\w[^<>]*>$/, /^(async )?(def|class)\s+\w+.*:$/,
];
const COMMENT = /^((?:\/\/|#|--)\s+)(.+?)()$/;
const ANGLE = [/^(<!--\s*)(.+?)(\s*-->)$/, /^(<(\w+)[^<>]*>)([^<>]+)(<\/\2>)$/];

/**
 * Nhận ra một dòng là lời thường, lời bọc trong code, dòng khung hay code khác.
 * @returns {{ kind: "plain" | "code" | "frame" } | { kind: "lyric", lyric: string, head: number, tail: number }}
 * head, tail: số ký tự code đứng trước và sau phần lời
 */
export function readCode(line) {
  const code = line.trim();
  if (FRAME.some((re) => re.test(code))) return { kind: "frame" };
  const size = (s) => Array.from(s).length;
  const found = (head, lyric, tail) => ({ kind: "lyric", lyric, head: size(head), tail: size(tail) });

  let m = code.match(COMMENT) || code.match(ANGLE[0]);
  if (m) return found(m[1], m[2], m[3]);
  m = code.match(ANGLE[1]);
  if (m) return found(m[1], m[3], m[4]);

  m = code.match(/^(.*?)(["'])(.*)\2([^"']*)$/);
  if (m?.[3]) {
    const [, before, quote, lyric, after] = m;
    // Lời thường cũng có thể có ngoặc kép, nên phải thấy dấu hiệu của code ngay cạnh chuỗi.
    const isCode = /(=|<<|<-|[\w!]\()\s*$/.test(before) || /^(echo|yield|return|git commit -m) $/.test(before)
      || (/^[A-Za-z][\w.() ]*$/.test(before) && /;$/.test(after));
    if (isCode) return found(before + quote, lyric, quote + after);
  }
  return { kind: /[;{}]$/.test(code) || /^(const|let|var)\s+[\p{L}\w$]+\s*=/u.test(code) ? "code" : "plain" };
}

/** Phần lời trong một dòng, để hiện cho người dùng nhận ra câu đang hát. */
export function lyricOf(line) {
  const read = readCode(line);
  return read.kind === "lyric" ? read.lyric : line.trim();
}
