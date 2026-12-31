// 画面：ふたりでことば探し（ことばの表で役を選ぶ → 盤 → おわり）。決まりは js/duo-rules.js
// 途中のものは、この端末（localStorage の qji:duo）に残す（画面を閉じても続きから遊べるように）
// 読まれるところ：app.js・js/form.js（import）
import { END, TURNS, canFlip, nextSeed, replay } from "./duo-rules.js?v=202612312241";
import { $, esc } from "./modes.js?v=202612312241";
import { hideShare, showResultCard, showShare } from "./result.js?v=202612312241";

const SAVE_KEY = "qji:duo";
const SAVE_V = 2; // 残す形の番号。1（番号なし）は、地図が2枚で役が交互だったころのもの。盤がちがうので読まない
const HINT = 0; // 役：ヒントを出す人（○×の地図を見る）
const ANSWER = 1; // 役：当てる人

// 途中のもの { v, seed, side, moves, solo, host }。side は役を選ぶまで null。ないとき・壊れているときは null
export function savedDuo() {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE_KEY));
    return v?.v === SAVE_V && Number.isInteger(v.seed) && [HINT, ANSWER, null].includes(v.side) && Array.isArray(v.moves) ? v : null;
  } catch {
    return null;
  }
}

// 途中のものを残す（null なら消す）
function save(v) {
  try {
    if (v) localStorage.setItem(SAVE_KEY, JSON.stringify(v));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    // 保存できない環境でも、開いているあいだは遊べる
  }
}

const MARKS = { g: "○", x: "×", n: "" }; // 色だけにたよらない印
const NAMES_OF = { g: "正解", x: "アウト", n: "はずれ" };
const OVER = { win: "ぜんぶ見つけた！", out: "アウト！ ×のカードでした", turns: `${TURNS}回でおしまい` };

