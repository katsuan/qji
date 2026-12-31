// QR コード：確かめるリンクを QR の画像にする
// リンクには名前が入るので、外のサービスには渡さず、この端末の中だけで作る
// 作り方は QR コードの規格（ISO/IEC 18004）のバイトモード。大きさ（型番）は 25 まで（それより細かいと、画面からカメラで読みにくい）
// 読まれるところ：app.js（import）
const MAX_VERSION = 25;
const QUIET = 4; // まわりの白い余白（マス）

// 型番 1〜25 ごとの、誤り訂正の数（1かたまりあたり）とかたまりの数。L は約7%、M は約15%まで欠けても読める
const LEVELS = {
  M: {
    bits: 0,
    ecc: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28],
    blocks: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21]
  },
  L: {
    bits: 1,
    ecc: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26],
    blocks: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12]
  }
};

// 位置合わせの小さな四角の、まん中の座標
function alignCenters(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const last = version * 4 + 10;
  return [6, ...Array.from({ length: count - 1 }, (_, i) => last - (count - 2 - i) * step)];
}

// データと誤り訂正に使えるバイト数（決まった模様を除いたマス ÷ 8）
function totalBytes(version) {
  const size = version * 4 + 17;
  const n = alignCenters(version).length;
  let cells = size * size - 3 * 64 - 31 - 2 * (size - 16);
  if (n) cells -= (n * n - 3) * 25 - (n - 2) * 2 * 5;
  if (version >= 7) cells -= 36;
  return Math.floor(cells / 8);
}
const dataBytes = (version, level) => totalBytes(version) - level.ecc[version - 1] * level.blocks[version - 1];
const lengthBits = (version) => (version < 10 ? 8 : 16);

// 入る中でいちばん小さい型番。小さいうち（12 まで）は欠けに強い M、長いリンクは細かくなりすぎないよう L
function pickSize(length) {
  for (const [level, max] of [[LEVELS.M, 12], [LEVELS.L, MAX_VERSION]]) {
    for (let version = 1; version <= max; version += 1) {
      if (4 + lengthBits(version) + length * 8 <= dataBytes(version, level) * 8) return { version, level };
    }
  }
  return null;
}

// ---- 誤り訂正（リード・ソロモン符号） ----
function mul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}
function divisor(degree) {
  const poly = [...Array(degree - 1).fill(0), 1];
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) poly[j] = mul(poly[j], root) ^ (poly[j + 1] || 0);
    root = mul(root, 2);
  }
  return poly;
}
function remainder(data, poly) {
  const rest = Array(poly.length).fill(0);
  for (const b of data) {
    const factor = b ^ rest.shift();
    rest.push(0);
    poly.forEach((c, i) => (rest[i] ^= mul(c, factor)));
  }
  return rest;
}

// 文字のバイト列 → 誤り訂正を足して、かたまりを混ぜて並べたバイト列
function codewords(bytes, version, level) {
  const capacity = dataBytes(version, level);
  const bits = [];
  const push = (value, n) => {
    for (let i = n - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  push(4, 4); // バイトモード
  push(bytes.length, lengthBits(version));
  bytes.forEach((b) => push(b, 8));
  push(0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);

  const count = level.blocks[version - 1];
  const poly = divisor(level.ecc[version - 1]);
  const short = Math.floor(capacity / count);
  const longFrom = count - (capacity % count); // ここから後ろのかたまりは1バイト長い
  const blocks = [];
  for (let i = 0, at = 0; i < count; i += 1) {
    const part = data.slice(at, (at += short + (i >= longFrom ? 1 : 0)));
    blocks.push({ part, ecc: remainder(part, poly) });
  }
  const out = [];
  for (let i = 0; i <= short; i += 1) blocks.forEach((b) => i < b.part.length && out.push(b.part[i]));
  for (let i = 0; i < poly.length; i += 1) blocks.forEach((b) => out.push(b.ecc[i]));
  return out;
}

// ---- マスを塗る ----
const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
];

// 読みにくさの点数（同じ色の続き・2×2 のかたまり・目印に似た並び・白黒のかたより）。小さいほど読みやすい
function penalty(grid) {
  const size = grid.length;
  let score = 0;
  let dark = 0;
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]))];
  for (const line of lines) {
    const text = line.map((c) => (c ? 1 : 0)).join("");
    for (const run of text.match(/0{5,}|1{5,}/g) || []) score += run.length - 2;
    for (const mark of ["10111010000", "00001011101"]) for (let i = text.indexOf(mark); i >= 0; i = text.indexOf(mark, i + 1)) score += 40;
  }
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      if (grid[y][x]) dark += 1;
      if (x && y && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) score += 3;
    }
  return score + Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
}

