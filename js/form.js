// 画面：決め方のボタンと、モードごとの入力
// 読まれるところ：app.js（import）
import { $, MODES, esc } from "./modes.js?v=202612312241";
import { savedDuo } from "./duo.js?v=202612312241";
import { savedWolf } from "./wolf.js?v=202612312241";
import { state } from "./store.js?v=202612312241";

// onPick(key)：決め方のボタンを押したとき
export function renderModes(onPick) {
  $("modes").innerHTML = "";
  MODES.forEach((m) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mode" + (m.key === state.mode ? " is-active" : "");
    button.setAttribute("aria-pressed", String(m.key === state.mode));
    button.innerHTML = `<span class="ls-icon" data-icon="${m.icon}" aria-hidden="true"></span>${m.label}`; // qcheck-ok: W1 決まった一覧（MODES）の文字だけ。icon は Q キットの線アイコンの名前
    button.addEventListener("click", () => onPick(m.key));
    $("modes").append(button);
  });
  // 「引く！」の印も、選んでいる決め方と同じに
  const now = MODES.find((m) => m.key === state.mode);
  const drawIcon = document.querySelector("#drawButton .ls-icon");
  if (now && drawIcon) drawIcon.dataset.icon = now.icon;
  $("drawLabel").textContent = now?.verb || "引く！";
  // 遊ぶもの（ワードウルフ・ふたりでことば探し）は、もともと見せない作りなので「ヒミツで引く」は出さない
  $("secretField").hidden = ["wolf", "duo"].includes(state.mode);
}

// 名前の入力欄（1行に1人）の HTML
function namesField(label = "名前（1行に1人）", hint = "前に入れた名前は、この端末に残ります。") {
  return `<label class="ls-field"><span class="ls-label">${label}</span>
    <textarea class="ls-input" data-bind="names" placeholder="たろう&#10;はなこ&#10;じろう">${esc(state.names)}</textarea>
    <p class="ls-hint">${hint}</p></label>`;
}

// 選ぶチップの並び（bind の値を options から1つ）の HTML
function chips(bind, options, current) {
  return `<div class="ls-chips">${options
    .map(([value, label]) => `<button type="button" class="ls-chip${value === current ? " is-active" : ""}" aria-pressed="${value === current}" data-chip="${bind}" data-value="${value}">${label}</button>`)
    .join("")}</div>`;
}

// −・＋つきの数の入力欄の HTML（label は読み上げの名前）
function stepper(bind, value, min, max, label) {
  return `<div class="stepper"><button type="button" data-step="${bind}" data-delta="-1" aria-label="${label}を減らす">−</button>
    <input class="ls-input" type="number" inputmode="numeric" data-bind="${bind}" value="${esc(value)}" min="${min}" max="${max}" aria-label="${label}">
    <button type="button" data-step="${bind}" data-delta="1" aria-label="${label}を増やす">＋</button></div>`;
}

// お題・罰ゲーム・絵文字の種類のチップ（「ぜんぶ」と、データの種類）の HTML
function categoryChips(bind, json, current) {
  const cats = (json && json.categories) || [];
  return chips(bind, [["all", "ぜんぶ"], ...cats.map((c) => [c.key, c.label])], current);
}

