// ポップアップ。構成: ホスト状態 / 一時停止 / 別名設定 / このページのルール / 最近の移動
import { findRule, normalizeHost, normalizePrefix, parseUrl } from '../../shared/matcher.js';
import { STR } from '../../shared/strings.js';
import { getLocal, renameAlias, send, updateSetting, withoutDeleted } from '../lib/api.js';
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

// ---------- 設定のスイッチ（一時停止・別名表示） ----------

async function initSwitches() {
  const settings = await getLocal('settings', {});
  const showPause = (on) => ($('pauseLabel').textContent = on ? STR.popup.pauseOn : STR.popup.pauseOff);

  $('enabled').checked = !settings.paused;
  showPause($('enabled').checked);
  $('enabled').addEventListener('change', async (e) => {
    await updateSetting('paused', !e.target.checked);
    showPause(e.target.checked);
  });

  $('aliasEnabled').checked = !!settings.aliasEnabled; // 既定はオフ
  $('aliasEnabled').addEventListener('change', (e) => updateSetting('aliasEnabled', e.target.checked));
}

// ---------- ルール ----------

const selectedScope = () => document.querySelector('input[name="scope"]:checked').value;

async function initRules() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab && parseUrl(tab.url);
  if (!url) {
    $('currentRule').textContent = STR.popup.notWebPage;
    $('addSection').classList.add('hidden');
    return;
  }
  currentUrl = url;
  $('pageUrl').textContent = decodeURI(url.href).slice(0, 120);
  $('hostLabel').textContent = normalizeHost(url.hostname);
  const dir = url.pathname.endsWith('/') ? url.pathname : url.pathname.replace(/[^/]*$/, '');
  $('pathPrefix').value = decodeURI(dir || '/');

  showCurrentRule();
  for (const radio of document.querySelectorAll('input[name="scope"]')) {
    radio.addEventListener('change', () => $('pathPrefix').classList.toggle('hidden', selectedScope() !== 'path'));
  }
  $('addBtn').addEventListener('click', addRule);
}

async function showCurrentRule() {
  const rule = findRule(await getLocal('rules', []), currentUrl.href);
  $('currentRule').replaceChildren(
    ...(rule
      ? [el('div', {}, STR.scope.label(rule)), el('div', { className: 'mono' }, '→ ' + rule.destDir)]
      : [STR.popup.noRule])
  );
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
    showCurrentRule();
  } else if (res.cancelled) {
    msg.className = 'small muted';
    msg.textContent = STR.common.cancelled;
  } else {
    msg.className = 'small';
    showError(msg, res.error);
  }
}

// ---------- 最近の移動 ----------

let animationPlayed = false; // 再描画（取消など）のたびに繰り返さない

async function renderRecent() {
  const moves = await getLocal('moves', []);
  // 削除済みを除いたうえで、新しい5件を表示する
  const recent = (await withoutDeleted(moves.slice(-50))).slice(-5).reverse();
  if (!recent.length) {
    $('recent').replaceChildren(el('div', { className: 'muted small' }, STR.popup.noRecent));
    return;
  }
  $('recent').replaceChildren(...recent.map(recentItem));

  // 直前（60秒以内）の移動があれば、ファイルがフォルダへ入る動きを一度だけ見せる
  const newest = recent[0];
  if (!newest.undone && Date.now() - newest.ts < 60 * 1000 && !animationPlayed) {
    animationPlayed = true;
    $('moveAnim').classList.remove('hidden');
    $('recent').firstElementChild?.classList.add('fresh');
    // 次の描画で play を付け、アニメーションを確実に始める
    requestAnimationFrame(() => $('moveAnim').classList.add('play'));
  }
}

function recentItem(move) {
  const input = el('input', { type: 'text', value: move.displayName || move.finalName });
  const save = el('button', {}, STR.common.save);
  const note = el('div', { className: 'muted small' });
  save.addEventListener('click', async () => {
    save.disabled = true;
    const res = await renameAlias(move, input.value);
    save.disabled = false;
    note.textContent = res.message;
    if (res.ok) input.value = res.displayName || move.finalName;
  });

  const open = el('button', {}, STR.common.openFolder);
  const undo = el('button', {}, STR.common.undo);
  open.addEventListener('click', () => send('openFolder', { dest: move.dest }));
  undo.addEventListener('click', async () => {
    undo.disabled = true;
    await send('undoMove', { moveId: move.moveId });
    renderRecent();
  });

  return el(
    'div',
    { className: 'recent-item' + (move.undone ? ' undone' : '') },
    el('div', { className: 'muted' }, STR.common.originalName(move.finalName)),
    el('div', { className: 'mono' }, move.destDir),
    ...(move.undone
      ? [el('div', {}, `（${STR.common.undone}）`)]
      : [el('div', { className: 'name' }, input, save), note, el('div', { className: 'row actions' }, open, undo)])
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
$('openHistory').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: chrome.runtime.getURL('ui/history/history.html') });
});
initSwitches();
initRules();
renderRecent();
refreshHost();
