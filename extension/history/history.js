import { ensureExtension, sanitize } from '../background/alias.js';
import { searchMoves } from '../background/history-search.js';
import { parseUrl } from '../background/matcher.js';

const $ = (id) => document.getElementById(id);
const VIA_LABEL = { rule: 'ルール', favorite: 'お気に入り', suggest: '提案' };

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function pageLink(move) {
  const url = parseUrl(move.pageUrl);
  if (!url) return el('span', { className: 'muted' }, 'ダウンロード元のページ: 記録なし');
  return el('div', { className: 'meta small' }, 'ダウンロード元: ', el('a', { href: url.href, target: '_blank', rel: 'noreferrer' }, move.pageTitle || decodeURI(url.href)));
}

function card(move) {
  const shown = move.displayName || move.finalName;
  const input = el('input', { type: 'text', value: shown });
  const save = el('button', {}, '表示名を変更');
  const note = el('span', { className: 'muted small' });
  save.addEventListener('click', async () => {
    const name = sanitize(input.value);
    const displayName = name ? ensureExtension(name, move.finalName) : '';
    save.disabled = true;
    const res = await chrome.runtime.sendMessage({ type: 'renameAlias', dest: move.dest, displayName });
    save.disabled = false;
    note.textContent = res.ok ? (displayName ? '変更しました' : '別名を解除しました') : res.error.message;
    if (res.ok) input.value = displayName || move.finalName;
  });

  const openFolder = el('button', {}, 'フォルダを開く');
  openFolder.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'openFolder', dest: move.dest }));
  const undo = el('button', {}, '元に戻す');
  undo.addEventListener('click', async () => {
    undo.disabled = true;
    await chrome.runtime.sendMessage({ type: 'undoMove', moveId: move.moveId });
  });
  const openPage = el('button', {}, 'ダウンロード元のページを開く');
  const url = parseUrl(move.pageUrl);
  if (url) openPage.addEventListener('click', () => chrome.tabs.create({ url: url.href }));
  else openPage.disabled = true;

  return el(
    'div',
    { className: 'card' + (move.undone ? ' undone' : '') },
    el('div', { className: 'title' }, shown, ...(VIA_LABEL[move.via] ? [el('span', { className: 'tag' }, VIA_LABEL[move.via])] : []), ...(move.undone ? [el('span', { className: 'tag' }, '元に戻しました')] : [])),
    el('div', { className: 'meta small muted' }, `元のファイル名: ${move.originalName}${move.finalName !== move.originalName ? `（保存後: ${move.finalName}）` : ''}`),
    el('div', { className: 'meta small mono' }, move.destDir),
    pageLink(move),
    el('div', { className: 'meta small muted mono' }, `ファイルのURL: ${move.fileUrl || '記録なし'}`),
    el('div', { className: 'meta small muted' }, new Date(move.ts).toLocaleString('ja-JP')),
    ...(move.undone ? [] : [el('div', { className: 'name' }, input, save, note)]),
    el('div', { className: 'actions' }, openPage, ...(move.undone ? [] : [openFolder, undo]))
  );
}

async function render() {
  const { moves = [] } = await chrome.storage.local.get('moves');
  const found = searchMoves(moves, $('query').value);
  $('count').textContent = `${found.length} 件（全 ${moves.length} 件）`;
  $('empty').classList.toggle('hidden', found.length > 0);
  // 表示が重くならないよう、一度に出すのは 100 件まで
  $('list').replaceChildren(...found.slice(0, 100).map(card));
}

document.title = `${chrome.runtime.getManifest().name} の履歴`;
$('product').textContent = document.title;
$('query').addEventListener('input', render);
chrome.storage.onChanged.addListener((changes, area) => {
  // 入力欄を編集中に作り直さないよう、移動の記録が増減したときだけ描き直す
  if (area === 'local' && changes.moves && document.activeElement?.tagName !== 'INPUT') render();
});
render();
