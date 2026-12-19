// ポップアップ。構成: ホスト状態 / 一時停止 / 別名設定 / このページのルール / 最近の移動
import { findRule, normalizeHost, normalizePrefix, parseUrl } from '../../shared/matcher.js';
import { STR } from '../../shared/strings.js';
import { getLocal, renameAlias, send, updateList, updateSetting, withoutDeleted } from '../lib/api.js';
import { $, el, showError } from '../lib/dom.js';

let currentUrl = null; // 今開いているページ（http/https のときだけ）

// ---------- ホストの接続状態 ----------

async function refreshHost() {
  const res = await send('checkHost');
  const banner = $('hostBanner');
  if (res.ok) {
    banner.classList.add('hidden');
    $('hostVersion').textContent = STR.popup.hostVersion(res.version, res.python);
  } else {
    showError(banner, res.error);
    $('hostVersion').textContent = '';
  }
  const lastError = await getLocal('lastError', null);
  if (res.ok && lastError && Date.now() - lastError.ts < 10 * 60 * 1000) {
    showError(banner, { message: STR.popup.lastError(lastError.message), hint: lastError.hint });
  }
}

// ---------- 設定のスイッチ（一時停止） ----------

async function initSwitches() {
  const settings = await getLocal('settings', {});
  const showPause = (on) => ($('pauseLabel').textContent = on ? STR.popup.pauseOn : STR.popup.pauseOff);

  $('enabled').checked = !settings.paused;
  showPause($('enabled').checked);
  $('enabled').addEventListener('change', async (e) => {
    await updateSetting('paused', !e.target.checked);
    showPause(e.target.checked);
  });

}

// ---------- ルール ----------

const selectedScope = () => document.querySelector('input[name="scope"]:checked').value;

async function initRules() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab && parseUrl(tab.url);
  if (!url) {
    $('notWebPage').textContent = STR.popup.notWebPage;
    $('notWebPage').classList.remove('hidden');
    $('addForm').classList.add('hidden');
    return;
  }
  currentUrl = url;
  $('pageUrl').textContent = decodeURI(url.href).slice(0, 120);
  $('hostLabel').textContent = normalizeHost(url.hostname);
  const dir = url.pathname.endsWith('/') ? url.pathname : url.pathname.replace(/[^/]*$/, '');
  $('pathPrefix').value = decodeURI(dir || '/');

  refreshRemoveButton();
  for (const radio of document.querySelectorAll('input[name="scope"]')) {
    radio.addEventListener('change', () => $('pathPrefix').classList.toggle('hidden', selectedScope() !== 'path'));
  }
  $('addBtn').addEventListener('click', addRule);
  $('removeBtn').addEventListener('click', removeRule);
}

// このページに適用されるルールがあるときだけ、削除ボタンを表示する
async function refreshRemoveButton() {
  const rule = findRule(await getLocal('rules', []), currentUrl.href);
  $('removeBtn').classList.toggle('hidden', !rule);
}

async function removeRule() {
  const rule = findRule(await getLocal('rules', []), currentUrl.href);
  if (!rule) return refreshRemoveButton();
  if (!confirm(STR.popup.confirmRemoveRule(STR.scope.label(rule), rule.destDir))) return;
  await updateList('rules', (list) => list.filter((r) => r.id !== rule.id));
  $('addMsg').className = 'small ok';
  $('addMsg').textContent = STR.popup.ruleRemoved;
  refreshRemoveButton();
}

async function addRule() {
  const scope = selectedScope();
  const msg = $('addMsg');
  msg.className = 'small muted';
  msg.textContent = STR.common.dialogOpening;
  $('addBtn').disabled = true;
  // フォルダ選択ダイアログを出すとポップアップは閉じるので、保存は Service Worker 側で行われる
  const res = await send('addRuleWithPicker', {
    scope,
    host: currentUrl.hostname,
    pathPrefix: scope === 'path' ? normalizePrefix($('pathPrefix').value) : '',
  });
  $('addBtn').disabled = false;
  if (res.ok) {
    msg.className = 'small ok';
    msg.textContent = STR.popup.registered(res.rule.destDir);
    refreshRemoveButton();
  } else if (res.cancelled) {
    msg.className = 'small muted';
    msg.textContent = STR.common.cancelled;
  } else {
    msg.className = 'small';
    showError(msg, res.error);
  }
}

// ---------- 最近の移動 ----------

async function renderRecent() {
  const moves = await getLocal('moves', []);
  // 削除済みを除いたうえで、新しい5件を表示する
  const recent = (await withoutDeleted(moves.slice(-50))).slice(-5).reverse();
  if (!recent.length) {
    $('recent').replaceChildren(el('div', { className: 'muted small' }, STR.popup.noRecent));
    return;
  }
  $('recent').replaceChildren(...recent.map(recentItem));
}

const fileExtension = (name) => (name.includes('.') ? name.split('.').pop().slice(0, 4).toUpperCase() : '');

function sourceHost(move) {
  const url = parseUrl(move.pageUrl);
  return url ? normalizeHost(url.hostname) : STR.popup.sourceUnknown;
}

const timeLabel = (ts) => new Date(ts).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });

// Chrome のダウンロード履歴のように、ファイルのアイコン、名前、取得元、操作を並べる
function recentItem(move) {
  const shownName = move.displayName || move.finalName;

  // 名前の変更は、「名前を変更」を押したときだけ入力欄を表示する
  const input = el('input', { type: 'text', value: shownName });
  const save = el('button', {}, STR.common.save);
  const note = el('div', { className: 'muted small' });
  const editor = el('div', { className: 'name hidden' }, input, save);
  save.addEventListener('click', async () => {
    save.disabled = true;
    const res = await renameAlias(move, input.value);
    save.disabled = false;
    note.textContent = res.message;
    if (res.ok) input.value = res.displayName || move.finalName;
  });

  const link = (label, onClick) => {
    const b = el('button', { className: 'link' }, label);
    b.addEventListener('click', () => onClick(b));
    return b;
  };
  const actions = el(
    'div',
    { className: 'actions' },
    link(STR.popup.rename, () => editor.classList.toggle('hidden')),
    link(STR.common.openFolder, () => send('openFolder', { dest: move.dest })),
    link(STR.common.undo, async (b) => {
      b.disabled = true;
      await send('undoMove', { moveId: move.moveId });
      renderRecent();
    })
  );

  return el(
    'div',
    { className: 'recent-item' + (move.undone ? ' undone' : '') },
    el('div', { className: 'file-icon' }, fileExtension(move.finalName)),
    el(
      'div',
      { className: 'body' },
      el('div', { className: 'title' }, shownName),
      ...(shownName !== move.finalName ? [el('div', { className: 'muted small' }, STR.common.originalName(move.finalName))] : []),
      el('div', { className: 'muted small' }, `${sourceHost(move)} ・ ${timeLabel(move.ts)}`),
      el('div', { className: 'muted small mono' }, move.destDir),
      ...(move.undone ? [el('div', { className: 'small' }, STR.common.undone)] : [actions, editor, note])
    )
  );
}

// ---------- 起動 ----------

const product = chrome.runtime.getManifest().name;
document.title = product;
$('product').textContent = product;
$('openOptions').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});
initSwitches();
initRules();
renderRecent();
refreshHost();
