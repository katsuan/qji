// くじ（Qji）：くじ引き・あみだ・ルーレット・数字・サイコロ・コイン・お題・罰ゲーム・絵文字・ワードウルフ・ふたりでことば探しを、その場で公平に決める。
//
// 公平さ：引くたびにランダムな「タネ」を1つ作り、タネと入力（名前など）だけから結果を決める（js/rng.js・js/draw.js）。
// 「確かめるリンク」（?r=…）にはモード・タネ・入力を入れておき、開くと同じタネで引き直す＝だれが開いても同じ結果になる（js/link.js）。
// 結果はおくるんのお知らせカード（/card/）に渡して LINE に送る。カードのボタンは確かめるリンク。
//
// ファイルの分け方
//   js/modes.js  決め方の一覧・小さな道具      js/rng.js     乱数（タネ）
//   js/store.js  入力の状態・保存・確かめ      js/draw.js    引く・結果の文
//   js/link.js   確かめるリンク・カードの URL  js/form.js    画面：決め方と入力
//   js/result.js 画面：結果・ヒミツの札・図    js/qr.js      確かめるリンクの QR
//   js/names.js  表示に出す名前                js/wolf.js    画面：ワードウルフを遊ぶあいだ
//   js/duo.js    画面：ふたりでことば探し      js/duo-rules.js その決まり
//   app.js       操作とはじめ（このファイル）
// 読まれるところ：index.html（type="module"）。ほかの部品はここから import する
import { draw } from "./js/draw.js?v=202612312241";
import { playDuo, savedDuo } from "./js/duo.js?v=202612312241";
import { renderForm, renderModes } from "./js/form.js?v=202612312241";
import { isInvite, linkCode, readLink, shareWord, verifyUrl } from "./js/link.js?v=202612312241";
import { $, findMode } from "./js/modes.js?v=202612312241";
import { NAMES } from "./js/names.js?v=202612312241";
import { qrImage } from "./js/qr.js?v=202612312241";
import { renderProblem, renderResult, renderSealed, sharedDraw } from "./js/result.js?v=202612312241";
import { newSeed } from "./js/rng.js?v=202612312241";
import { joinWolf, playWolf, savedWolf } from "./js/wolf.js?v=202612312241";
import { MAX_USED, clampInt, currentInput, getValue, problem, saveState, setValue, state } from "./js/store.js?v=202612312241";

const data = { topics: null, penalties: null, emoji: null, wolf: null, duo: null }; // お題・罰ゲーム・絵文字・遊ぶもののことば（data/*.json）
let lastDraw = null; // { mode, seed, input, time, result, secret }

// 決め方を切りかえる（入力をそのモードのものにし、前の結果を消す）
function pickMode(key) {
  state.mode = key;
  showDrawError("");
  saveState();
  renderModes(pickMode);
  renderForm(data);
  $("result").hidden = true;
  lastDraw = null;
}

// ---- 入力 ----
// まだ引けない理由は、入力のすぐ下（引くボタンの上）に赤い文字で。入れ直したら消す
function showDrawError(reason) {
  $("drawError").textContent = reason;
  $("drawError").hidden = !reason;
}

$("form").addEventListener("input", (event) => {
  showDrawError("");
  const el = event.target.closest("[data-bind]");
  if (!el) return;
  setValue(el.dataset.bind, el.type === "checkbox" ? el.checked : el.value);
  if (el.type === "checkbox") renderForm(data);
});

// 遊びをやめたとき：リンクから参加した人は、くじのはじめの画面へ。はじめた人は、入力の画面へもどす
function leaveGame() {
  if (document.body.classList.contains("is-result-page")) return location.assign("./");
  $("result").hidden = true;
  renderForm(data);
}

// ワードウルフを始める（はじめた人）。答えを出したら「つづきから」も消す
function startWolf(d, resumed = false) {
  playWolf(d, {
    resumed,
    onAnswer: () => {
      renderForm(data);
      renderResult(d);
    },
    onQuit: leaveGame
  });
}

// ワードウルフの途中のものを、同じタネで開きなおす
function resumeWolf() {
  const saved = savedWolf();
  if (!saved || problem("wolf", saved.input, data)) return;
  lastDraw = { mode: "wolf", seed: saved.seed, input: saved.input, time: 0, result: draw("wolf", saved.input, saved.seed, data), secret: false };
  startWolf(lastDraw, true);
}

