// 画面：結果（ふつうの結果・ヒミツの札・まだ引けないときの理由）。あみだとルーレットの図もここ
// 読まれるところ：app.js（import）
import { sum } from "./draw.js?v=202612312241";
import { cardUrl, shareWord } from "./link.js?v=202612312241";
import { $, esc, findMode, teamName } from "./modes.js?v=202612312241";

// 動きを減らす設定の端末か
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// 結果の欄を出して、見えるところまで送る
export function showResultCard() {
  $("status").textContent = "";
  $("result").hidden = false;
  // 結果が見えるところまで送る
  requestAnimationFrame(() => $("result").scrollIntoView({ behavior: "smooth", block: "start" }));
}

// ---- 共有（カード・リンク・QR）。結果を見せて送るか、ヒミツのまま送るか（受け取った人が「ひらく」まで見えない）を選べる ----
let share = null; // いま共有するもの（lastDraw と同じ形。secret だけ選んだほう）

// カード・リンク・QR で共有するもの。まだないときは null
export const sharedDraw = () => share;

// 共有するものを決めて、ボタンの行き先と文字をそろえる
function setShare(d, secret) {
  share = { ...d, secret };
  document.querySelectorAll("#shareChoice [data-share]").forEach((chip) => {
    const on = (chip.dataset.share === "secret") === secret;
    chip.classList.toggle("is-active", on);
    chip.setAttribute("aria-pressed", String(on));
  });
  $("sendButton").href = cardUrl(share);
  $("copyButton").innerHTML = `<span class="ls-icon" data-icon="link" aria-hidden="true"></span>${shareWord(share)}リンクをコピー`; // qcheck-ok: W1 決まった言葉だけ
  $("qrButton").innerHTML = `<span class="ls-icon" data-icon="qr-code" aria-hidden="true"></span>${shareWord(share)}QRコードを出す`; // qcheck-ok: W1 決まった言葉だけ
}

// 共有のボタンをしまう（ワードウルフの途中など、まだ共有するものがないとき）
export function hideShare() {
  share = null;
  ["sendButton", "copyButton", "qrButton", "shareChoice"].forEach((id) => ($(id).hidden = true));
}

// 共有のボタンを出す。choice：結果を見せるかを選べるか（まだひらいていないヒミツは、ヒミツのままだけ）
export function showShare(d, { secret, choice }) {
  ["sendButton", "copyButton", "qrButton"].forEach((id) => ($(id).hidden = false));
  $("shareChoice").hidden = !choice;
  setShare(d, secret);
}

$("shareChoice").addEventListener("click", (event) => {
  const chip = event.target.closest("[data-share]");
  if (chip && share) setShare(share, chip.dataset.share === "secret");
});

// サイコロの目の場所（3×3 のマスの番号。0 が左上）
const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// サイコロ1個の図（SVG の文字）。1の目は大きく赤
const dieSvg = (n) =>
  `<svg class="die" viewBox="0 0 64 64" role="img" aria-label="${n}"><rect x="2" y="2" width="60" height="60" rx="12"/>${PIPS[n]
    .map((p) => `<circle${n === 1 ? ' class="is-ace"' : ""} cx="${16 + (p % 3) * 16}" cy="${16 + Math.floor(p / 3) * 16}" r="${n === 1 ? 9 : 5.5}"/>`)
    .join("")}</svg>`;

