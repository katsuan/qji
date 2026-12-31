// ふたりでことば探しの決まり：めくった順番（moves）だけから、いまの場面を決める。画面には触らない
// 役は最後まで同じ（ヒントを出す人・当てる人）。○×の地図は1枚で、見るのはヒントを出す人だけ
// 2台のスマホは通信しない。同じ順番で押せば、同じ場面になる
// 読まれるところ：js/duo.js（import）
import { mulberry32 } from "./rng.js?v=202612312241";

export const TURNS = 6; // ヒントを出せる回数
export const END = -1; // moves の中の「次のヒントへ」。ほかはめくったカードの番号（0〜24）

// result は draw("duo") の結果。返すもの：
//   turns：残りの回数　found：見つけたか（カードごと）　missed：はずれだったか（カードごと）
//   left：まだの正解の数　over："win"・"out"・"turns"・""　last：最後にめくったカードと答え
export function replay({ key }, moves) {
  const s = { turns: TURNS, found: key.map(() => false), missed: key.map(() => false), left: key.filter((k) => k === "g").length, over: "", last: null };
  // このヒントはおしまい。次のヒントへ
  const next = () => {
    s.turns -= 1;
    if (!s.turns) s.over = "turns";
  };
  for (const move of moves) {
    if (s.over) break;
    if (move === END) {
      s.last = null;
      next();
      continue;
    }
    if (!canFlip(s, move)) continue;
    const answer = key[move];
    s.last = { card: move, answer };
    if (answer === "x") s.over = "out";
    else if (answer === "g") {
      // ○のあいだは、何個でも続けてめくれる（回数は減らない）
      s.found[move] = true;
      s.left -= 1;
      if (!s.left) s.over = "win";
    } else {
      s.missed[move] = true;
      next();
    }
  }
  return s;
}

// いま、そのカードをめくれるか（もうめくったものは、めくれない）
export const canFlip = (s, i) => !s.over && Number.isInteger(i) && i >= 0 && i < s.found.length && !s.found[i] && !s.missed[i];

// 「役を替えてもう1回」のタネ：いまのタネから決まるので、2台とも押せば、さそい直さなくても同じ盤になる
export const nextSeed = (seed) => Math.floor(mulberry32(seed ^ 0x5bd1e995)() * 4294967296);