// ふたりでことば探しを始める。how：{ host：さそった人か, side：役, solo：1台で遊ぶか }
function startDuo(d, how) {
  playDuo(d, { ...how, onQuit: leaveGame, onNext: nextDuo });
}

const duoDraw = (seed) => ({ mode: "duo", seed, input: {}, time: 0, result: draw("duo", {}, seed, data), secret: false });

// 役を替えてもう1回：次のタネの盤で始める。リンクから参加した人は、開き直しても続きになるように、URL も次の盤にする
function nextDuo(seed, how) {
  lastDraw = duoDraw(seed);
  if (document.body.classList.contains("is-result-page")) history.replaceState(null, "", `?r=${linkCode(lastDraw)}`);
  startDuo(lastDraw, how);
}

// 途中のものを、同じタネで開きなおす
function resumeDuo() {
  const saved = savedDuo();
  if (!saved || !data.duo) return;
  lastDraw = duoDraw(saved.seed);
  startDuo(lastDraw, {}); // 役などは、残してあるものから
}

// 出た数字のリセット：聞かずに消して、「元に戻す」を出す
function resetUsed() {
  const before = [...(getValue("number.used") || [])];
  setValue("number.used", []);
  renderForm(data);
  window.LineShareUI?.toast("出た数字をリセットしました", {
    actionLabel: "元に戻す",
    onAction: () => {
      setValue("number.used", before);
      renderForm(data);
    }
  });
}

// −・＋のボタン：となりの数の欄を1つずつ（欄の min〜max の中で）
function stepValue(step) {
  const bind = step.dataset.step;
  const input = $("form").querySelector(`[data-bind="${bind}"]`);
  const now = Number(getValue(bind));
  const next = clampInt(now + Number(step.dataset.delta), Number(input.min), Number(input.max), now);
  setValue(bind, next);
  input.value = next;
}

$("form").addEventListener("click", (event) => {
  if (event.target.closest("[data-reset-used]")) return resetUsed();
  if (event.target.closest("[data-resume-duo]")) return resumeDuo();
  if (event.target.closest("[data-resume-wolf]")) return resumeWolf();
  const chip = event.target.closest("[data-chip]");
  if (chip) {
    showDrawError("");
    setValue(chip.dataset.chip, chip.dataset.value);
    renderForm(data);
    return;
  }
  const step = event.target.closest("[data-step]");
  if (step) stepValue(step);
});

// ---- 引く！ ----
let drawnAt = 0; // すぐの二度押しで引き直さない（続けて引くとき、数字が2回ぶん出てしまうため）
$("drawButton").addEventListener("click", () => {
  if (Date.now() - drawnAt < 700) return;
  const mode = state.mode;
  const input = currentInput(mode);
  const reason = problem(mode, input, data);
  showDrawError(reason);
  if (reason) {
    $("result").hidden = true;
    return;
  }
  drawnAt = Date.now();
  const seed = newSeed();
  lastDraw = { mode, seed, input, time: Date.now(), result: draw(mode, input, seed, data), secret: !["wolf", "duo"].includes(mode) && $("secretToggle").checked };
  if (mode === "duo") return startDuo(lastDraw, { host: true });
  if (mode === "wolf") return startWolf(lastDraw);
  // ビンゴのように続けて引くときは、出た数字をためておく（次に引くときに外す）
  if (mode === "number" && state.number.keep) {
    setValue("number.used", [...(state.number.used || []), ...lastDraw.result.nums].slice(-MAX_USED));
    renderForm(data);
  }
  if (lastDraw.secret) renderSealed(lastDraw, { sender: true });
  else renderResult(lastDraw);
});

$("sendButton").addEventListener("click", (event) => {
  if (!sharedDraw()) event.preventDefault();
});

$("copyButton").addEventListener("click", async () => {
  const shared = sharedDraw();
  if (!shared) return;
  const url = verifyUrl(shared);
  // Q キットのコピー（できたらトースト。季節の絵文字をときどき。できないときは長押しで選べる文字の窓）
  const text = `${shareWord(shared)}リンクをコピーしました`;
  const done = window.QSeason ? QSeason.decorate(text) : text;
  await window.LineShareUI?.copy(url, { done, title: "長押ししてコピーしてね" });
});