// 結果の中身（モードごと）
const BODIES = {
  win: (r) =>
    `<p class="big">🎉 ${esc(r.winners.join("・"))}</p><ul class="list">${r.winners
      .map((n) => `<li class="is-win"><span class="no">当</span>${esc(n)}</li>`)
      .join("")}${r.losers.map((n) => `<li><span class="no">・</span>${esc(n)}</li>`).join("")}</ul>`,
  order: (r) => `<ul class="list">${r.order.map((n, i) => `<li${i === 0 ? ' class="is-win"' : ""}><span class="no">${i + 1}</span>${esc(n)}</li>`).join("")}</ul>`,
  team: (r) => `<div class="teams">${r.teams.map((t, i) => `<div class="team"><h3>${teamName(i)}</h3><p>${t.map(esc).join("<br>")}</p></div>`).join("")}</div>`,
  amida: (r) =>
    `<p class="ls-hint">上の名前か、下の結果を押すと、線をたどります。</p>` +
    amidaSvg(r) +
    `<ul class="list">${r.paths
      .map((p, i) => `<li${/あたり|当/.test(r.goals[p.end]) ? ' class="is-win"' : ""} data-amida-row><button class="amida-row" type="button"><span class="no">${i + 1}</span><span>${esc(r.names[i])} → <span data-amida-goal>${esc(r.goals[p.end])}</span></span></button></li>`)
      .join("")}</ul>`,
  roulette: (r) => wheelSvg(r) + `<p class="big" id="rouletteWinner" hidden>🎡 ${esc(r.items[r.index])}</p>`,
  number: (r) => `<div class="numbers">${r.nums.map((n) => `<b>${esc(n)}</b>`).join("")}</div>`,
  letter: (r) => `<p class="letter-q"><span class="letter-char">${esc(r.letter)}</span><span class="letter-text">から始まる<br><b>${esc(r.prompt)}</b> は？</span></p>`,
  topic: (r) => `<p class="big">${esc(r.pick.text)}</p><p class="ls-hint" style="text-align:center">${esc(r.pick.cat)}</p>`,
  penalty: (r) => (r.who ? `<p class="who">😈 ${esc(r.who)} さん</p>` : "") + `<p class="big">${esc(r.pick.text)}</p>`,
  emoji: (r) =>
    `<ul class="emoji-picks${r.picks.length === 1 ? " is-one" : ""}">${r.picks
      .map((p) => `<li><span class="emoji-char">${esc(p.emoji)}</span><span class="emoji-name">${esc(p.name)}</span></li>`)
      .join("")}</ul>`,
  dice: (r) => `<div class="tosses">${r.nums.map(dieSvg).join("")}</div>` + (r.nums.length > 1 ? `<p class="big">合計 ${sum(r.nums)}</p>` : ""),
  coin: (r) => {
    const up = r.heads.filter(Boolean).length;
    return (
      `<div class="tosses">${r.heads.map((h) => `<span class="coin${h ? " is-head" : ""}">${h ? "表" : "裏"}</span>`).join("")}</div>` +
      (r.heads.length > 1 ? `<p class="big">表 ${up}・裏 ${r.heads.length - up}</p>` : "")
    );
  },
  // ワードウルフの答え（遊んでいるあいだの画面は js/wolf.js）
  wolf: (r) =>
    `<p class="big">ウルフは ${esc(r.wolves.map((i) => r.names[i]).join("・"))}</p>` +
    `<ul class="list">${r.names
      .map((n, i) => {
        const isWolf = r.wolves.includes(i);
        return `<li${isWolf ? ' class="is-win"' : ""}><span class="no">${isWolf ? "狼" : "・"}</span>${esc(n)}：${esc(isWolf ? r.wolfWord : r.word)}</li>`;
      })
      .join("")}</ul>`
};

// verified：リンクから開いた結果（引いた日時をタネの行に出す）。ヒミツをひらいたあと（d.secret）は、ヒミツのまま共有をはじめに選んでおく
export function renderResult(d, { verified = false } = {}) {
  const r = d.result;
  const mode = findMode(d.mode);
  showShare(d, { secret: Boolean(d.secret), choice: true });
  // qcheck-ok: W1 mode は決まった一覧（MODES）のもの。中身は BODIES の中で esc している
  $("resultBody").innerHTML = `<p class="result-title"><span class="ls-icon" data-icon="${mode.icon}" aria-hidden="true"></span>${mode.label}の結果</p>` + (BODIES[r.kind] || (() => ""))(r);
  // 確かめるリンクで開いたとき：同じタネ・同じ条件で、いま引き直した結果だと上に出す（引いた人の結果と同じになる）
  $("verifyNote").innerHTML = `<span class="ls-icon" data-icon="check" aria-hidden="true"></span>同じタネ・同じ条件で引き直した結果`; // qcheck-ok: W1 決まった言葉だけ
  $("verifyNote").hidden = !verified;
  const when = verified && d.time ? new Date(d.time).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  $("seedNote").innerHTML =
    `タネ：${esc((d.seed >>> 0).toString(16)).padStart(8, "0")}${when ? `（${esc(when)} に引いた結果）` : ""}` +
    `<br>同じタネと同じ条件なら、だれが開いても必ずこの結果になります。`;
  showResultCard();
  if (r.kind === "roulette") spinWheel(r);
  if (r.kind === "amida") setupAmida(r);
}