// 文字を QR のマス（true が黒の2次元の配列）にする。長すぎて入らないときは null
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const pick = pickSize(bytes.length);
  if (!pick) return null;
  const { version, level } = pick;
  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => Array(size).fill(false));
  const put = (x, y, on) => {
    grid[y][x] = Boolean(on);
    fixed[y][x] = true;
  };

  // 点線
  for (let i = 0; i < size; i += 1) {
    put(6, i, i % 2 === 0);
    put(i, 6, i % 2 === 0);
  }
  // 3つの角の目印
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
    for (let dy = -4; dy <= 4; dy += 1)
      for (let dx = -4; dx <= 4; dx += 1) {
        const x = cx + dx, y = cy + dy, far = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) put(x, y, far !== 2 && far !== 4);
      }
  // 位置合わせの小さな四角（角の目印と重なる3つは置かない）
  const centers = alignCenters(version);
  const last = centers.length - 1;
  centers.forEach((cx, i) =>
    centers.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) put(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    })
  );
  // 型番（7 から）
  if (version >= 7) {
    let rest = version;
    for (let i = 0; i < 12; i += 1) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const bits = (version << 12) | rest;
    for (let i = 0; i < 18; i += 1) {
      const a = size - 11 + (i % 3), b = Math.floor(i / 3), on = (bits >>> i) & 1;
      put(a, b, on);
      put(b, a, on);
    }
  }
  // 誤り訂正の強さと、マスクの番号
  const putFormat = (mask) => {
    const value = (level.bits << 3) | mask;
    let rest = value;
    for (let i = 0; i < 10; i += 1) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const bits = ((value << 10) | rest) ^ 0x5412;
    const on = (i) => (bits >>> i) & 1;
    for (let i = 0; i <= 5; i += 1) put(8, i, on(i));
    put(8, 7, on(6));
    put(8, 8, on(7));
    put(7, 8, on(8));
    for (let i = 9; i < 15; i += 1) put(14 - i, 8, on(i));
    for (let i = 0; i < 8; i += 1) put(size - 1 - i, 8, on(i));
    for (let i = 8; i < 15; i += 1) put(8, size - 15 + i, on(i));
    put(8, size - 8, true);
  };
  putFormat(0); // 場所だけ先に取る

  // 中身を、右下から2列ずつ、上・下とジグザグに置く
  const words = codewords(bytes, version, level);
  let at = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v += 1)
      for (let j = 0; j < 2; j += 1) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
        if (fixed[y][x] || at >= words.length * 8) continue;
        grid[y][x] = ((words[at >>> 3] >>> (7 - (at & 7))) & 1) === 1;
        at += 1;
      }
  }

  // 8つのマスクのうち、いちばん読みやすいもの
  const flip = (mask) => {
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (!fixed[y][x] && MASKS[mask](x, y)) grid[y][x] = !grid[y][x];
  };
  let best = 0;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    flip(mask);
    putFormat(mask);
    const score = penalty(grid);
    if (score < bestScore) [best, bestScore] = [mask, score];
    flip(mask);
  }
  flip(best);
  putFormat(best);
  return grid;
}

// QR の画像（PNG の Blob）。下に題と小さな文字を入れる。リンクが長すぎて入らないときは null
export function qrImage(text, { title, sub }) {
  const grid = qrMatrix(text);
  if (!grid) return Promise.resolve(null);
  const cells = grid.length + QUIET * 2;
  const cell = Math.max(6, Math.floor(1000 / cells)); // 1マスは整数の画素（にじませない）
  const width = cell * cells;
  const canvas = Object.assign(document.createElement("canvas"), { width, height: width + 128 });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  grid.forEach((row, y) => row.forEach((on, x) => on && ctx.fillRect((x + QUIET) * cell, (y + QUIET) * cell, cell, cell)));
  const font = getComputedStyle(document.body).fontFamily;
  ctx.textAlign = "center";
  ctx.fillStyle = "#3a2a2b";
  ctx.font = `700 44px ${font}`;
  ctx.fillText(title, width / 2, width + 32, width - 64);
  ctx.fillStyle = "#6e5b5c";
  ctx.font = `400 32px ${font}`;
  ctx.fillText(sub, width / 2, width + 88, width - 64);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("qr"))), "image/png"));
}
