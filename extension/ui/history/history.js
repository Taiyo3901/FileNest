// 履歴画面。移動の記録を検索し、カードで一覧する。
import { searchMoves } from '../../shared/history-search.js';
import { parseUrl } from '../../shared/matcher.js';
import { STR } from '../../shared/strings.js';
import { getLocal, renameAlias, send } from '../lib/api.js';
import { $, el } from '../lib/dom.js';

const MAX_CARDS = 100; // 描画負荷を抑えるための上限

function sourceLine(move) {
  const url = parseUrl(move.pageUrl);
  if (!url) return el('span', { className: 'muted' }, `${STR.history.source}: ${STR.common.noRecord}`);
  const link = el('a', { href: url.href, target: '_blank', rel: 'noreferrer' }, move.pageTitle || decodeURI(url.href));
  return el('div', { className: 'meta small' }, `${STR.history.source}: `, link);
}

function renameRow(move) {
  const input = el('input', { type: 'text', value: move.displayName || move.finalName });
  const save = el('button', {}, STR.history.rename);
  const note = el('span', { className: 'muted small' });
  save.addEventListener('click', async () => {
    save.disabled = true;
    const res = await renameAlias(move, input.value);
    save.disabled = false;
    note.textContent = res.message;
    if (res.ok) input.value = res.displayName || move.finalName;
  });
  return el('div', { className: 'name' }, input, save, note);
}

function actionRow(move) {
  const url = parseUrl(move.pageUrl);
  const openSource = el('button', { disabled: !url }, STR.history.openSource);
  if (url) openSource.addEventListener('click', () => chrome.tabs.create({ url: url.href }));
  if (move.undone) return el('div', { className: 'actions' }, openSource);

  const open = el('button', {}, STR.common.openFolder);
  const undo = el('button', {}, STR.common.undo);
  open.addEventListener('click', () => send('openFolder', { dest: move.dest }));
  undo.addEventListener('click', () => {
    undo.disabled = true;
    send('undoMove', { moveId: move.moveId });
  });
  return el('div', { className: 'actions' }, openSource, open, undo);
}

function card(move) {
  const tags = [STR.via[move.via], move.undone && STR.common.undone].filter(Boolean).map((t) => el('span', { className: 'tag' }, t));
  const renamed = move.finalName !== move.originalName ? STR.history.savedAs(move.finalName) : '';
  return el(
    'div',
    { className: 'card' + (move.undone ? ' undone' : '') },
    el('div', { className: 'title' }, move.displayName || move.finalName, ...tags),
    el('div', { className: 'meta small muted' }, STR.common.originalName(move.originalName) + renamed),
    el('div', { className: 'meta small mono' }, move.destDir),
    sourceLine(move),
    el('div', { className: 'meta small muted mono' }, STR.history.fileUrl(move.fileUrl || STR.common.noRecord)),
    el('div', { className: 'meta small muted' }, new Date(move.ts).toLocaleString('ja-JP')),
    ...(move.undone ? [] : [renameRow(move)]),
    actionRow(move)
  );
}

async function render() {
  const moves = await getLocal('moves', []);
  const found = searchMoves(moves, $('query').value);
  $('count').textContent = STR.history.count(found.length, moves.length);
  $('empty').classList.toggle('hidden', found.length > 0);
  $('list').replaceChildren(...found.slice(0, MAX_CARDS).map(card));
}

document.title = STR.history.pageTitle(chrome.runtime.getManifest().name);
$('product').textContent = document.title;
$('query').addEventListener('input', render);
chrome.storage.onChanged.addListener((changes, area) => {
  // 入力欄の編集中は再描画しない
  if (area === 'local' && changes.moves && document.activeElement?.tagName !== 'INPUT') render();
});
render();