// ヒミツで引いたとき：結果を伏せた札。送る人（sender）には「送る」ボタン、受け取った人には「ひらく」ボタン
export function renderSealed(d, { sender = false } = {}) {
  const mode = findMode(d.mode);
  $("resultBody").innerHTML =
    `<p class="result-title"><span class="ls-icon" data-icon="${mode.icon}" aria-hidden="true"></span>${mode.label}</p>` +
    `<div class="sealed"><span class="sealed-mark" aria-hidden="true">🔒</span><p class="sealed-text">結果はヒミツ</p>` +
    (sender
      ? `<p class="ls-hint">あなたにも見えていません。カードで送って、みんなで「ひらく」を押してね。</p>`
      : `<p class="ls-hint">せーので、ひらいてね</p><button id="openSealed" class="ls-button open-sealed" type="button"><span class="ls-icon" data-icon="gift" aria-hidden="true"></span>ひらく</button>`) +
    `</div>`;
  $("verifyNote").hidden = true;
  $("seedNote").textContent = "";
  showShare(d, { secret: true, choice: false });
  showResultCard();
  if (!sender) $("openSealed").addEventListener("click", () => renderResult(d, { verified: true }));
}

// まだ引けないとき：理由だけを出す
export function renderProblem(reason) {
  $("result").hidden = false;
  $("resultBody").innerHTML = `<p class="ls-hint">${esc(reason)}</p>`;
  $("verifyNote").hidden = true;
  $("seedNote").textContent = "";
  share = null;
  $("shareChoice").hidden = true;
  $("sendButton").removeAttribute("href");
}

// ---- あみだの図（SVG）。線は上から順に色付きでなぞる ----
const PATH_COLORS = ["#e23e4a", "#2f8fe0", "#22a86a", "#f5a524", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16", "#06b6d4", "#a855f7"];

const AMIDA_W = 320;
const AMIDA_LABEL = 6; // 図に出す名前・結果の字数

// 文字の幅のめやす（字の大きさを1として。半角は半分ほど）
const textWidth = (text) => [...text].reduce((w, c) => w + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0);
// 列の幅に入る字の大きさと文字（短い名前だけ大きくならないよう、3文字ぶんより大きくはしない。小さくしても入らないぶんは切る。全部の名前は下の一覧にある）
function fitLabel(text, width) {
  let chars = [...String(text)].slice(0, AMIDA_LABEL);
  const size = Math.max(8, Math.min(12, width / Math.max(3, textWidth(chars.join("")))));
  while (chars.length > 1 && textWidth(chars.join("")) * size > width + 0.1) chars = chars.slice(0, -1);
  return { size, text: chars.join("") };
}

// あみだの図（SVG の文字）を作る。上は名前（その下に結果）、下は結果（その下に名前）。相手がまだ分からない所は「？」
function amidaSvg(r) {
  const n = r.names.length;
  const top = 44, bottom = 44, gapX = AMIDA_W / n, H = top + bottom + r.levels * 22;
  // 縦の線 col の x 座標
  const x = (col) => gapX * (col + 0.5);
  // 段 level の y 座標（上と下のはしも）
  const y = (level) => (level < 0 ? top : level >= r.levels ? H - bottom : top + (level + 0.5) * 22);
  // 名前・結果の文字。side：上（name）か下（goal）、line：main はその場所のもの、found はつながった相手
  const label = (text, col, cy, side, line) => {
    const fit = fitLabel(text, gapX - 2);
    return `<text class="amida-${line}" data-amida-${line}="${side}${col}" x="${x(col)}" y="${cy}" text-anchor="middle" font-size="${fit.size}">${esc(fit.text)}</text>`;
  };
  let svg = `<svg class="amida" viewBox="0 0 ${AMIDA_W} ${H}" role="img" aria-label="あみだくじ">`;
  for (let c = 0; c < n; c += 1) svg += `<line class="rail" x1="${x(c)}" y1="${top}" x2="${x(c)}" y2="${H - bottom}"/>`;
  r.rungs.forEach(([l, c]) => (svg += `<line class="rail" x1="${x(c)}" y1="${y(l)}" x2="${x(c + 1)}" y2="${y(l)}"/>`));
  r.paths.forEach((p, i) => {
    const d = p.steps.map(([c, l], k) => `${k ? "L" : "M"}${x(c)} ${y(l)}`).join("");
    svg += `<path class="path" d="${d}" stroke="${PATH_COLORS[i % PATH_COLORS.length]}" data-amida-path/>`;
  });
  r.paths.forEach((p, i) => {
    svg += label(r.names[i], i, 15, "name", "main") + label(r.goals[p.end], i, 32, "name", "found");
    svg += label(r.goals[p.end], p.end, H - 23, "goal", "main") + label(r.names[i], p.end, H - 6, "goal", "found");
  });
  // 名前と結果を押せるように、上に見えない四角を置く（一覧の名前も押せるので、読み上げには出さない）
  r.paths.forEach((p, i) => {
    svg += `<rect class="amida-tap" x="${gapX * i}" y="0" width="${gapX}" height="${top}" data-amida-tap="${i}"/>`;
    svg += `<rect class="amida-tap" x="${gapX * p.end}" y="${H - bottom}" width="${gapX}" height="${bottom}" data-amida-tap="${i}" data-up/>`;
  });
  return svg + "</svg>";
}

// 線の上を動く札（名前か結果の文字）。moveTo(点) で動かす
function amidaTag(svg, text, color) {
  const make = (tag, attrs) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  };
  const chars = [...text];
  const short = chars.length > AMIDA_LABEL ? `${chars.slice(0, AMIDA_LABEL).join("")}…` : text;
  const w = textWidth(short) * 13 + 16;
  const g = make("g", { class: "runner" });
  const word = make("text", { "text-anchor": "middle", y: 4.5, "font-size": 13 });
  word.textContent = short;
  g.append(make("rect", { x: -w / 2, y: -12, width: w, height: 24, rx: 12, stroke: color }), word);
  svg.append(g);
  return {
    remove: () => g.remove(),
    // はしの列でも、札が図からはみ出ないように
    moveTo: ({ x, y }) => g.setAttribute("transform", `translate(${Math.min(AMIDA_W - w / 2 - 2, Math.max(w / 2 + 2, x))} ${y})`)
  };
}

