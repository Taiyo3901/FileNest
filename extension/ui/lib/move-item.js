// 移動履歴の 1 件分の表示。ポップアップと履歴画面で共通。
// 見た目は Chrome のダウンロード履歴に似せる: ファイルのアイコン、ファイル名、取得元、右側の削除ボタン。
// 名前の横の矢印で、詳細（元の名前、保存先、ダウンロード元、ファイルの URL、表示名の変更）を開閉する。
import { normalizeHost, parseUrl } from '../../shared/matcher.js';
import { STR } from '../../shared/strings.js';
import { renameAlias, send } from './api.js';
import { el } from './dom.js';

const fileExtension = (name) => (name.includes('.') ? name.split('.').pop().slice(0, 4).toUpperCase() : '');

function sourceHost(move) {
  const url = parseUrl(move.pageUrl);
  return url ? normalizeHost(url.hostname) : STR.popup.sourceUnknown;
}

function sourceLine(move) {
  const url = parseUrl(move.pageUrl);
  if (!url) return el('div', { className: 'meta small muted' }, `${STR.history.source}: ${STR.common.noRecord}`);
  const link = el('a', { href: url.href, target: '_blank', rel: 'noreferrer' }, move.pageTitle || decodeURI(url.href));
  return el('div', { className: 'meta small' }, `${STR.history.source}: `, link);
}

// 長い URL は 1 行に省略して表示し、「さらに表示」で全文を表示する
function fileUrlLine(move) {
  const text = move.fileUrl || STR.common.noRecord;
  const url = el('span', { className: 'url-text clamped' }, text);
  const row = el('div', { className: 'meta small muted url-row' }, el('span', { className: 'url-label' }, `${STR.history.fileUrl}:`), url);
  if (move.fileUrl) {
    const toggle = el('button', { className: 'link small', type: 'button' }, STR.history.showMore);
    toggle.addEventListener('click', () => {
      const clamped = url.classList.toggle('clamped');
      toggle.textContent = clamped ? STR.history.showMore : STR.history.showLess;
    });
    row.append(toggle);
  }
  return row;
}

// 詳細を開いたときに、省略されていない URL のボタンを隠す
function hideUnneededToggles(details) {
  for (const row of details.querySelectorAll('.url-row')) {
    const url = row.querySelector('.url-text');
    const toggle = row.querySelector('button');
    if (toggle && url.classList.contains('clamped')) toggle.classList.toggle('hidden', url.scrollWidth <= url.clientWidth);
  }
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

// ボタンのアイコン: 履歴の削除は黒い「×」、ファイルの削除は赤いフォルダと「×」
const ICON_CLOSE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const ICON_FOLDER_DELETE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5a1.5 1.5 0 0 1 1.5-1.5h4.2l1.8 2h8a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3 17.5z"/><path d="M9.5 11.5l5 5M14.5 11.5l-5 5" stroke-width="2.2"/></svg>';

/**
 * move の 1 件分の要素を作る。履歴やファイルを削除したら、onChange を呼ぶ。
 * compact を指定すると、詳細（アコーディオン）を付けず、1 行だけを表示する。
 */
export function moveItem(move, onChange, { compact = false } = {}) {
  const shownName = move.displayName || move.finalName;
  const button = (label, icon, onClick, className = '') => {
    const b = el('button', { className: `icon-btn ${className}`, type: 'button', title: label });
    b.setAttribute('aria-label', label);
    b.innerHTML = icon;
    // ボタンを押しても、詳細は開閉しない
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick(b);
    });
    return b;
  };

  const removeHistory = button(STR.common.removeHistory, ICON_CLOSE, async (b) => {
    b.disabled = true;
    await send('removeHistory', { moveId: move.moveId });
    onChange();
  });
  const deleteFile = button(STR.common.deleteFile, ICON_FOLDER_DELETE, async (b) => {
    if (!confirm(STR.common.confirmDeleteFile(shownName, move.destDir))) return;
    b.disabled = true;
    const res = await send('deleteFile', { moveId: move.moveId });
    if (res?.ok) return onChange();
    b.disabled = false;
    alert(STR.common.deleteFailed(res?.error?.message || STR.common.errorFallback));
  }, 'danger');

  const tag = STR.via[move.via];
  const nameLabel = el('span', { className: 'file-name-text', title: STR.common.openFolder }, shownName);
  // ファイル名をクリックすると、保存されているフォルダを開く（詳細の開閉はしない）
  nameLabel.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    send('openFolder', { dest: move.dest });
  });
  const openFolder = el('button', { className: 'small-btn', type: 'button' }, STR.common.openFolder);
  openFolder.addEventListener('click', () => send('openFolder', { dest: move.dest }));
  const renamed = move.finalName !== move.originalName ? STR.history.savedAs(move.finalName) : '';

  const row = [
    el('div', { className: 'file-icon' }, fileExtension(move.finalName)),
    el(
      'div',
      { className: 'main' },
      el(
        'div',
        { className: 'head' },
        el('div', { className: 'file-name' }, nameLabel, ...(tag ? [el('span', { className: 'tag' }, tag)] : [])),
        el('div', { className: 'buttons' }, removeHistory, deleteFile)
      ),
      el('div', { className: 'sub muted small' }, sourceHost(move))
    ),
  ];
  if (compact) return el('div', { className: 'move-item compact' }, ...row);

  const details = el(
    'details',
    { className: 'move-item' },
    el('summary', {}, ...row),
    el(
      'div',
      { className: 'detail' },
      el('div', { className: 'meta small muted' }, STR.common.originalName(move.originalName) + renamed),
      el('div', { className: 'meta small mono' }, move.destDir),
      sourceLine(move),
      fileUrlLine(move),
      renameRow(move),
      el('div', { className: 'actions' }, openFolder)
    )
  );
  details.dataset.moveId = move.moveId;
  details.addEventListener('toggle', () => details.open && hideUnneededToggles(details));
  return details;
}
