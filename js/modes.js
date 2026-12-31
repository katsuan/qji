// 決め方（モード）の一覧と、小さな共通の道具
// 読まれるところ：app.js とすべての js/（import）

// verb … 引くボタンの文字（ないときは「引く！」）
// icon … 画面の線アイコン（Q キット）の名前。emoji … LINE のカードの見出し・バッジの絵文字（カードは線アイコンを出せない）
export const MODES = [
  { key: "lottery", icon: "ticket", emoji: "🎟️", label: "くじびき" },
  { key: "amida", icon: "ladder", emoji: "🪜", label: "あみだ" },
  { key: "roulette", icon: "roulette", emoji: "🎡", label: "ルーレット" },
  { key: "dice", icon: "dice", emoji: "🎲", label: "サイコロ", verb: "振る！" },
  { key: "coin", icon: "coin", emoji: "🪙", label: "コイン", verb: "投げる！" },
  { key: "number", icon: "hash", emoji: "🔢", label: "数字" },
  { key: "topic", icon: "message-circle", emoji: "💬", label: "お題" },
  { key: "penalty", icon: "zap", emoji: "😈", label: "罰ゲーム" },
  { key: "emoji", icon: "sparkles", emoji: "✨", label: "絵文字" },
  { key: "wolf", icon: "wolf", emoji: "🐺", label: "ワードウルフ", verb: "はじめる" },
  { key: "duo", icon: "team", emoji: "🤝", label: "ふたりでことば探し", verb: "はじめる" }
];

// key の決め方（MODES の1つ）を返す
export const findMode = (key) => MODES.find((m) => m.key === key);
// 決め方の key として正しいか
export const isMode = (key) => MODES.some((m) => m.key === key);
// チームの名前（0 → チームA）
export const teamName = (i) => `チーム${"ABCDEFGHIJ"[i]}`;

// id の要素を返す
export const $ = (id) => document.getElementById(id);
// HTML に入れる文字にする（& < > " ' を置きかえる）
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
