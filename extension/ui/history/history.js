// 履歴画面。移動の記録を検索し、Chrome のダウンロード履歴のように日付ごとに一覧する。
import { searchMoves } from '../../shared/history-search.js';
import { STR } from '../../shared/strings.js';
import { getLocal, withoutDeleted } from '../lib/api.js';
import { $, el } from '../lib/dom.js';
import { moveItem } from '../lib/move-item.js';

const MAX_CARDS = 100; // 描画負荷を抑えるための上限

// Chrome のダウンロード履歴のように、日付ごとにまとめる
function dayHeading(ts) {
  const d = new Date(ts);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 86400000);
  const date = d.toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' });
  if (diff === 0) return `今日 - ${date}`;
  if (diff === 1) return `昨日 - ${date}`;
  return d.getFullYear() === new Date().getFullYear() ? date : d.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
}

function groupByDay(moves) {
  const nodes = [];
  let last = null;
  let group = null;
  for (const move of moves) {
    const heading = dayHeading(move.ts);
    if (heading !== last) {
      last = heading;
      group = el('div', { className: 'day-group' });
      nodes.push(el('h2', { className: 'day-heading' }, heading), group);
    }
    group.append(moveItem(move, loadMoves));
  }
  return nodes;
}

let alive = []; // 実体が削除されていない履歴

async function loadMoves() {
  // 実体が削除されている履歴は表示しない
  alive = await withoutDeleted(await getLocal('moves', []));
  render();
}

function render() {
  // 再描画しても、開いている項目は開いたままにする
  const opened = new Set([...document.querySelectorAll('details.move-item[open]')].map((d) => d.dataset.moveId));
  const moves = alive;
  const found = searchMoves(moves, $('query').value);
  $('count').textContent = STR.history.count(found.length, moves.length);
  $('empty').classList.toggle('hidden', found.length > 0);
  $('list').replaceChildren(...groupByDay(found.slice(0, MAX_CARDS)));
  for (const d of document.querySelectorAll('details.move-item')) d.open = opened.has(d.dataset.moveId);
}

document.title = STR.history.pageTitle(chrome.runtime.getManifest().name);
$('product').textContent = document.title;
$('query').addEventListener('input', render);
chrome.storage.onChanged.addListener((changes, area) => {
  // 入力欄の編集中は再描画しない
  if (area === 'local' && changes.moves && document.activeElement?.tagName !== 'INPUT') loadMoves();
});
loadMoves();

// エクスプローラーなどでファイルが削除された場合に備え、画面を見ている間は定期的に確認する
const refresh = () => {
  if (!document.hidden && document.activeElement?.tagName !== 'INPUT') loadMoves();
};
setInterval(refresh, 5000);
document.addEventListener('visibilitychange', refresh);
window.addEventListener('focus', refresh);