// モードごとの入力の HTML（data はお題・罰ゲームのデータ。種類のボタンに使う）
const FORMS = {
  // くじびき：名前・決めること・当たりやチームの数
  lottery() {
    const t = state.lottery.type;
    return (
      namesField() +
      `<div class="ls-field"><span class="ls-label">決めること</span>${chips("lottery.type", [["win", "当たりを決める"], ["order", "順番を決める"], ["team", "チームに分ける"]], t)}</div>` +
      (t === "win" ? `<div class="ls-field"><span class="ls-label">当たりの数</span>${stepper("lottery.wins", state.lottery.wins, 1, 39, "当たりの数")}</div>` : "") +
      (t === "team" ? `<div class="ls-field"><span class="ls-label">チームの数</span>${stepper("lottery.teams", state.lottery.teams, 2, 10, "チームの数")}</div>` : "")
    );
  },
  // あみだ：名前とゴール
  amida() {
    return (
      namesField("名前（上に並ぶ人。12人まで）") +
      `<label class="ls-field"><span class="ls-label">ゴール（1行に1つ）</span>
        <textarea class="ls-input" data-bind="amida.goals" placeholder="あたり&#10;はずれ&#10;はずれ">${esc(state.amida.goals)}</textarea>
        <p class="ls-hint">足りない分は「はずれ」になります（入れないときは、1つだけ「あたり」）。</p></label>`
    );
  },
  // ルーレット：名前か、自分で入れる項目
  roulette() {
    return (
      `<label class="check"><input type="checkbox" data-bind="roulette.own" ${state.roulette.own ? "checked" : ""}>名前ではなく、自分で項目を入れる</label>` +
      (state.roulette.own
        ? `<label class="ls-field"><span class="ls-label">ルーレットの項目（1行に1つ）</span>
            <textarea class="ls-input" data-bind="roulette.items" placeholder="ラーメン&#10;カレー&#10;お寿司">${esc(state.roulette.items)}</textarea></label>`
        : namesField("名前（ルーレットに並ぶ人）"))
    );
  },
  // 数字：範囲・いくつ出すか・続けて引くときの出た数字
  number() {
    const n = state.number;
    const used = n.used || [];
    return (
      `<div class="row"><label class="ls-field"><span class="ls-label">いくつから</span><input class="ls-input" type="number" inputmode="numeric" data-bind="number.min" value="${esc(n.min)}"></label>
        <label class="ls-field"><span class="ls-label">いくつまで</span><input class="ls-input" type="number" inputmode="numeric" data-bind="number.max" value="${esc(n.max)}"></label></div>` +
      `<div class="ls-field"><span class="ls-label">いくつ出す</span>${stepper("number.count", n.count, 1, 20, "いくつ出すか")}</div>` +
      `<label class="check"><input type="checkbox" data-bind="number.unique" ${n.unique || n.keep ? "checked" : ""} ${n.keep ? "disabled" : ""}>1回の中で同じ数字は出さない</label>` +
      `<label class="check"><input type="checkbox" data-bind="number.keep" ${n.keep ? "checked" : ""}>前に出た数字も出さない（ビンゴのように続けて引く）</label>` +
      (n.keep
        ? `<div class="used"><p class="ls-hint">出た数字（${used.length}個）${used.length ? "：" + esc(used.join("・")) : "：まだありません"}</p>` +
          (used.length ? `<button type="button" class="ls-chip is-small" data-reset-used>出た数字をリセット</button>` : "") +
          `</div>`
        : "")
    );
  },
  // お題：ふつうのお題か「1文字＋お題」と、その種類
  topic(data) {
    const letter = state.topic.style === "letter";
    return (
      `<div class="ls-field"><span class="ls-label">お題の形</span>${chips("topic.style", [["question", "ふつうのお題"], ["letter", "1文字＋お題"]], state.topic.style)}</div>` +
      (letter
        ? `<p class="ls-hint">「あ」から始まる「魅力的なもの」は？ のように、ひらがな1文字とお題を一緒に引きます。順番に答えたり、早く思いついた人の勝ちにしたり。</p>`
        : `<div class="ls-field"><span class="ls-label">お題の種類</span>${categoryChips("topic.cat", data.topics, state.topic.cat)}</div>
      <p class="ls-hint">会話が止まったとき、自己紹介、飲み会の話のきっかけに。</p>`)
    );
  },
  // 罰ゲーム：種類と、だれがやるかを決めるか
  penalty(data) {
    return (
      `<div class="ls-field"><span class="ls-label">罰ゲームの種類</span>${categoryChips("penalty.cat", data.penalties, state.penalty.cat)}</div>` +
      `<label class="check"><input type="checkbox" data-bind="penalty.who" ${state.penalty.who ? "checked" : ""}>だれがやるかも決める</label>` +
      (state.penalty.who ? namesField() : "") +
      `<p class="ls-hint">その場が楽しくなる軽いものだけ。無理はしないでね。</p>`
    );
  },
  // 絵文字：種類と、いくつ引くか
  emoji(data) {
    return (
      `<div class="ls-field"><span class="ls-label">絵文字の種類</span>${categoryChips("emoji.cat", data.emoji, state.emoji.cat)}</div>` +
      `<div class="ls-field"><span class="ls-label">いくつ引く</span>${stepper("emoji.count", state.emoji.count, 1, 5, "いくつ引くか")}</div>` +
      `<p class="ls-hint">1つなら、今日の絵文字やお絵かきのお題に。3つ引いて、ぜんぶ使ったお話を作るのも。</p>`
    );
  },
  // サイコロ：何個振るか
  dice() {
    return `<div class="ls-field"><span class="ls-label">何個振る</span>${stepper("dice.count", state.dice.count, 1, 10, "サイコロの数")}</div>`;
  },
  // コイン：何枚投げるか
  coin() {
    return `<div class="ls-field"><span class="ls-label">何枚投げる</span>${stepper("coin.count", state.coin.count, 1, 10, "コインの数")}</div>`;
  },
  // ワードウルフ：名前と、ウルフの数
  wolf() {
    return (
      namesField("名前（1行に1人。3〜20人）") +
      `<div class="ls-field"><span class="ls-label">ウルフの数</span>${stepper("wolf.wolves", state.wolf.wolves, 1, 9, "ウルフの数")}</div>` +
      `<p class="ls-hint">ウルフだけ、少しちがうことばを受け取ります（自分がウルフかは、だれにもわかりません）。QRコードでそれぞれのスマホから見るか、1台を回して見たら、話し合ってウルフを当ててね。</p>` +
      (savedWolf() ? `<button type="button" class="ls-button is-block" data-resume-wolf>つづきから遊ぶ</button>` : "")
    );
  },
  // ふたりでことば探し：遊び方と、途中のものがあれば「つづきから」
  duo() {
    return (
      `<ol class="duo-rules"><li>スマホは1人1台がおすすめ（1台を回しても遊べます）。QRコードで相手をさそうと、2人に同じ25個のことばが出ます。</li>
        <li>「ヒントを出す人」と「当てる人」を決めます。○（正解）9個と×（アウト）3個の地図は、ヒントを出す人だけが見ます。</li>
        <li>ヒントを出す人は、○をつなぐヒントを1つと、その数を言います（例：「海、2つ」）。</li>
        <li>当てる人は声に出して選び、2人とも同じカードをめくります。○のあいだは何個でも続けられて、はずれなら次のヒントへ。</li>
        <li>×をめくったら負け。ヒント6回のうちに、○を9個ぜんぶ見つけたら勝ち。</li></ol>` +
      (savedDuo() ? `<button type="button" class="ls-button is-block" data-resume-duo>つづきから遊ぶ</button>` : "")
    );
  }
};

// いまの決め方の入力欄を描く
export function renderForm(data) {
  $("form").innerHTML = (FORMS[state.mode] || (() => ""))(data);
}