// d：引いた結果。同じタネの途中のものがあれば、その続きから（役もそのまま）
// host：さそった人か（リンクから参加した人は false）　side・solo：はじめから役・遊び方が決まっているとき（もう1回のとき）
// onQuit()：やめるとき　onNext(タネ, 次の { host, side, solo })：役を替えてもう1回のとき
export function playDuo(d, { host = false, side = null, solo = false, onQuit, onNext }) {
  const saved = savedDuo();
  const moves = [];
  if (saved?.seed === d.seed) {
    ({ host, side, solo } = saved);
    moves.push(...saved.moves);
  }
  const { words, key } = d.result;
  // 1台で遊ぶときの場面："cover" 渡す画面（地図を見せない）→ "map" ヒントを出す人が地図を見る → "guess" 当てる人がめくる
  let view = "cover";
  let opened = false; // 2台のとき：ヒントを出す人が地図を開いたか。自分で押すまでは、ことばだけの表
  let picked = null; // 選んでいるカード（「めくる」を押すまで決まらない）

  document.body.classList.add("is-playing");
  $("verifyNote").hidden = true;
  $("seedNote").textContent = "";
  const keep = () => save({ v: SAVE_V, seed: d.seed, side, moves, solo, host });
  keep();

  const on = (name, action) => $("resultBody").querySelector(`[data-duo="${name}"]`)?.addEventListener("click", action);
  const quit = () => {
    document.body.classList.remove("is-playing");
    onQuit();
  };

  // はじめの画面：2人とも同じ、ことばだけの表。ここで役を選んで始める（通信しないので、声で決めて、ちがう役を選んでもらう）
  // さそった人には、QR・リンク・カードと、1台で遊ぶ入口も出す（共有は、くじの共有のボタンをそのまま使う）
  function lobby() {
    hideShare();
    // qcheck-ok: W1 ことばは esc している。ほかは決まった言葉だけ
    $("resultBody").innerHTML = `<div class="wolf">
      <p class="big">ことばの表</p>
      <p class="wolf-text">${host ? "相手にQRコードを読んでもらうと、同じ表が出ます。" : "さそった人と同じ表です。"}ヒントを出す人と当てる人を、2人で決めてね。</p>
      ${host ? `<button type="button" class="draw" data-duo="qr">QRコードで相手をさそう</button>` : ""}
      ${boardHtml(replay(d.result, []), false, true)}
      <p class="who">あなたの役は？</p>
      <div class="duo-roles">
        <button type="button" class="ls-button" data-duo="hint">ヒントを出す</button>
        <button type="button" class="ls-button" data-duo="answer">当てる</button>
      </div>
      <p class="ls-hint">相手とちがう役を選んでね。役は、おわるまで替わりません。</p>
      <div class="duo-tools">
        ${host ? `<button type="button" class="ls-button" data-duo="solo">1台を回して遊ぶ</button>` : ""}
        <button type="button" class="ls-button" data-duo="quit">やめる</button>
      </div></div>`;
    if (host) {
      showShare(d, { secret: false, choice: false });
      $("qrButton").hidden = true; // QR は上の大きいボタンから
    }
    const begin = (role) => {
      side = role;
      opened = role === HINT; // 自分でヒントを出す役を選んだので、そのまま地図を開く
      keep();
      board();
    };
    on("qr", () => $("qrButton").click());
    on("hint", () => begin(HINT));
    on("answer", () => begin(ANSWER));
    on("solo", () => {
      solo = true;
      keep();
      show("cover");
    });
    on("quit", quit);
  }
  // 役・遊び方を選び直す（まだ1枚もめくっていないとき）
  const restart = () => {
    side = null;
    solo = false;
    picked = null;
    keep();
    lobby();
  };

  const show = (next) => {
    view = next;
    picked = null;
    board();
  };
  // 1つ戻す。1台のときは、○×の出ない「当てる人」の画面に戻る
  const undo = () => {
    moves.pop();
    keep();
    show("guess");
  };

  const scoreRow = (s) => `<p class="duo-score"><span>あと <b>${s.left}</b> 個</span><span>残り <b>${s.turns}</b> 回</span></p>`;
  // 戻るボタン：まだめくっていないときは、はじめの画面へ
  const backButton = () => (moves.length ? `<button type="button" class="ls-button" data-duo="undo">1つ戻す</button>` : `<button type="button" class="ls-button" data-duo="restart">${solo ? "はじめにもどる" : "役を選び直す"}</button>`);

  // 5×5 の盤。open：○×の地図を見せてよい画面か　lookOnly：見るだけ（押せない）か
  // 当てる人には、もうめくったものだけ。おわったら、2人とも地図を見られる
  function boardHtml(s, open, lookOnly) {
    const card = (word, i) => {
      const done = s.found[i] || s.missed[i];
      const shown = open || s.over || done ? key[i] : "n";
      const state = s.found[i] ? "見つけた" : open || s.over || done ? NAMES_OF[key[i]] : "まだ";
      const mark = s.found[i] ? "✓" : s.missed[i] ? "はずれ" : MARKS[shown];
      const cls = `duo-card is-${shown}${s.found[i] ? " is-found" : ""}${s.missed[i] ? " is-off" : ""}`;
      const inside = `<span>${esc(word)}</span><small aria-hidden="true">${mark}</small>`;
      return lookOnly
        ? `<div role="img" class="${cls}" aria-label="${esc(word)}（${state}）">${inside}</div>`
        : `<button type="button" class="${cls}" data-card="${i}" aria-pressed="false" aria-label="${esc(word)}（${state}）"${canFlip(s, i) ? "" : " disabled"}>${inside}</button>`;
    };
    return `<div class="duo-board">${words.map(card).join("")}</div>`;
  }

  // 1台で遊ぶとき：ヒントを出す人に渡す画面。地図は「地図を見る」を押すまで出さない
  function cover(s, last) {
    // qcheck-ok: W1 last のことばは esc 済み。ほかは決まった言葉と数だけ
    $("resultBody").innerHTML = `<div class="wolf">
      <p class="big">ヒントを出す人へ</p>
      <p class="wolf-text" role="status">${last}ヒントを出す人に渡してね。○×の地図は、当てる人に見せないでね。</p>
      ${scoreRow(s)}
      <button type="button" class="draw" data-duo="map">地図を見る</button>
      <div class="duo-tools">
        ${backButton()}
        <button type="button" class="ls-button" data-duo="quit">やめる</button>
      </div></div>`;
    on("map", () => show("map"));
    on("undo", undo);
    on("restart", restart);
    on("quit", quit);
  }

  // いまの場面の、見出し・案内・大きいボタン
  function scene(s) {
    const going = s.last?.answer === "g"; // 正解して、続けてめくれるとき
    if (s.over) {
      return { title: OVER[s.over], guide: s.over === "win" ? "2人とも、おみごと。" : `あと${s.left}個でした。`, main: ["next", "役を替えてもう1回"], lookOnly: true };
    }
    if (solo && view === "map") {
      return { title: "ヒントを出す人", guide: "○をつなぐヒントを1つと、数を言ってね。言ったら、当てる人に渡そう。", main: ["guess", "地図をかくして、渡す"], open: true, lookOnly: true };
    }
    if (!solo && side === HINT) {
      if (!opened) return { title: "ヒントを出す人", guide: "準備ができたら、地図を開いてね。○×は相手に見せないでね。", main: ["open", "地図を見る"], lookOnly: true };
      return {
        title: "ヒントを出す人",
        guide: going ? "相手は、○のあいだは何個でも続けて選べるよ。やめるなら「次のヒントへ」。" : "○をつなぐヒントを1つと、数を言ってね。相手が選んだカードを、一緒にめくろう。",
        main: ["flip", "相手が選んだカードを押してね"],
        open: true
      };
    }
    return {
      title: "当てる人",
      guide: going ? "○のあいだは、何個でも続けて選べるよ。やめるなら「次のヒントへ」。" : "ヒントを聞いて選んだら、声に出してからめくろう。",
      main: ["flip", "カードを選んでね"]
    };
  }

  function board() {
    hideShare();
    const s = replay(d.result, moves);
    const last = s.last ? `「${esc(words[s.last.card])}」は${NAMES_OF[s.last.answer]}。` : "";
    if (solo && !s.over && view === "cover") return cover(s, last);
    const { title, guide, main, open = false, lookOnly = false } = scene(s);
    const flipping = main[0] === "flip";
    // qcheck-ok: W1 ことばは esc している。ほかは決まった言葉と数だけ
    $("resultBody").innerHTML = `<div class="wolf">
      <p class="big">${title}</p>
      <p class="wolf-text" role="status">${last}${guide}</p>
      ${scoreRow(s)}
      ${boardHtml(s, open, lookOnly)}
      <button type="button" class="draw" data-duo="${main[0]}"${flipping ? " disabled" : ""}>${main[1]}</button>
      <div class="duo-tools">
        ${flipping ? `<button type="button" class="ls-button" data-duo="end">次のヒントへ</button>` : ""}
        ${solo && view === "map" && !s.over ? "" : backButton()}
        ${solo && flipping ? `<button type="button" class="ls-button" data-duo="cover">地図をもう一度</button>` : ""}
        <button type="button" class="ls-button" data-duo="quit">${s.over ? "おわる" : "やめる"}</button>
      </div>
      ${solo ? "" : `<p class="ls-hint">${s.over ? "2人とも「役を替えてもう1回」を押すと、同じ新しい盤が出ます。" : "2人とも同じ順番で押してね。「あと○個・残り○回」が相手とちがったら、「1つ戻す」でそろえよう。"}</p>`}</div>`;

    const push = (move) => {
      moves.push(move);
      keep();
      // 1台のとき：次のヒントになったら渡す画面へ。正解で続けて選べるあいだは、当てる人のまま
      show(replay(d.result, moves).turns === s.turns ? "guess" : "cover");
    };
    on("flip", () => picked !== null && push(picked));
    on("end", () => push(END));
    on("undo", undo);
    on("restart", restart);
    on("guess", () => show("guess"));
    on("cover", () => show("cover"));
    on("open", () => {
      opened = true;
      board();
    });
    on("next", () => onNext(nextSeed(d.seed), { host, solo, side: solo ? null : side === HINT ? ANSWER : HINT }));
    on("quit", () => {
      if (s.over) save(null);
      quit();
    });
    if (!flipping) return;
    // カードを選ぶ：すぐにはめくらず、下のボタンで決める（押しまちがいを防ぐ）
    $("resultBody").querySelector(".duo-board").addEventListener("click", (event) => {
      const el = event.target.closest("[data-card]");
      if (!el || el.disabled) return;
      picked = Number(el.dataset.card);
      $("resultBody").querySelectorAll("[data-card]").forEach((c) => c.setAttribute("aria-pressed", String(c === el)));
      const flip = $("resultBody").querySelector('[data-duo="flip"]');
      flip.disabled = false;
      flip.textContent = `「${words[picked]}」をめくる`;
    });
  }

  showResultCard();
  if (side === null && !solo) lobby();
  else board();
}