// あみだ：はじめは相手を「？」にしておく
//   上の名前（か一覧）を押す … 名前の札が線を下へたどり、結果に着く
//   下の結果を押す           … 結果の札が線を上へたどり、その人に着く
// つながったら、上にも下にも名前と結果の両方を出す。もう一度押すと、もう一度たどる。「ぜんぶ見る」で残りを一度に出す
// 動きを減らす設定なら、押したらすぐ答えを出す
const RUN_MS = 2000; // 1人ぶんの長さ
function setupAmida(r) {
  const body = $("resultBody");
  const svg = body.querySelector(".amida");
  const all = document.createElement("button");
  const paths = [...svg.querySelectorAll("[data-amida-path]")];
  const people = [...body.querySelectorAll("[data-amida-row]")].map((row, i) => {
    const end = r.paths[i].end;
    const path = paths[i];
    const pick = (key) => svg.querySelector(key);
    const person = {
      row, path, end, name: String(r.names[i]), goal: String(r.goals[end]),
      win: row.classList.contains("is-win"), length: path.getTotalLength(), open: false, tag: null,
      ends: { name: pick(`[data-amida-main="name${i}"]`), goal: pick(`[data-amida-main="goal${end}"]`) },
      // 答えが出るまで「？」にしておく所（一覧・図の上・図の下）
      hidden: [row.querySelector("[data-amida-goal]"), pick(`[data-amida-found="name${i}"]`), pick(`[data-amida-found="goal${end}"]`)].map((el) => ({ el, text: el.textContent }))
    };
    person.hidden.forEach(({ el }) => (el.textContent = "？"));
    row.classList.remove("is-win");
    path.style.strokeDasharray = `${person.length}`;
    path.style.visibility = "hidden";
    return person;
  });

  // 線を出しきって、上にも下にも名前と結果を見せる
  const reveal = (person) => {
    person.tag?.remove();
    person.tag = null;
    person.open = true;
    person.path.style.visibility = "";
    person.path.style.strokeDashoffset = "0";
    Object.values(person.ends).forEach((el) => {
      el.classList.remove("is-away");
      el.classList.toggle("is-win", person.win);
    });
    person.hidden.forEach(({ el, text }) => {
      el.textContent = text;
      el.classList.add("is-open");
      if (el.closest("svg")) el.classList.toggle("is-win", person.win);
    });
    person.row.classList.toggle("is-win", person.win);
    if (people.every((p) => p.open)) all.classList.add("is-done"); // 場所は残して消す（下の図がずれないように）
  };
  // up：下の結果から上の人へたどる
  const run = (person, up = false) => {
    if (person.tag) return; // たどっているあいだの二度押し
    svg.append(person.path); // ほかの人の線より手前に
    if (reduced()) return reveal(person);
    const from = person.ends[up ? "goal" : "name"];
    const to = person.ends[up ? "name" : "goal"];
    const tag = amidaTag(svg, up ? person.goal : person.name, person.path.getAttribute("stroke"));
    person.tag = tag;
    from.classList.add("is-away"); // 札が出かけているあいだ、元の文字はうすく
    let startedAt = 0;
    const step = (time) => {
      if (!svg.isConnected || person.tag !== tag) return; // 引き直した・「ぜんぶ見る」で出した
      startedAt ||= time;
      const t = Math.min(1, Math.max(0, (time - startedAt) / RUN_MS));
      tag.moveTo(person.path.getPointAtLength(person.length * (up ? 1 - t : t)));
      person.path.style.visibility = "";
      // 点線のずらしで、たどった所だけ見せる（上へたどるときは、下のはしから）
      person.path.style.strokeDashoffset = `${person.length * (up ? 1 + t : 1 - t)}`;
      if (t < 1) return requestAnimationFrame(step);
      reveal(person);
      to.scrollIntoView({ behavior: "smooth", block: "nearest" }); // 人数が多くて図が長いとき、着いた所を見せる
    };
    step(performance.now());
  };

  people.forEach((person) => {
    person.row.querySelector("button").addEventListener("click", () => {
      // 一覧から押したとき、図が画面の外なら見えるところまで送る
      const box = svg.getBoundingClientRect();
      if (box.top < 0 && !reduced()) svg.scrollIntoView({ behavior: "smooth", block: "start" });
      run(person);
    });
  });
  svg.addEventListener("click", (event) => {
    const tap = event.target.closest("[data-amida-tap]");
    if (tap) run(people[Number(tap.dataset.amidaTap)], "up" in tap.dataset);
  });
  Object.assign(all, { type: "button", className: "ls-button amida-all", textContent: "ぜんぶ見る" });
  all.addEventListener("click", () => people.forEach((p) => (p.tag || !p.open) && reveal(p)));
  body.querySelector(".result-title").append(all);
}

