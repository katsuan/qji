// 画面：ワードウルフを遊ぶあいだ（答えの画面は js/result.js の renderResult）
//   playWolf … はじめた人の画面。QR でそれぞれのスマホから見るか、この1台を回して見る → 話し合い → 答え
//   joinWolf … QR・リンクから参加した人の画面。自分の名前を選んで、自分のことばを見るだけ（答えは出さない）
// 読まれるところ：app.js・js/form.js（import）
import { $, esc } from "./modes.js?v=202612312241";
import { hideShare, showResultCard, showShare } from "./result.js?v=202612312241";

const GUARD_MS = 500; // 画面が変わってすぐの二度押しで、ことばを見のがさない・次の人のことばを見ないように
const HOST_KEY = "qji:wolf"; // はじめた人：途中のもの { seed, input }（閉じても答えまで進めるように）
const ME_KEY = "qji:wolf-me"; // 参加した人：選んだ名前 { seed, i }

// 端末に残したものを読む（ない・壊れているときは null）
function load(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v && Number.isInteger(v.seed) ? v : null;
  } catch {
    return null;
  }
}

// 端末に残す（null なら消す）
function save(key, v) {
  try {
    if (v) localStorage.setItem(key, JSON.stringify(v));
    else localStorage.removeItem(key);
  } catch {
    // 保存できない環境でも、開いているあいだは遊べる
  }
}

// はじめた人の途中のもの { seed, input }。ないときは null
export const savedWolf = () => {
  const v = load(HOST_KEY);
  return v?.input && Array.isArray(v.input.names) ? v : null;
};

// 1つの画面を出す。buttons は [文字, 押したとき, 種類（main か sub）]
function screen(html, buttons) {
  const shownAt = Date.now();
  hideShare();
  $("resultBody").innerHTML = `<div class="wolf">${html}</div>`; // qcheck-ok: W1 名前とことばは、呼ぶ側で esc してから渡す
  const box = $("resultBody").firstElementChild;
  buttons.forEach(([label, action, kind]) => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: label, className: kind === "main" ? "draw" : "ls-button is-block" });
    button.addEventListener("click", () => Date.now() - shownAt >= GUARD_MS && action(button));
    box.append(button);
  });
  box.querySelector("button").focus({ preventScroll: true });
}

// 遊んでいるあいだは body.is-playing で、入力と引くボタンを隠す（まちがえて引き直さないように）
function start() {
  document.body.classList.add("is-playing");
  $("verifyNote").hidden = true;
  $("seedNote").textContent = "";
  showResultCard();
}
function finish(then) {
  document.body.classList.remove("is-playing");
  then();
}

// i 番の人の「見る」→ ことば →「隠す」で next() へ。back は「見る」の画面に出す、もどるボタン
function showWord({ names, word, wolfWord, wolves }, i, { note, next, back }) {
  const name = esc(names[i]);
  screen(`<p class="ls-hint">${note}</p><p class="big">${name} さん</p><p class="ls-hint">ほかの人に見えないように、押してね</p>`, [
    ["ことばを見る", () => screen(`<p class="ls-hint">${name} さんのことば</p><p class="wolf-word">${esc(wolves.includes(i) ? wolfWord : word)}</p>`, [["おぼえた（隠す）", next, "main"]]), "main"],
    back
  ]);
}

// はじめた人の画面。d は引いた結果。resumed：途中から。onAnswer()：答えを見るとき、onQuit()：やめるとき
export function playWolf(d, { resumed = false, onAnswer, onQuit }) {
  const { names, first } = d.result;
  const quit = ["やめる", () => finish(onQuit), "sub"];
  save(HOST_KEY, { seed: d.seed, input: d.input });

  // はじめ：どうやって見るか
  function choose() {
    screen(`<p class="big">ことばを配ろう</p><p class="wolf-text">1人ずつ、自分のことばだけを見ます。</p>`, [
      ["QRコードで参加してもらう", invite, "main"],
      ["この1台を回して見る", () => turn(0), "sub"],
      quit
    ]);
  }

  // QR・リンク・カードで配る。スマホがない人・はじめた人は、この端末で見る
  function invite() {
    screen(`<p class="big">参加してもらおう</p><p class="wolf-text">下のQRコードを読むと、名前を選んで自分のことばを見られます。カードやリンクでも送れます。</p>`, [
      ["みんな見たら、話し合いへ", talk, "main"],
      ["この端末でことばを見る", () => pick(invite), "sub"],
      quit
    ]);
    showShare({ ...d, join: true }, { secret: false, choice: false });
  }

  // 1台を回して、1人ずつ順番に
  const turn = (i) => (i < names.length ? showWord(d.result, i, { note: `${i + 1} / ${names.length} 人目`, next: () => turn(i + 1), back: quit }) : talk());

  // 名前を選んで見る（見おわったら back へ）
  function pick(back) {
    screen(`<p class="wolf-text">だれのことばを見る？</p>`, [
      ...names.map((name, i) => [name, () => showWord(d.result, i, { note: "この端末で見る", next: back, back: ["もどる", back, "sub"] }), "sub"]),
      ["もどる", back, "sub"]
    ]);
  }

  // 話し合い：答えは2回押して出す（まちがえて押して終わらないように）
  function talk() {
    let sure = false;
    screen(`<p class="big">話し合おう</p><p class="wolf-text">${esc(names[first])} さんから、自分のことばについて話してね。<br>話し終わったら、せーのでウルフだと思う人を指さそう。</p>`, [
      [
        "答えを見る",
        (button) => {
          if (sure) {
            save(HOST_KEY, null);
            return finish(onAnswer);
          }
          sure = true;
          button.textContent = "もう一度押すと、答えが出ます";
        },
        "main"
      ],
      ["ことばを忘れた人", () => pick(talk), "sub"],
      ["参加のQRコードを出す", invite, "sub"],
      quit
    ]);
  }

  start();
  if (resumed) talk();
  else choose();
}

// 参加した人の画面。選んだ名前は端末に残し、開き直しても自分の画面から始まる。onQuit()：おわるとき
export function joinWolf(d, { onQuit }) {
  const { names, first } = d.result;
  const pick = () =>
    screen(
      `<p class="big">あなたはだれ？</p><p class="wolf-text">自分の名前を選んでね。</p>`,
      names.map((name, i) => [name, () => mine(i), "sub"])
    );
  function mine(i) {
    save(ME_KEY, { seed: d.seed, i });
    showWord(d.result, i, { note: "自分のことばをチェック", next: () => wait(i), back: ["名前を選びなおす", pick, "sub"] });
  }
  function wait(i) {
    screen(`<p class="big">準備できました</p><p class="wolf-text">みんなが見おわったら、${esc(names[first])} さんから話してね。<br>答えは、はじめた人のスマホで見られます。</p>`, [
      ["自分のことばをもう一度見る", () => mine(i), "main"],
      ["おわる", () => finish(onQuit), "sub"]
    ]);
  }
  start();
  const me = load(ME_KEY);
  if (me?.seed === d.seed && Number.isInteger(me.i) && me.i >= 0 && me.i < names.length) mine(me.i);
  else pick();
}
