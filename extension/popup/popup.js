import { ensureExtension, sanitize } from '../background/alias.js';
import { findRule, normalizeHost, normalizePrefix, parseUrl } from '../background/matcher.js';

const $ = (id) => document.getElementById(id);
let currentUrl = null; // 今開いているページ（http/https のときだけ）

// ---------- 表示ユーティリティ ----------

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function showError(box, error) {
  box.replaceChildren(
    el('b', {}, error.message || 'エラーが起きました'),
    ...(error.hint ? [el('br'), el('span', {}, '対処: ' + error.hint)] : [])
  );
  box.classList.remove('hidden');
}

// ---------- ホストの接続状態 ----------

async function refreshHost() {
  const res = await chrome.runtime.sendMessage({ type: 'checkHost' });
  const banner = $('hostBanner');
  if (res.ok) {
    banner.classList.add('hidden');
    $('hostVersion').textContent = `ホスト v${res.version}（Python ${res.python}）`;
  } else {
    showError(banner, res.error);
    $('hostVersion').textContent = '';
  }
  const { lastError } = await chrome.storage.local.get('lastError');
  if (res.ok && lastError && Date.now() - lastError.ts < 10 * 60 * 1000) {
    showError(banner, { message: `直前の振り分けに失敗: ${lastError.message}`, hint: lastError.hint });
  }
}

// ---------- 一時停止 ----------

async function initPause() {
  const { settings = {} } = await chrome.storage.local.get('settings');
  const on = !settings.paused;
  $('enabled').checked = on;
  $('pauseLabel').textContent = on ? '振り分け ON' : '振り分け OFF';
  $('enabled').addEventListener('change', async (e) => {
    const { settings: s = {} } = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({ settings: { ...s, paused: !e.target.checked } });
    $('pauseLabel').textContent = e.target.checked ? '振り分け ON' : '振り分け OFF';
  });
}

// ---------- 別名表示の設定（既定はオフ） ----------

async function initAliasSetting() {
  const { settings = {} } = await chrome.storage.local.get('settings');
  $('aliasEnabled').checked = !!settings.aliasEnabled;
  $('aliasEnabled').addEventListener('change', async (e) => {
    const { settings: s = {} } = await chrome.storage.local.get('settings');
    await chrome.storage.local.set({ settings: { ...s, aliasEnabled: e.target.checked } });
  });
}

// ---------- ルール ----------

async function initRules() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab && parseUrl(tab.url);
  if (!url) {
    $('currentRule').textContent = 'このページ（http/https 以外）にはルールを作れません';
    $('addSection').classList.add('hidden');
    return;
  }
  currentUrl = url;
  $('pageUrl').textContent = decodeURI(url.href).slice(0, 120);
  $('hostLabel').textContent = normalizeHost(url.hostname);
  const dir = url.pathname.endsWith('/') ? url.pathname : url.pathname.replace(/[^/]*$/, '');
  $('pathPrefix').value = decodeURI(dir || '/');

  const { rules = [] } = await chrome.storage.local.get('rules');
  const rule = findRule(rules, url.href);
  $('currentRule').replaceChildren(
    ...(rule
      ? [el('div', {}, rule.scope === 'path' ? `${rule.host}${rule.pathPrefix} 以下` : `${rule.host}（サブドメイン含む）`),
         el('div', { className: 'mono' }, '→ ' + rule.destDir)]
      : [document.createTextNode('一致するルールはありません')])
  );

  for (const radio of document.querySelectorAll('input[name="scope"]')) {
    radio.addEventListener('change', () => {
      $('pathPrefix').classList.toggle('hidden', selectedScope() !== 'path');
    });
  }
  $('addBtn').addEventListener('click', addRule);
}

const selectedScope = () => document.querySelector('input[name="scope"]:checked').value;

async function addRule() {
  const scope = selectedScope();
  const msg = $('addMsg');
  msg.className = 'small muted';
  msg.textContent = 'フォルダ選択ダイアログを開いています…（隠れていたらタスクバーを確認）';
  $('addBtn').disabled = true;
  const res = await chrome.runtime.sendMessage({
    type: 'addRuleWithPicker',
    scope,
    host: currentUrl.hostname,
    pathPrefix: scope === 'path' ? normalizePrefix($('pathPrefix').value) : '',
  });
  $('addBtn').disabled = false;
  if (res.ok) {
    msg.className = 'small ok';
    msg.textContent = `登録しました → ${res.rule.destDir}`;
    initRulesDisplayOnly();
  } else if (res.cancelled) {
    msg.className = 'small muted';
    msg.textContent = 'キャンセルしました';
  } else {
    msg.className = 'small';
    showError(msg, res.error);
    msg.classList.remove('hidden');
  }
}

async function initRulesDisplayOnly() {
  const { rules = [] } = await chrome.storage.local.get('rules');
  const rule = findRule(rules, currentUrl.href);
  if (rule) {
    $('currentRule').replaceChildren(
      el('div', {}, rule.scope === 'path' ? `${rule.host}${rule.pathPrefix} 以下` : `${rule.host}（サブドメイン含む）`),
      el('div', { className: 'mono' }, '→ ' + rule.destDir)
    );
  }
}

// ---------- 最近の移動と表示名の変更 ----------

async function renderRecent() {
  const { moves = [] } = await chrome.storage.local.get('moves');
  const recent = moves.slice(-5).reverse();
  if (!recent.length) return;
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

let animationPlayed = false; // 再描画（元に戻すなど）のたびに繰り返さない

function recentItem(move) {
  const input = el('input', { type: 'text', value: move.displayName || move.finalName });
  const save = el('button', {}, '変更');
  const note = el('div', { className: 'muted small' });
  save.addEventListener('click', async () => {
    const name = sanitize(input.value);
    // 空欄なら別名を解除（元のファイル名の表示に戻す）
    const displayName = name ? ensureExtension(name, move.finalName) : '';
    save.disabled = true;
    const res = await chrome.runtime.sendMessage({ type: 'renameAlias', dest: move.dest, displayName });
    save.disabled = false;
    if (res.ok) {
      note.textContent = displayName ? '表示名を変更しました' : '別名を解除しました';
      input.value = displayName || move.finalName;
    } else {
      note.textContent = res.error.message;
    }
  });
  return el(
    'div',
    { className: 'recent-item' + (move.undone ? ' undone' : '') },
    el('div', { className: 'muted' }, `元のファイル名: ${move.finalName}`),
    el('div', { className: 'mono' }, move.destDir),
    ...(move.undone ? [el('div', {}, '（元に戻しました）')] : [el('div', { className: 'name' }, input, save), note, actions(move)])
  );
}

// 通知を見逃したときのために、通知と同じ操作をここにも置く
function actions(move) {
  const open = el('button', {}, 'フォルダを開く');
  const undo = el('button', {}, '元に戻す');
  open.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'openFolder', dest: move.dest }));
  undo.addEventListener('click', async () => {
    undo.disabled = true;
    await chrome.runtime.sendMessage({ type: 'undoMove', moveId: move.moveId });
    renderRecent();
  });
  return el('div', { className: 'row', style: 'margin-top:4px' }, open, undo);
}

// ---------- 起動 ----------

document.title = chrome.runtime.getManifest().name;
$('product').textContent = chrome.runtime.getManifest().name;
$('openOptions').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});
$('openHistory').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: chrome.runtime.getURL('history/history.html') });
});
initPause();
initAliasSetting();
initRules();
renderRecent();
refreshHost();