// ---- ルーレットの図（SVG）。止まる位置は結果（index）から決める ----
const WHEEL_COLORS = ["#ff8a7a", "#ffd166", "#7fd1ae", "#7cb8f2", "#c4a3f7", "#f9a8d4", "#a3e635", "#fdba74"];

// ルーレットの円（SVG の文字）を作る
function wheelSvg(r) {
  const n = r.items.length;
  const R = 150, c = 160;
  let svg = `<div class="wheel-box"><span class="wheel-pointer" aria-hidden="true">▼</span><svg class="wheel" viewBox="0 0 320 320" role="img" aria-label="ルーレット"><g class="wheel-spin" id="wheelSpin">`;
  for (let i = 0; i < n; i += 1) {
    const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2;
    // 角度 a の円周上の点
    const p = (a) => `${c + R * Math.cos(a)} ${c + R * Math.sin(a)}`;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    svg += `<path d="M${c} ${c}L${p(a0)}A${R} ${R} 0 ${large} 1 ${p(a1)}Z" fill="${WHEEL_COLORS[i % WHEEL_COLORS.length]}" stroke="#fff" stroke-width="3"/>`;
    const am = (a0 + a1) / 2, tx = c + R * 0.62 * Math.cos(am), ty = c + R * 0.62 * Math.sin(am);
    svg += `<text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="middle" font-size="${n > 10 ? 11 : 14}" font-weight="700" fill="#3a2a2b" transform="rotate(${(am * 180) / Math.PI + 90} ${tx} ${ty})">${esc(String(r.items[i]).slice(0, 7))}</text>`;
  }
  return svg + `</g><circle cx="${c}" cy="${c}" r="18" fill="#fff" stroke="#e23e4a" stroke-width="4"/></svg></div>`;
}

// ルーレットを回して、選ばれた項目で止める（止まったら名前を出す）
function spinWheel(r) {
  const g = $("wheelSpin");
  const seg = 360 / r.items.length;
  const target = 360 * 6 - (r.index + 0.5) * seg; // 選ばれた項目の真ん中が、上の ▼ に来る
  // 当たった項目の名前を出す
  const show = () => ($("rouletteWinner").hidden = false);
  if (reduced()) {
    g.style.transform = `rotate(${target}deg)`;
    show();
    return;
  }
  g.style.transform = "rotate(0deg)";
  requestAnimationFrame(() => requestAnimationFrame(() => (g.style.transform = `rotate(${target}deg)`)));
  g.addEventListener("transitionend", show, { once: true });
}