// 確かめるリンクの QR：その場の人に読んでもらう・画像で送る。窓は Q キットの「画像で保存」（共有・ダウンロードつき）
$("qrButton").addEventListener("click", async () => {
  const ui = window.LineShareUI;
  const shared = sharedDraw();
  if (!shared || !ui) return;
  const label = findMode(shared.mode).label;
  // ヒミツのままなら「ひらく」QR。画像には結果を書かない
  const invite = isInvite(shared);
  const title = invite ? `${label}に参加する` : shared.secret ? `${label}の結果をひらく` : `${label}の結果を確かめる`;
  try {
    const blob = await qrImage(verifyUrl(shared), { title, sub: `${NAMES.app}（${NAMES.en}）` });
    if (blob) ui.imageSheet(blob, { name: "qji-qr.png", alt: `${title} QRコード`, hint: `カメラで読みこむと、${invite ? "参加する" : "結果の"}ページがひらきます。画像を長押しすると保存できます。` });
    else ui.toast("名前や項目が多くて、QRコードに入りませんでした。リンクをコピーして送ってね");
  } catch (error) {
    console.error(error);
    ui.toast("QRコードを作れませんでした。リンクをコピーして送ってね");
  }
});

// ---- はじめに ----
async function loadData() {
  // data/ の JSON を読む（読めないときは null）
  const get = (path) => fetch(path, { cache: "no-cache" }).then((res) => (res.ok ? res.json() : null)).catch(() => null);
  [data.topics, data.penalties, data.emoji, data.wolf, data.duo] = await Promise.all([get("data/topics.json"), get("data/penalties.json"), get("data/emoji.json"), get("data/wolf.json"), get("data/duo.json")]);
}

// 確かめるリンク（?r=）で開いたとき：同じタネ・同じ条件で引き直して、結果だけ見せる
function openLink(r) {
  try {
    lastDraw = readLink(r, data);
    state.mode = lastDraw.mode;
    renderModes(pickMode);
    renderForm(data);
    // 結果ページ：決め方・入力・引くボタンは隠して、結果だけ見せる（新しく引くときは下のボタンから）
    document.body.classList.add("is-result-page");
    if (lastDraw.mode === "duo") startDuo(lastDraw, { host: false });
    else if (lastDraw.join) joinWolf(lastDraw, { onQuit: leaveGame });
    else if (lastDraw.secret) renderSealed(lastDraw);
    else renderResult(lastDraw, { verified: true });
  } catch (error) {
    console.error(error);
    renderProblem("確かめるリンクを読めませんでした。リンクが途中で切れていないか、見てみてね。");
  }
}

// 確かめるリンクで開いたとき、お題を読みこむあいだは結果と同じ大きさの箱を出しておく（入力の画面を見せない）
function showLoading() {
  document.body.classList.add("is-result-page");
  $("result").hidden = false;
  $("resultBody").innerHTML = '<div class="ls-skeleton" style="height:220px" aria-label="読みこみ中"></div>';
  $("sendButton").hidden = true;
  $("copyButton").hidden = true;
  $("qrButton").hidden = true;
}

// はじめに一度だけ：画面を描き、お題を読み、確かめるリンク（?r=）で開いたら結果を出す
async function init() {
  const r = new URLSearchParams(location.search).get("r");
  if (r) {
    // 結果のリンクには名前が入るので、検索に出さない
    document.head.append(Object.assign(document.createElement("meta"), { name: "robots", content: "noindex" }));
    showLoading();
  }
  renderModes(pickMode);
  renderForm(data);
  // はじめての人にだけ、使い方を3つ（結果を見に来た人には出さない）
  if (!r)
    window.LineShareUI?.firstTip(
      "qji",
      ["決め方を選んで、名前などを入れます", "「引く！」で決まります。「ヒミツで引く」にすると、受け取った人が「ひらく」まで見えません", "「カードでおくるん」と、だれが開いても同じ結果を確かめられます"],
      $("modes")
    );
  await loadData();
  renderForm(data); // お題・罰ゲーム・絵文字の種類を出す
  if (r) openLink(r);
}

init();
